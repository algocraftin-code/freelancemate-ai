"""REST API handlers for FreelanceMate AI."""
from __future__ import annotations

import csv
import io
import json
import platform
import re
import shutil
import subprocess
from datetime import date, datetime, timedelta
from typing import Any, Callable, Dict, List, Optional, Tuple
from urllib.parse import parse_qs

from .ai_engine import (
    DEFAULT_OLLAMA_MODEL,
    DEFAULT_OLLAMA_URL,
    analyze_meeting_utterance,
    analyze_technical_input,
    check_ollama,
    generate_chat_reply,
    generate_estimate_breakdown,
    generate_proposal_draft,
)
from .db import (
    DB_PATH,
    get_conn,
    get_settings,
    recalc_invoice_totals,
    recalc_project_progress,
    row_to_dict,
    rows_to_dicts,
    set_setting,
)
from .seed import clear_all_data, ensure_default_settings, seed_demo_data


Response = Tuple[int, Any, Optional[Dict[str, str]]]


def _ok(data: Any, status: int = 200) -> Response:
    return status, data, None


def _err(message: str, status: int = 400) -> Response:
    return status, {"error": message}, None


def _ai_cfg(conn) -> Tuple[str, str]:
    s = get_settings(conn)
    return (
        s.get("ollama_url") or DEFAULT_OLLAMA_URL,
        s.get("ollama_model") or DEFAULT_OLLAMA_MODEL,
    )


def _now_label() -> str:
    return datetime.now().strftime("%I:%M %p").lstrip("0")


def _next_invoice_number(conn) -> str:
    year = date.today().year
    prefix = f"INV-{year}-"
    row = conn.execute(
        "SELECT invoice_number FROM invoices WHERE invoice_number LIKE ? ORDER BY id DESC LIMIT 1",
        (prefix + "%",),
    ).fetchone()
    if not row:
        return f"{prefix}001"
    m = re.search(r"(\d+)$", row["invoice_number"])
    num = int(m.group(1)) + 1 if m else 1
    return f"{prefix}{num:03d}"


def _build_earnings_series(conn, range_key: str, client_id: Optional[int] = None) -> Dict[str, Any]:
    today = date.today()
    days_map = {"7D": 7, "30D": 30, "3M": 90, "1Y": 365}
    days = days_map.get(range_key.upper(), 90)
    start = today - timedelta(days=days - 1)

    sql = """
        SELECT p.paid_at, p.amount
        FROM payments p
        JOIN invoices i ON i.id = p.invoice_id
        WHERE p.paid_at >= ?
    """
    params: List[Any] = [start.isoformat()]
    if client_id:
        sql += " AND i.client_id = ?"
        params.append(client_id)
    rows = conn.execute(sql, params).fetchall()

    # Bucket nicely so chart always has smooth, informative points
    buckets: List[Dict[str, Any]] = []
    if range_key == "7D":
        for i in range(7):
            d_i = start + timedelta(days=i)
            iso = d_i.isoformat()
            amt = sum(float(r["amount"]) for r in rows if r["paid_at"][:10] == iso)
            buckets.append({"label": d_i.strftime("%a"), "date": iso, "value": amt})
    elif range_key == "30D":
        step = 5
        cur = start
        while cur <= today:
            end = min(today, cur + timedelta(days=step - 1))
            amt = sum(float(r["amount"]) for r in rows if cur.isoformat() <= r["paid_at"][:10] <= end.isoformat())
            buckets.append({"label": cur.strftime("%d %b"), "date": cur.isoformat(), "value": amt})
            cur = end + timedelta(days=1)
    elif range_key == "1Y":
        for m_offset in range(11, -1, -1):
            y = today.year
            m = today.month - m_offset
            while m <= 0:
                m += 12
                y -= 1
            prefix = f"{y:04d}-{m:02d}"
            amt = sum(float(r["amount"]) for r in rows if r["paid_at"][:7] == prefix)
            lbl = date(y, m, 1).strftime("%b")
            buckets.append({"label": lbl, "date": prefix + "-01", "value": amt})
    else:  # 3M
        step = 15
        cur = start
        while cur <= today:
            end = min(today, cur + timedelta(days=step - 1))
            amt = sum(float(r["amount"]) for r in rows if cur.isoformat() <= r["paid_at"][:10] <= end.isoformat())
            buckets.append({"label": cur.strftime("%d %b"), "date": cur.isoformat(), "value": amt})
            cur = end + timedelta(days=1)

    cumulative = 0.0
    for b in buckets:
        cumulative += b["value"]
        b["cumulative"] = round(cumulative, 2)

    total = round(sum(b["value"] for b in buckets), 2)
    return {"range": range_key.upper(), "total": total, "points": buckets}


def _has_demo_data(conn) -> bool:
    for tbl in ("clients", "projects", "meetings", "invoices", "proposals"):
        r = conn.execute(f"SELECT 1 FROM {tbl} WHERE is_demo=1 LIMIT 1").fetchone()
        if r:
            return True
    return False


def handle_api(method: str, path: str, query_str: str, body: Dict[str, Any]) -> Response:
    qs = parse_qs(query_str)
    q = lambda key, default="": (qs.get(key) or [default])[0]

    parts = [p for p in path.strip("/").split("/") if p]
    # Remove leading 'api'
    if parts and parts[0] == "api":
        parts = parts[1:]

    conn = get_conn()
    try:
        ensure_default_settings(conn)

        # ---- Health, Modules, Profile & AI Status ----
        if not parts or parts == ["health"]:
            url, model = _ai_cfg(conn)
            return _ok({
                "status": "ok",
                "database": str(DB_PATH.name),
                "platform": platform.system(),
                "macos_say": bool(shutil.which("say")),
                "ai": check_ollama(url, model),
            })

        if parts == ["modules"] and method == "GET":
            return _ok({
                "modules": [
                    {"id": "dashboard", "name": "Dashboard", "status": "ready", "route": "#/dashboard"},
                    {"id": "meeting", "name": "AI Meeting Assistant", "status": "manual_companion", "route": "#/meeting", "note": "Manual transcript + optional browser mic; Zoom/Meet bots not connected"},
                    {"id": "chat", "name": "AI Chat", "status": "ready", "route": "#/chat"},
                    {"id": "proposals", "name": "Proposals", "status": "ready", "route": "#/proposals"},
                    {"id": "clients", "name": "Clients / CRM", "status": "ready", "route": "#/clients"},
                    {"id": "projects", "name": "Projects & Tasks", "status": "ready", "route": "#/projects"},
                    {"id": "estimator", "name": "Project Estimator", "status": "ready", "route": "#/estimator"},
                    {"id": "invoices", "name": "Invoices & Payments", "status": "ready", "route": "#/invoices"},
                    {"id": "technical", "name": "Technical Assistant", "status": "ready", "route": "#/technical"},
                    {"id": "analytics", "name": "Analytics", "status": "ready", "route": "#/analytics"},
                    {"id": "settings", "name": "Settings", "status": "ready", "route": "#/settings"},
                ]
            })

        if parts == ["profile"]:
            s = get_settings(conn)
            if method == "GET":
                return _ok({
                    "name": s.get("profile_name", "Rohit Sharma"),
                    "role": s.get("profile_role", "Freelancer"),
                    "email": s.get("profile_email", ""),
                    "skills": s.get("profile_skills", ""),
                    "bio": s.get("profile_bio", ""),
                    "hourly_rate": float(s.get("default_hourly_rate") or 1500),
                    "currency_symbol": s.get("currency_symbol", "₹"),
                })
            if method in ("PUT", "PATCH"):
                mapping = {
                    "name": "profile_name",
                    "role": "profile_role",
                    "email": "profile_email",
                    "skills": "profile_skills",
                    "bio": "profile_bio",
                    "hourly_rate": "default_hourly_rate",
                    "currency_symbol": "currency_symbol",
                }
                for src, dst in mapping.items():
                    if src in body:
                        set_setting(conn, dst, str(body[src]))
                conn.commit()
                return _ok({"saved": True})

        if parts == ["speech", "speak"] and method == "POST":
            if not body.get("approved"):
                return _err("Explicit user approval is required before speaking.", 400)
            text = str(body.get("text", "")).strip()
            if not text:
                return _err("Speech text is required.", 400)
            say_bin = shutil.which("say")
            if say_bin and not body.get("dry_run"):
                subprocess.Popen([say_bin, text[:1200]])
                return _ok({"spoken": True, "engine": "macOS say"})
            return _ok({"spoken": False, "engine": "browser_fallback", "reason": "macOS say unavailable or dry_run"})

        if parts == ["ai", "status"]:
            url, model = _ai_cfg(conn)
            return _ok(check_ollama(url, model))

        # ---- Dashboard Summary ----
        if parts == ["dashboard"] and method == "GET":
            range_key = q("range", "3M")
            today = date.today()
            month_prefix = today.isoformat()[:7]

            total_clients = conn.execute("SELECT COUNT(*) c FROM clients").fetchone()["c"]
            active_projects = conn.execute(
                "SELECT COUNT(*) c FROM projects WHERE status IN ('Planning','In Progress','Review')"
            ).fetchone()["c"]
            pending_tasks = conn.execute(
                "SELECT COUNT(*) c FROM tasks WHERE status != 'Done'"
            ).fetchone()["c"]
            month_earnings = float(
                conn.execute(
                    "SELECT COALESCE(SUM(amount), 0) s FROM payments WHERE paid_at LIKE ?",
                    (month_prefix + "%",),
                ).fetchone()["s"]
                or 0
            )
            outstanding = float(
                conn.execute(
                    "SELECT COALESCE(SUM(MAX(0, total - amount_paid)), 0) s FROM invoices WHERE status != 'Draft'"
                ).fetchone()["s"]
                or 0
            )

            earnings = _build_earnings_series(conn, range_key)

            top_projects = rows_to_dicts(
                conn.execute(
                    """
                    SELECT p.*, c.name AS client_name
                    FROM projects p
                    LEFT JOIN clients c ON c.id = p.client_id
                    WHERE p.status != 'Completed'
                    ORDER BY p.updated_at DESC, p.id ASC
                    LIMIT 4
                    """
                ).fetchall()
            )

            # Build upcoming schedule from meetings, project deadlines, client follow-ups
            schedule = []
            for m in conn.execute(
                """
                SELECT m.id, m.title, m.scheduled_at, m.status, c.name AS client_name
                FROM meetings m LEFT JOIN clients c ON c.id = m.client_id
                WHERE m.status != 'Ended'
                ORDER BY m.scheduled_at ASC LIMIT 2
                """
            ).fetchall():
                schedule.append({
                    "kind": "meeting",
                    "id": m["id"],
                    "title": m["title"],
                    "subtitle": f"{m['client_name'] or 'Client'} • {m['scheduled_at'] or 'Ready'}",
                    "action_label": "Join",
                    "badge": "primary",
                    "route": f"#/meeting?id={m['id']}",
                })
            for pr in conn.execute(
                """
                SELECT id, name, due_date, status FROM projects
                WHERE status != 'Completed' AND due_date != ''
                ORDER BY due_date ASC LIMIT 2
                """
            ).fetchall():
                due = pr["due_date"]
                is_urgent = due <= (today + timedelta(days=3)).isoformat()
                schedule.append({
                    "kind": "deadline",
                    "id": pr["id"],
                    "title": f"Deadline: {pr['name']}",
                    "subtitle": f"Due {due}",
                    "action_label": "Urgent" if is_urgent else "Open",
                    "badge": "danger" if is_urgent else "neutral",
                    "route": f"#/projects?id={pr['id']}",
                })
            for cl in conn.execute(
                """
                SELECT id, name, company, next_followup FROM clients
                WHERE next_followup != '' AND stage NOT IN ('Won','Lost')
                ORDER BY next_followup ASC LIMIT 2
                """
            ).fetchall():
                schedule.append({
                    "kind": "followup",
                    "id": cl["id"],
                    "title": f"Follow-up: {cl['name']}",
                    "subtitle": f"{cl['company'] or 'Lead'} • {cl['next_followup']}",
                    "action_label": "View",
                    "badge": "success",
                    "route": f"#/clients?id={cl['id']}",
                })

            settings = get_settings(conn)
            url, model = _ai_cfg(conn)
            return _ok({
                "kpis": {
                    "total_clients": total_clients,
                    "active_projects": active_projects,
                    "month_earnings": round(month_earnings, 2),
                    "pending_tasks": pending_tasks,
                    "outstanding": round(outstanding, 2),
                },
                "earnings": earnings,
                "projects": top_projects,
                "schedule": schedule[:4],
                "has_demo_data": _has_demo_data(conn),
                "settings": settings,
                "ai": check_ollama(url, model),
            })

        # ---- Notifications ----
        if parts == ["notifications"] and method == "GET":
            today = date.today()
            soon = (today + timedelta(days=3)).isoformat()
            items = []
            for inv in conn.execute(
                "SELECT id, invoice_number, due_date, total, amount_paid FROM invoices WHERE status IN ('Sent','Partially Paid','Overdue') AND due_date <= ? ORDER BY due_date ASC LIMIT 5",
                ((today + timedelta(days=7)).isoformat(),),
            ).fetchall():
                bal = max(0, float(inv["total"]) - float(inv["amount_paid"]))
                items.append({
                    "type": "invoice",
                    "title": f"Payment pending: {inv['invoice_number']}",
                    "detail": f"Balance {round(bal, 2)} • Due {inv['due_date']}",
                    "route": f"#/invoices?id={inv['id']}",
                    "urgent": inv["due_date"] < today.isoformat(),
                })
            for t in conn.execute(
                "SELECT t.id, t.title, t.due_date, t.priority, p.id AS project_id, p.name AS project_name FROM tasks t JOIN projects p ON p.id=t.project_id WHERE t.status != 'Done' AND t.due_date != '' AND t.due_date <= ? ORDER BY t.due_date ASC LIMIT 5",
                (soon,),
            ).fetchall():
                items.append({
                    "type": "task",
                    "title": t["title"],
                    "detail": f"{t['project_name']} • Due {t['due_date']}",
                    "route": f"#/projects?id={t['project_id']}",
                    "urgent": t["priority"] == "Urgent" or t["due_date"] <= today.isoformat(),
                })
            for cl in conn.execute(
                "SELECT id, name, next_followup FROM clients WHERE next_followup != '' AND next_followup <= ? AND stage NOT IN ('Won','Lost') LIMIT 4",
                (soon,),
            ).fetchall():
                items.append({
                    "type": "followup",
                    "title": f"Follow up with {cl['name']}",
                    "detail": f"Scheduled {cl['next_followup']}",
                    "route": f"#/clients?id={cl['id']}",
                    "urgent": cl["next_followup"] <= today.isoformat(),
                })
            return _ok({"count": len(items), "items": items})

        # ---- Global Search (Cmd+K) ----
        if parts == ["search"] and method == "GET":
            term = q("q").strip()
            if not term:
                return _ok({"results": []})
            like = f"%{term}%"
            results = []
            for r in conn.execute(
                "SELECT id, name, company, stage FROM clients WHERE name LIKE ? OR company LIKE ? OR email LIKE ? LIMIT 5",
                (like, like, like),
            ).fetchall():
                results.append({"type": "Client", "title": r["name"], "subtitle": f"{r['company']} • {r['stage']}", "route": f"#/clients?id={r['id']}"})
            for r in conn.execute(
                "SELECT id, title, status, scheduled_at FROM meetings WHERE title LIKE ? OR summary LIKE ? LIMIT 5",
                (like, like),
            ).fetchall():
                results.append({"type": "Meeting", "title": r["title"], "subtitle": f"{r['status']} • {r['scheduled_at']}", "route": f"#/meeting?id={r['id']}"})
            for r in conn.execute(
                "SELECT id, title, status, amount FROM proposals WHERE title LIKE ? OR requirements LIKE ? LIMIT 5",
                (like, like),
            ).fetchall():
                results.append({"type": "Proposal", "title": r["title"], "subtitle": f"{r['status']} • {r['amount']}", "route": f"#/proposals?id={r['id']}"})
            for r in conn.execute(
                "SELECT id, name, status, progress FROM projects WHERE name LIKE ? OR description LIKE ? LIMIT 5",
                (like, like),
            ).fetchall():
                results.append({"type": "Project", "title": r["name"], "subtitle": f"{r['status']} • {r['progress']}%", "route": f"#/projects?id={r['id']}"})
            for r in conn.execute(
                "SELECT id, invoice_number, status, total FROM invoices WHERE invoice_number LIKE ? OR notes LIKE ? LIMIT 5",
                (like, like),
            ).fetchall():
                results.append({"type": "Invoice", "title": r["invoice_number"], "subtitle": f"{r['status']} • {r['total']}", "route": f"#/invoices?id={r['id']}"})
            for r in conn.execute(
                "SELECT id, title, total_estimated FROM estimates WHERE title LIKE ? OR requirements LIKE ? LIMIT 5",
                (like, like),
            ).fetchall():
                results.append({"type": "Estimate", "title": r["title"], "subtitle": f"Est. {r['total_estimated']}", "route": f"#/estimator?id={r['id']}"})
            for r in conn.execute(
                "SELECT id, title, mode FROM chat_sessions WHERE title LIKE ? LIMIT 5",
                (like,),
            ).fetchall():
                results.append({"type": "Chat", "title": r["title"], "subtitle": r["mode"], "route": f"#/chat?id={r['id']}"})
            return _ok({"results": results})

        # ---- Clients CRUD ----
        if parts == ["clients"]:
            if method == "GET":
                stage = q("stage")
                sql = "SELECT * FROM clients"
                params = []
                if stage and stage != "All":
                    sql += " WHERE stage=?"
                    params.append(stage)
                sql += " ORDER BY updated_at DESC, id DESC"
                return _ok(rows_to_dicts(conn.execute(sql, params).fetchall()))
            if method == "POST":
                name = str(body.get("name", "")).strip()
                if not name:
                    return _err("Client name is required.")
                cur = conn.execute(
                    """
                    INSERT INTO clients (name, company, email, phone, stage, value, source, next_followup, notes, is_demo)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
                    """,
                    (
                        name,
                        str(body.get("company", "")).strip(),
                        str(body.get("email", "")).strip(),
                        str(body.get("phone", "")).strip(),
                        body.get("stage", "New"),
                        float(body.get("value") or 0),
                        str(body.get("source", "Direct")).strip(),
                        str(body.get("next_followup", "")).strip(),
                        str(body.get("notes", "")).strip(),
                    ),
                )
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM clients WHERE id=?", (cur.lastrowid,)).fetchone())
                return _ok(row, 201)

        if len(parts) == 2 and parts[0] == "clients" and parts[1].isdigit():
            cid = int(parts[1])
            if method == "GET":
                client = row_to_dict(conn.execute("SELECT * FROM clients WHERE id=?", (cid,)).fetchone())
                if not client:
                    return _err("Client not found.", 404)
                client["meetings"] = rows_to_dicts(conn.execute("SELECT id, title, status, scheduled_at, summary FROM meetings WHERE client_id=? ORDER BY id DESC", (cid,)).fetchall())
                client["proposals"] = rows_to_dicts(conn.execute("SELECT id, title, status, amount, updated_at FROM proposals WHERE client_id=? ORDER BY id DESC", (cid,)).fetchall())
                client["projects"] = rows_to_dicts(conn.execute("SELECT id, name, status, progress, budget, due_date FROM projects WHERE client_id=? ORDER BY id DESC", (cid,)).fetchall())
                client["invoices"] = rows_to_dicts(conn.execute("SELECT id, invoice_number, status, total, amount_paid, due_date FROM invoices WHERE client_id=? ORDER BY id DESC", (cid,)).fetchall())
                client["estimates"] = rows_to_dicts(conn.execute("SELECT id, title, total_estimated, updated_at FROM estimates WHERE client_id=? ORDER BY id DESC", (cid,)).fetchall())
                return _ok(client)
            if method in ("PUT", "PATCH"):
                existing = conn.execute("SELECT * FROM clients WHERE id=?", (cid,)).fetchone()
                if not existing:
                    return _err("Client not found.", 404)
                fields = ["name", "company", "email", "phone", "stage", "value", "source", "next_followup", "notes"]
                sets, vals = [], []
                for f in fields:
                    if f in body:
                        sets.append(f"{f}=?")
                        vals.append(float(body[f] or 0) if f == "value" else str(body[f] or "").strip())
                if sets:
                    sets.append("updated_at=datetime('now')")
                    vals.append(cid)
                    conn.execute(f"UPDATE clients SET {', '.join(sets)} WHERE id=?", vals)
                    conn.commit()
                return _ok(row_to_dict(conn.execute("SELECT * FROM clients WHERE id=?", (cid,)).fetchone()))
            if method == "DELETE":
                conn.execute("DELETE FROM clients WHERE id=?", (cid,))
                conn.commit()
                return _ok({"deleted": True})

        # ---- AI Meetings ----
        if parts == ["meetings"]:
            if method == "GET":
                rows = rows_to_dicts(
                    conn.execute(
                        """
                        SELECT m.*, c.name AS client_name,
                               (SELECT COUNT(*) FROM meeting_transcripts t WHERE t.meeting_id=m.id) AS transcript_count,
                               (SELECT COUNT(*) FROM meeting_notes n WHERE n.meeting_id=m.id) AS note_count
                        FROM meetings m
                        LEFT JOIN clients c ON c.id = m.client_id
                        ORDER BY CASE WHEN m.status='Live' THEN 0 WHEN m.status='Ready' THEN 1 ELSE 2 END, m.id DESC
                        """
                    ).fetchall()
                )
                return _ok(rows)
            if method == "POST":
                title = str(body.get("title", "")).strip() or "New Client Meeting"
                cur = conn.execute(
                    """
                    INSERT INTO meetings (client_id, title, mode, platform, status, scheduled_at, consent_confirmed, is_demo)
                    VALUES (?, ?, ?, ?, 'Ready', ?, ?, 0)
                    """,
                    (
                        body.get("client_id") or None,
                        title,
                        body.get("mode", "Hybrid"),
                        body.get("platform", "Manual"),
                        body.get("scheduled_at") or datetime.now().strftime("%Y-%m-%d %H:%M"),
                        1 if body.get("consent_confirmed") else 0,
                    ),
                )
                conn.commit()
                return _ok(_load_meeting(conn, cur.lastrowid), 201)

        if len(parts) >= 2 and parts[0] == "meetings" and parts[1].isdigit():
            mid = int(parts[1])
            meeting = conn.execute("SELECT * FROM meetings WHERE id=?", (mid,)).fetchone()
            if not meeting:
                return _err("Meeting not found.", 404)

            if len(parts) == 2:
                if method == "GET":
                    return _ok(_load_meeting(conn, mid))
                if method in ("PUT", "PATCH"):
                    fields = ["client_id", "title", "mode", "platform", "status", "scheduled_at", "started_at", "ended_at", "duration_seconds", "consent_confirmed", "hindi_explanation", "suggested_reply", "approved_reply", "summary"]
                    sets, vals = [], []
                    for f in fields:
                        if f in body:
                            sets.append(f"{f}=?")
                            v = body[f]
                            if f == "consent_confirmed":
                                v = 1 if v else 0
                            elif f == "duration_seconds":
                                v = int(v or 0)
                            elif f == "client_id":
                                v = v or None
                            vals.append(v)
                    if body.get("status") == "Live" and not meeting["started_at"]:
                        sets.append("started_at=datetime('now')")
                    if body.get("status") == "Ended" and not meeting["ended_at"]:
                        sets.append("ended_at=datetime('now')")
                    if sets:
                        sets.append("updated_at=datetime('now')")
                        vals.append(mid)
                        conn.execute(f"UPDATE meetings SET {', '.join(sets)} WHERE id=?", vals)
                        conn.commit()
                    return _ok(_load_meeting(conn, mid))
                if method == "DELETE":
                    conn.execute("DELETE FROM meetings WHERE id=?", (mid,))
                    conn.commit()
                    return _ok({"deleted": True})

            if len(parts) == 3 and parts[2] == "transcript" and method == "POST":
                text = str(body.get("text", "")).strip()
                speaker = body.get("speaker", "Client")
                if speaker not in ("Client", "You", "AI"):
                    speaker = "Client"
                if not text:
                    return _err("Transcript text is required.")
                recent = rows_to_dicts(conn.execute("SELECT speaker, text FROM meeting_transcripts WHERE meeting_id=? ORDER BY id ASC", (mid,)).fetchall())
                ai_res = None
                hindi_tr = ""
                if speaker == "Client":
                    url, model = _ai_cfg(conn)
                    ai_res = analyze_meeting_utterance(text, recent, url, model)
                    hindi_tr = ai_res["hindi_explanation"]
                    conn.execute(
                        "UPDATE meetings SET hindi_explanation=?, suggested_reply=?, updated_at=datetime('now') WHERE id=?",
                        (ai_res["hindi_explanation"], ai_res["suggested_reply"], mid),
                    )
                    if ai_res.get("action_item") and body.get("auto_note", True):
                        exists = conn.execute(
                            "SELECT 1 FROM meeting_notes WHERE meeting_id=? AND content=?",
                            (mid, ai_res["action_item"]),
                        ).fetchone()
                        if not exists:
                            conn.execute(
                                "INSERT INTO meeting_notes (meeting_id, kind, content, done) VALUES (?, 'action', ?, 0)",
                                (mid, ai_res["action_item"]),
                            )
                conn.execute(
                    """
                    INSERT INTO meeting_transcripts (meeting_id, speaker, text, hindi_translation, timestamp_label, approved)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (mid, speaker, text, hindi_tr, body.get("timestamp_label") or _now_label(), 1 if body.get("approved") else 0),
                )
                conn.commit()
                data = _load_meeting(conn, mid)
                data["engine"] = ai_res["engine"] if ai_res else ""
                return _ok(data, 201)

            if len(parts) == 3 and parts[2] == "approve" and method == "POST":
                reply_text = str(body.get("text", "")).strip()
                if not reply_text:
                    return _err("Reply text is required before approving.")
                conn.execute(
                    "UPDATE meetings SET approved_reply=?, suggested_reply=?, updated_at=datetime('now') WHERE id=?",
                    (reply_text, reply_text, mid),
                )
                if body.get("add_to_transcript", True):
                    conn.execute(
                        "INSERT INTO meeting_transcripts (meeting_id, speaker, text, timestamp_label, approved) VALUES (?, 'You', ?, ?, 1)",
                        (mid, reply_text, _now_label()),
                    )
                conn.commit()
                return _ok(_load_meeting(conn, mid))

            if len(parts) == 3 and parts[2] == "notes" and method == "POST":
                content = str(body.get("content", "")).strip()
                if not content:
                    return _err("Note content is required.")
                kind = body.get("kind", "note")
                if kind not in ("requirement", "timeline", "next_step", "action", "note"):
                    kind = "note"
                conn.execute(
                    "INSERT INTO meeting_notes (meeting_id, kind, content, done) VALUES (?, ?, ?, ?)",
                    (mid, kind, content, 1 if body.get("done") else 0),
                )
                conn.commit()
                return _ok(_load_meeting(conn, mid), 201)

            if len(parts) == 4 and parts[2] == "notes" and parts[3].isdigit():
                nid = int(parts[3])
                if method in ("PUT", "PATCH"):
                    if "done" in body:
                        conn.execute("UPDATE meeting_notes SET done=? WHERE id=? AND meeting_id=?", (1 if body["done"] else 0, nid, mid))
                    if "content" in body:
                        conn.execute("UPDATE meeting_notes SET content=? WHERE id=? AND meeting_id=?", (str(body["content"]).strip(), nid, mid))
                    conn.commit()
                    return _ok(_load_meeting(conn, mid))
                if method == "DELETE":
                    conn.execute("DELETE FROM meeting_notes WHERE id=? AND meeting_id=?", (nid, mid))
                    conn.commit()
                    return _ok(_load_meeting(conn, mid))

            if len(parts) == 3 and parts[2] == "summarize" and method == "POST":
                tr = rows_to_dicts(conn.execute("SELECT speaker, text FROM meeting_transcripts WHERE meeting_id=? ORDER BY id ASC", (mid,)).fetchall())
                notes = rows_to_dicts(conn.execute("SELECT content FROM meeting_notes WHERE meeting_id=?", (mid,)).fetchall())
                client_lines = [t["text"] for t in tr if t["speaker"] == "Client"]
                summary = (
                    f"Key points ({len(tr)} messages): "
                    + ("; ".join(client_lines[-3:]) if client_lines else meeting["title"])
                    + (f". Tracked notes: {len(notes)}." if notes else ".")
                )
                url, model = _ai_cfg(conn)
                ai_sum, eng = generate_chat_reply(
                    "Summarize this meeting briefly with key requirements and next steps.",
                    mode="Meeting Notes",
                    context_summary="\n".join(f"{t['speaker']}: {t['text']}" for t in tr[-12:]),
                    ollama_url=url,
                    ollama_model=model,
                )
                conn.execute("UPDATE meetings SET summary=?, updated_at=datetime('now') WHERE id=?", (summary, mid))
                conn.commit()
                data = _load_meeting(conn, mid)
                data["summary_markdown"] = ai_sum
                data["engine"] = eng
                return _ok(data)

            if len(parts) == 3 and parts[2] == "followup-questions" and method == "POST":
                tr = rows_to_dicts(conn.execute("SELECT speaker, text FROM meeting_transcripts WHERE meeting_id=? ORDER BY id ASC", (mid,)).fetchall())
                joined = " ".join(t["text"].lower() for t in tr)
                qs_out = [
                    "What is your hard launch date and preferred milestone check-in cadence?",
                    "Do you already have design files, API documentation, and staging credentials ready?",
                    "How many revision rounds should we plan for before final production handover?",
                ]
                if "razorpay" in joined or "payment" in joined:
                    qs_out.insert(0, "Are Razorpay KYC and webhook secrets ready for test and live modes?")
                if "budget" not in joined and "price" not in joined:
                    qs_out.append("Do you have a target budget range so I can shape Phase 1 accordingly?")
                return _ok({"questions": qs_out[:4]})

        # ---- AI Chat ----
        if parts == ["chats"]:
            if method == "GET":
                search = q("q").strip()
                if search:
                    rows = conn.execute(
                        "SELECT * FROM chat_sessions WHERE title LIKE ? ORDER BY updated_at DESC, id DESC",
                        (f"%{search}%",),
                    ).fetchall()
                else:
                    rows = conn.execute("SELECT * FROM chat_sessions ORDER BY updated_at DESC, id DESC").fetchall()
                return _ok(rows_to_dicts(rows))
            if method == "POST":
                title = str(body.get("title", "")).strip() or "New Conversation"
                mode = body.get("mode", "General")
                if mode not in ("General", "Proposal", "Technical", "Meeting Notes"):
                    mode = "General"
                cur = conn.execute(
                    "INSERT INTO chat_sessions (title, mode, client_id, is_demo) VALUES (?, ?, ?, 0)",
                    (title, mode, body.get("client_id") or None),
                )
                conn.commit()
                return _ok(row_to_dict(conn.execute("SELECT * FROM chat_sessions WHERE id=?", (cur.lastrowid,)).fetchone()), 201)

        if len(parts) >= 2 and parts[0] == "chats" and parts[1].isdigit():
            sid = int(parts[1])
            sess = conn.execute("SELECT * FROM chat_sessions WHERE id=?", (sid,)).fetchone()
            if not sess:
                return _err("Chat session not found.", 404)
            if len(parts) == 2:
                if method == "GET":
                    out = dict(sess)
                    out["messages"] = rows_to_dicts(conn.execute("SELECT * FROM chat_messages WHERE session_id=? ORDER BY id ASC", (sid,)).fetchall())
                    return _ok(out)
                if method in ("PUT", "PATCH"):
                    if "title" in body:
                        conn.execute("UPDATE chat_sessions SET title=?, updated_at=datetime('now') WHERE id=?", (str(body["title"]).strip(), sid))
                    if "mode" in body:
                        conn.execute("UPDATE chat_sessions SET mode=?, updated_at=datetime('now') WHERE id=?", (body["mode"], sid))
                    conn.commit()
                    return _ok(row_to_dict(conn.execute("SELECT * FROM chat_sessions WHERE id=?", (sid,)).fetchone()))
                if method == "DELETE":
                    conn.execute("DELETE FROM chat_sessions WHERE id=?", (sid,))
                    conn.commit()
                    return _ok({"deleted": True})
            if len(parts) == 3 and parts[2] == "messages" and method == "POST":
                content = str(body.get("content", "")).strip()
                if not content:
                    return _err("Message content is required.")
                mode = body.get("mode") or sess["mode"]
                history = rows_to_dicts(conn.execute("SELECT role, content FROM chat_messages WHERE session_id=? ORDER BY id ASC", (sid,)).fetchall())
                conn.execute("INSERT INTO chat_messages (session_id, role, content) VALUES (?, 'user', ?)", (sid, content))
                # Update session title on first user message
                if not history and sess["title"] == "New Conversation":
                    conn.execute("UPDATE chat_sessions SET title=? WHERE id=?", (content[:48], sid))
                # Provide latest meeting context when helpful
                m_row = conn.execute("SELECT title, summary FROM meetings ORDER BY id DESC LIMIT 1").fetchone()
                ctx = f"Latest meeting: {m_row['title']} — {m_row['summary']}" if m_row else ""
                url, model = _ai_cfg(conn)
                reply, engine = generate_chat_reply(content, mode=mode, history=history, context_summary=ctx, ollama_url=url, ollama_model=model)
                conn.execute("INSERT INTO chat_messages (session_id, role, content, engine) VALUES (?, 'assistant', ?, ?)", (sid, reply, engine))
                conn.execute("UPDATE chat_sessions SET mode=?, updated_at=datetime('now') WHERE id=?", (mode, sid))
                conn.commit()
                out = row_to_dict(conn.execute("SELECT * FROM chat_sessions WHERE id=?", (sid,)).fetchone())
                out["messages"] = rows_to_dicts(conn.execute("SELECT * FROM chat_messages WHERE session_id=? ORDER BY id ASC", (sid,)).fetchall())
                return _ok(out, 201)

        # ---- Estimates ----
        if parts == ["estimates"]:
            if method == "GET":
                rows = rows_to_dicts(
                    conn.execute(
                        "SELECT e.*, c.name AS client_name FROM estimates e LEFT JOIN clients c ON c.id=e.client_id ORDER BY e.id DESC"
                    ).fetchall()
                )
                for r in rows:
                    r["risks"] = json.loads(r.get("risks_json") or "[]")
                    r["items"] = rows_to_dicts(conn.execute("SELECT * FROM estimate_items WHERE estimate_id=?", (r["id"],)).fetchall())
                return _ok(rows)
            if method == "POST":
                return _save_estimate(conn, None, body)

        if parts == ["estimates", "generate"] and method == "POST":
            reqs = str(body.get("requirements", "")).strip()
            rate = float(body.get("hourly_rate") or 1500)
            if not reqs:
                return _err("Requirements text is required.")
            url, model = _ai_cfg(conn)
            return _ok(generate_estimate_breakdown(reqs, rate, url, model))

        if len(parts) == 2 and parts[0] == "estimates" and parts[1].isdigit():
            eid = int(parts[1])
            if method == "GET":
                row = row_to_dict(conn.execute("SELECT e.*, c.name AS client_name FROM estimates e LEFT JOIN clients c ON c.id=e.client_id WHERE e.id=?", (eid,)).fetchone())
                if not row:
                    return _err("Estimate not found.", 404)
                row["risks"] = json.loads(row.get("risks_json") or "[]")
                row["items"] = rows_to_dicts(conn.execute("SELECT * FROM estimate_items WHERE estimate_id=?", (eid,)).fetchall())
                return _ok(row)
            if method in ("PUT", "PATCH"):
                return _save_estimate(conn, eid, body)
            if method == "DELETE":
                conn.execute("DELETE FROM estimates WHERE id=?", (eid,))
                conn.commit()
                return _ok({"deleted": True})

        # ---- Proposals ----
        if parts == ["proposals"]:
            if method == "GET":
                return _ok(
                    rows_to_dicts(
                        conn.execute(
                            "SELECT p.*, c.name AS client_name, c.company AS client_company FROM proposals p LEFT JOIN clients c ON c.id=p.client_id ORDER BY p.updated_at DESC, p.id DESC"
                        ).fetchall()
                    )
                )
            if method == "POST":
                title = str(body.get("title", "")).strip() or "Untitled Proposal"
                cur = conn.execute(
                    """
                    INSERT INTO proposals (
                        client_id, meeting_id, estimate_id, title, requirements, scope, deliverables,
                        timeline, payment_terms, amount, status, valid_until, is_demo
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
                    """,
                    (
                        body.get("client_id") or None,
                        body.get("meeting_id") or None,
                        body.get("estimate_id") or None,
                        title,
                        str(body.get("requirements", "")),
                        str(body.get("scope", "")),
                        str(body.get("deliverables", "")),
                        str(body.get("timeline", "")),
                        str(body.get("payment_terms", "50% upfront, 50% on delivery")),
                        float(body.get("amount") or 0),
                        body.get("status", "Draft"),
                        str(body.get("valid_until") or (date.today() + timedelta(days=14)).isoformat()),
                    ),
                )
                conn.commit()
                return _ok(row_to_dict(conn.execute("SELECT p.*, c.name AS client_name FROM proposals p LEFT JOIN clients c ON c.id=p.client_id WHERE p.id=?", (cur.lastrowid,)).fetchone()), 201)

        if parts == ["proposals", "generate"] and method == "POST":
            url, model = _ai_cfg(conn)
            return _ok(
                generate_proposal_draft(
                    title=str(body.get("title", "New Project Proposal")),
                    requirements=str(body.get("requirements", "")),
                    client_name=str(body.get("client_name", "Client")),
                    amount=float(body.get("amount") or 0),
                    ollama_url=url,
                    ollama_model=model,
                )
            )

        if len(parts) >= 2 and parts[0] == "proposals" and parts[1].isdigit():
            pid = int(parts[1])
            prop = conn.execute("SELECT * FROM proposals WHERE id=?", (pid,)).fetchone()
            if not prop:
                return _err("Proposal not found.", 404)
            if len(parts) == 2:
                if method == "GET":
                    return _ok(row_to_dict(conn.execute("SELECT p.*, c.name AS client_name, c.company AS client_company, c.email AS client_email FROM proposals p LEFT JOIN clients c ON c.id=p.client_id WHERE p.id=?", (pid,)).fetchone()))
                if method in ("PUT", "PATCH"):
                    fields = ["client_id", "meeting_id", "estimate_id", "title", "requirements", "scope", "deliverables", "timeline", "payment_terms", "amount", "status", "valid_until"]
                    sets, vals = [], []
                    for f in fields:
                        if f in body:
                            sets.append(f"{f}=?")
                            v = body[f]
                            if f == "amount":
                                v = float(v or 0)
                            elif f in ("client_id", "meeting_id", "estimate_id"):
                                v = v or None
                            vals.append(v)
                    if sets:
                        sets.append("updated_at=datetime('now')")
                        vals.append(pid)
                        conn.execute(f"UPDATE proposals SET {', '.join(sets)} WHERE id=?", vals)
                        conn.commit()
                    return _ok(row_to_dict(conn.execute("SELECT p.*, c.name AS client_name FROM proposals p LEFT JOIN clients c ON c.id=p.client_id WHERE p.id=?", (pid,)).fetchone()))
                if method == "DELETE":
                    conn.execute("DELETE FROM proposals WHERE id=?", (pid,))
                    conn.commit()
                    return _ok({"deleted": True})
            if len(parts) == 3 and parts[2] == "convert" and method == "POST":
                conn.execute("UPDATE proposals SET status='Accepted', updated_at=datetime('now') WHERE id=?", (pid,))
                if prop["client_id"]:
                    conn.execute("UPDATE clients SET stage='Won', updated_at=datetime('now') WHERE id=?", (prop["client_id"],))
                due = str(body.get("due_date") or (date.today() + timedelta(days=14)).isoformat())
                curp = conn.execute(
                    """
                    INSERT INTO projects (client_id, proposal_id, name, description, category, status, progress, budget, due_date, is_demo)
                    VALUES (?, ?, ?, ?, 'api', 'Planning', 0, ?, ?, 0)
                    """,
                    (prop["client_id"], pid, prop["title"], prop["scope"][:400], prop["amount"], due),
                )
                proj_id = curp.lastrowid
                half = round(float(prop["amount"] or 0) / 2, 2)
                conn.execute("INSERT INTO milestones (project_id, title, due_date, amount, completed) VALUES (?, 'Kickoff & Setup', ?, ?, 0)", (proj_id, (date.today() + timedelta(days=5)).isoformat(), half))
                conn.execute("INSERT INTO milestones (project_id, title, due_date, amount, completed) VALUES (?, 'Final Delivery & Handover', ?, ?, 0)", (proj_id, due, half))
                conn.execute("INSERT INTO tasks (project_id, title, description, status, priority, due_date) VALUES (?, 'Project kickoff & spec confirmation', 'Align on milestones and credentials.', 'Todo', 'High', ?)", (proj_id, (date.today() + timedelta(days=2)).isoformat()))
                conn.commit()
                return _ok({"project_id": proj_id, "proposal_id": pid}, 201)

        # ---- Projects, Milestones & Tasks ----
        if parts == ["projects"]:
            if method == "GET":
                rows = rows_to_dicts(
                    conn.execute(
                        """
                        SELECT p.*, c.name AS client_name,
                               (SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.id) AS task_count,
                               (SELECT COUNT(*) FROM tasks t WHERE t.project_id=p.id AND t.status!='Done') AS pending_tasks
                        FROM projects p
                        LEFT JOIN clients c ON c.id=p.client_id
                        ORDER BY p.updated_at DESC, p.id DESC
                        """
                    ).fetchall()
                )
                return _ok(rows)
            if method == "POST":
                name = str(body.get("name", "")).strip()
                if not name:
                    return _err("Project name is required.")
                cur = conn.execute(
                    """
                    INSERT INTO projects (client_id, proposal_id, name, description, category, status, progress, budget, due_date, is_demo)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
                    """,
                    (
                        body.get("client_id") or None,
                        body.get("proposal_id") or None,
                        name,
                        str(body.get("description", "")),
                        body.get("category", "api"),
                        body.get("status", "Planning"),
                        int(body.get("progress") or 0),
                        float(body.get("budget") or 0),
                        str(body.get("due_date", "")),
                    ),
                )
                conn.commit()
                return _ok(_load_project(conn, cur.lastrowid), 201)

        if len(parts) >= 2 and parts[0] == "projects" and parts[1].isdigit():
            prid = int(parts[1])
            if not conn.execute("SELECT 1 FROM projects WHERE id=?", (prid,)).fetchone():
                return _err("Project not found.", 404)
            if len(parts) == 2:
                if method == "GET":
                    return _ok(_load_project(conn, prid))
                if method in ("PUT", "PATCH"):
                    fields = ["client_id", "name", "description", "category", "status", "progress", "budget", "due_date"]
                    sets, vals = [], []
                    for f in fields:
                        if f in body:
                            sets.append(f"{f}=?")
                            v = body[f]
                            if f == "budget":
                                v = float(v or 0)
                            elif f == "progress":
                                v = max(0, min(100, int(v or 0)))
                            elif f == "client_id":
                                v = v or None
                            vals.append(v)
                    if sets:
                        sets.append("updated_at=datetime('now')")
                        vals.append(prid)
                        conn.execute(f"UPDATE projects SET {', '.join(sets)} WHERE id=?", vals)
                        conn.commit()
                    return _ok(_load_project(conn, prid))
                if method == "DELETE":
                    conn.execute("DELETE FROM projects WHERE id=?", (prid,))
                    conn.commit()
                    return _ok({"deleted": True})
            if len(parts) == 3 and parts[2] == "milestones" and method == "POST":
                title = str(body.get("title", "")).strip()
                if not title:
                    return _err("Milestone title required.")
                conn.execute(
                    "INSERT INTO milestones (project_id, title, due_date, amount, completed) VALUES (?, ?, ?, ?, ?)",
                    (prid, title, str(body.get("due_date", "")), float(body.get("amount") or 0), 1 if body.get("completed") else 0),
                )
                recalc_project_progress(conn, prid)
                conn.commit()
                return _ok(_load_project(conn, prid), 201)
            if len(parts) == 3 and parts[2] == "tasks" and method == "POST":
                title = str(body.get("title", "")).strip()
                if not title:
                    return _err("Task title required.")
                conn.execute(
                    "INSERT INTO tasks (project_id, milestone_id, title, description, status, priority, due_date) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (
                        prid,
                        body.get("milestone_id") or None,
                        title,
                        str(body.get("description", "")),
                        body.get("status", "Todo"),
                        body.get("priority", "Medium"),
                        str(body.get("due_date", "")),
                    ),
                )
                recalc_project_progress(conn, prid)
                conn.commit()
                return _ok(_load_project(conn, prid), 201)

        if len(parts) == 2 and parts[0] == "milestones" and parts[1].isdigit():
            mid = int(parts[1])
            row = conn.execute("SELECT * FROM milestones WHERE id=?", (mid,)).fetchone()
            if not row:
                return _err("Milestone not found.", 404)
            if method in ("PUT", "PATCH"):
                if "completed" in body:
                    conn.execute("UPDATE milestones SET completed=? WHERE id=?", (1 if body["completed"] else 0, mid))
                if "title" in body:
                    conn.execute("UPDATE milestones SET title=? WHERE id=?", (str(body["title"]).strip(), mid))
                if "amount" in body:
                    conn.execute("UPDATE milestones SET amount=? WHERE id=?", (float(body["amount"] or 0), mid))
                if "due_date" in body:
                    conn.execute("UPDATE milestones SET due_date=? WHERE id=?", (str(body["due_date"]), mid))
                recalc_project_progress(conn, row["project_id"])
                conn.commit()
                return _ok(_load_project(conn, row["project_id"]))
            if method == "DELETE":
                conn.execute("DELETE FROM milestones WHERE id=?", (mid,))
                recalc_project_progress(conn, row["project_id"])
                conn.commit()
                return _ok(_load_project(conn, row["project_id"]))

        if len(parts) == 2 and parts[0] == "tasks" and parts[1].isdigit():
            tid = int(parts[1])
            row = conn.execute("SELECT * FROM tasks WHERE id=?", (tid,)).fetchone()
            if not row:
                return _err("Task not found.", 404)
            if method in ("PUT", "PATCH"):
                sets, vals = [], []
                for f in ("title", "description", "status", "priority", "due_date", "milestone_id"):
                    if f in body:
                        sets.append(f"{f}=?")
                        vals.append(body[f] or None if f == "milestone_id" else body[f])
                if sets:
                    sets.append("updated_at=datetime('now')")
                    vals.append(tid)
                    conn.execute(f"UPDATE tasks SET {', '.join(sets)} WHERE id=?", vals)
                    recalc_project_progress(conn, row["project_id"])
                    conn.commit()
                return _ok(_load_project(conn, row["project_id"]))
            if method == "DELETE":
                conn.execute("DELETE FROM tasks WHERE id=?", (tid,))
                recalc_project_progress(conn, row["project_id"])
                conn.commit()
                return _ok(_load_project(conn, row["project_id"]))

        # ---- Invoices & Payments ----
        if parts == ["invoices"]:
            if method == "GET":
                status = q("status")
                sql = """
                    SELECT i.*, c.name AS client_name, c.company AS client_company, p.name AS project_name
                    FROM invoices i
                    LEFT JOIN clients c ON c.id = i.client_id
                    LEFT JOIN projects p ON p.id = i.project_id
                """
                params = []
                if status and status != "All":
                    sql += " WHERE i.status=?"
                    params.append(status)
                sql += " ORDER BY i.id DESC"
                rows = rows_to_dicts(conn.execute(sql, params).fetchall())
                today_iso = date.today().isoformat()
                for r in rows:
                    if r["status"] in ("Sent", "Partially Paid") and r["due_date"] < today_iso:
                        r["is_overdue"] = True
                    r["balance"] = round(max(0.0, float(r["total"]) - float(r["amount_paid"])), 2)
                return _ok(rows)
            if method == "POST":
                inv_num = str(body.get("invoice_number", "")).strip() or _next_invoice_number(conn)
                issue = str(body.get("issue_date") or date.today().isoformat())
                due = str(body.get("due_date") or (date.today() + timedelta(days=14)).isoformat())
                cur = conn.execute(
                    """
                    INSERT INTO invoices (invoice_number, client_id, project_id, milestone_id, issue_date, due_date, status, tax_percent, notes, is_demo)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
                    """,
                    (
                        inv_num,
                        body.get("client_id") or None,
                        body.get("project_id") or None,
                        body.get("milestone_id") or None,
                        issue,
                        due,
                        body.get("status", "Draft"),
                        float(body.get("tax_percent") or 0),
                        str(body.get("notes", "")),
                    ),
                )
                iid = cur.lastrowid
                for it in (body.get("items") or []):
                    qty = float(it.get("qty") or 1)
                    rate = float(it.get("rate") or 0)
                    conn.execute(
                        "INSERT INTO invoice_items (invoice_id, description, qty, rate, amount) VALUES (?, ?, ?, ?, ?)",
                        (iid, str(it.get("description", "Service")).strip(), qty, rate, round(qty * rate, 2)),
                    )
                recalc_invoice_totals(conn, iid)
                conn.commit()
                return _ok(_load_invoice(conn, iid), 201)

        if len(parts) >= 2 and parts[0] == "invoices" and parts[1].isdigit():
            iid = int(parts[1])
            if not conn.execute("SELECT 1 FROM invoices WHERE id=?", (iid,)).fetchone():
                return _err("Invoice not found.", 404)
            if len(parts) == 2:
                if method == "GET":
                    return _ok(_load_invoice(conn, iid))
                if method in ("PUT", "PATCH"):
                    sets, vals = [], []
                    for f in ("client_id", "project_id", "issue_date", "due_date", "status", "tax_percent", "notes"):
                        if f in body:
                            sets.append(f"{f}=?")
                            v = body[f]
                            if f == "tax_percent":
                                v = float(v or 0)
                            elif f in ("client_id", "project_id"):
                                v = v or None
                            vals.append(v)
                    if sets:
                        sets.append("updated_at=datetime('now')")
                        vals.append(iid)
                        conn.execute(f"UPDATE invoices SET {', '.join(sets)} WHERE id=?", vals)
                    if "items" in body and isinstance(body["items"], list):
                        conn.execute("DELETE FROM invoice_items WHERE invoice_id=?", (iid,))
                        for it in body["items"]:
                            qty = float(it.get("qty") or 1)
                            rate = float(it.get("rate") or 0)
                            conn.execute(
                                "INSERT INTO invoice_items (invoice_id, description, qty, rate, amount) VALUES (?, ?, ?, ?, ?)",
                                (iid, str(it.get("description", "Service")).strip(), qty, rate, round(qty * rate, 2)),
                            )
                    recalc_invoice_totals(conn, iid)
                    conn.commit()
                    return _ok(_load_invoice(conn, iid))
                if method == "DELETE":
                    conn.execute("DELETE FROM invoices WHERE id=?", (iid,))
                    conn.commit()
                    return _ok({"deleted": True})
            if len(parts) == 3 and parts[2] == "payments" and method == "POST":
                amt = float(body.get("amount") or 0)
                if amt <= 0:
                    return _err("Payment amount must be greater than zero.")
                conn.execute(
                    "INSERT INTO payments (invoice_id, amount, method, reference, paid_at, notes) VALUES (?, ?, ?, ?, ?, ?)",
                    (
                        iid,
                        amt,
                        body.get("method", "Bank Transfer"),
                        str(body.get("reference", "")).strip(),
                        str(body.get("paid_at") or date.today().isoformat()),
                        str(body.get("notes", "")).strip(),
                    ),
                )
                recalc_invoice_totals(conn, iid)
                conn.commit()
                return _ok(_load_invoice(conn, iid), 201)

        # ---- Technical Assistant ----
        if parts == ["technical"]:
            if method == "GET":
                return _ok(rows_to_dicts(conn.execute("SELECT * FROM tech_notes ORDER BY id DESC").fetchall()))
            if method == "POST":
                title = str(body.get("title", "")).strip() or f"{body.get('mode', 'Explain')} snippet"
                mode = body.get("mode", "Explain")
                lang = body.get("language", "python")
                code = str(body.get("input_code", "")).strip()
                if not code:
                    return _err("Please paste code, an error log, or API requirements.")
                output = str(body.get("output_text", "")).strip()
                engine = str(body.get("engine", ""))
                if not output:
                    url, model = _ai_cfg(conn)
                    output, engine = analyze_technical_input(mode, lang, code, url, model)
                cur = conn.execute(
                    "INSERT INTO tech_notes (title, mode, language, input_code, output_text, engine, is_demo) VALUES (?, ?, ?, ?, ?, ?, 0)",
                    (title, mode, lang, code, output, engine),
                )
                conn.commit()
                return _ok(row_to_dict(conn.execute("SELECT * FROM tech_notes WHERE id=?", (cur.lastrowid,)).fetchone()), 201)

        if parts == ["technical", "analyze"] and method == "POST":
            code = str(body.get("input_code", "")).strip()
            if not code:
                return _err("Paste code or an error message first.")
            url, model = _ai_cfg(conn)
            output, engine = analyze_technical_input(body.get("mode", "Explain"), body.get("language", "python"), code, url, model)
            return _ok({"output_text": output, "engine": engine})

        if len(parts) == 2 and parts[0] == "technical" and parts[1].isdigit() and method == "DELETE":
            conn.execute("DELETE FROM tech_notes WHERE id=?", (int(parts[1]),))
            conn.commit()
            return _ok({"deleted": True})

        # ---- Analytics ----
        if parts == ["analytics"] and method == "GET":
            range_key = q("range", "3M")
            client_id = int(q("client_id")) if q("client_id").isdigit() else None
            earnings = _build_earnings_series(conn, range_key, client_id)

            inv_sql = "SELECT status, COUNT(*) c, COALESCE(SUM(total),0) tot, COALESCE(SUM(amount_paid),0) paid FROM invoices"
            inv_params = []
            if client_id:
                inv_sql += " WHERE client_id=?"
                inv_params.append(client_id)
            inv_sql += " GROUP BY status"
            inv_stats = rows_to_dicts(conn.execute(inv_sql, inv_params).fetchall())

            prop_sql = "SELECT status, COUNT(*) c, COALESCE(SUM(amount),0) tot FROM proposals"
            prop_params = []
            if client_id:
                prop_sql += " WHERE client_id=?"
                prop_params.append(client_id)
            prop_sql += " GROUP BY status"
            prop_stats = rows_to_dicts(conn.execute(prop_sql, prop_params).fetchall())
            total_props = sum(p["c"] for p in prop_stats)
            accepted_props = sum(p["c"] for p in prop_stats if p["status"] == "Accepted")
            conversion_rate = round((accepted_props / total_props) * 100, 1) if total_props else 0

            proj_stats = rows_to_dicts(
                conn.execute(
                    "SELECT status, COUNT(*) c FROM projects"
                    + (" WHERE client_id=?" if client_id else "")
                    + " GROUP BY status",
                    ([client_id] if client_id else []),
                ).fetchall()
            )
            pending_invs = rows_to_dicts(
                conn.execute(
                    """
                    SELECT i.id, i.invoice_number, i.due_date, i.status, i.total, i.amount_paid, c.name AS client_name
                    FROM invoices i LEFT JOIN clients c ON c.id=i.client_id
                    WHERE i.status IN ('Sent','Partially Paid','Overdue')
                    """
                    + (" AND i.client_id=?" if client_id else "")
                    + " ORDER BY i.due_date ASC",
                    ([client_id] if client_id else []),
                ).fetchall()
            )
            total_outstanding = round(sum(max(0.0, float(i["total"]) - float(i["amount_paid"])) for i in pending_invs), 2)
            total_collected = round(float(conn.execute("SELECT COALESCE(SUM(amount),0) s FROM payments").fetchone()["s"] or 0), 2)

            return _ok({
                "range": range_key.upper(),
                "earnings": earnings,
                "kpis": {
                    "range_revenue": earnings["total"],
                    "total_collected": total_collected,
                    "outstanding": total_outstanding,
                    "conversion_rate": conversion_rate,
                    "accepted_proposals": accepted_props,
                    "total_proposals": total_props,
                },
                "invoices_by_status": inv_stats,
                "proposals_by_status": prop_stats,
                "projects_by_status": proj_stats,
                "pending_invoices": pending_invs,
                "clients": rows_to_dicts(conn.execute("SELECT id, name FROM clients ORDER BY name ASC").fetchall()),
            })

        if parts == ["analytics", "export"] and method == "GET":
            buf = io.StringIO()
            w = csv.writer(buf)
            w.writerow(["Invoice Number", "Client", "Issue Date", "Due Date", "Status", "Total", "Paid", "Balance"])
            for r in conn.execute(
                "SELECT i.invoice_number, c.name AS client_name, i.issue_date, i.due_date, i.status, i.total, i.amount_paid FROM invoices i LEFT JOIN clients c ON c.id=i.client_id ORDER BY i.id DESC"
            ).fetchall():
                bal = max(0.0, float(r["total"]) - float(r["amount_paid"]))
                w.writerow([r["invoice_number"], r["client_name"] or "", r["issue_date"], r["due_date"], r["status"], r["total"], r["amount_paid"], round(bal, 2)])
            return 200, buf.getvalue(), {"Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="freelancemate-report.csv"'}

        # ---- Settings & Backup ----
        if parts == ["settings"]:
            if method == "GET":
                url, model = _ai_cfg(conn)
                counts = {}
                for tbl in ("clients", "meetings", "proposals", "projects", "estimates", "invoices", "chat_sessions", "tech_notes"):
                    counts[tbl] = conn.execute(f"SELECT COUNT(*) c FROM {tbl}").fetchone()["c"]
                return _ok({"settings": get_settings(conn), "ai": check_ollama(url, model), "counts": counts, "has_demo_data": _has_demo_data(conn)})
            if method in ("PUT", "PATCH", "POST"):
                for k, v in body.items():
                    if isinstance(v, (str, int, float, bool)):
                        set_setting(conn, str(k), "1" if v is True else ("0" if v is False else str(v)))
                conn.commit()
                url, model = _ai_cfg(conn)
                return _ok({"settings": get_settings(conn), "ai": check_ollama(url, model)})

        if parts == ["data", "export"] and method == "GET":
            tables = ["settings", "clients", "meetings", "meeting_transcripts", "meeting_notes", "chat_sessions", "chat_messages", "estimates", "estimate_items", "proposals", "projects", "milestones", "tasks", "invoices", "invoice_items", "payments", "tech_notes"]
            dump = {t: rows_to_dicts(conn.execute(f"SELECT * FROM {t}").fetchall()) for t in tables}
            payload = json.dumps({"exported_at": datetime.now().isoformat(), "app": "FreelanceMate AI", "data": dump}, indent=2)
            return 200, payload, {"Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="freelancemate-backup.json"'}

        if parts == ["data", "seed-demo"] and method == "POST":
            clear_all_data(conn)
            seed_demo_data(conn)
            return _ok({"ok": True, "message": "Demo data restored."})

        if parts == ["data", "clear"] and method == "POST":
            clear_all_data(conn)
            return _ok({"ok": True, "message": "All workspace records cleared."})

        return _err(f"Endpoint not found: {method} /api/{'/'.join(parts)}", 404)
    except Exception as exc:
        return _err(f"Server error: {exc}", 500)
    finally:
        conn.close()


def _load_meeting(conn, mid: int) -> Dict[str, Any]:
    row = row_to_dict(
        conn.execute(
            "SELECT m.*, c.name AS client_name, c.company AS client_company FROM meetings m LEFT JOIN clients c ON c.id=m.client_id WHERE m.id=?",
            (mid,),
        ).fetchone()
    )
    if not row:
        return {}
    row["transcript"] = rows_to_dicts(conn.execute("SELECT * FROM meeting_transcripts WHERE meeting_id=? ORDER BY id ASC", (mid,)).fetchall())
    row["notes"] = rows_to_dicts(conn.execute("SELECT * FROM meeting_notes WHERE meeting_id=? ORDER BY id ASC", (mid,)).fetchall())
    return row


def _load_project(conn, pid: int) -> Dict[str, Any]:
    row = row_to_dict(
        conn.execute(
            "SELECT p.*, c.name AS client_name, c.company AS client_company FROM projects p LEFT JOIN clients c ON c.id=p.client_id WHERE p.id=?",
            (pid,),
        ).fetchone()
    )
    if not row:
        return {}
    row["milestones"] = rows_to_dicts(conn.execute("SELECT * FROM milestones WHERE project_id=? ORDER BY due_date ASC, id ASC", (pid,)).fetchall())
    row["tasks"] = rows_to_dicts(conn.execute("SELECT * FROM tasks WHERE project_id=? ORDER BY id DESC", (pid,)).fetchall())
    row["invoices"] = rows_to_dicts(conn.execute("SELECT id, invoice_number, status, total, amount_paid, due_date FROM invoices WHERE project_id=? ORDER BY id DESC", (pid,)).fetchall())
    return row


def _load_invoice(conn, iid: int) -> Dict[str, Any]:
    row = row_to_dict(
        conn.execute(
            "SELECT i.*, c.name AS client_name, c.company AS client_company, c.email AS client_email, p.name AS project_name FROM invoices i LEFT JOIN clients c ON c.id=i.client_id LEFT JOIN projects p ON p.id=i.project_id WHERE i.id=?",
            (iid,),
        ).fetchone()
    )
    if not row:
        return {}
    row["items"] = rows_to_dicts(conn.execute("SELECT * FROM invoice_items WHERE invoice_id=? ORDER BY id ASC", (iid,)).fetchall())
    row["payments"] = rows_to_dicts(conn.execute("SELECT * FROM payments WHERE invoice_id=? ORDER BY paid_at DESC, id DESC", (iid,)).fetchall())
    row["balance"] = round(max(0.0, float(row["total"]) - float(row["amount_paid"])), 2)
    return row


def _save_estimate(conn, eid: Optional[int], body: Dict[str, Any]) -> Response:
    title = str(body.get("title", "")).strip() or "Untitled Estimate"
    rate = float(body.get("hourly_rate") or 1500)
    buffer_pct = max(0.0, min(100.0, float(body.get("buffer_percent") or 0)))
    items = body.get("items") or []
    subtotal = round(sum(float(i.get("hours") or 0) * float(i.get("rate") or rate) for i in items), 2)
    buffer_amt = round(subtotal * buffer_pct / 100.0, 2)
    total_est = round(subtotal + buffer_amt, 2)
    total_min = round(subtotal * 0.95, 2)
    total_max = round(subtotal + buffer_amt * 1.4, 2)
    risks_json = json.dumps(body.get("risks") if isinstance(body.get("risks"), list) else [])

    if eid is None:
        cur = conn.execute(
            """
            INSERT INTO estimates (
                client_id, meeting_id, title, requirements, hourly_rate, buffer_percent,
                subtotal, buffer_amount, total_min, total_max, total_estimated, risks_json, notes, is_demo
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
            """,
            (
                body.get("client_id") or None,
                body.get("meeting_id") or None,
                title,
                str(body.get("requirements", "")),
                rate,
                buffer_pct,
                subtotal,
                buffer_amt,
                total_min,
                total_max,
                total_est,
                risks_json,
                str(body.get("notes", "")),
            ),
        )
        eid = cur.lastrowid
    else:
        if not conn.execute("SELECT 1 FROM estimates WHERE id=?", (eid,)).fetchone():
            return _err("Estimate not found.", 404)
        conn.execute(
            """
            UPDATE estimates SET
                client_id=?, meeting_id=?, title=?, requirements=?, hourly_rate=?, buffer_percent=?,
                subtotal=?, buffer_amount=?, total_min=?, total_max=?, total_estimated=?, risks_json=?, notes=?, updated_at=datetime('now')
            WHERE id=?
            """,
            (
                body.get("client_id") or None,
                body.get("meeting_id") or None,
                title,
                str(body.get("requirements", "")),
                rate,
                buffer_pct,
                subtotal,
                buffer_amt,
                total_min,
                total_max,
                total_est,
                risks_json,
                str(body.get("notes", "")),
                eid,
            ),
        )
        conn.execute("DELETE FROM estimate_items WHERE estimate_id=?", (eid,))

    for i in items:
        conn.execute(
            "INSERT INTO estimate_items (estimate_id, task_name, category, hours, rate) VALUES (?, ?, ?, ?, ?)",
            (eid, str(i.get("task_name", "Task")).strip(), str(i.get("category", "Development")), float(i.get("hours") or 0), float(i.get("rate") or rate)),
        )
    conn.commit()
    row = row_to_dict(conn.execute("SELECT e.*, c.name AS client_name FROM estimates e LEFT JOIN clients c ON c.id=e.client_id WHERE e.id=?", (eid,)).fetchone())
    row["risks"] = json.loads(row.get("risks_json") or "[]")
    row["items"] = rows_to_dicts(conn.execute("SELECT * FROM estimate_items WHERE estimate_id=?", (eid,)).fetchall())
    return _ok(row, 200)

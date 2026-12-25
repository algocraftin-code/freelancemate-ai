"""Clearly-labeled sample demo data seeding for FreelanceMate AI."""
from __future__ import annotations

import json
import sqlite3
from datetime import date, timedelta

from .db import recalc_invoice_totals, recalc_project_progress, set_setting


DEFAULT_SETTINGS = {
    "profile_name": "Rohit Sharma",
    "profile_role": "Freelancer",
    "profile_email": "rohit@freelancemate.local",
    "profile_skills": "Python, FastAPI, React, SQLite, PostgreSQL, Razorpay, REST APIs",
    "profile_bio": "Full-stack freelance developer helping startups ship clean web apps and payment integrations fast.",
    "currency_symbol": "₹",
    "currency_code": "INR",
    "default_hourly_rate": "1500",
    "ollama_url": "http://localhost:11434",
    "ollama_model": "llama3.2",
    "audio_consent_default": "1",
    "speech_lang": "en-IN",
    "theme_variant": "navy-glow",
}


def ensure_default_settings(conn: sqlite3.Connection) -> None:
    for k, v in DEFAULT_SETTINGS.items():
        existing = conn.execute("SELECT 1 FROM settings WHERE key=?", (k,)).fetchone()
        if not existing:
            set_setting(conn, k, v)
    conn.commit()


def is_database_empty(conn: sqlite3.Connection) -> bool:
    for tbl in ("clients", "projects", "meetings", "invoices", "proposals"):
        cnt = conn.execute(f"SELECT COUNT(*) AS c FROM {tbl}").fetchone()["c"]
        if cnt > 0:
            return False
    return True


def clear_all_data(conn: sqlite3.Connection) -> None:
    tables = [
        "payments",
        "invoice_items",
        "invoices",
        "tasks",
        "milestones",
        "projects",
        "proposals",
        "estimate_items",
        "estimates",
        "chat_messages",
        "chat_sessions",
        "meeting_notes",
        "meeting_transcripts",
        "meetings",
        "clients",
        "tech_notes",
    ]
    for tbl in tables:
        conn.execute(f"DELETE FROM {tbl}")
        conn.execute("DELETE FROM sqlite_sequence WHERE name=?", (tbl,))
    conn.commit()


def seed_demo_data(conn: sqlite3.Connection) -> None:
    ensure_default_settings(conn)
    today = date.today()

    def d(offset_days: int) -> str:
        return (today + timedelta(days=offset_days)).isoformat()

    # Clients (6 across pipeline stages)
    clients_data = [
        ("Arjun Mehta", "ShopPulse India", "arjun@shoppulse.in", "+91 98200 11223", "Won", 65000, "Referral", d(2), "Needs FastAPI backend + Razorpay checkout."),
        ("Priya Nair", "FinEdge CRM", "priya@finedge.io", "+91 98111 44556", "Won", 85000, "LinkedIn", d(4), "Wants internal CRM dashboard with analytics."),
        ("Vikram Kapoor", "PaySwift Tech", "vikram@payswift.co", "+91 98765 00991", "Won", 50000, "Upwork", d(6), "Payment webhook reliability & settlement reports."),
        ("Neha Verma", "CraftKart Studio", "neha@craftkart.in", "+91 99100 33445", "Proposal", 42000, "Direct", d(1), "Asked for 7-day Razorpay & order API delivery."),
        ("Daniel Carter", "NorthStar Labs", "daniel@northstar.dev", "+1 415 555 0142", "Meeting", 110000, "Inbound", d(3), "Discovery call scheduled for AI dashboard MVP."),
        ("Sana Khan", "EduFlow Academy", "sana@eduflow.in", "+91 97654 22110", "Contacted", 35000, "Referral", d(5), "Interested in student portal phase 1."),
    ]
    client_ids = {}
    for row in clients_data:
        cur = conn.execute(
            """
            INSERT INTO clients (name, company, email, phone, stage, value, source, next_followup, notes, is_demo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            """,
            row,
        )
        client_ids[row[0]] = cur.lastrowid

    # Meetings (including the exact Razorpay 7-day meeting from reference Image 2)
    cur = conn.execute(
        """
        INSERT INTO meetings (
            client_id, title, mode, platform, status, scheduled_at, started_at,
            duration_seconds, consent_confirmed, hindi_explanation, suggested_reply, approved_reply, summary, is_demo
        ) VALUES (?, ?, 'Hybrid', 'Manual', 'Ready', ?, '', 754, 1, ?, ?, '', ?, 1)
        """,
        (
            client_ids["Neha Verma"],
            "CraftKart API & Razorpay Scoping",
            f"{d(0)} 16:00",
            "क्लाइंट 7 दिनों में प्रोजेक्ट देने के लिए कह रहे हैं और Razorpay इंटीग्रेशन भी चाहिए। इसका मतलब है कि उन्हें जल्दी डिलीवरी और पेमेंट गेटवे इंटीग्रेशन दोनों चाहिए।",
            "Thanks for the details! I'll review the requirements for Razorpay integration and confirm the delivery timeline. Could you please share any specific preferences or documentation?",
            "FastAPI backend with Razorpay integration. Tentative 7-day timeline. Next step: share detailed proposal and confirm payment terms.",
        ),
    )
    active_meeting_id = cur.lastrowid

    conn.executemany(
        """
        INSERT INTO meeting_transcripts (meeting_id, speaker, text, hindi_translation, timestamp_label, approved)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        [
            (
                active_meeting_id,
                "Client",
                "Can you deliver the project in 7 days?",
                "क्या आप यह प्रोजेक्ट 7 दिनों में डिलीवर कर सकते हैं?",
                "10:24 AM",
                1,
            ),
            (
                active_meeting_id,
                "You",
                "Let me check the requirements and get back to you.",
                "मैं रिक्वायरमेंट्स देख कर आपको बताता हूँ।",
                "10:25 AM",
                1,
            ),
            (
                active_meeting_id,
                "Client",
                "Also, can you integrate Razorpay?",
                "साथ ही, क्या आप Razorpay इंटीग्रेट कर सकते हैं?",
                "10:26 AM",
                1,
            ),
        ],
    )

    conn.executemany(
        "INSERT INTO meeting_notes (meeting_id, kind, content, done) VALUES (?, ?, ?, ?)",
        [
            (active_meeting_id, "requirement", "Client Requirement: FastAPI backend with Razorpay", 1),
            (active_meeting_id, "timeline", "Timeline: 7 days (tentative)", 1),
            (active_meeting_id, "next_step", "Next Step: Share detailed proposal", 0),
            (active_meeting_id, "action", "Action: Ask about payment terms", 0),
        ],
    )

    # Past meeting
    cur2 = conn.execute(
        """
        INSERT INTO meetings (
            client_id, title, mode, platform, status, scheduled_at, started_at, ended_at,
            duration_seconds, consent_confirmed, hindi_explanation, suggested_reply, approved_reply, summary, is_demo
        ) VALUES (?, ?, 'Discovery Call', 'Manual', 'Ended', ?, ?, ?, 1840, 1, ?, ?, ?, ?, 1)
        """,
        (
            client_ids["Daniel Carter"],
            "NorthStar AI Dashboard Discovery",
            f"{d(-3)} 18:30",
            f"{d(-3)} 18:30",
            f"{d(-3)} 19:01",
            "क्लाइंट एक इंटरनल एनालिटिक्स डैशबोर्ड चाहते हैं जिसमें रियल-टाइम मेट्रिक्स और PDF रिपोर्ट एक्सपोर्ट हो।",
            "Sounds great — I'll send a milestone-based estimate covering the dashboard API, charts, and PDF exports.",
            "Sounds great — I'll send a milestone-based estimate covering the dashboard API, charts, and PDF exports.",
            "Aligned on Phase 1 analytics dashboard MVP. Follow up with estimate and timeline options.",
        ),
    )
    past_meeting_id = cur2.lastrowid
    conn.execute(
        "INSERT INTO meeting_notes (meeting_id, kind, content, done) VALUES (?, 'next_step', 'Send Phase 1 estimate to Daniel', 0)",
        (past_meeting_id,),
    )

    # Estimates
    est_items = [
        ("Discovery, scoping & API schema", "Planning", 4, 1500),
        ("FastAPI backend & endpoints", "Backend", 14, 1500),
        ("Razorpay checkout & webhook verification", "Integration", 8, 1500),
        ("Admin order dashboard UI", "Frontend", 10, 1500),
        ("Testing, bug fixes & deployment", "Testing", 4, 1500),
    ]
    sub = sum(h * r for _, _, h, r in est_items)
    buf = round(sub * 0.15, 2)
    cur_e = conn.execute(
        """
        INSERT INTO estimates (
            client_id, meeting_id, title, requirements, hourly_rate, buffer_percent,
            subtotal, buffer_amount, total_min, total_max, total_estimated, risks_json, notes, is_demo
        ) VALUES (?, ?, ?, ?, 1500, 15, ?, ?, ?, ?, ?, ?, ?, 1)
        """,
        (
            client_ids["Neha Verma"],
            active_meeting_id,
            "CraftKart FastAPI + Razorpay MVP",
            "FastAPI backend with order management, Razorpay checkout + webhooks, basic admin dashboard, 7-day target.",
            sub,
            buf,
            round(sub * 0.95, 2),
            round(sub + buf * 1.4, 2),
            round(sub + buf, 2),
            json.dumps([
                "7-day delivery requires immediate Razorpay test keys and API sign-off.",
                "Limit Phase 1 to 2 revision rounds to stay on schedule.",
            ]),
            "Prepared directly from CraftKart scoping meeting notes.",
        ),
    )
    est_id = cur_e.lastrowid
    conn.executemany(
        "INSERT INTO estimate_items (estimate_id, task_name, category, hours, rate) VALUES (?, ?, ?, ?, ?)",
        [(est_id, *it) for it in est_items],
    )

    # Proposals
    p_data = [
        (
            client_ids["Neha Verma"], active_meeting_id, est_id,
            "FastAPI Backend & Razorpay Integration",
            "FastAPI backend, order endpoints, Razorpay checkout + webhook verification within 7 days.",
            "- FastAPI REST API with SQLite/PostgreSQL schema\n- Razorpay checkout order creation & signature verification\n- Webhook handler for payment.captured & payment.failed\n- Swagger API docs & deployment checklist",
            "1. Production-ready FastAPI source code\n2. Verified Razorpay test & live webhook flow\n3. Postman/OpenAPI docs + handover call",
            "Days 1-2: Schema & API setup\nDays 3-5: Razorpay + webhooks\nDays 6-7: QA & deployment",
            "50% upfront, 50% on approved delivery",
            69000, "Sent", d(10),
        ),
        (
            client_ids["Arjun Mehta"], None, None,
            "E-Commerce API Optimization",
            "Build scalable order, catalog, and checkout APIs for ShopPulse India.",
            "- Product catalog & cart APIs\n- Auth & rate limiting\n- Order lifecycle webhooks",
            "1. REST API service\n2. API docs & tests\n3. Cloud deployment",
            "Week 1: Core API\nWeek 2: Testing & launch",
            "50% upfront, 50% on delivery",
            65000, "Accepted", d(-15),
        ),
        (
            client_ids["Priya Nair"], None, None,
            "Internal CRM Analytics Dashboard",
            "Pipeline tracker, client notes, and revenue reporting UI.",
            "- Lead pipeline Kanban\n- Client detail views\n- Revenue charts & CSV export",
            "1. Responsive web dashboard\n2. Backend API\n3. Handover guide",
            "3 weeks across 3 milestones",
            "40% kickoff, 30% beta, 30% launch",
            85000, "Accepted", d(-20),
        ),
        (
            client_ids["Sana Khan"], None, None,
            "EduFlow Student Portal MVP",
            "Lightweight portal for course progress and fee invoices.",
            "- Student login\n- Course progress tracker\n- Invoice downloads",
            "1. Web portal MVP\n2. Admin panel",
            "2 weeks",
            "50% upfront, 50% on delivery",
            35000, "Draft", d(14),
        ),
    ]
    prop_ids = []
    for p in p_data:
        curp = conn.execute(
            """
            INSERT INTO proposals (
                client_id, meeting_id, estimate_id, title, requirements, scope, deliverables,
                timeline, payment_terms, amount, status, valid_until, is_demo
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            """,
            p,
        )
        prop_ids.append(curp.lastrowid)

    # Projects (3 matching Image 1: E-Commerce API 70%, CRM Dashboard 0%, Payment Integration 90%)
    projects_data = [
        (client_ids["Arjun Mehta"], prop_ids[1], "E-Commerce API", "Catalog, checkout & inventory REST APIs.", "api", "In Progress", 70, 65000, d(5)),
        (client_ids["Priya Nair"], prop_ids[2], "CRM Dashboard", "Pipeline analytics, lead notes & revenue reports.", "crm", "Planning", 0, 85000, d(12)),
        (client_ids["Vikram Kapoor"], None, "Payment Integration", "Webhook retries, reconciliation & payout sync.", "payment", "Review", 90, 50000, d(2)),
    ]
    proj_ids = []
    for pr in projects_data:
        curpr = conn.execute(
            """
            INSERT INTO projects (client_id, proposal_id, name, description, category, status, progress, budget, due_date, is_demo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            """,
            pr,
        )
        proj_ids.append(curpr.lastrowid)

    # Milestones
    m_rows = [
        (proj_ids[0], "API Architecture & Auth", d(-10), 25000, 1),
        (proj_ids[0], "Catalog & Checkout Endpoints", d(-2), 25000, 1),
        (proj_ids[0], "Load Testing & Deployment", d(5), 15000, 0),
        (proj_ids[1], "UI Wireframes & Design Tokens", d(4), 30000, 0),
        (proj_ids[1], "Pipeline & Client CRUD", d(8), 30000, 0),
        (proj_ids[1], "Analytics & CSV Export", d(12), 25000, 0),
        (proj_ids[2], "Webhook Signature Verification", d(-6), 25000, 1),
        (proj_ids[2], "Settlement Sync & Final QA", d(2), 25000, 0),
    ]
    ms_ids = []
    for mr in m_rows:
        cm = conn.execute(
            "INSERT INTO milestones (project_id, title, due_date, amount, completed) VALUES (?, ?, ?, ?, ?)",
            mr,
        )
        ms_ids.append(cm.lastrowid)

    # Tasks (7 pending tasks to match dashboard KPI vibe!)
    tasks_data = [
        (proj_ids[0], ms_ids[0], "Design product schema", "Normalized SQLite/Postgres schema.", "Done", "High", d(-12)),
        (proj_ids[0], ms_ids[1], "Implement cart endpoints", "Add/remove/update items.", "Done", "High", d(-5)),
        (proj_ids[0], ms_ids[1], "Add JWT refresh flow", "Secure access tokens.", "Done", "Medium", d(-3)),
        (proj_ids[0], ms_ids[2], "Configure rate limiter", "Protect checkout routes.", "In Progress", "Urgent", d(1)),
        (proj_ids[0], ms_ids[2], "Write OpenAPI documentation", "Swagger examples.", "Todo", "Medium", d(4)),
        (proj_ids[1], ms_ids[3], "Finalize Kanban columns", "Stage rules and filters.", "Todo", "High", d(3)),
        (proj_ids[1], ms_ids[3], "Set up design tokens", "Navy + violet dark system.", "Todo", "Medium", d(5)),
        (proj_ids[1], ms_ids[4], "Build client detail drawer", "Linked meetings & invoices.", "Todo", "High", d(7)),
        (proj_ids[2], ms_ids[6], "Add HMAC signature check", "Reject tampered webhooks.", "Done", "Urgent", d(-7)),
        (proj_ids[2], ms_ids[7], "Verify idempotency keys", "Prevent duplicate charges.", "Review", "Urgent", d(1)),
        (proj_ids[2], ms_ids[7], "Send staging sign-off email", "Share test credentials.", "Todo", "Low", d(2)),
    ]
    conn.executemany(
        """
        INSERT INTO tasks (project_id, milestone_id, title, description, status, priority, due_date)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        tasks_data,
    )
    # Recalc project progress based on actual tasks — except keep realistic values close to reference
    for pid in proj_ids:
        recalc_project_progress(conn, pid)

    # Invoices & Payments spread across last 90 days so 7D / 30D / 3M / 1Y charts look super clean
    inv_specs = [
        ("INV-2026-001", client_ids["Arjun Mehta"], proj_ids[0], d(-82), d(-68), 32000, 0, "Paid", d(-70), "Bank Transfer", "UTR-881204"),
        ("INV-2026-002", client_ids["Vikram Kapoor"], proj_ids[2], d(-56), d(-42), 54000, 0, "Paid", d(-45), "UPI", "UPI-774129"),
        ("INV-2026-003", client_ids["Priya Nair"], proj_ids[1], d(-28), d(-14), 48000, 0, "Paid", d(-18), "Bank Transfer", "UTR-904312"),
        ("INV-2026-004", client_ids["Arjun Mehta"], proj_ids[0], d(-12), d(-2), 45000, 0, "Paid", d(-6), "Bank Transfer", "UTR-991008"),
        ("INV-2026-005", client_ids["Vikram Kapoor"], proj_ids[2], d(-5), d(7), 32000, 0, "Paid", d(-2), "UPI", "UPI-992211"),
        ("INV-2026-006", client_ids["Priya Nair"], proj_ids[1], d(-10), d(10), 40000, 0, "Partially Paid", d(-1), "Bank Transfer", "UTR-994500"),
        ("INV-2026-007", client_ids["Neha Verma"], None, d(-3), d(11), 25000, 0, "Sent", None, "", ""),
    ]
    for num, cid, pid, issue, due, amt, tax, status, paid_date, method, ref in inv_specs:
        ci = conn.execute(
            """
            INSERT INTO invoices (invoice_number, client_id, project_id, issue_date, due_date, status, tax_percent, notes, is_demo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
            """,
            (num, cid, pid, issue, due, status, tax, "Thank you for your business! Demo record."),
        )
        iid = ci.lastrowid
        conn.execute(
            "INSERT INTO invoice_items (invoice_id, description, qty, rate, amount) VALUES (?, ?, 1, ?, ?)",
            (iid, f"Freelance development milestone ({num})", amt, amt),
        )
        if status == "Paid" and paid_date:
            conn.execute(
                "INSERT INTO payments (invoice_id, amount, method, reference, paid_at, notes) VALUES (?, ?, ?, ?, ?, ?)",
                (iid, amt, method, ref, paid_date, "Paid in full"),
            )
        elif status == "Partially Paid" and paid_date:
            conn.execute(
                "INSERT INTO payments (invoice_id, amount, method, reference, paid_at, notes) VALUES (?, ?, ?, ?, ?, ?)",
                (iid, 18000, method, ref, paid_date, "Advance installment"),
            )
        recalc_invoice_totals(conn, iid)

    # AI Chat Sessions
    cs1 = conn.execute(
        "INSERT INTO chat_sessions (title, mode, client_id, is_demo) VALUES (?, 'Proposal', ?, 1)",
        ("CraftKart Razorpay Proposal Draft", client_ids["Neha Verma"]),
    ).lastrowid
    conn.executemany(
        "INSERT INTO chat_messages (session_id, role, content, engine) VALUES (?, ?, ?, ?)",
        [
            (cs1, "user", "Draft a short proposal reply for Neha asking about 7-day FastAPI + Razorpay integration.", ""),
            (
                cs1,
                "assistant",
                "### Client Reply Draft\n\nHi Neha! Thanks for our call. I can deliver the **FastAPI backend + Razorpay checkout & webhook verification** as a focused Phase 1 MVP in **7 days**, provided test keys and final endpoint specs are confirmed by tomorrow.\n\nI'll share the milestone-based proposal shortly with a 50/50 payment schedule. Let me know if you have any preferred deployment target!",
                "Local Smart Assistant",
            ),
        ],
    )

    cs2 = conn.execute(
        "INSERT INTO chat_sessions (title, mode, client_id, is_demo) VALUES (?, 'Technical', ?, 1)",
        ("Razorpay Webhook Signature Check", client_ids["Vikram Kapoor"]),
    ).lastrowid
    conn.executemany(
        "INSERT INTO chat_messages (session_id, role, content, engine) VALUES (?, ?, ?, ?)",
        [
            (cs2, "user", "How do I verify a Razorpay webhook HMAC signature safely in Python?", ""),
            (
                cs2,
                "assistant",
                "Use `hmac.compare_digest` against the **raw request body bytes** (never re-serialized JSON):\n\n```python\nimport hashlib, hmac\n\ndef verify_razorpay_signature(raw_body: bytes, signature: str, secret: str) -> bool:\n    expected = hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()\n    return hmac.compare_digest(expected, signature)\n```\n\nAlways store processed `event_id` values so retries remain idempotent.",
                "Local Smart Assistant",
            ),
        ],
    )

    # Tech Notes
    conn.execute(
        """
        INSERT INTO tech_notes (title, mode, language, input_code, output_text, engine, is_demo)
        VALUES (?, 'Explain', 'python', ?, ?, 'Local Smart Assistant', 1)
        """,
        (
            "Webhook HMAC Verification",
            "import hashlib, hmac\n\ndef verify(raw_body, sig, secret):\n    digest = hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()\n    return hmac.compare_digest(digest, sig)",
            "### Code Explanation\n\nComputes an HMAC-SHA256 digest of the raw request bytes using the shared webhook secret and compares it in constant time via `hmac.compare_digest` to prevent timing attacks.",
        ),
    )

    conn.commit()

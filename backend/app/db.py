"""SQLite database layer for FreelanceMate AI."""
from __future__ import annotations

import os
import sqlite3
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = Path(os.environ.get("FREELANCEMATE_DB", str(DATA_DIR / "freelancemate.db")))

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    company TEXT DEFAULT '',
    email TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    stage TEXT NOT NULL DEFAULT 'New' CHECK (stage IN ('New','Contacted','Meeting','Proposal','Won','Lost')),
    value REAL NOT NULL DEFAULT 0,
    source TEXT DEFAULT 'Direct',
    next_followup TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meetings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'Hybrid',
    platform TEXT NOT NULL DEFAULT 'Manual',
    status TEXT NOT NULL DEFAULT 'Ready' CHECK (status IN ('Ready','Live','Ended')),
    scheduled_at TEXT DEFAULT '',
    started_at TEXT DEFAULT '',
    ended_at TEXT DEFAULT '',
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    consent_confirmed INTEGER NOT NULL DEFAULT 0,
    hindi_explanation TEXT DEFAULT '',
    suggested_reply TEXT DEFAULT '',
    approved_reply TEXT DEFAULT '',
    summary TEXT DEFAULT '',
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meeting_transcripts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
    speaker TEXT NOT NULL CHECK (speaker IN ('Client','You','AI')),
    text TEXT NOT NULL,
    hindi_translation TEXT DEFAULT '',
    timestamp_label TEXT DEFAULT '',
    approved INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meeting_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'requirement' CHECK (kind IN ('requirement','timeline','next_step','action','note')),
    content TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chat_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'General' CHECK (mode IN ('General','Proposal','Technical','Meeting Notes')),
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user','assistant')),
    content TEXT NOT NULL,
    engine TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS estimates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    meeting_id INTEGER REFERENCES meetings(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    requirements TEXT DEFAULT '',
    hourly_rate REAL NOT NULL DEFAULT 1500,
    buffer_percent REAL NOT NULL DEFAULT 20,
    subtotal REAL NOT NULL DEFAULT 0,
    buffer_amount REAL NOT NULL DEFAULT 0,
    total_min REAL NOT NULL DEFAULT 0,
    total_max REAL NOT NULL DEFAULT 0,
    total_estimated REAL NOT NULL DEFAULT 0,
    risks_json TEXT NOT NULL DEFAULT '[]',
    notes TEXT DEFAULT '',
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS estimate_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    estimate_id INTEGER NOT NULL REFERENCES estimates(id) ON DELETE CASCADE,
    task_name TEXT NOT NULL,
    category TEXT DEFAULT 'Development',
    hours REAL NOT NULL DEFAULT 0,
    rate REAL NOT NULL DEFAULT 1500
);

CREATE TABLE IF NOT EXISTS proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    meeting_id INTEGER REFERENCES meetings(id) ON DELETE SET NULL,
    estimate_id INTEGER REFERENCES estimates(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    requirements TEXT DEFAULT '',
    scope TEXT DEFAULT '',
    deliverables TEXT DEFAULT '',
    timeline TEXT DEFAULT '',
    payment_terms TEXT DEFAULT '50% upfront, 50% on delivery',
    amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Sent','Accepted','Declined')),
    valid_until TEXT DEFAULT '',
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    proposal_id INTEGER REFERENCES proposals(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    category TEXT DEFAULT 'api',
    status TEXT NOT NULL DEFAULT 'Planning' CHECK (status IN ('Planning','In Progress','Review','Completed','On Hold')),
    progress INTEGER NOT NULL DEFAULT 0,
    budget REAL NOT NULL DEFAULT 0,
    due_date TEXT DEFAULT '',
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS milestones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    due_date TEXT DEFAULT '',
    amount REAL NOT NULL DEFAULT 0,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    milestone_id INTEGER REFERENCES milestones(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Todo' CHECK (status IN ('Todo','In Progress','Review','Done')),
    priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low','Medium','High','Urgent')),
    due_date TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT NOT NULL UNIQUE,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    milestone_id INTEGER REFERENCES milestones(id) ON DELETE SET NULL,
    issue_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Sent','Partially Paid','Paid','Overdue')),
    subtotal REAL NOT NULL DEFAULT 0,
    tax_percent REAL NOT NULL DEFAULT 0,
    tax_amount REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL DEFAULT 0,
    amount_paid REAL NOT NULL DEFAULT 0,
    notes TEXT DEFAULT '',
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS invoice_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    qty REAL NOT NULL DEFAULT 1,
    rate REAL NOT NULL DEFAULT 0,
    amount REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    amount REAL NOT NULL,
    method TEXT NOT NULL DEFAULT 'Bank Transfer',
    reference TEXT DEFAULT '',
    paid_at TEXT NOT NULL,
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tech_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'Explain' CHECK (mode IN ('Explain','Debug','Documentation','Refactor')),
    language TEXT NOT NULL DEFAULT 'python',
    input_code TEXT NOT NULL,
    output_text TEXT NOT NULL,
    engine TEXT DEFAULT '',
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""


def get_conn() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    conn = get_conn()
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
    finally:
        conn.close()


def rows_to_dicts(rows: Iterable[sqlite3.Row]) -> List[Dict[str, Any]]:
    return [dict(r) for r in rows]


def row_to_dict(row: Optional[sqlite3.Row]) -> Optional[Dict[str, Any]]:
    return dict(row) if row is not None else None


def get_settings(conn: sqlite3.Connection) -> Dict[str, str]:
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    return {r["key"]: r["value"] for r in rows}


def set_setting(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute(
        """
        INSERT INTO settings (key, value, updated_at)
        VALUES (?, ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=datetime('now')
        """,
        (key, str(value)),
    )


def recalc_project_progress(conn: sqlite3.Connection, project_id: int) -> int:
    row = conn.execute(
        "SELECT COUNT(*) AS total, SUM(CASE WHEN status='Done' THEN 1 ELSE 0 END) AS done FROM tasks WHERE project_id=?",
        (project_id,),
    ).fetchone()
    total = int(row["total"] or 0)
    done = int(row["done"] or 0)
    if total == 0:
        ms = conn.execute(
            "SELECT COUNT(*) AS total, SUM(CASE WHEN completed=1 THEN 1 ELSE 0 END) AS done FROM milestones WHERE project_id=?",
            (project_id,),
        ).fetchone()
        total = int(ms["total"] or 0)
        done = int(ms["done"] or 0)
    pct = round((done / total) * 100) if total > 0 else 0
    conn.execute(
        "UPDATE projects SET progress=?, updated_at=datetime('now') WHERE id=?",
        (pct, project_id),
    )
    return pct


def recalc_invoice_totals(conn: sqlite3.Connection, invoice_id: int) -> None:
    inv = conn.execute("SELECT tax_percent, status, due_date FROM invoices WHERE id=?", (invoice_id,)).fetchone()
    if not inv:
        return
    sub_row = conn.execute("SELECT COALESCE(SUM(amount), 0) AS sub FROM invoice_items WHERE invoice_id=?", (invoice_id,)).fetchone()
    subtotal = float(sub_row["sub"] or 0)
    tax_percent = float(inv["tax_percent"] or 0)
    tax_amount = round(subtotal * tax_percent / 100.0, 2)
    total = round(subtotal + tax_amount, 2)
    pay_row = conn.execute("SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE invoice_id=?", (invoice_id,)).fetchone()
    paid = round(float(pay_row["paid"] or 0), 2)
    status = inv["status"]
    if total > 0 and paid >= total:
        status = "Paid"
    elif paid > 0:
        status = "Partially Paid"
    elif status in ("Paid", "Partially Paid"):
        status = "Sent"
    conn.execute(
        """
        UPDATE invoices
        SET subtotal=?, tax_amount=?, total=?, amount_paid=?, status=?, updated_at=datetime('now')
        WHERE id=?
        """,
        (subtotal, tax_amount, total, paid, status, invoice_id),
    )

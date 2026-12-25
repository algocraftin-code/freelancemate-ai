"""Automated backend API & end-to-end workflow tests for FreelanceMate AI."""
from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

# Use an isolated temporary SQLite DB before importing backend modules
_TMP = tempfile.TemporaryDirectory()
os.environ["FREELANCEMATE_DB"] = str(Path(_TMP.name) / "test_freelancemate.db")

from backend.app import db as db_mod
from backend.app.api import handle_api
from backend.app.seed import clear_all_data, seed_demo_data


class TestFreelanceMateWorkflows(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        db_mod.init_db()
        conn = db_mod.get_conn()
        try:
            clear_all_data(conn)
            seed_demo_data(conn)
        finally:
            conn.close()

    @classmethod
    def tearDownClass(cls) -> None:
        _TMP.cleanup()

    def test_health_and_dashboard(self) -> None:
        st, body, _ = handle_api("GET", "/api/health", "", {})
        self.assertEqual(st, 200)
        self.assertEqual(body["status"], "ok")

        st, mods, _ = handle_api("GET", "/api/modules", "", {})
        self.assertEqual(st, 200)
        self.assertEqual(len(mods["modules"]), 11)

        st, prof, _ = handle_api("GET", "/api/profile", "", {})
        self.assertEqual(st, 200)
        self.assertIn("name", prof)

        # Speech endpoint must reject unapproved calls
        st, err, _ = handle_api("POST", "/api/speech/speak", "", {"text": "Hello", "approved": False})
        self.assertEqual(st, 400)
        st, ok_sp, _ = handle_api("POST", "/api/speech/speak", "", {"text": "Hello", "approved": True, "dry_run": True})
        self.assertEqual(st, 200)

        st, dash, _ = handle_api("GET", "/api/dashboard", "range=3M", {})
        self.assertEqual(st, 200)
        self.assertGreater(dash["kpis"]["total_clients"], 0)
        self.assertGreater(len(dash["earnings"]["points"]), 0)
        self.assertTrue(dash["has_demo_data"])

    def test_full_connected_workflow(self) -> None:
        # 1. Create Client
        st, client, _ = handle_api("POST", "/api/clients", "", {
            "name": "Test Client",
            "company": "Acme Web",
            "stage": "New",
            "value": 50000,
        })
        self.assertEqual(st, 201)
        cid = client["id"]

        # 2. Start Meeting + add Client line -> auto Hindi explanation + English reply + note
        st, meeting, _ = handle_api("POST", "/api/meetings", "", {
            "title": "Acme Scoping",
            "client_id": cid,
            "consent_confirmed": True,
        })
        self.assertEqual(st, 201)
        mid = meeting["id"]

        st, updated_m, _ = handle_api("POST", f"/api/meetings/{mid}/transcript", "", {
            "speaker": "Client",
            "text": "Can you deliver this FastAPI app with Razorpay in 7 days?",
        })
        self.assertEqual(st, 201)
        self.assertIn("Razorpay", updated_m["hindi_explanation"])
        self.assertTrue(len(updated_m["suggested_reply"]) > 10)
        self.assertTrue(len(updated_m["notes"]) >= 1)

        # 3. Approve reply
        st, appr, _ = handle_api("POST", f"/api/meetings/{mid}/approve", "", {
            "text": "Sure, I will confirm the scope and milestones shortly.",
        })
        self.assertEqual(st, 200)
        self.assertTrue(any(t["speaker"] == "You" and t["approved"] == 1 for t in appr["transcript"]))

        # 4. Generate & save Estimate
        st, est_gen, _ = handle_api("POST", "/api/estimates/generate", "", {
            "requirements": "FastAPI backend with Razorpay integration in 7 days",
            "hourly_rate": 1500,
        })
        self.assertEqual(st, 200)
        self.assertGreater(len(est_gen["items"]), 0)

        st, est, _ = handle_api("POST", "/api/estimates", "", {
            "client_id": cid,
            "meeting_id": mid,
            "title": "Acme MVP Estimate",
            "hourly_rate": 1500,
            "buffer_percent": 20,
            "items": est_gen["items"],
            "risks": est_gen["risks"],
        })
        self.assertEqual(st, 200)
        self.assertGreater(est["total_estimated"], est["subtotal"])

        # 5. Proposal -> Convert to Project
        st, prop, _ = handle_api("POST", "/api/proposals", "", {
            "client_id": cid,
            "meeting_id": mid,
            "estimate_id": est["id"],
            "title": "Acme MVP Proposal",
            "amount": est["total_estimated"],
        })
        self.assertEqual(st, 201)

        st, conv, _ = handle_api("POST", f"/api/proposals/{prop['id']}/convert", "", {})
        self.assertEqual(st, 201)
        proj_id = conv["project_id"]

        st, proj, _ = handle_api("GET", f"/api/projects/{proj_id}", "", {})
        self.assertEqual(st, 200)
        self.assertEqual(len(proj["milestones"]), 2)

        # 6. Create Invoice & record partial + final payment
        st, inv, _ = handle_api("POST", "/api/invoices", "", {
            "client_id": cid,
            "project_id": proj_id,
            "status": "Sent",
            "items": [{"description": "Milestone 1", "qty": 1, "rate": 20000}],
        })
        self.assertEqual(st, 201)
        iid = inv["id"]

        st, inv_part, _ = handle_api("POST", f"/api/invoices/{iid}/payments", "", {
            "amount": 8000,
            "method": "UPI",
        })
        self.assertEqual(st, 201)
        self.assertEqual(inv_part["status"], "Partially Paid")
        self.assertEqual(inv_part["balance"], 12000)

        st, inv_paid, _ = handle_api("POST", f"/api/invoices/{iid}/payments", "", {
            "amount": 12000,
            "method": "Bank Transfer",
        })
        self.assertEqual(st, 201)
        self.assertEqual(inv_paid["status"], "Paid")
        self.assertEqual(inv_paid["balance"], 0)

        # 7. Global search finds our new client
        st, sr, _ = handle_api("GET", "/api/search", "q=Acme", {})
        self.assertEqual(st, 200)
        self.assertTrue(any(r["title"] == "Test Client" for r in sr["results"]))

    def test_chat_and_technical_and_exports(self) -> None:
        st, sess, _ = handle_api("POST", "/api/chats", "", {"title": "Test Chat", "mode": "Proposal"})
        self.assertEqual(st, 201)
        st, chat_res, _ = handle_api("POST", f"/api/chats/{sess['id']}/messages", "", {
            "content": "Draft a proposal for a FastAPI dashboard",
        })
        self.assertEqual(st, 201)
        self.assertEqual(len(chat_res["messages"]), 2)

        st, tech, _ = handle_api("POST", "/api/technical/analyze", "", {
            "mode": "Explain",
            "language": "python",
            "input_code": "def add(a, b):\n    return a + b",
        })
        self.assertEqual(st, 200)
        self.assertIn("Explanation", tech["output_text"])

        st, csv_text, hdrs = handle_api("GET", "/api/analytics/export", "", {})
        self.assertEqual(st, 200)
        self.assertIn("Invoice Number", csv_text)
        self.assertIn("text/csv", hdrs["Content-Type"])

        st, dump_text, hdrs = handle_api("GET", "/api/data/export", "", {})
        self.assertEqual(st, 200)
        self.assertIn("FreelanceMate AI", dump_text)


if __name__ == "__main__":
    unittest.main()

"""Pytest suite for FreelanceMate AI FastAPI + SQLAlchemy + JWT + Audio backend."""
import unittest

try:
    from fastapi.testclient import TestClient
    from app.main import app
    HAS_FASTAPI = True
except ImportError:
    HAS_FASTAPI = False


@unittest.skipUnless(HAS_FASTAPI, "fastapi not installed in active Python environment")
class TestFastApiMain(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._cm = TestClient(app)
        cls.client = cls._cm.__enter__()

    @classmethod
    def tearDownClass(cls) -> None:
        cls._cm.__exit__(None, None, None)

    def test_health_and_modules(self) -> None:
        r = self.client.get("/health")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["status"], "ok")
        self.assertIn("whisper", r.json())

        m = self.client.get("/api/modules")
        self.assertEqual(m.status_code, 200)
        self.assertEqual(len(m.json()["modules"]), 10)

    def test_jwt_auth_flow(self) -> None:
        login = self.client.post("/api/auth/login", json={"email": "rohit@freelancemate.local", "password": "freelance123"})
        self.assertEqual(login.status_code, 200)
        token = login.json()["access_token"]

        me = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["email"], "rohit@freelancemate.local")

    def test_end_to_end_modules_and_speech_gate(self) -> None:
        c = self.client.post("/api/clients", json={"name": "Aarav", "company": "TestCo", "value": 45000})
        self.assertEqual(c.status_code, 201)
        cid = c.json()["id"]

        m = self.client.post("/api/meetings", json={"title": "TestCo Call", "client_id": cid})
        self.assertEqual(m.status_code, 201)
        mid = m.json()["id"]

        turn = self.client.post(f"/api/meetings/{mid}/turn", json={"speaker": "Client", "text": "Need FastAPI with Razorpay in 7 days"})
        self.assertEqual(turn.status_code, 200)
        self.assertIn("Razorpay", turn.json()["hindi_explanation"])

        appr = self.client.post(f"/api/meetings/{mid}/approve", json={"text": "Will share estimate soon.", "speak": False, "disclose_ai": True})
        self.assertEqual(appr.status_code, 200)
        self.assertIn("AI assistant", appr.json()["approved_reply"])

        est = self.client.post("/api/estimates", json={"title": "TestCo Est", "client_id": cid, "requirements": "FastAPI + Razorpay"})
        self.assertEqual(est.status_code, 201)
        self.assertGreater(est.json()["total_estimated"], 0)

        prop = self.client.post("/api/proposals", json={"title": "TestCo Prop", "client_id": cid, "requirements": "FastAPI + Razorpay", "amount": 45000})
        self.assertEqual(prop.status_code, 201)
        conv = self.client.post(f"/api/proposals/{prop.json()['id']}/convert")
        self.assertEqual(conv.status_code, 201)
        pid = conv.json()["project_id"]

        inv = self.client.post("/api/invoices", json={"client_id": cid, "project_id": pid, "items": [{"description": "MVP", "qty": 1, "rate": 20000}]})
        self.assertEqual(inv.status_code, 201)
        pay = self.client.post(f"/api/invoices/{inv.json()['id']}/payments", json={"amount": 20000})
        self.assertEqual(pay.status_code, 200)
        self.assertEqual(pay.json()["status"], "Paid")

        # Speech gate
        self.assertEqual(self.client.post("/api/speech/speak", json={"text": "Hi", "approved": False}).status_code, 400)
        self.assertEqual(self.client.post("/api/speech/speak", json={"text": "Hi", "approved": True, "dry_run": True}).status_code, 200)

        self.assertEqual(self.client.delete(f"/api/projects/{pid}").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/clients/{cid}").status_code, 200)

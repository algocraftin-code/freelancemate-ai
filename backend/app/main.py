"""FastAPI entry point for FreelanceMate AI (Full Modular Stack)."""
import json
from contextlib import asynccontextmanager
from datetime import date, timedelta
from typing import Any, List, Optional

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai.ollama_client import check_ollama_status, chat_with_ollama
from app.ai_engine import analyze_meeting_utterance, analyze_technical_input, generate_estimate_breakdown, generate_proposal_draft
from app.audio.speech import list_available_voices, speak_with_macos_say
from app.audio.transcriber import transcribe_audio_bytes, whisper_status
from app.config import CORS_ORIGINS, OLLAMA_MODEL
from app.core.security import create_access_token, decode_access_token, hash_password, verify_password
from app.database.db import Client, Estimate, Invoice, Meeting, Project, Proposal, TechNote, User, engine, get_db, init_db

def _seed_demo_if_empty(db: Session) -> None:
    if db.query(Client).count() > 0 or db.query(Project).count() > 0 or db.query(Meeting).count() > 0:
        return
    c1 = Client(name="Arjun Mehta", company="ShopPulse India", email="arjun@shoppulse.in", stage="Won", value=65000, next_followup="2026-12-27", notes="FastAPI e-commerce backend", is_demo=True)
    c2 = Client(name="Priya Nair", company="FinEdge CRM", email="priya@finedge.io", stage="Won", value=85000, next_followup="2026-12-29", notes="Internal CRM dashboard", is_demo=True)
    c3 = Client(name="Vikram Kapoor", company="PaySwift Tech", email="vikram@payswift.co", stage="Won", value=50000, next_followup="2026-12-30", notes="Razorpay webhooks & payouts", is_demo=True)
    c4 = Client(name="Neha Verma", company="CraftKart Studio", email="neha@craftkart.in", stage="Proposal", value=42000, next_followup="2026-12-26", notes="Asked for 7-day Razorpay integration", is_demo=True)
    c5 = Client(name="Daniel Carter", company="NorthStar Labs", email="daniel@northstar.dev", stage="Meeting", value=110000, next_followup="2026-12-28", notes="AI analytics dashboard MVP", is_demo=True)
    c6 = Client(name="Sana Khan", company="EduFlow Academy", email="sana@eduflow.in", stage="Contacted", value=35000, next_followup="2026-12-31", notes="Student portal phase 1", is_demo=True)
    db.add_all([c1, c2, c3, c4, c5, c6])
    db.flush()

    db.add_all([
        Project(client_id=c1.id, name="E-Commerce API", description="Catalog, cart & checkout REST APIs", status="In Progress", progress=70, budget=65000, due_date="2026-12-30", is_demo=True),
        Project(client_id=c2.id, name="CRM Dashboard", description="Lead pipeline & revenue reporting", status="Planning", progress=15, budget=85000, due_date="2027-01-06", is_demo=True),
        Project(client_id=c3.id, name="Payment Integration", description="Webhook verification & payout sync", status="Review", progress=90, budget=50000, due_date="2026-12-27", is_demo=True),
    ])

    db.add(Meeting(
        client_id=c4.id,
        title="CraftKart API & Razorpay Scoping",
        mode="Hybrid",
        status="Ready",
        consent_confirmed=True,
        transcript_json=json.dumps([
            {"speaker": "Client", "text": "Can you deliver the project in 7 days?"},
            {"speaker": "You", "text": "Let me check the requirements and get back to you."},
            {"speaker": "Client", "text": "Also, can you integrate Razorpay?"},
        ]),
        hindi_explanation="क्लाइंट 7 दिनों में प्रोजेक्ट देने के लिए कह रहे हैं और Razorpay इंटीग्रेशन भी चाहिए। इसका मतलब है कि उन्हें जल्दी डिलीवरी और पेमेंट गेटवे इंटीग्रेशन दोनों चाहिए।",
        suggested_reply="Thanks for the details! I'll review the requirements for Razorpay integration and confirm the delivery timeline. Could you please share any specific preferences or documentation?",
        notes_json=json.dumps([
            {"content": "Client Requirement: FastAPI backend with Razorpay", "done": True},
            {"content": "Timeline: 7 days (tentative)", "done": True},
            {"content": "Next Step: Share detailed proposal", "done": False},
        ]),
    ))

    db.add_all([
        Proposal(client_id=c4.id, title="FastAPI Backend & Razorpay Integration", requirements="7-day FastAPI + Razorpay MVP", scope="- FastAPI REST APIs\n- Razorpay checkout & webhooks\n- Swagger docs", timeline="Days 1-2: Setup\nDays 3-5: Razorpay\nDays 6-7: QA", amount=69000, status="Sent"),
        Proposal(client_id=c1.id, title="E-Commerce API Optimization", requirements="Scalable catalog & checkout APIs", scope="- Product catalog\n- Cart & order webhooks", timeline="2 weeks", amount=65000, status="Accepted"),
    ])

    db.add(Estimate(
        client_id=c4.id,
        title="CraftKart FastAPI + Razorpay MVP",
        requirements="FastAPI backend + Razorpay checkout + webhooks",
        hourly_rate=1500,
        buffer_percent=15,
        items_json=json.dumps([
            {"task_name": "Discovery & API schema", "hours": 4, "rate": 1500},
            {"task_name": "FastAPI backend endpoints", "hours": 14, "rate": 1500},
            {"task_name": "Razorpay checkout & webhooks", "hours": 8, "rate": 1500},
            {"task_name": "QA & deployment", "hours": 6, "rate": 1500},
        ]),
        risks_json=json.dumps(["7-day timeline requires immediate Razorpay test keys."]),
        total_estimated=55200,
    ))

    db.add_all([
        Invoice(invoice_number="INV-2026-001", client_id=c1.id, due_date="2026-12-10", status="Paid", items_json=json.dumps([{"description": "E-Commerce API Phase 1", "qty": 1, "rate": 65000}]), total=65000, amount_paid=65000),
        Invoice(invoice_number="INV-2026-002", client_id=c3.id, due_date="2026-12-20", status="Paid", items_json=json.dumps([{"description": "Razorpay Webhook Integration", "qty": 1, "rate": 60000}]), total=60000, amount_paid=60000),
        Invoice(invoice_number="INV-2026-003", client_id=c4.id, due_date="2027-01-05", status="Sent", items_json=json.dumps([{"description": "CraftKart Kickoff Advance", "qty": 1, "rate": 25000}]), total=25000, amount_paid=0),
    ])
    db.commit()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    db = next(get_db())
    try:
        if not db.query(User).filter(User.email == "rohit@freelancemate.local").first():
            db.add(User(
                name="Rohit Sharma",
                email="rohit@freelancemate.local",
                password_hash=hash_password("freelance123"),
                role="Freelancer",
            ))
            db.commit()
        _seed_demo_if_empty(db)
    finally:
        db.close()
    yield


app = FastAPI(title="FreelanceMate AI API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---- Auth Schemas ----
class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1)
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=4)


class LoginRequest(BaseModel):
    email: str
    password: str


def get_optional_user(authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)) -> Optional[User]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    payload = decode_access_token(authorization.split(" ", 1)[1].strip())
    if not payload or not payload.get("sub"):
        return None
    return db.query(User).filter(User.email == payload["sub"]).first()


# ---- Domain Schemas ----
class ClientCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=160)
    company: str = ""
    email: str = ""
    phone: str = ""
    stage: str = "New"
    value: float = 0.0
    next_followup: str = ""
    notes: str = ""


class ClientUpdate(BaseModel):
    name: Optional[str] = None
    company: Optional[str] = None
    stage: Optional[str] = None
    value: Optional[float] = None
    next_followup: Optional[str] = None
    notes: Optional[str] = None


class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=180)
    client_id: Optional[int] = None
    description: str = ""
    status: str = "Planning"
    progress: int = Field(0, ge=0, le=100)
    budget: float = 0.0
    due_date: str = ""


class MeetingCreate(BaseModel):
    title: str = Field(..., min_length=1)
    client_id: Optional[int] = None
    mode: str = "Hybrid"
    consent_confirmed: bool = True


class MeetingTurnRequest(BaseModel):
    speaker: str = "Client"
    text: str = Field(..., min_length=1)


class ApproveReplyRequest(BaseModel):
    text: str = Field(..., min_length=1)
    speak: bool = False
    disclose_ai: bool = False
    voice: str = "Rishi"


class ProposalCreate(BaseModel):
    title: str = Field(..., min_length=1)
    client_id: Optional[int] = None
    requirements: str = ""
    scope: str = ""
    timeline: str = ""
    payment_terms: str = "50% upfront, 50% on delivery"
    amount: float = 0.0
    status: str = "Draft"


class EstimateCreate(BaseModel):
    title: str = Field(..., min_length=1)
    client_id: Optional[int] = None
    requirements: str = ""
    hourly_rate: float = 1500.0
    buffer_percent: float = 20.0
    items: List[dict] = []
    risks: List[str] = []


class InvoiceCreate(BaseModel):
    client_id: Optional[int] = None
    project_id: Optional[int] = None
    due_date: str = ""
    items: List[dict] = []


class PaymentCreate(BaseModel):
    amount: float = Field(..., gt=0)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    mode: str = "General"


class TechnicalRequest(BaseModel):
    title: str = "Code Analysis"
    mode: str = "Explain"
    language: str = "python"
    input_code: str = Field(..., min_length=1)


class SpeechRequest(BaseModel):
    text: str = Field(..., min_length=1)
    approved: bool = False
    dry_run: bool = False
    voice: str = "Rishi"


# ---- Dashboard Real Aggregates & Demo Controls ----
@app.get("/api/dashboard")
def get_dashboard(range: str = "3M", db: Session = Depends(get_db)):
    clients = db.query(Client).all()
    projects = db.query(Project).order_by(Project.id.desc()).all()
    meetings = db.query(Meeting).order_by(Meeting.id.desc()).all()
    invoices = db.query(Invoice).order_by(Invoice.id.asc()).all()

    collected = round(sum(float(i.amount_paid or 0) for i in invoices), 2)
    outstanding = round(sum(max(0.0, float(i.total or 0) - float(i.amount_paid or 0)) for i in invoices), 2)
    has_demo = any(c.is_demo for c in clients) or any(p.is_demo for p in projects)

    # Real cumulative points from invoices in PostgreSQL
    points = []
    running = 0.0
    for inv in invoices:
        paid = float(inv.amount_paid or 0)
        if paid > 0:
            running += paid
            points.append({"label": inv.invoice_number, "value": paid, "cumulative": round(running, 2)})
    if not points:
        points = [{"label": "Now", "value": 0, "cumulative": 0}]

    upcoming = []
    for m in meetings[:2]:
        upcoming.append({
            "kind": "meeting",
            "title": m.title,
            "subtitle": f"Mode: {m.mode} • {len(json.loads(m.transcript_json or '[]'))} lines",
            "action": "Join",
            "route": "/meetings",
        })
    for p in projects:
        if p.status != "Completed" and p.due_date:
            upcoming.append({
                "kind": "deadline",
                "title": f"Deadline: {p.name}",
                "subtitle": f"Due {p.due_date} • {p.progress}%",
                "action": "Open",
                "route": "/projects",
            })
            if len(upcoming) >= 4:
                break

    return {
        "kpis": {
            "total_clients": len(clients),
            "active_projects": sum(1 for p in projects if p.status != "Completed"),
            "collected_earnings": collected,
            "outstanding": outstanding,
        },
        "earnings": {"range": range, "total": collected, "points": points},
        "projects": [{"id": p.id, "name": p.name, "status": p.status, "progress": p.progress, "due_date": p.due_date} for p in projects[:4]],
        "upcoming": upcoming[:4],
        "has_demo_data": has_demo,
    }


@app.post("/api/data/clear-demo")
def clear_demo_data(db: Session = Depends(get_db)):
    db.query(Project).filter(Project.is_demo == True).delete()
    db.query(Client).filter(Client.is_demo == True).delete()
    db.commit()
    return {"cleared": True}


@app.get("/api/speech/voices")
def get_speech_voices():
    return {"voices": list_available_voices()}


# ---- Health & Modules ----
@app.get("/health")
async def health():
    ollama = await check_ollama_status()
    return {
        "status": "ok",
        "database": engine.dialect.name,
        "ollama": ollama,
        "default_model": OLLAMA_MODEL,
        "whisper": whisper_status(),
    }


@app.get("/api/modules")
def list_modules():
    return {
        "modules": [
            {"id": "dashboard", "name": "Dashboard", "status": "ready"},
            {"id": "meetings", "name": "AI Meeting Assistant", "status": "manual_companion"},
            {"id": "ai-chat", "name": "AI Chat (Ollama)", "status": "ready"},
            {"id": "proposals", "name": "Proposals", "status": "ready"},
            {"id": "clients", "name": "Clients CRM", "status": "ready"},
            {"id": "projects", "name": "Projects", "status": "ready"},
            {"id": "estimator", "name": "Estimator", "status": "ready"},
            {"id": "invoices", "name": "Invoices", "status": "ready"},
            {"id": "technical-assistant", "name": "Technical Assistant", "status": "ready"},
            {"id": "analytics", "name": "Analytics", "status": "ready"},
        ]
    }


# ---- JWT Auth Routes ----
@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    user = User(name=payload.name, email=payload.email, password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.email, {"name": user.name})
    return {"access_token": token, "token_type": "bearer", "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role}}


@app.post("/api/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user.email, {"name": user.name})
    return {"access_token": token, "token_type": "bearer", "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role}}


@app.get("/api/auth/me")
def me(user: Optional[User] = Depends(get_optional_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role}


# ---- Clients ----
@app.get("/api/clients")
def get_clients(db: Session = Depends(get_db)):
    return db.query(Client).order_by(Client.id.desc()).all()


@app.post("/api/clients", status_code=201)
def create_client(payload: ClientCreate, db: Session = Depends(get_db)):
    client = Client(**payload.model_dump())
    db.add(client)
    db.commit()
    db.refresh(client)
    return client


@app.patch("/api/clients/{client_id}")
def update_client(client_id: int, payload: ClientUpdate, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(client, k, v)
    db.commit()
    db.refresh(client)
    return client


@app.delete("/api/clients/{client_id}")
def delete_client(client_id: int, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    db.delete(client)
    db.commit()
    return {"deleted": True}


# ---- Projects ----
@app.get("/api/projects")
def get_projects(db: Session = Depends(get_db)):
    return db.query(Project).order_by(Project.id.desc()).all()


@app.post("/api/projects", status_code=201)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    if payload.client_id is not None and not db.query(Client).filter(Client.id == payload.client_id).first():
        raise HTTPException(status_code=404, detail="Linked client not found")
    proj = Project(**payload.model_dump())
    db.add(proj)
    db.commit()
    db.refresh(proj)
    return proj


@app.delete("/api/projects/{project_id}")
def delete_project(project_id: int, db: Session = Depends(get_db)):
    proj = db.query(Project).filter(Project.id == project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(proj)
    db.commit()
    return {"deleted": True}


# ---- Meetings ----
@app.get("/api/meetings")
def get_meetings(db: Session = Depends(get_db)):
    return [_serialize_meeting(m) for m in db.query(Meeting).order_by(Meeting.id.desc()).all()]


@app.post("/api/meetings", status_code=201)
def create_meeting(payload: MeetingCreate, db: Session = Depends(get_db)):
    m = Meeting(**payload.model_dump())
    db.add(m)
    db.commit()
    db.refresh(m)
    return _serialize_meeting(m)


@app.post("/api/meetings/{meeting_id}/turn")
def meeting_turn(meeting_id: int, payload: MeetingTurnRequest, db: Session = Depends(get_db)):
    m = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Meeting not found")
    tr = json.loads(m.transcript_json or "[]")
    tr.append({"speaker": payload.speaker, "text": payload.text})
    if payload.speaker == "Client":
        res = analyze_meeting_utterance(payload.text, tr)
        m.hindi_explanation = res["hindi_explanation"]
        m.suggested_reply = res["suggested_reply"]
        notes = json.loads(m.notes_json or "[]")
        if res.get("action_item"):
            notes.append({"content": res["action_item"], "done": False})
        m.notes_json = json.dumps(notes)
    m.transcript_json = json.dumps(tr)
    db.commit()
    db.refresh(m)
    return _serialize_meeting(m)


@app.post("/api/meetings/{meeting_id}/transcribe-audio")
async def transcribe_meeting_audio(
    meeting_id: int,
    file: UploadFile = File(...),
    speaker: str = Form("Client"),
    db: Session = Depends(get_db),
):
    m = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Meeting not found")
    raw = await file.read()
    ext = "." + (file.filename.rsplit(".", 1)[-1] if file.filename and "." in file.filename else "webm")
    res_tr = transcribe_audio_bytes(raw, suffix=ext)
    if not res_tr.get("ok"):
        raise HTTPException(status_code=400, detail=res_tr.get("error", "Transcription failed"))
    text = res_tr.get("text", "").strip()
    if not text:
        return {"transcribed_text": "", "meeting": _serialize_meeting(m)}

    tr = json.loads(m.transcript_json or "[]")
    tr.append({"speaker": speaker, "text": text})
    if speaker == "Client":
        res = analyze_meeting_utterance(text, tr)
        m.hindi_explanation = res["hindi_explanation"]
        m.suggested_reply = res["suggested_reply"]
        notes = json.loads(m.notes_json or "[]")
        if res.get("action_item"):
            notes.append({"content": res["action_item"], "done": False})
        m.notes_json = json.dumps(notes)
    m.transcript_json = json.dumps(tr)
    db.commit()
    db.refresh(m)
    return {"transcribed_text": text, "meeting": _serialize_meeting(m)}


@app.post("/api/meetings/{meeting_id}/approve")
def approve_meeting_reply(meeting_id: int, payload: ApproveReplyRequest, db: Session = Depends(get_db)):
    m = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Meeting not found")
    text = f"Speaking as Rohit's AI assistant: {payload.text}" if payload.disclose_ai and "ai assistant" not in payload.text.lower() else payload.text
    m.approved_reply = text
    tr = json.loads(m.transcript_json or "[]")
    tr.append({"speaker": "You", "text": text, "approved": True})
    m.transcript_json = json.dumps(tr)
    db.commit()
    db.refresh(m)
    speech_res = speak_with_macos_say(text, approved=True, dry_run=not payload.speak, voice=payload.voice)
    out = _serialize_meeting(m)
    out["speech"] = speech_res
    return out


def _serialize_meeting(m: Meeting) -> dict:
    return {
        "id": m.id,
        "client_id": m.client_id,
        "title": m.title,
        "mode": m.mode,
        "status": m.status,
        "consent_confirmed": m.consent_confirmed,
        "transcript": json.loads(m.transcript_json or "[]"),
        "hindi_explanation": m.hindi_explanation,
        "suggested_reply": m.suggested_reply,
        "approved_reply": m.approved_reply,
        "notes": json.loads(m.notes_json or "[]"),
    }


# ---- Proposals ----
@app.get("/api/proposals")
def get_proposals(db: Session = Depends(get_db)):
    return db.query(Proposal).order_by(Proposal.id.desc()).all()


@app.post("/api/proposals", status_code=201)
def create_proposal(payload: ProposalCreate, db: Session = Depends(get_db)):
    data = payload.model_dump()
    if not data["scope"] and data["requirements"]:
        gen = generate_proposal_draft(data["title"], data["requirements"], amount=data["amount"])
        data["scope"] = gen["scope"]
        data["timeline"] = data["timeline"] or gen["timeline"]
    p = Proposal(**data)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


@app.post("/api/proposals/{proposal_id}/convert", status_code=201)
def convert_proposal(proposal_id: int, db: Session = Depends(get_db)):
    p = db.query(Proposal).filter(Proposal.id == proposal_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Proposal not found")
    p.status = "Accepted"
    proj = Project(client_id=p.client_id, name=p.title, description=p.scope[:400], budget=p.amount, status="Planning")
    db.add(proj)
    db.commit()
    db.refresh(proj)
    return {"proposal_id": p.id, "project_id": proj.id}


# ---- Estimates ----
@app.get("/api/estimates")
def get_estimates(db: Session = Depends(get_db)):
    return [
        {
            "id": e.id,
            "title": e.title,
            "requirements": e.requirements,
            "hourly_rate": e.hourly_rate,
            "buffer_percent": e.buffer_percent,
            "items": json.loads(e.items_json or "[]"),
            "risks": json.loads(e.risks_json or "[]"),
            "total_estimated": e.total_estimated,
        }
        for e in db.query(Estimate).order_by(Estimate.id.desc()).all()
    ]


@app.post("/api/estimates", status_code=201)
def create_estimate(payload: EstimateCreate, db: Session = Depends(get_db)):
    items = payload.items
    risks = payload.risks
    if not items and payload.requirements:
        gen = generate_estimate_breakdown(payload.requirements, payload.hourly_rate)
        items = gen["items"]
        risks = gen["risks"]
    sub = sum(float(i.get("hours", 0)) * float(i.get("rate", payload.hourly_rate)) for i in items)
    total = round(sub * (1 + payload.buffer_percent / 100.0), 2)
    e = Estimate(
        client_id=payload.client_id,
        title=payload.title,
        requirements=payload.requirements,
        hourly_rate=payload.hourly_rate,
        buffer_percent=payload.buffer_percent,
        items_json=json.dumps(items),
        risks_json=json.dumps(risks),
        total_estimated=total,
    )
    db.add(e)
    db.commit()
    db.refresh(e)
    return {"id": e.id, "title": e.title, "items": items, "risks": risks, "total_estimated": total}


# ---- Invoices ----
@app.get("/api/invoices")
def get_invoices(db: Session = Depends(get_db)):
    return db.query(Invoice).order_by(Invoice.id.desc()).all()


@app.post("/api/invoices", status_code=201)
def create_invoice(payload: InvoiceCreate, db: Session = Depends(get_db)):
    cnt = db.query(Invoice).count() + 1
    num = f"INV-{date.today().year}-{cnt:03d}"
    total = round(sum(float(i.get("qty", 1)) * float(i.get("rate", 0)) for i in payload.items), 2)
    inv = Invoice(
        invoice_number=num,
        client_id=payload.client_id,
        project_id=payload.project_id,
        due_date=payload.due_date or (date.today() + timedelta(days=14)).isoformat(),
        items_json=json.dumps(payload.items),
        total=total,
    )
    db.add(inv)
    db.commit()
    db.refresh(inv)
    return inv


@app.post("/api/invoices/{invoice_id}/payments")
def record_payment(invoice_id: int, payload: PaymentCreate, db: Session = Depends(get_db)):
    inv = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")
    inv.amount_paid = round(float(inv.amount_paid or 0) + payload.amount, 2)
    inv.status = "Paid" if inv.amount_paid >= inv.total else "Partially Paid"
    db.commit()
    db.refresh(inv)
    return inv


# ---- Technical Assistant ----
@app.get("/api/technical")
def get_tech_notes(db: Session = Depends(get_db)):
    return db.query(TechNote).order_by(TechNote.id.desc()).all()


@app.post("/api/technical", status_code=201)
def analyze_technical(payload: TechnicalRequest, db: Session = Depends(get_db)):
    out, eng = analyze_technical_input(payload.mode, payload.language, payload.input_code)
    note = TechNote(title=payload.title, mode=payload.mode, language=payload.language, input_code=payload.input_code, output_text=out)
    db.add(note)
    db.commit()
    db.refresh(note)
    return {"id": note.id, "output_text": out, "engine": eng}


# ---- Analytics ----
@app.get("/api/analytics")
def get_analytics(db: Session = Depends(get_db)):
    invoices = db.query(Invoice).all()
    proposals = db.query(Proposal).all()
    projects = db.query(Project).all()
    collected = round(sum(float(i.amount_paid or 0) for i in invoices), 2)
    outstanding = round(sum(max(0.0, float(i.total or 0) - float(i.amount_paid or 0)) for i in invoices), 2)
    accepted = sum(1 for p in proposals if p.status == "Accepted")
    conv = round((accepted / len(proposals)) * 100, 1) if proposals else 0.0
    return {
        "total_collected": collected,
        "outstanding": outstanding,
        "proposal_conversion": conv,
        "total_projects": len(projects),
        "total_clients": db.query(Client).count(),
    }


# ---- AI Chat & Speech ----
@app.post("/api/chat")
async def ai_chat(payload: ChatRequest):
    result = await chat_with_ollama(payload.message, payload.mode)
    if not result["ok"]:
        raise HTTPException(status_code=503, detail=result["error"])
    return result


@app.post("/api/speech/speak")
def speak(payload: SpeechRequest):
    res = speak_with_macos_say(payload.text, approved=payload.approved, dry_run=payload.dry_run, voice=payload.voice)
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("error"))
    return res

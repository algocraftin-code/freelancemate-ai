"""FastAPI entry point for FreelanceMate AI (Full Modular Stack)."""
import json
from contextlib import asynccontextmanager
from datetime import date, timedelta
from typing import Any, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai.ollama_client import check_ollama_status, chat_with_ollama
from app.ai_engine import analyze_meeting_utterance, analyze_technical_input, generate_estimate_breakdown, generate_proposal_draft
from app.audio.speech import speak_with_macos_say
from app.audio.transcriber import whisper_status
from app.config import CORS_ORIGINS, OLLAMA_MODEL
from app.core.security import create_access_token, decode_access_token, hash_password, verify_password
from app.database.db import Client, Estimate, Invoice, Meeting, Project, Proposal, TechNote, User, get_db, init_db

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
    disclose_ai: bool = True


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


# ---- Health & Modules ----
@app.get("/health")
async def health():
    ollama = await check_ollama_status()
    return {
        "status": "ok",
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
    speech_res = speak_with_macos_say(text, approved=True, dry_run=not payload.speak)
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
    res = speak_with_macos_say(payload.text, approved=payload.approved, dry_run=payload.dry_run)
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("error"))
    return res

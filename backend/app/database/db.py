"""SQLAlchemy models & session management for FreelanceMate AI."""
from datetime import datetime
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text, create_engine
from sqlalchemy.orm import declarative_base, relationship, sessionmaker

from app.config import DATABASE_URL

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(160), unique=True, index=True, nullable=False)
    password_hash = Column(String(256), nullable=False)
    role = Column(String(60), default="Freelancer")
    created_at = Column(DateTime, default=datetime.utcnow)


class Client(Base):
    __tablename__ = "clients"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(160), nullable=False)
    company = Column(String(160), default="")
    email = Column(String(160), default="")
    phone = Column(String(60), default="")
    stage = Column(String(40), default="New")
    value = Column(Float, default=0.0)
    next_followup = Column(String(32), default="")
    notes = Column(Text, default="")
    is_demo = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    projects = relationship("Project", back_populates="client")


class Meeting(Base):
    __tablename__ = "meetings"

    id = Column(Integer, primary_key=True, index=True)
    client_id = Column(Integer, ForeignKey("clients.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(200), nullable=False)
    mode = Column(String(40), default="Hybrid")
    platform = Column(String(40), default="Manual")
    status = Column(String(32), default="Ready")
    consent_confirmed = Column(Boolean, default=True)
    transcript_json = Column(Text, default="[]")
    hindi_explanation = Column(Text, default="")
    suggested_reply = Column(Text, default="")
    approved_reply = Column(Text, default="")
    notes_json = Column(Text, default="[]")
    created_at = Column(DateTime, default=datetime.utcnow)


class Proposal(Base):
    __tablename__ = "proposals"

    id = Column(Integer, primary_key=True, index=True)
    client_id = Column(Integer, ForeignKey("clients.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(200), nullable=False)
    requirements = Column(Text, default="")
    scope = Column(Text, default="")
    timeline = Column(Text, default="")
    payment_terms = Column(String(240), default="50% upfront, 50% on delivery")
    amount = Column(Float, default=0.0)
    status = Column(String(32), default="Draft")
    created_at = Column(DateTime, default=datetime.utcnow)


class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    client_id = Column(Integer, ForeignKey("clients.id", ondelete="SET NULL"), nullable=True)
    name = Column(String(180), nullable=False)
    description = Column(Text, default="")
    status = Column(String(40), default="Planning")
    progress = Column(Integer, default=0)
    budget = Column(Float, default=0.0)
    due_date = Column(String(32), default="")
    is_demo = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    client = relationship("Client", back_populates="projects")


class Estimate(Base):
    __tablename__ = "estimates"

    id = Column(Integer, primary_key=True, index=True)
    client_id = Column(Integer, ForeignKey("clients.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(200), nullable=False)
    requirements = Column(Text, default="")
    hourly_rate = Column(Float, default=1500.0)
    buffer_percent = Column(Float, default=20.0)
    items_json = Column(Text, default="[]")
    risks_json = Column(Text, default="[]")
    total_estimated = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)


class Invoice(Base):
    __tablename__ = "invoices"

    id = Column(Integer, primary_key=True, index=True)
    invoice_number = Column(String(60), unique=True, nullable=False)
    client_id = Column(Integer, ForeignKey("clients.id", ondelete="SET NULL"), nullable=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="SET NULL"), nullable=True)
    due_date = Column(String(32), default="")
    status = Column(String(32), default="Sent")
    items_json = Column(Text, default="[]")
    total = Column(Float, default=0.0)
    amount_paid = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)


class TechNote(Base):
    __tablename__ = "tech_notes"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(180), nullable=False)
    mode = Column(String(32), default="Explain")
    language = Column(String(32), default="python")
    input_code = Column(Text, default="")
    output_text = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


def init_db() -> None:
    Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

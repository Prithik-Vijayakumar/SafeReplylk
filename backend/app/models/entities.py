from datetime import datetime, timezone
from typing import Optional
from uuid import UUID, uuid4

from sqlmodel import Field, SQLModel


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    email: str = Field(index=True, unique=True, max_length=255)
    password_hash: str
    role: str = Field(default="user", max_length=32)  # "user" | "admin"
    is_active: bool = Field(default=True)
    created_at: datetime = Field(default_factory=utc_now)


class ScamSubmission(SQLModel, table=True):
    __tablename__ = "scam_submissions"

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    user_id: Optional[UUID] = Field(default=None, foreign_key="users.id", index=True)
    input_type: str = Field(max_length=32)  # "text" | "url" | "apk" | "image"
    content_hash: str = Field(index=True, max_length=64)  # SHA-256 + pepper (no raw PII)
    extracted_preview: str = Field(default="", max_length=280)
    created_at: datetime = Field(default_factory=utc_now)


class AnalysisResult(SQLModel, table=True):
    __tablename__ = "analysis_results"

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    submission_id: UUID = Field(foreign_key="scam_submissions.id", index=True, unique=True)
    risk_score: int = Field(ge=0, le=100)
    verdict: str = Field(max_length=32)  # "low" | "suspicious" | "high_risk"
    matched_rules: str = Field(default="")  # comma-separated rule IDs
    explanation: str = Field(default="")
    created_at: datetime = Field(default_factory=utc_now)


class CommunityFlag(SQLModel, table=True):
    __tablename__ = "community_flags"

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    submission_id: UUID = Field(foreign_key="scam_submissions.id", index=True)
    reporter_id: Optional[UUID] = Field(default=None, foreign_key="users.id", index=True)
    reason: str = Field(max_length=255)
    status: str = Field(default="pending", max_length=32)  # "pending" | "verified" | "dismissed"
    created_at: datetime = Field(default_factory=utc_now)
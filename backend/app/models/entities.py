from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    CHAR,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlmodel import Field, SQLModel


def utc_now() -> datetime:
    return datetime.now(UTC)


class User(SQLModel, table=True):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('user', 'admin')", name="ck_users_role"),
    )

    id: UUID = Field(
        default_factory=uuid4,
        sa_column=Column(PG_UUID(as_uuid=True), primary_key=True),
    )
    email: str = Field(
        sa_column=Column(String(255), unique=True, index=True, nullable=False),
    )
    password_hash: str = Field(
        sa_column=Column(String(255), nullable=False),
    )
    role: str = Field(
        default="user",
        sa_column=Column(String(20), nullable=False, server_default=text("'user'")),
    )
    is_active: bool = Field(default=True, nullable=False)
    privacy_notice_accepted_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    created_at: datetime = Field(
        default_factory=utc_now,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=utc_now,
        sa_column=Column(
            DateTime(timezone=True),
            nullable=False,
            onupdate=utc_now,
        ),
    )


class Scan(SQLModel, table=True):
    __tablename__ = "scans"
    __table_args__ = (
        CheckConstraint("risk_score BETWEEN 0 AND 100", name="ck_scans_risk_score"),
        CheckConstraint(
            "severity IN ('low', 'suspicious', 'high_risk')",
            name="ck_scans_severity",
        ),
    )

    id: UUID = Field(
        default_factory=uuid4,
        sa_column=Column(PG_UUID(as_uuid=True), primary_key=True),
    )
    user_id: UUID = Field(
        sa_column=Column(
            PG_UUID(as_uuid=True),
            ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
    )
    sanitized_preview: str = Field(
        sa_column=Column(String(280), nullable=False),
    )
    input_sha256: str = Field(
        sa_column=Column(CHAR(64), nullable=False),
    )
    risk_score: int = Field(
        sa_column=Column(SmallInteger, nullable=False),
    )
    severity: str = Field(
        sa_column=Column(String(20), nullable=False),
    )
    primary_category: str = Field(
        default="general",
        sa_column=Column(String(60), nullable=False, server_default=text("'general'")),
    )
    matched_rules_json: list[dict[str, Any]] = Field(
        default_factory=list,
        sa_column=Column(JSONB, nullable=False),
    )
    extracted_domains_json: list[str] = Field(
        default_factory=list,
        sa_column=Column(JSONB, nullable=False),
    )
    matched_threat_count: int = Field(
        default=0,
        sa_column=Column(Integer, nullable=False, server_default=text("0")),
    )
    extraction_source: str = Field(
        default="manual",
        sa_column=Column(String(20), nullable=False, server_default=text("'manual'")),
    )
    created_at: datetime = Field(
        default_factory=utc_now,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


Index(
    "ix_scans_user_created_at_desc",
    Scan.__table__.c.user_id,
    Scan.__table__.c.created_at.desc(),
)
Index(
    "ix_scans_user_severity",
    Scan.__table__.c.user_id,
    Scan.__table__.c.severity,
)
Index(
    "ix_scans_user_primary_category",
    Scan.__table__.c.user_id,
    Scan.__table__.c.primary_category,
)


class CommunityFlag(SQLModel, table=True):
    __tablename__ = "community_flags"

    id: UUID = Field(
        default_factory=uuid4,
        sa_column=Column(PG_UUID(as_uuid=True), primary_key=True),
    )
    scan_id: UUID | None = Field(
        default=None,
        sa_column=Column(
            PG_UUID(as_uuid=True),
            ForeignKey("scans.id", ondelete="SET NULL"),
            index=True,
            nullable=True,
        ),
    )
    reporter_id: UUID | None = Field(
        default=None,
        sa_column=Column(
            PG_UUID(as_uuid=True),
            ForeignKey("users.id", ondelete="SET NULL"),
            index=True,
            nullable=True,
        ),
    )
    reason: str = Field(
        sa_column=Column(String(255), nullable=False),
    )
    status: str = Field(
        default="pending",
        sa_column=Column(String(32), nullable=False, server_default=text("'pending'")),
    )
    created_at: datetime = Field(
        default_factory=utc_now,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
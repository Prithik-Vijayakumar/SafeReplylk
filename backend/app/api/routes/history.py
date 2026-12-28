from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlmodel import Session, col, select

from app.api.deps import get_current_user
from app.core.db import get_session
from app.models.entities import Scan, User

router = APIRouter(prefix="/history", tags=["history"])


class ScanHistoryItem(BaseModel):
    scan_id: UUID
    sanitized_preview: str
    input_sha256: str
    risk_score: int
    severity: Literal["low", "suspicious", "high_risk"]
    primary_category: str
    matched_rules: list[str]
    extracted_domains: list[str]
    matched_threat_count: int
    extraction_source: str
    created_at: datetime


class ScanHistoryListResponse(BaseModel):
    items: list[ScanHistoryItem]
    total: int
    limit: int
    offset: int


def _to_history_item(scan: Scan) -> ScanHistoryItem:
    return ScanHistoryItem(
        scan_id=scan.id,
        sanitized_preview=scan.sanitized_preview,
        input_sha256=scan.input_sha256,
        risk_score=scan.risk_score,
        severity=scan.severity,
        primary_category=scan.primary_category,
        matched_rules=scan.matched_rules_json,
        extracted_domains=scan.extracted_domains_json,
        matched_threat_count=scan.matched_threat_count,
        extraction_source=scan.extraction_source,
        created_at=scan.created_at,
    )


@router.get("", response_model=ScanHistoryListResponse)
def list_history(
    session: Annotated[Session, Depends(get_session)],
    current_user: Annotated[User, Depends(get_current_user)],
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    severity: Annotated[Literal["low", "suspicious", "high_risk"] | None, Query()] = None,
    primary_category: Annotated[str | None, Query(max_length=60)] = None,
) -> ScanHistoryListResponse:
    filters = [col(Scan.user_id) == current_user.id]
    if severity is not None:
        filters.append(col(Scan.severity) == severity)
    if primary_category is not None:
        cleaned_category = primary_category.strip()
        if cleaned_category:
            filters.append(col(Scan.primary_category) == cleaned_category)

    total = session.exec(select(func.count()).select_from(Scan).where(*filters)).one()
    scans = session.exec(
        select(Scan)
        .where(*filters)
        .order_by(col(Scan.created_at).desc())
        .offset(offset)
        .limit(limit)
    ).all()

    return ScanHistoryListResponse(
        items=[_to_history_item(scan) for scan in scans],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{scan_id}", response_model=ScanHistoryItem)
def get_history_item(
    scan_id: UUID,
    session: Annotated[Session, Depends(get_session)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ScanHistoryItem:
    scan = session.exec(
        select(Scan).where(col(Scan.id) == scan_id, col(Scan.user_id) == current_user.id)
    ).first()
    if scan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")
    return _to_history_item(scan)


@router.delete("/{scan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_history_item(
    scan_id: UUID,
    session: Annotated[Session, Depends(get_session)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    scan = session.exec(
        select(Scan).where(col(Scan.id) == scan_id, col(Scan.user_id) == current_user.id)
    ).first()
    if scan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")

    session.delete(scan)
    session.commit()
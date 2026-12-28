from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.adapters.extraction import get_extraction_adapter
from app.api.deps import get_current_user, get_optional_user, require_admin
from app.core.config import get_settings
from app.core.db import get_session
from app.core.limiter import limiter
from app.core.security import hash_content
from app.models.entities import CommunityFlag, Scan, User
from app.services.analyzer import analyze_content
from app.services.masking import mask_preview

settings = get_settings()
router = APIRouter(tags=["analysis"])


class AnalyzeRequest(BaseModel):
    input_type: Literal["text", "url", "apk", "image"] = "text"
    content: str = Field(min_length=1, max_length=4000)


class AnalyzeResponse(BaseModel):
    scan_id: UUID | None
    input_sha256: str
    sanitized_preview: str
    risk_score: int
    severity: Literal["low", "suspicious", "high_risk"]
    verdict: str
    matched_rules: list[str]
    extracted_domains: list[str]
    primary_category: str
    matched_threat_count: int
    explanation: str


class FlagRequest(BaseModel):
    scan_id: UUID
    reason: str = Field(min_length=3, max_length=255)


class FlagResponse(BaseModel):
    id: UUID
    scan_id: UUID | None
    reason: str
    status: str


class FlagModerationRequest(BaseModel):
    status: Literal["verified", "dismissed"]


def _resolve_severity(
    raw_value: str,
    risk_score: int,
) -> Literal["low", "suspicious", "high_risk"]:
    normalized = raw_value.strip().lower().replace(" ", "_").replace("-", "_")
    if normalized in {"low", "low_risk", "safe", "benign"}:
        return "low"
    if normalized in {"suspicious", "medium", "medium_risk", "caution", "warning"}:
        return "suspicious"
    if normalized in {"high_risk", "high", "scam", "likely_scam", "critical", "dangerous"}:
        return "high_risk"
    if risk_score >= 70:
        return "high_risk"
    if risk_score >= 35:
        return "suspicious"
    return "low"


@router.post("/analyze", response_model=AnalyzeResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.rate_limit_analyze)
def analyze_submission(
    request: Request,
    payload: AnalyzeRequest,
    session: Annotated[Session, Depends(get_session)],
    current_user: Annotated[User | None, Depends(get_optional_user)],
) -> AnalyzeResponse:
    adapter = get_extraction_adapter()
    extracted = adapter.extract_text(payload.content)
    input_sha256 = hash_content(extracted)
    sanitized_preview = mask_preview(extracted, max_length=280)

    engine_out = analyze_content(extracted, input_type=payload.input_type)
    risk_score = max(0, min(100, int(engine_out["risk_score"])))
    raw_severity = str(engine_out.get("severity") or engine_out.get("verdict") or "")
    severity = _resolve_severity(raw_severity, risk_score)
    verdict = str(engine_out.get("verdict", severity))
    matched_rules = [str(rule) for rule in engine_out.get("matched_rules", [])]
    extracted_domains = [str(domain) for domain in engine_out.get("extracted_domains", [])]
    primary_category = str(engine_out.get("primary_category", "general"))[:60]
    matched_threat_count = max(0, int(engine_out.get("matched_threat_count", 0)))
    explanation = str(engine_out.get("explanation", ""))

    scan_id: UUID | None = None
    if current_user is not None:
        scan = Scan(
            user_id=current_user.id,
            sanitized_preview=sanitized_preview,
            input_sha256=input_sha256,
            risk_score=risk_score,
            severity=severity,
            primary_category=primary_category,
            matched_rules_json=matched_rules,
            extracted_domains_json=extracted_domains,
            matched_threat_count=matched_threat_count,
            extraction_source="manual",
        )
        session.add(scan)
        session.commit()
        session.refresh(scan)
        scan_id = scan.id

    return AnalyzeResponse(
        scan_id=scan_id,
        input_sha256=input_sha256,
        sanitized_preview=sanitized_preview,
        risk_score=risk_score,
        severity=severity,
        verdict=verdict,
        matched_rules=matched_rules,
        extracted_domains=extracted_domains,
        primary_category=primary_category,
        matched_threat_count=matched_threat_count,
        explanation=explanation,
    )


@router.post("/flags", response_model=FlagResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.rate_limit_flags)
def create_flag(
    request: Request,
    payload: FlagRequest,
    session: Annotated[Session, Depends(get_session)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> FlagResponse:
    scan = session.exec(select(Scan).where(Scan.id == payload.scan_id)).first()
    if scan is None or (scan.user_id != current_user.id and current_user.role != "admin"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")

    flag = CommunityFlag(
        scan_id=scan.id,
        reporter_id=current_user.id,
        reason=payload.reason.strip(),
        status="pending",
    )
    session.add(flag)
    session.commit()
    session.refresh(flag)
    return FlagResponse(
        id=flag.id,
        scan_id=flag.scan_id,
        reason=flag.reason,
        status=flag.status,
    )


@router.get("/flags", response_model=list[FlagResponse])
def list_flags(
    session: Annotated[Session, Depends(get_session)],
    _admin: Annotated[User, Depends(require_admin)],
) -> list[FlagResponse]:
    flags = session.exec(select(CommunityFlag)).all()
    return [
        FlagResponse(
            id=f.id,
            scan_id=f.scan_id,
            reason=f.reason,
            status=f.status,
        )
        for f in flags
    ]


@router.patch("/flags/{flag_id}", response_model=FlagResponse)
def moderate_flag(
    flag_id: UUID,
    payload: FlagModerationRequest,
    session: Annotated[Session, Depends(get_session)],
    _admin: Annotated[User, Depends(require_admin)],
) -> FlagResponse:
    flag = session.exec(select(CommunityFlag).where(CommunityFlag.id == flag_id)).first()
    if flag is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flag not found")

    flag.status = payload.status
    session.add(flag)
    session.commit()
    session.refresh(flag)
    return FlagResponse(
        id=flag.id,
        scan_id=flag.scan_id,
        reason=flag.reason,
        status=flag.status,
    )
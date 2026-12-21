from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlmodel import Session, col, select

from app.adapters.extraction import get_extraction_adapter
from app.api.deps import get_current_user, require_admin
from app.core.db import get_session
from app.core.security import hash_content
from app.models.entities import AnalysisResult, CommunityFlag, ScamSubmission, User
from app.services.analyzer import analyze_content

router = APIRouter(tags=["analysis"])


class AnalyzeRequest(BaseModel):
    input_type: Literal["text", "url", "apk", "image"] = "text"
    content: str = Field(min_length=1, max_length=10000)


class AnalyzeResponse(BaseModel):
    submission_id: UUID
    content_hash: str
    risk_score: int
    verdict: str
    matched_rules: list[str]
    explanation: str


class FlagRequest(BaseModel):
    submission_id: UUID
    reason: str = Field(min_length=3, max_length=255)


class FlagResponse(BaseModel):
    id: UUID
    submission_id: UUID
    reason: str
    status: str


class FlagModerationRequest(BaseModel):
    status: Literal["verified", "dismissed"]


@router.post("/analyze", response_model=AnalyzeResponse, status_code=status.HTTP_201_CREATED)
def analyze_submission(
    payload: AnalyzeRequest,
    session: Annotated[Session, Depends(get_session)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AnalyzeResponse:
    adapter = get_extraction_adapter()
    extracted = adapter.extract_text(payload.content)
    content_hash = hash_content(extracted)
    preview = extracted[:280]

    submission = ScamSubmission(
        user_id=current_user.id,
        input_type=payload.input_type,
        content_hash=content_hash,
        extracted_preview=preview,
    )
    session.add(submission)
    session.flush()

    engine_out = analyze_content(extracted, input_type=payload.input_type)
    result = AnalysisResult(
        submission_id=submission.id,
        risk_score=engine_out["risk_score"],
        verdict=engine_out["verdict"],
        matched_rules=",".join(engine_out["matched_rules"]),
        explanation=engine_out["explanation"],
    )
    session.add(result)
    session.commit()
    session.refresh(submission)

    return AnalyzeResponse(
        submission_id=submission.id,
        content_hash=submission.content_hash,
        risk_score=result.risk_score,
        verdict=result.verdict,
        matched_rules=engine_out["matched_rules"],
        explanation=result.explanation,
    )


@router.post("/flags", response_model=FlagResponse, status_code=status.HTTP_201_CREATED)
def create_flag(
    payload: FlagRequest,
    session: Annotated[Session, Depends(get_session)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> FlagResponse:
    submission = session.exec(
        select(ScamSubmission).where(ScamSubmission.id == payload.submission_id)
    ).first()
    if submission is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found")

    flag = CommunityFlag(
        submission_id=submission.id,
        reporter_id=current_user.id,
        reason=payload.reason.strip(),
        status="pending",
    )
    session.add(flag)
    session.commit()
    session.refresh(flag)
    return FlagResponse(
        id=flag.id,
        submission_id=flag.submission_id,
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
            submission_id=f.submission_id,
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
        submission_id=flag.submission_id,
        reason=flag.reason,
        status=flag.status,
    )

class SubmissionHistoryItem(BaseModel):
    submission_id: UUID
    input_type: str
    content_hash: str
    extracted_preview: str
    risk_score: int
    verdict: str
    matched_rules: list[str]
    explanation: str
    created_at: datetime


@router.get("/submissions", response_model=list[SubmissionHistoryItem])
def list_my_submissions(
    session: Annotated[Session, Depends(get_session)],
    current_user: Annotated[User, Depends(get_current_user)],
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> list[SubmissionHistoryItem]:
    rows = session.exec(
        select(ScamSubmission, AnalysisResult)
        .join(AnalysisResult, col(AnalysisResult.submission_id) == col(ScamSubmission.id))
        .where(ScamSubmission.user_id == current_user.id)
        .order_by(col(ScamSubmission.created_at).desc())
        .limit(limit)
    ).all()

    return [
        SubmissionHistoryItem(
            submission_id=submission.id,
            input_type=submission.input_type,
            content_hash=submission.content_hash,
            extracted_preview=submission.extracted_preview,
            risk_score=result.risk_score,
            verdict=result.verdict,
            matched_rules=[rule for rule in result.matched_rules.split(",") if rule],
            explanation=result.explanation,
            created_at=submission.created_at,
        )
        for submission, result in rows
    ]
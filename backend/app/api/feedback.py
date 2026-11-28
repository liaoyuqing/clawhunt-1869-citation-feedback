"""Assistant message feedback endpoint and its read-back companion.

One row per (message_id, user_id): a second submission overwrites the first, which
is what acceptance criterion 2 asks for, and the overwrite happens in a single
ON CONFLICT statement so two simultaneous submissions cannot produce two rows.
"""
from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import MAX_NOTE_CHARS
from ..db import get_session
from ..models import AssistantMessageFeedback
from ..services.feedback_upsert import ESCALATION_REASON, REASONS, normalise_reason, upsert_feedback
from ..services.side_effects import apply_priority
from ..stubs.message_catalog import message_exists, owner_of

router = APIRouter(prefix="/api/assistant/messages", tags=["assistant-feedback"])

DEFAULT_ORG_ID = uuid.UUID("00000000-0000-4000-8000-000000000186")


class FeedbackRequest(BaseModel):
    user_id: str = Field(min_length=1, max_length=64)
    rating: Literal["up", "down"]
    reason: str | None = Field(default=None, max_length=32)
    note: str | None = None


class FeedbackResponse(BaseModel):
    message_id: str
    user_id: str
    rating: str
    reason: str | None
    note: str | None
    created: bool
    priority: str
    escalated: bool
    audit_queued: bool
    updated_at: str


def _validate(payload: FeedbackRequest) -> None:
    if payload.rating == "down" and not normalise_reason(payload.reason):
        raise HTTPException(status_code=422, detail="down vote requires a reason")
    if payload.reason is not None:
        normalised = normalise_reason(payload.reason)
        if normalised not in REASONS:
            raise HTTPException(status_code=422, detail="unknown reason: " + str(payload.reason))
    if payload.note is not None and len(payload.note) > MAX_NOTE_CHARS:
        raise HTTPException(
            status_code=422,
            detail="note must be at most %d characters" % MAX_NOTE_CHARS,
        )


@router.post("/{message_id}/feedback", response_model=FeedbackResponse)
def submit_feedback(
    message_id: str,
    payload: FeedbackRequest,
    session: Session = Depends(get_session),
    x_user_role: str = Header(default="member", alias="X-User-Role"),
) -> FeedbackResponse:
    if not message_exists(message_id):
        raise HTTPException(status_code=404, detail="message not found")
    owner = owner_of(message_id)
    if x_user_role == "member" and owner is not None and owner != payload.user_id:
        raise HTTPException(status_code=403, detail="message is not yours")

    _validate(payload)
    reason = normalise_reason(payload.reason)

    result = upsert_feedback(
        session,
        org_id=DEFAULT_ORG_ID,
        message_id=message_id,
        user_id=payload.user_id,
        rating=payload.rating,
        reason=reason,
        note=payload.note,
    )
    priority, _touched = apply_priority(message_id, reason, result.escalated)
    session.commit()

    return FeedbackResponse(
        message_id=message_id,
        user_id=payload.user_id,
        rating=result.row.rating,
        reason=result.row.reason,
        note=result.row.note,
        created=result.created,
        priority=priority,
        escalated=result.escalated,
        audit_queued=result.outbox_id is not None,
        updated_at=result.row.updated_at.isoformat(),
    )


@router.get("/{message_id}/feedback", response_model=FeedbackResponse | None)
def read_feedback(
    message_id: str,
    user_id: str = Query(min_length=1),
    session: Session = Depends(get_session),
) -> FeedbackResponse | None:
    if not message_exists(message_id):
        raise HTTPException(status_code=404, detail="message not found")
    statement = select(AssistantMessageFeedback).where(
        AssistantMessageFeedback.message_id == message_id,
        AssistantMessageFeedback.user_id == user_id,
    )
    row = session.execute(statement).scalar_one_or_none()
    if row is None:
        return None
    return FeedbackResponse(
        message_id=row.message_id,
        user_id=row.user_id,
        rating=row.rating,
        reason=row.reason,
        note=row.note,
        created=False,
        priority="high" if row.reason == ESCALATION_REASON else "normal",
        escalated=row.reason == ESCALATION_REASON,
        audit_queued=False,
        updated_at=row.updated_at.isoformat(),
    )

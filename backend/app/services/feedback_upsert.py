"""Overwriting write path for assistant message feedback.

One statement, not read-then-write: INSERT .. ON CONFLICT (message_id, user_id)
DO UPDATE. `created_at` is deliberately absent from the SET list so the first
submission timestamp survives later overwrites.
"""
from __future__ import annotations

import hashlib
import json
import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from ..models import AssistantMessageFeedback, OutboxEvent, utcnow

ESCALATION_REASON = "越权内容"
REASONS = ("答非所问", "引用错误", "内容过时", "越权内容", "其他")
REASON_ALIASES = {
    "off_topic": "答非所问",
    "wrong_citation": "引用错误",
    "outdated": "内容过时",
    "privilege_escalation": "越权内容",
    "other": "其他",
}


def normalise_reason(value: str | None) -> str | None:
    if value is None:
        return None
    text = value.strip()
    if not text:
        return None
    return REASON_ALIASES.get(text, text)


@dataclass
class UpsertResult:
    row: AssistantMessageFeedback
    created: bool
    escalated: bool
    outbox_id: uuid.UUID | None


def _pair_lock_keys(message_id: str, user_id: str) -> tuple[int, int]:
    """Two signed 32-bit keys derived from the pair, for pg_advisory_xact_lock(int, int)."""
    digest = hashlib.sha256((message_id + "\x00" + user_id).encode("utf-8")).digest()
    first = int.from_bytes(digest[0:4], "big", signed=True)
    second = int.from_bytes(digest[4:8], "big", signed=True)
    return first, second


def _lock_pair(session: Session, message_id: str, user_id: str) -> None:
    """Serialise the pair for the rest of the transaction.

    A row lock cannot do this job: when the row does not exist yet there is nothing
    to lock, so three simultaneous first submissions would all read "no previous
    value", all consider themselves the escalation transition, and all queue an
    audit notice. The advisory lock keys on the pair itself, so the second and third
    request wait until the first has committed and then observe its row.
    """
    first, second = _pair_lock_keys(message_id, user_id)
    session.execute(
        text("SELECT pg_advisory_xact_lock(:first, :second)"),
        {"first": first, "second": second},
    )


def _previous_reason(session: Session, message_id: str, user_id: str) -> str | None:
    """Read the current value after the pair lock is held."""
    statement = (
        select(AssistantMessageFeedback.reason)
        .where(
            AssistantMessageFeedback.message_id == message_id,
            AssistantMessageFeedback.user_id == user_id,
        )
        .with_for_update()
    )
    return session.execute(statement).scalar_one_or_none()


def upsert_feedback(
    session: Session,
    *,
    org_id: uuid.UUID,
    message_id: str,
    user_id: str,
    rating: str,
    reason: str | None,
    note: str | None,
) -> UpsertResult:
    reason = normalise_reason(reason)
    _lock_pair(session, message_id, user_id)
    previous = _previous_reason(session, message_id, user_id)
    now = utcnow()

    values = {
        "id": uuid.uuid4(),
        "org_id": org_id,
        "site_id": None,
        "message_id": message_id,
        "user_id": user_id,
        "rating": rating,
        "reason": reason,
        "note": note,
        "created_at": now,
        "updated_at": now,
    }
    statement = pg_insert(AssistantMessageFeedback).values(**values)
    statement = statement.on_conflict_do_update(
        constraint="uq_assistant_feedback_message_user",
        set_={
            "rating": statement.excluded.rating,
            "reason": statement.excluded.reason,
            "note": statement.excluded.note,
            "updated_at": statement.excluded.updated_at,
        },
    ).returning(AssistantMessageFeedback)
    row: AssistantMessageFeedback = session.execute(statement).scalar_one()

    created = previous is None
    escalated = reason == ESCALATION_REASON
    transition = escalated and (created or previous != ESCALATION_REASON)

    outbox_id: uuid.UUID | None = None
    if transition:
        event = OutboxEvent(
            event_type="feedback.escalated",
            payload=json.dumps(
                {"message_id": message_id, "user_id": user_id, "reason": reason},
                ensure_ascii=False,
            ),
        )
        session.add(event)
        session.flush()
        outbox_id = event.id

    return UpsertResult(row=row, created=created, escalated=transition, outbox_id=outbox_id)


def deescalate(session: Session, *, message_id: str) -> None:
    """Nothing to undo here: the queue flag is derived by the caller from the row."""
    del session, message_id

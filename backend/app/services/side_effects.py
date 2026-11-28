"""Side effects of a feedback submission, split into an inline part and a queued part.

Inline: the review queue priority flag, which is a fast local write and must be
visible before the response returns.
Queued: the audit notification, which goes through the outbox table so a slow
notification channel cannot make the user wait.
"""
from __future__ import annotations

import json
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import OutboxEvent, utcnow
from ..stubs.audit import audit
from ..stubs.review_queue import review_queue
from .feedback_upsert import ESCALATION_REASON

MAX_ATTEMPTS = 3


@dataclass
class SideEffectReport:
    priority: str
    priority_updated: bool
    audit_notified: bool


def apply_priority(message_id: str, reason: str | None, escalated_now: bool) -> tuple[str, bool]:
    """Keep the flag on while the current reason is escalation; drop it when it changes back.

    `escalated_now` marks the transition (first escalation, or a return to it); a
    repeated submission with the same reason must not touch the queue a second time,
    otherwise holding down the button would flood the queue with identical updates.

    Returns (priority_now, whether the queue stub was touched).
    """
    is_escalation_now = reason == ESCALATION_REASON
    if is_escalation_now:
        if escalated_now:
            review_queue.set_priority(message_id, "high", reason or "")
            return "high", True
        return review_queue.priority_of(message_id), False
    if review_queue.priority_of(message_id) == "high":
        review_queue.set_priority(message_id, "normal", reason or "")
        return "normal", True
    return review_queue.priority_of(message_id), False


def pending_events(session: Session, limit: int = 50) -> list[OutboxEvent]:
    statement = (
        select(OutboxEvent)
        .where(OutboxEvent.dispatched_at.is_(None), OutboxEvent.failed_at.is_(None))
        .order_by(OutboxEvent.created_at)
        .limit(limit)
    )
    return list(session.execute(statement).scalars())


def dispatch_once(session: Session) -> int:
    """Drain the outbox. Slow or failing channels retry with backoff, then give up.

    A permanent failure marks the event instead of raising, so one bad event cannot
    block the rest of the queue.
    """
    dispatched = 0
    for event in pending_events(session):
        payload = json.loads(event.payload)
        event.attempts += 1
        try:
            audit.notify_audit_role(payload)
        except Exception:  # noqa: BLE001 - the stub may raise; the queue must survive it
            if event.attempts >= MAX_ATTEMPTS:
                event.failed_at = utcnow()
            continue
        event.dispatched_at = utcnow()
        dispatched += 1
    session.commit()
    return dispatched


def escalation_payload(message_id: str, user_id: str, reason: str) -> dict:
    return {"message_id": message_id, "user_id": user_id, "reason": reason}


def is_escalation(reason: str | None) -> bool:
    return reason == ESCALATION_REASON

"""The outbox worker is the only place a slow audit channel can hurt, and it retries."""
from __future__ import annotations

from sqlalchemy import select

from app.models import OutboxEvent
from app.services.side_effects import MAX_ATTEMPTS, dispatch_once
from app.stubs.audit import audit
from tests.helpers import post_feedback


def test_failing_channel_retries_then_marks_the_event(client, session):
    post_feedback(client, reason="越权内容")

    original = audit.notify_audit_role

    def always_fails(payload):
        raise RuntimeError("channel down")

    audit.notify_audit_role = always_fails  # type: ignore[assignment]
    try:
        for _ in range(MAX_ATTEMPTS):
            assert dispatch_once(session) == 0
    finally:
        audit.notify_audit_role = original  # type: ignore[assignment]

    event = session.execute(select(OutboxEvent)).scalar_one()
    assert event.attempts == MAX_ATTEMPTS
    assert event.failed_at is not None
    assert audit.calls == []


def test_one_bad_event_does_not_block_the_next_one(client, session):
    post_feedback(client, reason="越权内容")
    post_feedback(client, message_id="msg-0003", reason="越权内容")

    original = audit.notify_audit_role
    seen: list[str] = []

    def fail_first(payload):
        if not seen:
            seen.append(payload["message_id"])
            raise RuntimeError("first one is unhealthy")
        return original(payload)

    audit.notify_audit_role = fail_first  # type: ignore[assignment]
    try:
        processed = dispatch_once(session)
    finally:
        audit.notify_audit_role = original  # type: ignore[assignment]

    assert processed == 1
    assert len(audit.calls) == 1
    events = list(session.execute(select(OutboxEvent)).scalars())
    assert sum(1 for event in events if event.dispatched_at is not None) == 1

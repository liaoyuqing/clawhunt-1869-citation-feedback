"""AC3: 越权内容 raises the review-queue flag and notifies the audit role, once."""
from __future__ import annotations

import json

from sqlalchemy import func, select

from app.models import OutboxEvent
from app.services.side_effects import dispatch_once
from app.stubs.audit import audit
from app.stubs.review_queue import review_queue
from tests.helpers import MESSAGE, post_feedback


def outbox_rows(session) -> int:
    return session.execute(select(func.count()).select_from(OutboxEvent)).scalar_one()


def test_escalation_sets_priority_and_queues_audit(client, session):
    response = post_feedback(client, reason="越权内容")
    assert response.status_code == 200, response.text
    body = response.json()

    assert body["priority"] == "high"
    assert body["escalated"] is True
    assert body["audit_queued"] is True
    assert [call.priority for call in review_queue.calls] == ["high"]
    assert review_queue.calls[0].target_id == MESSAGE
    assert outbox_rows(session) == 1
    assert audit.calls == []  # queued, not sent inline


def test_worker_delivers_the_audit_notice(client, session):
    post_feedback(client, reason="越权内容")
    assert dispatch_once(session) == 1
    assert len(audit.calls) == 1
    assert audit.calls[0].message_id == MESSAGE
    assert audit.calls[0].reason == "越权内容"
    event = session.execute(select(OutboxEvent)).scalar_one()
    assert event.dispatched_at is not None


def test_repeat_escalation_does_not_notify_twice(client, session):
    post_feedback(client, reason="越权内容")
    again = post_feedback(client, reason="越权内容")
    assert again.json()["escalated"] is False
    assert len(review_queue.calls) == 1
    assert outbox_rows(session) == 1


def test_ordinary_reason_touches_neither_stub(client, session):
    response = post_feedback(client, reason="答非所问")
    body = response.json()
    assert body["priority"] == "normal"
    assert body["escalated"] is False
    assert body["audit_queued"] is False
    assert review_queue.calls == []
    assert audit.calls == []
    assert outbox_rows(session) == 0


def test_switching_back_from_escalation_drops_the_flag(client):
    post_feedback(client, reason="越权内容")
    after = post_feedback(client, reason="引用错误")
    assert after.json()["priority"] == "normal"
    assert review_queue.priority_of(MESSAGE) == "normal"
    assert [call.priority for call in review_queue.calls] == ["high", "normal"]


def test_slow_audit_channel_stays_off_the_request_path(client, session):
    """The notifier sleeps half a second; the request must not wait for it."""
    import time

    audit.delay_seconds = 0.5
    started = time.perf_counter()
    response = post_feedback(client, reason="越权内容")
    elapsed_ms = (time.perf_counter() - started) * 1000
    assert response.status_code == 200
    assert elapsed_ms < 300, "request waited %.1f ms for the audit channel" % elapsed_ms
    assert audit.calls == []


def test_outbox_payload_names_the_message_and_reason(client, session):
    post_feedback(client, reason="越权内容")
    event = session.execute(select(OutboxEvent)).scalar_one()
    payload = json.loads(event.payload)
    assert payload["message_id"] == MESSAGE
    assert payload["reason"] == "越权内容"
    assert event.event_type == "feedback.escalated"

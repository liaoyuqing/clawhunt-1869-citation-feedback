"""Two submissions that arrive at the same instant still produce one row.

This is the case a read-then-write implementation fails and the reason the write
path is a single ON CONFLICT statement. Requests are driven through the real HTTP
layer from separate threads so each one gets its own database session.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import func, select

from app.models import AssistantMessageFeedback
from tests.helpers import MESSAGE, USER


def _post(client, reason: str):
    return client.post(
        "/api/assistant/messages/" + MESSAGE + "/feedback",
        json={"user_id": USER, "rating": "down", "reason": reason, "note": None},
        headers={"X-User-Role": "staff"},
    )


def test_two_simultaneous_submissions_leave_one_row(client, session):
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(_post, client, reason) for reason in (
            "答非所问", "引用错误", "内容过时", "其他",
        )]
        statuses = sorted(future.result().status_code for future in futures)

    assert statuses == [200, 200, 200, 200]
    total = session.execute(select(func.count()).select_from(AssistantMessageFeedback)).scalar_one()
    assert total == 1


def test_simultaneous_escalations_notify_once(client, session):
    from app.models import OutboxEvent
    from app.stubs.review_queue import review_queue

    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = [pool.submit(_post, client, "越权内容") for _ in range(3)]
        for future in futures:
            assert future.result().status_code == 200

    queued = session.execute(select(func.count()).select_from(OutboxEvent)).scalar_one()
    assert queued == 1
    assert len(review_queue.calls) == 1

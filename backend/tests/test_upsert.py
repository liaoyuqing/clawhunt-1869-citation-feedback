"""AC2: two submissions from the same user on the same message leave exactly one row."""
from __future__ import annotations

from sqlalchemy import func, select

from app.models import AssistantMessageFeedback
from tests.helpers import MESSAGE, USER, post_feedback, rows


def count_rows(session) -> int:
    return session.execute(select(func.count()).select_from(AssistantMessageFeedback)).scalar_one()


def test_second_submission_overwrites_the_first(client, session):
    first = post_feedback(client, reason="答非所问")
    assert first.status_code == 200, first.text
    second = post_feedback(client, reason="引用错误")
    assert second.status_code == 200, second.text

    assert count_rows(session) == 1
    stored = session.execute(select(AssistantMessageFeedback)).scalar_one()
    assert stored.reason == "引用错误"
    assert second.json()["created"] is False


def test_created_at_survives_the_overwrite(client, session):
    post_feedback(client, reason="答非所问")
    created_before = session.execute(select(AssistantMessageFeedback.created_at)).scalar_one()
    post_feedback(client, rating="up", reason=None)
    stored = session.execute(select(AssistantMessageFeedback)).scalar_one()
    assert stored.created_at == created_before
    assert stored.updated_at >= stored.created_at
    assert stored.rating == "up" and stored.reason is None


def test_five_clicks_still_one_row(client, session):
    for index in range(5):
        reason = "答非所问" if index % 2 == 0 else "内容过时"
        assert post_feedback(client, reason=reason).status_code == 200
    assert count_rows(session) == 1
    stored = session.execute(select(AssistantMessageFeedback)).scalar_one()
    assert stored.reason == "答非所问"


def test_unique_index_rejects_a_raw_duplicate_insert(client, session):
    """The rule lives in the database: a plain second INSERT must be refused."""
    post_feedback(client, reason="答非所问")
    stored = session.execute(select(AssistantMessageFeedback)).scalar_one()
    duplicate = AssistantMessageFeedback(
        org_id=stored.org_id,
        message_id=stored.message_id,
        user_id=stored.user_id,
        rating="down",
        reason="其他",
    )
    session.add(duplicate)
    try:
        session.commit()
    except Exception as error:  # IntegrityError from the unique constraint
        session.rollback()
        assert "uq_assistant_feedback_message_user" in str(error)
    else:
        raise AssertionError("duplicate row was accepted; the unique key is missing")
    assert count_rows(session) == 1


def test_other_user_gets_its_own_row(client, session):
    assert post_feedback(client, reason="答非所问").status_code == 200
    assert post_feedback(client, user_id="user-2002", reason="引用错误").status_code == 200
    assert count_rows(session) == 2


def test_same_user_other_message_gets_its_own_row(client, session):
    assert post_feedback(client, reason="答非所问").status_code == 200
    assert post_feedback(client, message_id="msg-0002", reason="引用错误").status_code == 200
    assert count_rows(session) == 2


def test_read_back_returns_the_last_value(client):
    post_feedback(client, reason="答非所问")
    post_feedback(client, reason="内容过时")
    response = rows(client)
    assert response.status_code == 200
    assert response.json()["reason"] == "内容过时"


def test_rating_flip_up_down_up_keeps_one_row(client, session):
    post_feedback(client, rating="up", reason=None)
    post_feedback(client, rating="down", reason="引用错误")
    final = post_feedback(client, rating="down", reason="内容过时")
    assert final.status_code == 200
    assert count_rows(session) == 1
    assert final.json()["rating"] == "down"

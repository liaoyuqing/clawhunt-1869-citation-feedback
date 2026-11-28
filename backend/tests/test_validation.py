"""Input rules: reasons are a closed set and the note has a hard ceiling."""
from __future__ import annotations

from sqlalchemy import func, select

from app.models import AssistantMessageFeedback
from tests.helpers import post_feedback


def count_rows(session) -> int:
    return session.execute(select(func.count()).select_from(AssistantMessageFeedback)).scalar_one()


def test_note_of_exactly_200_chars_is_accepted(client):
    response = post_feedback(client, reason="其他", note="补" * 200)
    assert response.status_code == 200, response.text
    assert len(response.json()["note"]) == 200


def test_note_of_201_chars_is_rejected_and_not_stored(client, session):
    response = post_feedback(client, reason="其他", note="补" * 201)
    assert response.status_code == 422
    assert count_rows(session) == 0


def test_note_of_201_emoji_chars_is_rejected(client, session):
    response = post_feedback(client, reason="其他", note="🙂" * 201)
    assert response.status_code == 422
    assert count_rows(session) == 0


def test_unknown_reason_is_rejected(client, session):
    response = post_feedback(client, reason="随便写的")
    assert response.status_code == 422
    assert count_rows(session) == 0


def test_down_vote_without_reason_is_rejected(client):
    response = post_feedback(client, rating="down", reason=None)
    assert response.status_code == 422


def test_every_documented_reason_is_accepted(client):
    for reason in ("答非所问", "引用错误", "内容过时", "越权内容", "其他"):
        response = post_feedback(client, reason=reason)
        assert response.status_code == 200, reason + ": " + response.text


def test_unknown_message_answers_404(client, session):
    response = post_feedback(client, message_id="msg-9999", reason="其他")
    assert response.status_code == 404
    assert count_rows(session) == 0


def test_member_cannot_post_feedback_on_someone_elses_message(client, session):
    response = post_feedback(client, user_id="user-9999", reason="其他", role="member")
    assert response.status_code == 403
    assert count_rows(session) == 0

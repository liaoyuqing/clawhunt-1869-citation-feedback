"""Shared request builders so each test states only what it is actually about."""
from __future__ import annotations

MESSAGE = "msg-0001"
USER = "user-1001"


def post_feedback(client, *, message_id: str = MESSAGE, user_id: str = USER, rating: str = "down", reason=None, note=None, role: str = "staff"):
    body = {"user_id": user_id, "rating": rating, "reason": reason, "note": note}
    return client.post(
        "/api/assistant/messages/" + message_id + "/feedback",
        json=body,
        headers={"X-User-Role": role},
    )


def rows(client, message_id: str = MESSAGE, user_id: str = USER):
    response = client.get(
        "/api/assistant/messages/" + message_id + "/feedback",
        params={"user_id": user_id},
    )
    return response

"""AC4 at the API boundary: a citation the caller may not read carries no snippet."""
from __future__ import annotations

from app.stubs.message_catalog import citations_of

PROTECTED = "季度分成按 7 比 3 结算"


def test_denied_citation_returns_no_snippet_and_no_protected_text(client):
    response = client.get("/api/assistant/messages/msg-0001/citations")
    assert response.status_code == 200
    raw = response.text
    assert PROTECTED not in raw

    body = response.json()
    denied = [item for item in body["citations"] if not item["can_view"]]
    assert len(denied) == 1
    assert denied[0]["snippet"] is None
    assert denied[0]["masked"] is True


def test_denied_citation_keeps_its_number_so_numbering_stays_continuous(client):
    body = client.get("/api/assistant/messages/msg-0001/citations").json()
    numbers = [item["ref_no"] for item in body["citations"]]
    assert numbers == [1, 2, 3, 4]
    assert body["total"] == 4
    assert body["masked"] == 1
    assert body["readable"] == 3


def test_readable_citations_still_carry_their_snippet(client):
    body = client.get("/api/assistant/messages/msg-0001/citations").json()
    readable = [item for item in body["citations"] if item["can_view"]]
    assert len(readable) == 3
    for item in readable:
        assert item["snippet"] and len(item["snippet"]) > 0
    joined = "".join(item["snippet"] for item in readable)
    expected = "".join(entry["snippet"] for entry in citations_of("msg-0001") if entry["can_view"])
    assert joined == expected


def test_newer_version_fields_are_passed_through(client):
    body = client.get("/api/assistant/messages/msg-0001/citations").json()
    newer = [item for item in body["citations"] if item["has_newer"]]
    assert len(newer) == 1
    assert newer[0]["ref_no"] == 2
    assert newer[0]["version"] == 2 and newer[0]["new_version"] == 3


def test_unknown_message_answers_404(client):
    assert client.get("/api/assistant/messages/msg-9999/citations").status_code == 404

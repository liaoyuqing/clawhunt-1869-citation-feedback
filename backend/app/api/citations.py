"""Citation payload for the source panel.

The visibility decision belongs to the citation service (S3-KB), but the trimming
has to happen here: if the snippet leaves this process, masking it in the browser is
decoration, not access control. A citation the caller may not read keeps its number,
title and category so the numbering stays continuous, loses the snippet entirely, and
is flagged `masked` so the panel can say so.
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..stubs.message_catalog import citations_of, message_exists

router = APIRouter(prefix="/api/assistant/messages", tags=["assistant-citations"])


class CitationOut(BaseModel):
    ref_no: int
    article_id: str
    title: str
    category: str
    version: int
    updated_at: str
    has_newer: bool = False
    new_version: int | None = None
    can_view: bool
    masked: bool = False
    snippet: str | None = None


class CitationListOut(BaseModel):
    message_id: str
    total: int
    readable: int
    masked: int
    citations: list[CitationOut] = Field(default_factory=list)


@router.get("/{message_id}/citations", response_model=CitationListOut)
def list_citations(message_id: str) -> CitationListOut:
    if not message_exists(message_id):
        raise HTTPException(status_code=404, detail="message not found")

    raw = citations_of(message_id)
    items: list[CitationOut] = []
    for entry in raw:
        can_view = bool(entry.get("can_view", True))
        items.append(
            CitationOut(
                ref_no=int(entry["ref_no"]),
                article_id=str(entry["article_id"]),
                title=str(entry["title"]),
                category=str(entry["category"]),
                version=int(entry["version"]),
                updated_at=str(entry["updated_at"]),
                has_newer=bool(entry.get("has_newer", False)),
                new_version=entry.get("new_version"),
                can_view=can_view,
                masked=not can_view,
                snippet=str(entry["snippet"]) if can_view else None,
            )
        )

    masked = sum(1 for item in items if item.masked)
    return CitationListOut(
        message_id=message_id,
        total=len(items),
        readable=len(items) - masked,
        masked=masked,
        citations=items,
    )

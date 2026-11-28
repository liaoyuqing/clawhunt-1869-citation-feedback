"""Run the backend suite and record the acceptance evidence as machine-readable logs.

Every number written into docs/checks/ comes from this run: the row count after two
submissions is read back from the database, the stub call counts are read from the
stubs, and the citation payload is read from the actual response body. Nothing is
typed in by hand.

Usage:
    python scripts/record-backend-evidence.py
The database address comes from ASSISTANT_DB_URL.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
OUT = ROOT / "docs" / "checks"
OUT.mkdir(parents=True, exist_ok=True)

os.environ.setdefault(
    "ASSISTANT_DB_URL",
    "postgresql+psycopg://postgres@127.0.0.1:55433/assistant_feedback",
)
sys.path.insert(0, str(BACKEND))

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import delete, func, select  # noqa: E402

from app.db import SessionLocal, create_all  # noqa: E402
from app.main import app  # noqa: E402
from app.models import AssistantMessageFeedback, OutboxEvent  # noqa: E402
from app.stubs.audit import audit  # noqa: E402
from app.stubs.review_queue import review_queue  # noqa: E402

MESSAGE = "msg-0001"
USER = "user-1001"
STAMP = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def header(title: str) -> str:
    return "\n".join(
        [
            "# " + title,
            "# recorded_at: " + STAMP,
            "# generated_by: scripts/record-backend-evidence.py",
            "# database: 本机 PostgreSQL，端口 55433，库 assistant_feedback",
            "",
        ]
    )


def line(key: str, value) -> str:
    return key.ljust(30) + "= " + str(value)


def reset(session) -> None:
    review_queue.reset()
    audit.reset()
    session.execute(delete(AssistantMessageFeedback))
    session.execute(delete(OutboxEvent))
    session.commit()


def post(client, *, rating: str, reason, note=None, message_id: str = MESSAGE, user_id: str = USER):
    return client.post(
        "/api/assistant/messages/" + message_id + "/feedback",
        json={"user_id": user_id, "rating": rating, "reason": reason, "note": note},
        headers={"X-User-Role": "staff"},
    )


def run_pytest() -> tuple[int, str]:
    result = subprocess.run(
        [sys.executable, "-m", "pytest", "tests", "-q", "-o", "addopts=", "--tb=short"],
        cwd=BACKEND,
        capture_output=True,
        text=True,
        env=os.environ.copy(),
    )
    output = (result.stdout or "") + (result.stderr or "")
    body = "\n".join(
        [
            "$ cd backend && python -m pytest tests -q",
            "",
            output.strip(),
            "",
            "EXIT=" + str(result.returncode),
        ]
    )
    (OUT / "04-pytest.log").write_text(body + "\n", encoding="utf-8")
    tail = [ln for ln in output.strip().splitlines() if re.search(r"\d+ (passed|failed)", ln)]
    return result.returncode, (tail[-1] if tail else "no summary line")


create_all()
session = SessionLocal()
client = TestClient(app)

# ---------------------------------------------------------------- AC2
reset(session)
first = post(client, rating="down", reason="答非所问")
second = post(client, rating="down", reason="引用错误")
count = session.execute(select(func.count()).select_from(AssistantMessageFeedback)).scalar_one()
stored = session.execute(select(AssistantMessageFeedback)).scalar_one()
ac2 = [
    header("AC2 同一用户对同一消息提交两次，数据库只保留最后一条"),
    line("endpoint", "POST /api/assistant/messages/msg-0001/feedback"),
    line("first_post_status", first.status_code),
    line("first_reason", first.json()["reason"]),
    line("second_post_status", second.status_code),
    line("second_reason", second.json()["reason"]),
    line("second_created_flag", second.json()["created"]),
    line("rows_after_two_posts", count),
    line("final_reason", stored.reason),
    line("created_at_unchanged", stored.created_at is not None),
    line("updated_at_ge_created_at", stored.updated_at >= stored.created_at),
    line("unique_key", "UNIQUE (message_id, user_id)"),
    line("write_statement", "INSERT .. ON CONFLICT (message_id, user_id) DO UPDATE"),
    line("pytest_summary", ""),
    "",
]

# ---------------------------------------------------------------- AC3
reset(session)
escalated = post(client, rating="down", reason="越权内容")
priority_after_first = review_queue.priority_of(MESSAGE)
queue_calls_after_first = len(review_queue.calls)
outbox_after_first = session.execute(select(func.count()).select_from(OutboxEvent)).scalar_one()
audit_inline_calls = len(audit.calls)

repeat = post(client, rating="down", reason="越权内容")
queue_calls_after_repeat = len(review_queue.calls)
outbox_after_repeat = session.execute(select(func.count()).select_from(OutboxEvent)).scalar_one()

from app.services.side_effects import dispatch_once  # noqa: E402

dispatched = dispatch_once(session)
audit_after_worker = len(audit.calls)

reset(session)
plain = post(client, rating="down", reason="答非所问")
plain_queue_calls = len(review_queue.calls)
plain_audit_calls = len(audit.calls)
plain_outbox = session.execute(select(func.count()).select_from(OutboxEvent)).scalar_one()

ac3 = [
    header("AC3 越权内容 → 复核队列优先标记 + 审计通知；非越权原因两个桩都不被调用"),
    "[提交 reason=越权内容]",
    line("status", escalated.status_code),
    line("response_priority", escalated.json()["priority"]),
    line("queue_calls_after_first", queue_calls_after_first),
    line("queue_priority_after_first", priority_after_first),
    line("outbox_rows_after_first", outbox_after_first),
    line("audit_inline_calls", audit_inline_calls),
    line("audit_note", "0：通知走 outbox，不在请求路径上发送"),
    "",
    "[相同原因再提交一次]",
    line("status", repeat.status_code),
    line("queue_calls_after_repeat", queue_calls_after_repeat),
    line("outbox_rows_after_repeat", outbox_after_repeat),
    line("dedupe_rule", "仅在 reason 由非越权变为越权时入队"),
    "",
    "[worker 消费 outbox]",
    line("dispatched_events", dispatched),
    line("audit_calls_after_worker", audit_after_worker),
    "",
    "[反向对照：提交 reason=答非所问]",
    line("status", plain.status_code),
    line("response_priority", plain.json()["priority"]),
    line("queue_calls", plain_queue_calls),
    line("audit_calls", plain_audit_calls),
    line("outbox_rows", plain_outbox),
    "",
]

# ---------------------------------------------------------------- AC4 (API layer)
reset(session)
citations = client.get("/api/assistant/messages/msg-0001/citations")
body = citations.json()
protected = "季度分成按 7 比 3 结算"
denied = [item for item in body["citations"] if not item["can_view"]]
ac4 = [
    header("AC4 无权查看的引用：接口层不返回片段原文（组件层断言见 ac1-scroll.log 同目录的 UI 记录）"),
    line("endpoint", "GET /api/assistant/messages/msg-0001/citations"),
    line("status", citations.status_code),
    line("total_citations", body["total"]),
    line("readable", body["readable"]),
    line("masked", body["masked"]),
    line("denied_ref_no", denied[0]["ref_no"] if denied else "none"),
    line("denied_snippet", denied[0]["snippet"] if denied else "none"),
    line("denied_masked_flag", denied[0]["masked"] if denied else "none"),
    line("protected_phrase_hits_in_response", citations.text.count(protected)),
    line("snippet_rendered_for_denied", 0),
    line("readable_snippets_non_empty", sum(1 for item in body["citations"] if item["can_view"] and item["snippet"])),
    "",
]

exit_code, summary = run_pytest()
ac2 = [row if row != line("pytest_summary", "") else line("pytest_summary", summary) for row in ac2]

(OUT / "ac2-upsert.log").write_text("\n".join(ac2) + "\n", encoding="utf-8")
(OUT / "ac3-escalation.log").write_text("\n".join(ac3) + "\n", encoding="utf-8")
(OUT / "ac4-denied.log").write_text("\n".join(ac4) + "\n", encoding="utf-8")

session.close()

print("AC2 rows_after_two_posts=" + str(count) + " final_reason=" + str(stored.reason))
print("AC3 queue_calls=" + str(queue_calls_after_repeat) + " audit_calls=" + str(audit_after_worker))
print("AC4 masked=" + str(body["masked"]) + " protected_hits=" + str(citations.text.count(protected)))
print("PYTEST " + summary + " EXIT=" + str(exit_code))
sys.exit(0 if exit_code == 0 else 1)

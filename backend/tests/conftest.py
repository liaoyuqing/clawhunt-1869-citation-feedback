"""Test harness: a real PostgreSQL 16 database, created and truncated per test.

The uniqueness rule under test is a database constraint, so the tests talk to a
real server rather than SQLite: SQLite would answer the same query differently and
`ON CONFLICT (message_id, user_id)` needs the real index to be worth anything.

Set ASSISTANT_DB_URL to point at the test database. The default matches the
cluster that `scripts/start-test-db.sh` starts on port 55433.
"""
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

os.environ.setdefault(
    "ASSISTANT_DB_URL",
    "postgresql+psycopg://postgres@127.0.0.1:55433/assistant_feedback",
)

from app.db import SessionLocal, create_all, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.stubs.audit import audit  # noqa: E402
from app.stubs.review_queue import review_queue  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _schema():
    create_all()
    yield


@pytest.fixture(autouse=True)
def _clean():
    review_queue.reset()
    audit.reset()
    with engine.begin() as connection:
        connection.execute(text("TRUNCATE assistant_message_feedback, assistant_feedback_outbox"))
    yield
    review_queue.reset()
    audit.reset()


@pytest.fixture()
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

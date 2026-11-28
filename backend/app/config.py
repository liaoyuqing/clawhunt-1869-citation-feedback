"""Runtime configuration. Every value comes from the environment; nothing is written down."""
import os

DATABASE_URL = os.environ.get(
    "ASSISTANT_DB_URL",
    "postgresql+psycopg://postgres@127.0.0.1:55433/assistant_feedback",
)
MAX_NOTE_CHARS = int(os.environ.get("ASSISTANT_NOTE_MAX_CHARS", "200"))

"""Audit notification stub (the real delivery channel is out of scope for this order)."""
import time
from dataclasses import dataclass, field


@dataclass
class AuditNotice:
    message_id: str
    reason: str
    user_id: str


@dataclass
class AuditStub:
    calls: list[AuditNotice] = field(default_factory=list)
    delay_seconds: float = 0.0

    def notify_audit_role(self, payload: dict) -> AuditNotice:
        if self.delay_seconds:
            time.sleep(self.delay_seconds)
        notice = AuditNotice(
            message_id=str(payload.get("message_id", "")),
            reason=str(payload.get("reason", "")),
            user_id=str(payload.get("user_id", "")),
        )
        self.calls.append(notice)
        return notice

    def reset(self) -> None:
        self.calls.clear()
        self.delay_seconds = 0.0


audit = AuditStub()

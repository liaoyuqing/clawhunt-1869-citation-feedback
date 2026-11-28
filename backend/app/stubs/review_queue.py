"""Review queue stub (module S5-GW owns the real queue).

records every priority update so a test can assert exactly what was sent.
"""
from dataclasses import dataclass, field


@dataclass
class PriorityUpdate:
    target_id: str
    priority: str
    reason: str


@dataclass
class ReviewQueueStub:
    calls: list[PriorityUpdate] = field(default_factory=list)
    _priority: dict[str, str] = field(default_factory=dict)

    def set_priority(self, target_id: str, priority: str, reason: str = "") -> PriorityUpdate:
        update = PriorityUpdate(target_id=target_id, priority=priority, reason=reason)
        self.calls.append(update)
        self._priority[target_id] = priority
        return update

    def priority_of(self, target_id: str) -> str:
        return self._priority.get(target_id, "normal")

    def reset(self) -> None:
        self.calls.clear()
        self._priority.clear()


review_queue = ReviewQueueStub()

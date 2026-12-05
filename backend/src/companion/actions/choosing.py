import re
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime

from companion.actions.when import same_clock

_ORDINALS = {
    "first": 0,
    "earlier": 0,
    "earliest": 0,
    "second": 1,
    "third": 2,
    "last": -1,
    "later": -1,
    "latest": -1,
}
_EVERY = re.compile(r"\b(both|all)\b")
_KEEP = re.compile(r"\bkeep\b")
_REMOVE = re.compile(r"\b(remove|drop|delete|cancel)\b")


@dataclass(frozen=True, slots=True)
class ReminderChoice:
    reminder_ids: tuple[uuid.UUID, ...]
    to: str | None
    keep: bool


def picked(said: str, moments: Sequence[datetime]) -> list[int]:
    text = said.lower()
    by_time = [index for index, moment in enumerate(moments) if same_clock(text, moment)]
    if by_time:
        return by_time
    for word, index in _ORDINALS.items():
        if re.search(rf"\b{word}\b", text) and index < len(moments):
            return [index % len(moments)]
    return list(range(len(moments))) if _EVERY.search(text) else []


def wants_to_keep(said: str, *, asked_which_to_keep: bool = False) -> bool:
    text = said.lower()
    if _KEEP.search(text):
        return True
    return asked_which_to_keep and not _REMOVE.search(text)

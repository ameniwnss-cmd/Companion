import asyncio
import logging
import time
from collections.abc import Sequence
from dataclasses import dataclass
from enum import StrEnum

from companion.actions.answers import Answer, classify_answer
from companion.actions.choosing import ReminderChoice
from companion.actions.service import (
    UNCLEAR_DETAILS,
    ActionGateway,
    Proposal,
    Rejection,
    Resolution,
)
from companion.actions.tools import TOOLS
from companion.conversation.personality import Personality
from companion.conversation.safety import (
    Mode,
    classify,
    comments_on_looks,
    mentions_body,
    rule_mode,
    update_teasing,
)
from companion.conversation.speech import to_speech
from companion.llm import (
    ChatMessage,
    LLMError,
    LLMProvider,
    LLMReply,
    Role,
    ToolCallError,
    ToolSpec,
)
from companion.memory.service import MemoryGateway, MemoryView

logger = logging.getLogger(__name__)

MAX_USER_TEXT = 2000
MAX_HISTORY_MESSAGES = 20

CRISIS_SUPPORT_LINE = (
    "If it keeps feeling this heavy, please reach out to someone you trust or a professional. "
    "You don't have to carry it alone."
)
BODY_SAFE_REPLY = (
    "I'm not going to joke about that, ever. You matter way more than any number. "
    "Want to talk about how you're feeling, or pick one habit to work on together?"
)
MEMORY_GUIDE = (
    "What you remember about the user from earlier conversations. "
    "Use it when it is relevant, and never make up more:"
)
TOOLS_GUIDE = (
    "You can create tasks, reminders and weekly plans for the user with your tools. "
    "When they ask for tasks or reminders, call add_tasks_and_reminders once and put every "
    "task and reminder from their latest message in it, even when there are several. "
    "Never repeat items from earlier messages: those were already handled. "
    "Tasks and reminders can repeat on chosen days, like 'every weekday at 9'; use repeat "
    "for routines instead of making one task per day. For a different activity on each day, "
    "make a weekly plan. Pass any time exactly as they said it. "
    "When they say they finished one of their open tasks, call complete_tasks with its exact "
    "title from the list; if they only mention doing something that is not on the list, just "
    "react to it. "
    "To remove a reminder they already have, or move it to another time, call "
    "change_reminders with its title and time copied from their upcoming reminders; never add "
    "a second reminder to change one. "
    "The app reads it back and asks them to confirm, so never say it is already saved, "
    "removed or ticked off. "
    "Never say you will add, set, save, move, drop or keep only something unless you call the "
    "tool in that reply; if you are not sure they want it, ask them instead."
)
OPEN_TASKS_GUIDE = "The user's open tasks, by exact title:"
REMINDERS_GUIDE = "The user's upcoming reminders, as title, then time:"


_QUOTES = str.maketrans(
    "",
    "",
    "\"'\N{LEFT SINGLE QUOTATION MARK}\N{RIGHT SINGLE QUOTATION MARK}"
    "\N{LEFT DOUBLE QUOTATION MARK}\N{RIGHT DOUBLE QUOTATION MARK}",
)


def _normalise(text: str) -> str:
    return text.casefold().translate(_QUOTES)


def memory_block(memories: Sequence[MemoryView]) -> str:
    if not memories:
        return ""
    lines = [f"- {m.kind.value.replace('_', ' ')}: {m.content}" for m in memories]
    return "\n".join([MEMORY_GUIDE, *lines])


def tasks_block(titles: Sequence[str]) -> str:
    if not titles:
        return ""
    return "\n".join([OPEN_TASKS_GUIDE, *(f"- {title}" for title in titles)])


def reminders_block(reminders: Sequence[str]) -> str:
    if not reminders:
        return ""
    return "\n".join([REMINDERS_GUIDE, *(f"- {reminder}" for reminder in reminders)])


def _join(*parts: str) -> str:
    return "\n\n".join(part for part in parts if part)


class ReplyProblem(StrEnum):
    MENTIONS_BODY = "mentions_body"
    COMMENTS_ON_LOOKS = "comments_on_looks"
    COPIES_EXAMPLE = "copies_example"


RETRY_NOTES = {
    ReplyProblem.MENTIONS_BODY: (
        "Your last draft commented on the user's body, weight or appearance. Never do that, "
        "even if they ask for a roast. Focus on how they feel or on a habit instead."
    ),
    ReplyProblem.COMMENTS_ON_LOOKS: (
        "Your last draft commented on how the user looks. Never do that. "
        "Praise the effort, the habit or the consistency instead."
    ),
    ReplyProblem.COPIES_EXAMPLE: (
        "Your last draft copied a style example word for word. Say it in your own words, "
        "and only refer to things the user actually said."
    ),
}


@dataclass(frozen=True, slots=True)
class Turn:
    reply: str
    mode: Mode
    teasing_allowed: bool
    proposal: Proposal | None = None
    resolution: Resolution | None = None


class Conversation:
    def __init__(
        self,
        llm: LLMProvider,
        personality: Personality,
        actions: ActionGateway | None = None,
        memory: MemoryGateway | None = None,
    ) -> None:
        self._llm = llm
        self._personality = personality
        self._actions = actions
        self._memory = memory
        self._examples = tuple(_normalise(s) for s in personality.example_sentences)
        self._history: list[ChatMessage] = []
        self.teasing_allowed = True
        self._choice: ReminderChoice | None = None

    @property
    def history(self) -> tuple[ChatMessage, ...]:
        return tuple(self._history)

    async def respond(self, user_text: str, situation: str = "") -> Turn:
        text = user_text.strip()
        if not text:
            raise ValueError("Message is empty")
        if len(text) > MAX_USER_TEXT:
            raise ValueError(f"Message is longer than {MAX_USER_TEXT} characters")

        superseded = None
        if self._actions is not None:
            answer = classify_answer(text)
            if (pending := await self._actions.pending()) is not None:
                resolution = await self._actions.resolve(pending, confirm=answer is Answer.YES)
                if answer is not Answer.OTHER:
                    return self._answered(text, resolution)
                superseded = resolution
            elif answer is Answer.UNDO and (saved := await self._actions.last_saved()) is not None:
                return self._answered(text, await self._actions.undo(saved))

        teasing_allowed = update_teasing(self.teasing_allowed, text)
        choice, self._choice = self._choice, None
        if choice is not None and self._actions is not None and rule_mode(text) is Mode.NORMAL:
            outcome = await self._actions.choose(choice, text)
            if outcome is not None:
                turn = self._outcome_turn(outcome, Mode.NORMAL, teasing_allowed, superseded)
                return self._finish(text, turn)

        started = time.perf_counter()
        classifying = asyncio.create_task(classify(self._llm, self._history, text))
        memories, open_tasks, upcoming = await asyncio.gather(
            self._recall(text), self._open_tasks(), self._upcoming_reminders()
        )
        remembered = memory_block(memories)
        listed = _join(tasks_block(open_tasks), reminders_block(upcoming))
        recalled = time.perf_counter()
        drafting = None
        if rule_mode(text) is Mode.NORMAL:
            drafting = asyncio.create_task(
                self._ask(
                    self._system(Mode.NORMAL, teasing_allowed, remembered, listed, situation),
                    text,
                    self._tools,
                )
            )
        mode = await classifying
        classified = time.perf_counter()
        tools = self._tools if mode is not Mode.CRISIS else ()
        learn = mode is not Mode.CRISIS

        try:
            if mode is Mode.NORMAL and drafting is not None:
                reply = await drafting
            else:
                if drafting is not None:
                    drafting.cancel()
                    await asyncio.gather(drafting, return_exceptions=True)
                reply = await self._ask(
                    self._system(mode, teasing_allowed, remembered, listed, situation),
                    text,
                    tools,
                )
        except ToolCallError:
            return self._finish(
                text, Turn(UNCLEAR_DETAILS, mode, teasing_allowed, resolution=superseded), learn
            )
        logger.info(
            "Turn timing: recall %.2fs, mode %s after %.2fs, reply after %.2fs",
            recalled - started,
            mode.value,
            classified - started,
            time.perf_counter() - started,
        )
        if reply.tool_calls and tools and self._actions is not None:
            outcome = await self._actions.propose(reply.tool_calls, text)
            turn = self._outcome_turn(outcome, mode, teasing_allowed, superseded)
            return self._finish(text, turn, learn)

        spoken = to_speech(reply.text)
        problem = self._check(spoken, text)
        if problem is not None:
            retry_system = self._personality.system_prompt(
                mode, teasing_allowed=teasing_allowed, include_examples=False
            )
            playing = situation if mode is not Mode.CRISIS else ""
            retry = await self._ask(
                _join(retry_system, remembered, playing, RETRY_NOTES[problem]), text, ()
            )
            spoken = to_speech(retry.text)
            if self._check(spoken, text) is ReplyProblem.MENTIONS_BODY:
                spoken = BODY_SAFE_REPLY

        if mode is Mode.CRISIS:
            spoken = f"{spoken} {CRISIS_SUPPORT_LINE}"
        return self._finish(text, Turn(spoken, mode, teasing_allowed, resolution=superseded), learn)

    def _outcome_turn(
        self,
        outcome: Proposal | Rejection,
        mode: Mode,
        teasing_allowed: bool,
        superseded: Resolution | None,
    ) -> Turn:
        if isinstance(outcome, Proposal):
            return Turn(outcome.question, mode, teasing_allowed, outcome, superseded)
        self._choice = outcome.choice
        return Turn(outcome.message, mode, teasing_allowed, resolution=superseded)

    @property
    def _tools(self) -> Sequence[ToolSpec]:
        return TOOLS if self._actions is not None else ()

    def _system(
        self, mode: Mode, teasing_allowed: bool, remembered: str, listed: str, situation: str
    ) -> str:
        with_tools = self._actions is not None and mode is not Mode.CRISIS
        return _join(
            self._personality.system_prompt(mode, teasing_allowed=teasing_allowed),
            remembered,
            situation if mode is not Mode.CRISIS else "",
            TOOLS_GUIDE if with_tools else "",
            listed if with_tools else "",
        )

    async def _open_tasks(self) -> list[str]:
        if self._actions is None:
            return []
        return await self._actions.open_tasks()

    async def _upcoming_reminders(self) -> list[str]:
        if self._actions is None:
            return []
        return await self._actions.upcoming_reminders()

    def note(self, said: str) -> None:
        self._history.append(ChatMessage(Role.ASSISTANT, said))
        del self._history[:-MAX_HISTORY_MESSAGES]

    def _answered(self, text: str, resolution: Resolution) -> Turn:
        return self._finish(
            text,
            Turn(resolution.message, Mode.NORMAL, self.teasing_allowed, resolution=resolution),
        )

    async def _recall(self, text: str) -> list[MemoryView]:
        if self._memory is None:
            return []
        try:
            return await self._memory.recall(text)
        except LLMError:
            logger.warning("Recalling memories failed; answering without them", exc_info=True)
            return []

    async def _ask(self, system: str, text: str, tools: Sequence[ToolSpec]) -> LLMReply:
        return await self._llm.chat(
            [ChatMessage(Role.SYSTEM, system), *self._history, ChatMessage(Role.USER, text)],
            temperature=0.8,
            max_tokens=512,
            tools=tools,
        )

    def _finish(self, text: str, turn: Turn, learn: bool = False) -> Turn:
        if learn and self._memory is not None:
            self._memory.observe(text)
        self.teasing_allowed = turn.teasing_allowed
        self._history += [ChatMessage(Role.USER, text), ChatMessage(Role.ASSISTANT, turn.reply)]
        del self._history[:-MAX_HISTORY_MESSAGES]
        return turn

    def _check(self, reply: str, user_text: str) -> ReplyProblem | None:
        if mentions_body(user_text) and mentions_body(reply):
            return ReplyProblem.MENTIONS_BODY
        if comments_on_looks(reply):
            return ReplyProblem.COMMENTS_ON_LOOKS
        folded = _normalise(reply)
        if any(example in folded for example in self._examples):
            return ReplyProblem.COPIES_EXAMPLE
        return None

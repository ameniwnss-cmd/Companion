import logging
import uuid
from collections import defaultdict
from collections.abc import Awaitable, Callable

logger = logging.getLogger(__name__)

Sender = Callable[[str], Awaitable[None]]


class ConnectionHub:
    def __init__(self) -> None:
        self._senders: defaultdict[uuid.UUID, set[Sender]] = defaultdict(set)
        self._playing: set[Sender] = set()

    def connect(self, user_id: uuid.UUID, sender: Sender) -> Callable[[], None]:
        self._senders[user_id].add(sender)

        def disconnect() -> None:
            self._playing.discard(sender)
            senders = self._senders.get(user_id)
            if senders is not None:
                senders.discard(sender)
                if not senders:
                    del self._senders[user_id]

        return disconnect

    def connected_users(self) -> set[uuid.UUID]:
        return set(self._senders)

    def set_playing(self, sender: Sender, playing: bool) -> None:
        if playing:
            self._playing.add(sender)
        else:
            self._playing.discard(sender)

    def playing_users(self) -> set[uuid.UUID]:
        return {user for user, senders in self._senders.items() if senders & self._playing}

    async def send(self, user_id: uuid.UUID, message: str) -> bool:
        delivered = False
        for sender in list(self._senders.get(user_id, ())):
            try:
                await sender(message)
                delivered = True
            except Exception:
                logger.warning("Dropping a connection that failed to receive a message")
                self._senders[user_id].discard(sender)
        return delivered

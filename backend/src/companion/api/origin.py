from collections.abc import Awaitable, Callable

from fastapi import Request, Response, status
from fastapi.responses import JSONResponse

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def allowed_origin(origin: str | None, allowed: list[str]) -> bool:
    return origin is None or origin in allowed


async def reject_foreign_writes(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    allowed: list[str] = request.app.state.settings.cors_origins
    if request.method not in SAFE_METHODS and not allowed_origin(
        request.headers.get("origin"), allowed
    ):
        return JSONResponse({"detail": "Foreign origin"}, status.HTTP_403_FORBIDDEN)
    return await call_next(request)

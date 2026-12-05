import asyncio
import getpass

from pydantic import ValidationError

from companion.accounts.service import AccountError, AccountsService
from companion.api.auth import Registration
from companion.config import get_settings
from companion.db.session import create_engine, create_session_factory


async def claim(email: str, password: str, name: str) -> bool:
    settings = get_settings()
    engine = create_engine(settings.database_url)
    try:
        accounts = AccountsService(create_session_factory(engine))
        return await accounts.claim(settings.dev_user_email, email, password, name)
    finally:
        await engine.dispose()


def main() -> None:
    print("Give your existing quests and memories an account.")
    name = input("Your name: ").strip()
    email = input("Email: ").strip()
    password = getpass.getpass("Password (8+ characters, with a letter and a number): ")
    try:
        details = Registration(email=email, password=password, name=name)
    except ValidationError as exc:
        raise SystemExit("Give a name, a real email and a password.") from exc
    try:
        claimed = asyncio.run(claim(details.email, details.password, details.name))
    except AccountError as exc:
        raise SystemExit(str(exc) or "That email already has an account.") from exc
    print("Done. Sign in with that email." if claimed else "There is no unclaimed data.")


if __name__ == "__main__":
    main()

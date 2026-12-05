import getpass

import pytest

from companion.accounts import claim


def answer(monkeypatch: pytest.MonkeyPatch, name: str, email: str) -> list[tuple[str, str, str]]:
    asked = iter([name, email])
    claimed: list[tuple[str, str, str]] = []

    async def record(email: str, password: str, name: str) -> bool:
        claimed.append((email, password, name))
        return True

    monkeypatch.setattr("builtins.input", lambda _prompt: next(asked))
    monkeypatch.setattr(getpass, "getpass", lambda _prompt: "orbit-lamp-42")
    monkeypatch.setattr(claim, "claim", record)
    return claimed


def test_the_command_claims_with_the_answers(monkeypatch: pytest.MonkeyPatch) -> None:
    claimed = answer(monkeypatch, "Ada", "ada@example.com")

    claim.main()

    assert claimed == [("ada@example.com", "orbit-lamp-42", "Ada")]


def test_the_command_refuses_a_bad_email(monkeypatch: pytest.MonkeyPatch) -> None:
    claimed = answer(monkeypatch, "Ada", "nope")

    with pytest.raises(SystemExit):
        claim.main()

    assert claimed == []

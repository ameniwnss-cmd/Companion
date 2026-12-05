# 0011. Local accounts with a session cookie

- Status: Accepted

## Context

The app ran as one built-in user behind development-only routes. It needs real accounts that run
entirely on the owner's machine, with no identity provider or email service, and the voice
WebSocket must be protected as well as the HTTP API.

## Decision

- Email and password. Passwords follow simple rules checked in the form and again in the API, and
  are stored as Argon2id hashes.
- A random session token in an HttpOnly, SameSite=Lax cookie (Secure in production), valid for 14
  days. Only its SHA-256 hash is stored. Page scripts cannot read it, and the browser sends it
  with the WebSocket handshake, which a header-based token cannot do.
- Browsers attach cookies to requests from other pages, so writes and the WebSocket handshake are
  refused when their `Origin` is not an allowed frontend.
- The socket checks the session again before each message and each reminder, so signing out ends
  it. Changing the password ends every other session.
- Five wrong passwords lock an email for 15 minutes. The count lives in memory, as Redis is not
  used.
- Data created before accounts belongs to a user without a password. It can only be claimed from
  the command line, never by signing up with its address.

## Consequences

- No password reset and no email verification.
- The lock resets when the backend restarts and is not shared between processes. Both need
  revisiting before deployment, as does signing up being open to anyone who can reach the API.
- Typing to the companion stays a development tool behind `DEV_TEXT_CHANNEL`.

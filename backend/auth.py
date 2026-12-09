"""Demo login: password hashing (users.password_hash) and signed bearer tokens.

Standard library only. Passwords are stored as PBKDF2-SHA256 with a random
salt, never in plain text. A token is "<user_id>.<expires>.<signature>": the
signature is an HMAC of the first two parts with a server secret, so a client
cannot change the user_id without the server noticing. Nothing is stored for a
token; logout simply forgets it on the client.
"""

import hashlib
import hmac
import os
import secrets
import time

from dotenv import dotenv_values

from backend.config import ENV_PATH


ITERATIONS = 200_000
TOKEN_SECONDS = 12 * 60 * 60

# Optional AUTH_SECRET in backend/.env keeps logins valid across restarts.
# Without it a random secret is made per process: a restart just means logging in again.
SECRET = (os.environ.get("AUTH_SECRET")
          or dotenv_values(ENV_PATH, encoding="utf-8-sig").get("AUTH_SECRET")
          or secrets.token_hex(32)).encode()


def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${salt}${digest.hex()}"


def verify_password(password, stored):
    try:
        scheme, iterations, salt, expected = stored.split("$")
    except (AttributeError, ValueError):
        return False
    if scheme != "pbkdf2_sha256":
        return False
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), int(iterations))
    return hmac.compare_digest(digest.hex(), expected)


def _sign(payload):
    return hmac.new(SECRET, payload.encode(), hashlib.sha256).hexdigest()


def make_token(user_id, now=None):
    expires = int(now if now is not None else time.time()) + TOKEN_SECONDS
    payload = f"{user_id}.{expires}"
    return f"{payload}.{_sign(payload)}"


def read_token(token, now=None):
    """Return the user_id inside a valid, unexpired token, else None."""
    try:
        user_id, expires, signature = token.split(".")
        payload = f"{user_id}.{expires}"
        if not hmac.compare_digest(signature, _sign(payload)):
            return None
        if int(expires) < (now if now is not None else time.time()):
            return None
        return int(user_id)
    except (AttributeError, ValueError):
        return None

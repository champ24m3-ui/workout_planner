"""Add the two demo login accounts: python -m backend.seed_users

Safe to run more than once. It only INSERTs into `users` (or refreshes the
password hash if the username already exists). It never deletes, never drops,
and never touches any other table. Uses the database in backend/.env.

Only PBKDF2 hashes are stored here; the plain passwords are not in the repo.
"""

from sqlalchemy import text

from backend.config import Settings
from backend.database import create_database_engine


# username (stored in users.email, which is UNIQUE), display name, password hash
ACCOUNTS = (
    ("ajgas", "Ajgas",
     "pbkdf2_sha256$200000$cc133dca4ae3f94ac5118107b001bd14$"
     "707ff523da59acfaf0e40289ea2ab07ff9d62004e3860f3a599deb81d1e48376"),
    ("ping", "Ping",
     "pbkdf2_sha256$200000$1d59f919b26986e0205145006542f129$"
     "9c24760cd29d2e4ad7f594c31410d21d5bd65317d413509b4471324b07dee1e0"),
)

UPSERT_SQL = text(
    "INSERT INTO users (name, email, password_hash) VALUES (:name, :username, :password_hash) "
    "ON DUPLICATE KEY UPDATE password_hash = :password_hash"
)


def main():
    engine = create_database_engine(Settings.load())
    try:
        with engine.begin() as connection:  # both rows or neither
            for username, name, password_hash in ACCOUNTS:
                connection.execute(UPSERT_SQL, {"username": username, "name": name,
                                                "password_hash": password_hash})
            rows = connection.execute(text(
                "SELECT user_id, email FROM users WHERE email IN ('ajgas', 'ping') ORDER BY user_id"
            )).all()
    finally:
        engine.dispose()
    for user_id, username in rows:
        print(f"OK user_id={user_id} username={username}")


if __name__ == "__main__":
    main()

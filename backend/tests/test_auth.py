"""Login: password hashes, signed tokens, /auth endpoints and the 401 guard."""

import unittest
from unittest.mock import MagicMock

from sqlalchemy.exc import OperationalError

from backend.auth import TOKEN_SECONDS, hash_password, make_token, read_token, verify_password
from backend.tests.test_profile import client_with_database, profile_result, user_result


def login_row(row):
    result = MagicMock()
    result.mappings.return_value.one_or_none.return_value = row
    return result


def me_row(row):
    result = MagicMock()
    result.mappings.return_value.one.return_value = row
    return result


PING = {"user_id": 3, "username": "ping", "name": "Ping", "password_hash": hash_password("secret-pw")}


class PasswordAndTokenTests(unittest.TestCase):
    def test_hash_is_salted_and_verifies(self):
        # "pw-xyz" has non-hex letters, so it can never appear inside the hex hash by chance
        first, second = hash_password("pw-xyz"), hash_password("pw-xyz")
        self.assertNotEqual(first, second)  # random salt
        self.assertNotIn("pw-xyz", first)
        self.assertTrue(verify_password("pw-xyz", first))
        self.assertFalse(verify_password("pw-xyy", first))
        for stored in (None, "", "plain-text", "md5$1$x$y"):
            self.assertFalse(verify_password("pw-xyz", stored))

    def test_token_round_trip_tamper_and_expiry(self):
        token = make_token(3, now=1000)
        self.assertEqual(read_token(token, now=1000), 3)
        user_id, expires, signature = token.split(".")
        self.assertIsNone(read_token(f"2.{expires}.{signature}", now=1000))  # other user
        self.assertIsNone(read_token(f"{user_id}.{int(expires) + 999}.{signature}", now=1000))
        self.assertIsNone(read_token(token, now=1000 + TOKEN_SECONDS + 1))
        for bad in (None, "", "abc", "1.2", "a.b.c"):
            self.assertIsNone(read_token(bad))


class LoginEndpointTests(unittest.TestCase):
    def test_login_returns_token_for_that_user(self):
        with client_with_database(login_row(PING), logged_in=False) as (client, engine, conn):
            response = client.post("/auth/login", json={"username": "ping", "password": "secret-pw"})
            self.assertEqual(response.status_code, 200)
            body = response.json()
            self.assertEqual((body["user_id"], body["username"], body["name"]), (3, "ping", "Ping"))
            self.assertEqual(read_token(body["token"]), 3)
            self.assertNotIn("password", response.text)
            self.assertEqual(conn.execute.call_args.args[1], {"username": "ping"})
            engine.begin.assert_not_called()  # login only reads

    def test_wrong_password_and_unknown_user_look_the_same(self):
        for row, password in ((PING, "wrong"), (None, "secret-pw")):
            with self.subTest(row=row), client_with_database(login_row(row), logged_in=False) as (client, _, __):
                response = client.post("/auth/login", json={"username": "ping", "password": password})
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response.json(), {"detail": "Invalid username or password."})

    def test_invalid_login_body_and_database_down(self):
        with client_with_database(logged_in=False) as (client, engine, _):
            for body in ({}, {"username": "ping"}, {"username": "", "password": "x"},
                         {"username": "ping", "password": 5}, {"username": "a", "password": "b", "x": 1}):
                self.assertEqual(client.post("/auth/login", json=body).status_code, 422)
            engine.connect.assert_not_called()
        error = OperationalError("SELECT", {}, Exception("secret"))
        with client_with_database(error, logged_in=False) as (client, _, __):
            response = client.post("/auth/login", json={"username": "ping", "password": "x"})
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("secret", response.text)

    def test_me(self):
        with client_with_database(user_result(42), me_row({"user_id": 42, "username": "ajgas",
                                                           "name": "Ajgas"})) as (client, _, __):
            self.assertEqual(client.get("/auth/me").json(),
                             {"user_id": 42, "username": "ajgas", "name": "Ajgas"})


class GuardTests(unittest.TestCase):
    def test_every_api_needs_a_valid_token_before_any_sql(self):
        calls = [("get", "/profile"), ("patch", "/profile"), ("get", "/user-equipment"),
                 ("get", "/exercises"), ("get", "/programs"), ("post", "/programs/generate/preview"),
                 ("get", "/sessions"), ("get", "/body-measurements"), ("get", "/auth/me")]
        for header in (None, "Bearer nonsense", f"Token {make_token(42)}"):
            with client_with_database(logged_in=False) as (client, engine, conn):
                if header:
                    client.headers["Authorization"] = header
                for method, path in calls:
                    with self.subTest(header=header, path=path):
                        kwargs = {"json": {"days_per_week": 3}} if method == "patch" else {}
                        response = getattr(client, method)(path, **kwargs)
                        self.assertEqual(response.status_code, 401)
                        self.assertEqual(response.json(), {"detail": "Please log in."})
                conn.execute.assert_not_called()

    def test_token_user_is_the_one_queried(self):
        with client_with_database(user_result(3), profile_result(None), logged_in=False) as (client, _, conn):
            client.headers["Authorization"] = f"Bearer {make_token(3)}"
            client.get("/profile")
            self.assertEqual(conn.execute.call_args_list[0].args[1], {"user_id": 3})
            self.assertEqual(conn.execute.call_args_list[1].args[1], {"user_id": 3})

    def test_health_stays_public(self):
        with client_with_database(logged_in=False) as (client, _, __):
            self.assertEqual(client.get("/health").status_code, 200)


if __name__ == "__main__":
    unittest.main()

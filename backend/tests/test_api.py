import os
import tempfile

# окрема тимчасова база для тестів; задаємо до імпорту застосунку
_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["DATABASE_URL"] = f"sqlite:///{_db.name}"
os.environ["SECRET_KEY"] = "test-secret"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


def make_client() -> TestClient:
    return TestClient(app)


def register(c: TestClient, name: str = "pavlo", pw: str = "secret-password") -> str:
    r = c.post("/api/auth/register", json={"username": name, "password": pw})
    assert r.status_code == 201, r.text
    return r.json()["token"]


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health():
    with make_client() as c:
        assert c.get("/api/health").json() == {"status": "ok"}


def test_register_login_me():
    with make_client() as c:
        token = register(c, "user1")
        assert c.get("/api/auth/me", headers=auth(token)).json()["username"] == "user1"
        # те саме ім'я в іншому регістрі вважається зайнятим
        assert c.post("/api/auth/register", json={"username": "USER1", "password": "secret-password"}).status_code == 409
        ok = c.post("/api/auth/login", json={"username": "User1", "password": "secret-password"})
        assert ok.status_code == 200 and ok.json()["token"]
        bad = c.post("/api/auth/login", json={"username": "user1", "password": "wrong-password"})
        assert bad.status_code == 401


def test_validation():
    with make_client() as c:
        assert c.post("/api/auth/register", json={"username": "ab", "password": "secret-password"}).status_code == 422
        assert c.post("/api/auth/register", json={"username": "good_name", "password": "short"}).status_code == 422
        assert c.post("/api/auth/register", json={"username": "bad name!", "password": "secret-password"}).status_code == 422


def test_state_requires_auth():
    with make_client() as c:
        assert c.get("/api/state").status_code == 401
        assert c.get("/api/state", headers=auth("not-a-token")).status_code == 401


def test_state_versions_and_conflict():
    with make_client() as c:
        token = register(c, "user2")
        h = auth(token)
        empty = c.get("/api/state", headers=h).json()
        assert empty["version"] == 0 and empty["data"] is None

        r1 = c.put("/api/state", headers=h, json={"version": 0, "data": {"lines": [1, 2]}})
        assert r1.status_code == 200 and r1.json()["version"] == 1

        # другий пристрій досі думає, що версія 0 — отримує конфлікт
        stale = c.put("/api/state", headers=h, json={"version": 0, "data": {"lines": []}})
        assert stale.status_code == 409
        assert stale.json()["detail"]["version"] == 1

        r2 = c.put("/api/state", headers=h, json={"version": 1, "data": {"lines": [1, 2, 3], "текст": "ґєї"}})
        assert r2.json()["version"] == 2
        got = c.get("/api/state", headers=h).json()
        assert got["version"] == 2 and got["data"]["lines"] == [1, 2, 3] and got["data"]["текст"] == "ґєї"


def test_users_are_isolated():
    with make_client() as c:
        a, b = register(c, "alice"), register(c, "bob")
        c.put("/api/state", headers=auth(a), json={"version": 0, "data": {"who": "alice"}})
        assert c.get("/api/state", headers=auth(b)).json()["data"] is None


def test_cors_preflight():
    with make_client() as c:
        r = c.options(
            "/api/state",
            headers={"Origin": "https://spellrey.github.io", "Access-Control-Request-Method": "PUT",
                     "Access-Control-Request-Headers": "authorization,content-type"},
        )
        assert r.status_code == 200
        assert r.headers["access-control-allow-origin"] == "https://spellrey.github.io"

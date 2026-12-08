import os

os.environ.setdefault("SECRET_KEY", "test-secret")

from app.security import create_token, decode_token, hash_password, verify_password  # noqa: E402


def test_password_hash_roundtrip():
    h = hash_password("correct horse")
    assert h.startswith("scrypt$")
    assert verify_password("correct horse", h)
    assert not verify_password("wrong horse", h)
    # однакові паролі дають різні хеші завдяки солі
    assert hash_password("correct horse") != h


def test_garbage_hash_is_rejected():
    assert not verify_password("x", "not-a-hash")
    assert not verify_password("x", "bcrypt$1$2$3$4$5")


def test_token_roundtrip():
    t = create_token(42, "pavlo")
    assert decode_token(t) == 42
    assert decode_token(t + "x") is None
    assert decode_token("garbage") is None

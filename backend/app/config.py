"""Налаштування беруться зі змінних середовища (на Render їх задають у панелі)."""
import os
import secrets


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


class Settings:
    def __init__(self) -> None:
        # Без DATABASE_URL працюємо з локальною SQLite — зручно для розробки й тестів.
        self.database_url: str = os.getenv("DATABASE_URL", "sqlite:///./chess_trainer.db")
        # У продакшені SECRET_KEY обов'язковий; випадковий ключ годиться лише для локального запуску.
        self.secret_key: str = os.getenv("SECRET_KEY") or secrets.token_urlsafe(32)
        self.token_days: int = int(os.getenv("TOKEN_DAYS", "30"))
        self.allowed_origins: list[str] = [
            o.strip()
            for o in os.getenv(
                "ALLOWED_ORIGINS",
                "https://spellrey.github.io,http://localhost:8000,http://127.0.0.1:8000",
            ).split(",")
            if o.strip()
        ]
        # Після створення свого акаунта реєстрацію можна вимкнути: REGISTRATION_OPEN=false
        self.registration_open: bool = _bool("REGISTRATION_OPEN", True)
        self.max_state_bytes: int = int(os.getenv("MAX_STATE_MB", "8")) * 1024 * 1024


settings = Settings()

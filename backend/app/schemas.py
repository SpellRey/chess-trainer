"""Формати запитів і відповідей API (перевіряються Pydantic)."""
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)


class TokenOut(BaseModel):
    token: str
    username: str


class MeOut(BaseModel):
    username: str
    created_at: datetime


class StateOut(BaseModel):
    version: int
    updated_at: datetime | None
    data: dict[str, Any] | None


class StateIn(BaseModel):
    # версія, від якої клієнт рахував свої зміни
    version: int = Field(ge=0)
    data: dict[str, Any]


class StateSaved(BaseModel):
    version: int
    updated_at: datetime

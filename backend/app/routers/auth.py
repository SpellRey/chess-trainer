"""Реєстрація, вхід і дані про поточного користувача."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import get_current_user
from ..models import User
from ..schemas import Credentials, MeOut, TokenOut
from ..security import create_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


def _find(db: Session, username: str) -> User | None:
    # імена порівнюємо без урахування регістру: «Pavlo» і «pavlo» — той самий акаунт
    return db.scalar(select(User).where(func.lower(User.username) == username.lower()))


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(body: Credentials, db: Session = Depends(get_db)) -> TokenOut:
    if not settings.registration_open:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Реєстрацію на цьому сервері вимкнено")
    if _find(db, body.username):
        raise HTTPException(status.HTTP_409_CONFLICT, "Таке ім'я вже зайняте")
    user = User(username=body.username, password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # два одночасні запити з однаковим іменем
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Таке ім'я вже зайняте") from None
    db.refresh(user)
    return TokenOut(token=create_token(user.id, user.username), username=user.username)


@router.post("/login", response_model=TokenOut)
def login(body: Credentials, db: Session = Depends(get_db)) -> TokenOut:
    user = _find(db, body.username)
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Невірне ім'я або пароль")
    return TokenOut(token=create_token(user.id, user.username), username=user.username)


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(get_current_user)) -> MeOut:
    return MeOut(username=user.username, created_at=user.created_at)

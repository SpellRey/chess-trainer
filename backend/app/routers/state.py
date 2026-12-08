"""Збереження й отримання даних застосунку.

Захист від перезапису: клієнт надсилає версію, від якої він рахував зміни.
Якщо на сервері вже новіша версія (інший пристрій встиг зберегти), повертаємо 409,
і клієнт спершу забирає свіжі дані, об'єднує їх зі своїми та пробує ще раз.
"""
import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import get_current_user
from ..models import State, User, utcnow
from ..schemas import StateIn, StateOut, StateSaved

router = APIRouter(prefix="/state", tags=["state"])


@router.get("", response_model=StateOut)
def get_state(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> StateOut:
    st = db.get(State, user.id)
    if st is None:
        return StateOut(version=0, updated_at=None, data=None)
    return StateOut(version=st.version, updated_at=st.updated_at, data=json.loads(st.data))


@router.put("", response_model=StateSaved)
def put_state(body: StateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> StateSaved:
    raw = json.dumps(body.data, ensure_ascii=False, separators=(",", ":"))
    if len(raw.encode()) > settings.max_state_bytes:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Забагато даних для збереження")

    # with_for_update блокує рядок до кінця транзакції (у PostgreSQL),
    # щоб два одночасні збереження не отримали однакову версію
    st = db.get(State, user.id, with_for_update=True)
    current = st.version if st else 0
    if body.version != current:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail={"message": "На сервері новіша версія даних", "version": current},
        )
    now = utcnow()
    if st is None:
        st = State(user_id=user.id, version=1, data=raw, updated_at=now)
        db.add(st)
    else:
        st.version = current + 1
        st.data = raw
        st.updated_at = now
    db.commit()
    return StateSaved(version=st.version, updated_at=now)

"""Точка входу: uvicorn app.main:app"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .db import Base, engine
from .routers import auth, state


@asynccontextmanager
async def lifespan(app: FastAPI):
    # створюємо таблиці під час запуску, якщо їх ще немає
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Chess Trainer API",
    version="1.0.0",
    description="Синхронізація дебютного тренажера між пристроями.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_methods=["GET", "POST", "PUT", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def limit_body_size(request: Request, call_next):
    # відсікаємо завеликі запити ще до читання тіла
    length = request.headers.get("content-length")
    if length and length.isdigit() and int(length) > settings.max_state_bytes + 64 * 1024:
        return JSONResponse({"detail": "Забагато даних для збереження"}, status_code=413)
    return await call_next(request)


@app.get("/api/health", tags=["service"])
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(auth.router, prefix="/api")
app.include_router(state.router, prefix="/api")

from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.routes import auth, analyze
from app.core.db import check_db_connection, init_db


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="SafeReply LK API", lifespan=lifespan)
app.include_router(auth.router)
app.include_router(analyze.router)


@app.get("/health")
def health():
    if not check_db_connection():
        return {"status": "degraded", "db": "disconnected"}
    return {"status": "ok", "db": "connected"}
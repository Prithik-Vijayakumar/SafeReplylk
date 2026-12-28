from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api.routes import analyze, auth, history
from app.core.config import get_settings
from app.core.db import check_db_connection
from app.core.limiter import limiter

settings = get_settings()
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
API_V1_PREFIX = "/api/v1"

app = FastAPI(
    title=settings.app_name,
    version="0.2.0",
    debug=settings.debug,
    docs_url="/docs" if settings.enable_docs else None,
    redoc_url="/redoc" if settings.enable_docs else None,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


app.include_router(auth.router, prefix=API_V1_PREFIX)
app.include_router(analyze.router, prefix=API_V1_PREFIX)
app.include_router(history.router, prefix=API_V1_PREFIX)


@app.get("/health", tags=["Operations"])
def health_check() -> JSONResponse:
    db_ok = check_db_connection()
    if db_ok:
        return JSONResponse(status_code=200, content={"status": "ok", "db": "connected"})
    return JSONResponse(status_code=503, content={"status": "degraded", "db": "disconnected"})


assets_dir = STATIC_DIR / "assets"
if assets_dir.is_dir():
    app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str):
    if full_path == "api" or full_path.startswith("api/"):
        return JSONResponse(status_code=404, content={"detail": "Not found"})

    index_file = STATIC_DIR / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    return JSONResponse(status_code=404, content={"detail": "Frontend build not found"})
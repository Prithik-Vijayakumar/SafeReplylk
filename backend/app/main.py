from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import get_settings
from app.core.db import check_db_connection

settings = get_settings()
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

app = FastAPI(
    title=settings.app_name,
    version="0.1.0-dev",
    debug=settings.debug,
    docs_url="/docs" if settings.enable_docs else None,
    redoc_url="/redoc" if settings.enable_docs else None,
)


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
    if full_path.startswith("api/"):
        return JSONResponse(status_code=404, content={"detail": "Not found"})

    index_file = STATIC_DIR / "index.html"
    if not index_file.is_file():
        return JSONResponse(
            status_code=200,
            content={"service": settings.app_name, "status": "api_running_no_spa_build"},
        )

    static_root = STATIC_DIR.resolve()
    candidate = (STATIC_DIR / full_path).resolve()
    if full_path and candidate.is_relative_to(static_root) and candidate.is_file():
        return FileResponse(candidate)
    return FileResponse(index_file)
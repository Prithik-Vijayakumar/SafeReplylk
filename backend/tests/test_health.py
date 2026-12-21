from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_ok() -> None:
    with patch("app.main.check_db_connection", return_value=True):
        response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "db": "connected"}


def test_health_degraded() -> None:
    with patch("app.main.check_db_connection", return_value=False):
        response = client.get("/health")
    assert response.status_code == 503
    assert response.json() == {"status": "degraded", "db": "disconnected"}


def test_unknown_api_route_returns_404_json() -> None:
    response = client.get("/api/v1/does-not-exist")
    assert response.status_code == 404
    assert response.json() == {"detail": "Not found"}
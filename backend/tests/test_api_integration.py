from collections.abc import Generator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.engine import Engine
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

from app.core.config import get_settings
from app.core.db import get_session
from app.main import app
from app.models.entities import User


@pytest.fixture
def api_env(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[tuple[TestClient, Engine]]:
    monkeypatch.setenv("JWT_SECRET", "sr-lk-ci-jwt-9f8e7d6c5b4a3210fedcba987654")
    monkeypatch.setenv("HASH_PEPPER", "sr-lk-ci-pep-0123456789abcdef9876543210ab")
    if hasattr(get_settings, "cache_clear"):
        get_settings.cache_clear()

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(engine)

    def override_get_session() -> Generator[Session]:
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_session] = override_get_session
    client = TestClient(app)
    try:
        yield client, engine
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
        if hasattr(get_settings, "cache_clear"):
            get_settings.cache_clear()


def _register_and_login(client: TestClient, email: str, password: str) -> str:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": password,
            "privacy_notice_accepted": True,
        },
    )
    assert reg.status_code == 201
    assert reg.json()["privacy_notice_accepted_at"] is not None

    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200
    return login.json()["access_token"]


def test_security_headers_on_health(api_env: tuple[TestClient, Engine]) -> None:
    client, _ = api_env
    response = client.get("/health")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"


def test_auth_flow_and_duplicate_email(api_env: tuple[TestClient, Engine]) -> None:
    client, _ = api_env
    unauth = client.get("/api/v1/auth/me")
    assert unauth.status_code == 401

    no_consent = client.post(
        "/api/v1/auth/register",
        json={
            "email": "noconsent@example.com",
            "password": "StrongPass123!",
            "privacy_notice_accepted": False,
        },
    )
    assert no_consent.status_code == 422

    token = _register_and_login(client, "User@Example.com", "StrongPass123!")
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "email": "user@example.com",
            "password": "StrongPass123!",
            "privacy_notice_accepted": True,
        },
    )
    assert dup.status_code == 409

    bad_pw = client.post(
        "/api/v1/auth/login",
        json={"email": "user@example.com", "password": "WrongPassword!"},
    )
    assert bad_pw.status_code == 401

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "user@example.com"
    assert me.json()["role"] == "user"
    assert me.json()["privacy_notice_accepted_at"] is not None


def test_guest_analyze_masks_preview_and_does_not_persist(
    api_env: tuple[TestClient, Engine],
) -> None:
    client, _ = api_env
    response = client.post(
        "/api/v1/analyze",
        json={
            "input_type": "text",
            "content": "Your OTP is 482913. Call 077 123 4567 immediately.",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["scan_id"] is None
    assert "[OTP_REDACTED]" in data["sanitized_preview"]
    assert "[PHONE_REDACTED]" in data["sanitized_preview"]
    assert "482913" not in data["sanitized_preview"]


def test_analyze_and_flag_rbac(api_env: tuple[TestClient, Engine]) -> None:
    client, engine = api_env
    user_token = _register_and_login(client, "reporter@example.com", "StrongPass123!")
    user_headers = {"Authorization": f"Bearer {user_token}"}

    analyze_resp = client.post(
        "/api/v1/analyze",
        headers=user_headers,
        json={
            "input_type": "text",
            "content": "Urgent: BOC account suspended, share your OTP at http://verify-boc.xyz",
        },
    )
    assert analyze_resp.status_code == 201
    analysis = analyze_resp.json()
    assert analysis["scan_id"] is not None
    assert analysis["severity"] == "high_risk"
    assert "LK_OTP_REQUEST" in analysis["matched_rules"]

    missing_scan = client.post(
        "/api/v1/flags",
        headers=user_headers,
        json={"scan_id": str(uuid4()), "reason": "Nonexistent scan"},
    )
    assert missing_scan.status_code == 404

    flag_resp = client.post(
        "/api/v1/flags",
        headers=user_headers,
        json={"scan_id": analysis["scan_id"], "reason": "Fake BOC SMS"},
    )
    assert flag_resp.status_code == 201
    flag_id = flag_resp.json()["id"]
    assert flag_resp.json()["status"] == "pending"

    forbidden = client.get("/api/v1/flags", headers=user_headers)
    assert forbidden.status_code == 403

    _register_and_login(client, "admin@example.com", "AdminPass123!")
    with Session(engine) as session:
        admin_user = session.exec(select(User).where(User.email == "admin@example.com")).one()
        admin_user.role = "admin"
        session.add(admin_user)
        session.commit()

    admin_login = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminPass123!"},
    )
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    listed = client.get("/api/v1/flags", headers=admin_headers)
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    mod_resp = client.patch(
        f"/api/v1/flags/{flag_id}",
        headers=admin_headers,
        json={"status": "verified"},
    )
    assert mod_resp.status_code == 200
    assert mod_resp.json()["status"] == "verified"

    missing_flag = client.patch(
        f"/api/v1/flags/{uuid4()}",
        headers=admin_headers,
        json={"status": "dismissed"},
    )
    assert missing_flag.status_code == 404


def test_history_is_scoped_to_user_and_deletable(api_env: tuple[TestClient, Engine]) -> None:
    client, _ = api_env
    unauth = client.get("/api/v1/history")
    assert unauth.status_code == 401

    token_a = _register_and_login(client, "alice@example.com", "StrongPass123!")
    token_b = _register_and_login(client, "bob@example.com", "StrongPass123!")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    scan_a = client.post(
        "/api/v1/analyze",
        headers=headers_a,
        json={"input_type": "text", "content": "Urgent BOC OTP check"},
    )
    assert scan_a.status_code == 201
    scan_a_id = scan_a.json()["scan_id"]

    scan_b = client.post(
        "/api/v1/analyze",
        headers=headers_b,
        json={"input_type": "url", "content": "http://bit.ly/free-cash"},
    )
    assert scan_b.status_code == 201
    scan_b_id = scan_b.json()["scan_id"]

    history_a = client.get("/api/v1/history", headers=headers_a)
    assert history_a.status_code == 200
    body_a = history_a.json()
    assert body_a["total"] == 1
    assert len(body_a["items"]) == 1
    assert body_a["items"][0]["scan_id"] == scan_a_id
    assert isinstance(body_a["items"][0]["matched_rules"], list)

    history_b = client.get("/api/v1/history", headers=headers_b)
    assert history_b.status_code == 200
    body_b = history_b.json()
    assert body_b["total"] == 1
    assert body_b["items"][0]["scan_id"] == scan_b_id

    cross_get = client.get(f"/api/v1/history/{scan_b_id}", headers=headers_a)
    assert cross_get.status_code == 404

    del_resp = client.delete(f"/api/v1/history/{scan_a_id}", headers=headers_a)
    assert del_resp.status_code == 204

    after_del = client.get("/api/v1/history", headers=headers_a)
    assert after_del.status_code == 200
    assert after_del.json()["total"] == 0
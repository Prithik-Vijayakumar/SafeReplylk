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
    reg = client.post("/auth/register", json={"email": email, "password": password})
    assert reg.status_code == 201
    login = client.post("/auth/login", json={"email": email, "password": password})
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
    unauth = client.get("/auth/me")
    assert unauth.status_code == 401

    token = _register_and_login(client, "User@Example.com", "StrongPass123!")
    dup = client.post(
        "/auth/register",
        json={"email": "user@example.com", "password": "StrongPass123!"},
    )
    assert dup.status_code == 409

    bad_pw = client.post(
        "/auth/login",
        json={"email": "user@example.com", "password": "WrongPassword!"},
    )
    assert bad_pw.status_code == 401

    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "user@example.com"
    assert me.json()["role"] == "user"


def test_analyze_and_flag_rbac(api_env: tuple[TestClient, Engine]) -> None:
    client, engine = api_env
    user_token = _register_and_login(client, "reporter@example.com", "StrongPass123!")
    user_headers = {"Authorization": f"Bearer {user_token}"}

    analyze_resp = client.post(
        "/analyze",
        headers=user_headers,
        json={
            "input_type": "text",
            "content": "Urgent: BOC account suspended, share your OTP at http://verify-boc.xyz",
        },
    )
    assert analyze_resp.status_code == 201
    analysis = analyze_resp.json()
    assert analysis["verdict"] == "high_risk"
    assert "LK_OTP_REQUEST" in analysis["matched_rules"]

    missing_sub = client.post(
        "/flags",
        headers=user_headers,
        json={"submission_id": str(uuid4()), "reason": "Nonexistent submission"},
    )
    assert missing_sub.status_code == 404

    flag_resp = client.post(
        "/flags",
        headers=user_headers,
        json={"submission_id": analysis["submission_id"], "reason": "Fake BOC SMS"},
    )
    assert flag_resp.status_code == 201
    flag_id = flag_resp.json()["id"]
    assert flag_resp.json()["status"] == "pending"

    forbidden = client.get("/flags", headers=user_headers)
    assert forbidden.status_code == 403

    _register_and_login(client, "admin@example.com", "AdminPass123!")
    with Session(engine) as session:
        admin_user = session.exec(select(User).where(User.email == "admin@example.com")).one()
        admin_user.role = "admin"
        session.add(admin_user)
        session.commit()

    admin_login = client.post(
        "/auth/login",
        json={"email": "admin@example.com", "password": "AdminPass123!"},
    )
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    listed = client.get("/flags", headers=admin_headers)
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    mod_resp = client.patch(
        f"/flags/{flag_id}",
        headers=admin_headers,
        json={"status": "verified"},
    )
    assert mod_resp.status_code == 200
    assert mod_resp.json()["status"] == "verified"

    missing_flag = client.patch(
        f"/flags/{uuid4()}",
        headers=admin_headers,
        json={"status": "dismissed"},
    )
    assert missing_flag.status_code == 404

def test_submissions_history_is_scoped_to_user(api_env: tuple[TestClient, Engine]) -> None:
    client, _ = api_env
    unauth = client.get("/submissions")
    assert unauth.status_code == 401

    token_a = _register_and_login(client, "alice@example.com", "StrongPass123!")
    token_b = _register_and_login(client, "bob@example.com", "StrongPass123!")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    sub_a = client.post(
        "/analyze",
        headers=headers_a,
        json={"input_type": "text", "content": "Urgent BOC OTP check"},
    )
    assert sub_a.status_code == 201

    sub_b = client.post(
        "/analyze",
        headers=headers_b,
        json={"input_type": "url", "content": "http://bit.ly/free-cash"},
    )
    assert sub_b.status_code == 201

    history_a = client.get("/submissions", headers=headers_a)
    assert history_a.status_code == 200
    items_a = history_a.json()
    assert len(items_a) == 1
    assert items_a[0]["submission_id"] == sub_a.json()["submission_id"]
    assert items_a[0]["input_type"] == "text"
    assert isinstance(items_a[0]["matched_rules"], list)

    history_b = client.get("/submissions", headers=headers_b)
    assert history_b.status_code == 200
    items_b = history_b.json()
    assert len(items_b) == 1
    assert items_b[0]["submission_id"] == sub_b.json()["submission_id"]
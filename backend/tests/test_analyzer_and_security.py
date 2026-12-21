from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.services.analyzer import analyze_content


def test_otp_and_bank_spoof_scoring():
    result = analyze_content(
        "Urgent: BOC account suspended, share your OTP immediately",
        input_type="text",
    )
    assert result["risk_score"] >= 60
    assert result["verdict"] == "high_risk"
    assert "LK_OTP_REQUEST" in result["matched_rules"]


def test_clean_message_is_low_risk():
    result = analyze_content("Hey, are we still meeting for tea at 5?", input_type="text")
    assert result["risk_score"] < 30
    assert result["verdict"] == "low"


def test_apk_dangerous_permission():
    result = analyze_content(
        "Manifest includes READ_SMS and BIND_ACCESSIBILITY_SERVICE",
        input_type="apk",
    )
    assert result["verdict"] == "high_risk"


def test_password_and_jwt_roundtrip(monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "test-secret-key-for-unit-tests")
    monkeypatch.setenv("HASH_PEPPER", "test-pepper")
    hashed = hash_password("StrongPass123!")
    assert verify_password("StrongPass123!", hashed)
    assert not verify_password("WrongPass", hashed)

    token = create_access_token(subject="user-123", role="admin")
    claims = decode_access_token(token)
    assert claims["sub"] == "user-123"
    assert claims["role"] == "admin"
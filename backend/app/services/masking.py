import re

# Whitespace is collapsed to single spaces before running these patterns
# to keep regex matching linear-time and free of backtracking risk.
_OTP_RE = re.compile(
    r"\b(otp|pin|passcode|verification code|security code|code)"
    r"(: ?| ?= ?| ?- ?| is | )"
    r"(?:\d{4,8}|\d{3} \d{3})\b",
    re.IGNORECASE,
)

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")

_PHONE_RE = re.compile(
    r"(?<!\d)(?:\+94|0094|0)(?:[ -]?\d){9}(?!\d)"
    r"|(?<!\d)\+\d{1,3}(?:[ -]?\d){7,12}(?!\d)"
    r"|(?<!\d)7\d(?:[ -]?\d){7}(?!\d)"
)

_NUMBER_RE = re.compile(r"(?<!\d)\d(?:[ -]?\d){7,}(?!\d)")


def mask_preview(text: str, max_length: int = 280) -> str:
    """Return a whitespace-normalized, redacted preview capped at max_length."""
    normalized = " ".join(text.split())
    masked = _OTP_RE.sub(r"\1\2[OTP_REDACTED]", normalized)
    masked = _EMAIL_RE.sub("[EMAIL_REDACTED]", masked)
    masked = _PHONE_RE.sub("[PHONE_REDACTED]", masked)
    masked = _NUMBER_RE.sub("[NUMBER_REDACTED]", masked)

    if len(masked) <= max_length:
        return masked
    if max_length <= 3:
        return masked[:max_length]
    return f"{masked[: max_length - 3].rstrip()}..."
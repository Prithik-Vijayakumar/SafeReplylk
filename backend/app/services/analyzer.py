import json
import re
from pathlib import Path
from urllib.parse import urlparse

RULES_PATH = Path(__file__).resolve().parent.parent / "rules" / "scam_rules.json"
URL_REGEX = re.compile(r"https?://[^\s]+", re.IGNORECASE)


def _load_rules() -> dict:
    return json.loads(RULES_PATH.read_text(encoding="utf-8"))


def analyze_content(text: str, input_type: str = "text") -> dict:
    rules = _load_rules()
    lowered = text.lower()
    score = 0
    matched: list[str] = []
    reasons: list[str] = []

    for rule in rules["keywords"]:
        if re.search(rf"\b({rule['pattern']})\b", lowered):
            score += rule["weight"]
            matched.append(rule["id"])
            reasons.append(rule["label"])

    urls = URL_REGEX.findall(text)
    if input_type == "url" and not urls and "." in text:
        urls = [text if text.startswith("http") else f"http://{text}"]

    for raw_url in urls:
        parsed = urlparse(raw_url)
        host = (parsed.hostname or "").lower()
        if any(host.endswith(tld) for tld in rules["suspicious_tlds"]):
            score += 25
            matched.append("URL_SUSPICIOUS_TLD")
            reasons.append(f"Suspicious TLD detected: {host}")
        if host in rules["url_shorteners"]:
            score += 15
            matched.append("URL_SHORTENER")
            reasons.append(f"Shortened URL hides final destination: {host}")
        if re.fullmatch(r"\d{1,3}(\.\d{1,3}){3}", host):
            score += 30
            matched.append("URL_RAW_IP")
            reasons.append(f"Uses raw IP address instead of a domain: {host}")

    if input_type == "apk":
        for perm in rules["dangerous_apk_permissions"]:
            if perm.lower() in lowered:
                score += 30
                matched.append(f"APK_{perm}")
                reasons.append(f"Requests sensitive APK permission: {perm}")

    score = min(score, 100)
    if score >= 60:
        verdict = "high_risk"
    elif score >= 30:
        verdict = "suspicious"
    else:
        verdict = "low"

    return {
        "risk_score": score,
        "verdict": verdict,
        "matched_rules": sorted(set(matched)),
        "explanation": "; ".join(dict.fromkeys(reasons)) or "No known scam indicators matched.",
    }
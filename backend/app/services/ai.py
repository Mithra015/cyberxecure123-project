"""Optional AI-assisted explanation with a transparent local fallback."""

import logging

import httpx

from app.core.config import settings
from app.core.time import iso_utc, utcnow
from app.models import Threat

logger = logging.getLogger(__name__)


def local_analysis(threat: Threat) -> str:
    evidence = (
        f"Rule {threat.rule_id} observed {threat.event_count} matching event(s) "
        f"with confidence {threat.confidence:.0%} and risk score {threat.risk_score}/100."
    )
    verification = (
        "This is a behaviour indicator, not a confirmed compromise. "
        "Correlate it with host and authentication logs before declaring an incident."
    )
    steps = {
        "Port Scanning": (
            "1. Confirm the source host is authorized to run discovery tools.\n"
            "2. Review which destination ports and services responded.\n"
            "3. Check whether the destination has unnecessary exposed services."
        ),
        "SYN Flood Indicator": (
            "1. Check the destination service's availability and connection queues.\n"
            "2. Determine whether the traffic is spoofed or from an authorized load test.\n"
            "3. Coordinate with the network owner before filtering traffic."
        ),
        "Brute Force Indicator": (
            "1. Review authentication logs for the destination service.\n"
            "2. Check account lockout and multi-factor authentication coverage.\n"
            "3. Contact the source host owner if the address is internal."
        ),
        "DNS Anomaly": (
            "1. Inspect resolver logs and query types.\n"
            "2. Confirm the source is not running a scheduled sync or update.\n"
            "3. Look for unusually long or high-entropy query names without capturing payloads."
        ),
    }.get(
        threat.category,
        (
            "1. Validate the source and destination asset owners.\n"
            "2. Compare the activity with the normal baseline.\n"
            "3. Preserve relevant metadata and escalate only if corroborated."
        ),
    )
    return (
        f"Summary: {threat.category} indicator from {threat.source_ip}.\n\n"
        f"Evidence: {evidence}\n\n"
        f"Assessment: {verification}\n\n"
        f"Suggested investigation steps:\n{steps}\n\n"
        f"Recommended response: {threat.recommendation}"
    )


def _ai_endpoint() -> str:
    url = settings.ai_api_url.rstrip("/")
    if url.endswith("/chat/completions"):
        return url
    return f"{url}/chat/completions"


def analyze_threat(threat: Threat) -> dict:
    fallback = local_analysis(threat)
    if not (settings.ai_api_url and settings.ai_api_key):
        return {
            "mode": "local",
            "provider": "CyberXecure rule-based analysis",
            "analysis": fallback,
            "notice": "AI is not configured. This explanation was generated locally from detection evidence.",
            "generated_at": iso_utc(utcnow()),
        }

    structured = {
        "category": threat.category,
        "severity": threat.severity,
        "confidence": threat.confidence,
        "risk_score": threat.risk_score,
        "source_ip": threat.source_ip,
        "destination_ip": threat.destination_ip,
        "protocol": threat.protocol,
        "reason": threat.reason,
        "recommendation": threat.recommendation,
    }
    prompt = (
        "You are assisting a SOC analyst. Explain the following rule-based indicator in plain "
        "language. Do not claim it is a confirmed attack. Give three concrete, non-destructive "
        "investigation steps. Do not ask for or invent packet payloads, credentials or private data. "
        f"Indicator JSON: {structured}"
    )
    try:
        with httpx.Client(timeout=25.0) as client:
            response = client.post(
                _ai_endpoint(),
                headers={"Authorization": f"Bearer {settings.ai_api_key}"},
                json={
                    "model": settings.ai_model,
                    "messages": [
                        {
                            "role": "system",
                            "content": "You are a careful defensive security analyst. Never fabricate evidence.",
                        },
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.2,
                },
            )
            response.raise_for_status()
            data = response.json()
        content = data["choices"][0]["message"]["content"].strip()
        return {
            "mode": "ai",
            "provider": settings.ai_model,
            "analysis": content,
            "notice": "AI-assisted summary. Validate it against your own telemetry.",
            "generated_at": iso_utc(utcnow()),
        }
    except Exception as exc:
        logger.warning("AI analysis failed: %s", type(exc).__name__)
        return {
            "mode": "local",
            "provider": "CyberXecure rule-based analysis",
            "analysis": fallback,
            "notice": "The configured AI service was unavailable. Local analysis is shown instead.",
            "generated_at": iso_utc(utcnow()),
        }

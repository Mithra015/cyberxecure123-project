"""Optional AI-assisted threat explanation endpoint."""

from fastapi import APIRouter, HTTPException

from app.api.deps import AnalystUser, DbSession
from app.models import Threat
from app.services.ai import analyze_threat

router = APIRouter(prefix="/ai", tags=["AI Analysis"])


@router.post("/analyze/{threat_id}")
def analyze(threat_id: str, db: DbSession, _user: AnalystUser) -> dict:
    threat = db.get(Threat, threat_id)
    if threat is None:
        raise HTTPException(status_code=404, detail="Threat indicator not found.")
    return analyze_threat(threat)

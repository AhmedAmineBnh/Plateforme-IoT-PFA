from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.ingestion import ingest

router = APIRouter(prefix="/api/v1", tags=["ingestion"])


@router.post("/{token}/telemetry")
def receive_telemetry(token: str, payload: dict, db: Session = Depends(get_db)):
    saved = ingest(db, token, payload)
    if saved is None:
        raise HTTPException(401, "Token invalide")
    return {"saved": saved}
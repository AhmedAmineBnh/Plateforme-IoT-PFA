from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.formats import PayloadError
from app.ingestion import ingest

router = APIRouter(prefix="/api/v1", tags=["ingestion"])

BODY_DOC = {
    "requestBody": {
        "required": True,
        "description": "Message au format choisi dans le profil de l'équipement.",
        "content": {
            "application/json": {"example": {"temperature": 23.4}},
            "application/xml": {"example": "<data><temperature>23.4</temperature></data>"},
            "text/csv": {"example": "temperature,humidity\n23.4,60"},
        },
    }
}


async def read_body(request: Request) -> bytes:
    return await request.body()


@router.post("/{token}/telemetry", openapi_extra=BODY_DOC)
def receive_telemetry(token: str, raw: bytes = Depends(read_body), db: Session = Depends(get_db)):
    try:
        saved = ingest(db, token, raw)
    except PayloadError as error:
        raise HTTPException(422, f"Message refusé : {error}")
    if saved is None:
        raise HTTPException(401, "Token invalide")
    return {"saved": saved}

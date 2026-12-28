from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.routers.devices import get_device_or_404
from app.schemas import TelemetryReading
from app.security import require_admin
from app.telemetry_repository import SqlTelemetryRepository

router = APIRouter(prefix="/devices", tags=["télémétrie"], dependencies=[Depends(require_admin)])


@router.get("/{device_id}/telemetry", response_model=list[TelemetryReading])
def read_telemetry(
    device_id: Annotated[int, Path(gt=0, le=2**31 - 1)],
    key: Annotated[str, Query(min_length=1, max_length=100, pattern=r"^[^\x00]*$")],
    db: Annotated[Session, Depends(get_db)],
    response: Response,
    limit: Annotated[int, Query(ge=1, le=100)] = 60,
    binary_only: bool = False,
) -> list[TelemetryReading]:
    get_device_or_404(device_id, db)
    response.headers["Cache-Control"] = "no-store"
    readings = SqlTelemetryRepository(db).history(device_id, key, limit=limit, binary_only=binary_only)
    return [TelemetryReading.model_validate(reading) for reading in readings]

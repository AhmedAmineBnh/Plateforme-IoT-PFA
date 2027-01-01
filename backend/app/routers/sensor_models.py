from fastapi import APIRouter, Depends

from app.schemas import SensorModelOut
from app.security import require_admin
from app.sensor_models import SENSOR_MODELS

router = APIRouter(tags=["profiles"], dependencies=[Depends(require_admin)])


@router.get("/sensor-models", response_model=list[SensorModelOut])
def list_sensor_models():
    return SENSOR_MODELS

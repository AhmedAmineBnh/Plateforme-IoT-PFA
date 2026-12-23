from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    device_type: Literal["sensor", "actuator"] = "sensor"
    protocol: Literal["mqtt", "http"] = "mqtt"
    data_keys: list[str] = []
    mapping: dict = {}


class ProfileOut(ProfileIn):
    model_config = ConfigDict(from_attributes=True)

    id: int


class DeviceIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    profile_id: int


class DeviceOut(DeviceIn):
    model_config = ConfigDict(from_attributes=True)

    id: int
    token: str
    status: Literal["online", "offline"]
    last_seen: datetime | None
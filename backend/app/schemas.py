from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


class MappingRule(BaseModel):
    path: str = Field(min_length=1, max_length=200)
    type: Literal["number", "boolean"] = "number"
    unit: str = ""
    min: float | None = None
    max: float | None = None


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    device_type: Literal["sensor", "actuator"] = "sensor"
    protocol: Literal["mqtt", "http"] = "mqtt"
    data_keys: list[str] = []
    mapping: dict[Annotated[str, Field(min_length=1, max_length=100)], MappingRule] = {}


class ProfileOut(ProfileIn):
    model_config = ConfigDict(from_attributes=True)

    id: int
    mapping: dict = {}


class DeviceIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    profile_id: int


class DeviceOut(DeviceIn):
    model_config = ConfigDict(from_attributes=True)

    id: int
    token: str
    status: Literal["online", "offline"]
    last_seen: datetime | None
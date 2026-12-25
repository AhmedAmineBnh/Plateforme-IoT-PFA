from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool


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


class CommandIn(BaseModel):
    key: str = Field(min_length=1, max_length=100)
    value: StrictBool | Annotated[float, Field(strict=True, allow_inf_nan=False)]


class CommandOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_id: int
    name: str
    params: dict
    status: str
    created_at: datetime


class RuleIn(BaseModel):
    profile_id: int
    data_key: str = Field(min_length=1, max_length=100)
    operator: Literal[">", "<", "="]
    threshold: float = Field(allow_inf_nan=False)
    enabled: bool = True


class RuleOut(RuleIn):
    model_config = ConfigDict(from_attributes=True)

    id: int


class AlarmOut(BaseModel):
    id: int
    device_id: int
    device_name: str
    data_key: str
    operator: str
    threshold: float
    value: float
    created_at: datetime
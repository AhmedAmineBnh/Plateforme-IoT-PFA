from datetime import datetime, timezone
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StringConstraints, field_serializer, model_validator


class MappingRule(BaseModel):
    path: str = Field(min_length=1, max_length=200)
    type: Literal["number", "boolean"] = "number"
    unit: str = ""
    min: float | None = Field(default=None, allow_inf_nan=False)
    max: float | None = Field(default=None, allow_inf_nan=False)

    @model_validator(mode="after")
    def check_limits(self) -> Self:
        if self.min is not None and self.max is not None and self.min >= self.max:
            raise ValueError("Le minimum doit être inférieur au maximum")
        return self


class SensorModelOut(BaseModel):
    id: str
    name: str
    description: str
    mapping: dict[str, MappingRule]


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    device_type: Literal["sensor", "actuator"] = "sensor"
    protocol: Literal["mqtt", "http"] = "mqtt"
    data_format: Literal["json", "xml", "csv"] = "json"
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


class TelemetryReading(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_id: int
    key: str = Field(validation_alias="data_key")
    value: float
    ts: datetime

    @field_serializer("ts", when_used="json")
    def serialize_ts(self, ts: datetime) -> str:
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        return ts.astimezone(timezone.utc).isoformat()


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
    resolved_at: datetime | None


WIDGET_COLUMNS = {"wide": (12, 4), "medium": (6, 3), "narrow": (1, 1)}
MAX_WIDGET_ROWS = 10_000


class WidgetGeometry(BaseModel):
    x: int = Field(strict=True, ge=0)
    y: int = Field(strict=True, ge=0)
    w: int = Field(strict=True, ge=1)
    h: int = Field(strict=True, ge=3)


class WidgetLayout(BaseModel):
    wide: WidgetGeometry
    medium: WidgetGeometry
    narrow: WidgetGeometry

    @model_validator(mode="after")
    def check_bounds(self) -> Self:
        for size, (columns, min_width) in WIDGET_COLUMNS.items():
            rect = getattr(self, size)
            if rect.w < min_width or rect.x + rect.w > columns or rect.y + rect.h > MAX_WIDGET_ROWS:
                raise ValueError(f"Position ou taille hors limites pour la grille {size}")
        return self


class WidgetData(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    type: Literal["switch", "slider", "value", "gauge", "line", "bar", "history", "alarms"]
    device_id: Annotated[int, Field(strict=True, gt=0, le=2**31 - 1)] | None
    data_key: Annotated[str, StringConstraints(min_length=1, max_length=100, pattern=r"^[^\x00]*$")] | None
    layout: WidgetLayout


class PageIn(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150, pattern=r"^[^\x00]*$")]
    widgets: list[WidgetData]

    @model_validator(mode="after")
    def check_overlaps(self) -> Self:
        for size in WIDGET_COLUMNS:
            # Each set bit marks an occupied column in that row.
            occupied_rows: dict[int, int] = {}
            for widget in self.widgets:
                rect = getattr(widget.layout, size)
                columns = ((1 << rect.w) - 1) << rect.x
                for row in range(rect.y, rect.y + rect.h):
                    occupied = occupied_rows.get(row, 0)
                    if occupied & columns:
                        raise ValueError(f"Des widgets se chevauchent dans la grille {size}")
                    occupied_rows[row] = occupied | columns
        return self


class PageSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str


class PageDetail(PageSummary):
    widgets: list[WidgetData]


class WidgetSource(BaseModel):
    """Ce que l'utilisateur a besoin de savoir de l'équipement, sans accès aux profils."""

    device_name: str
    unit: str = ""
    min: float | None = None
    max: float | None = None


class ViewerWidget(WidgetData):
    source: WidgetSource | None = None


class ViewerPage(PageSummary):
    widgets: list[ViewerWidget]


class LatestMeasure(BaseModel):
    key: str
    value: float
    unit: str
    type: Literal["number", "boolean"]
    ts: datetime


class OverviewDevice(BaseModel):
    id: int
    name: str
    profile_name: str
    status: Literal["online", "offline"]
    last_seen: datetime | None
    measures: list[LatestMeasure]


class OverviewOut(BaseModel):
    devices: list[OverviewDevice]
    active_alarm_count: int
    active_alarms: list[AlarmOut]
    measures_last_24h: int

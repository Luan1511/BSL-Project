from datetime import datetime, timezone
from typing import Literal
from uuid import UUID
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

Goal = Literal['partial', 'feed', 'self_crawl', 'breeding', 'adult']


class BatchStart(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    initial_larvae_kg: float = Field(gt=0)
    age_at_loading_days: float = Field(ge=0, le=41)


class MassScenario(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    feed_dry_fraction: float = Field(gt=0, le=1)
    larvae_dry_fraction: float = Field(gt=0, le=1)
    residue_dry_fraction: float = Field(gt=0, le=1)
    young_daily_rate: float = Field(ge=0)
    large_daily_rate: float = Field(ge=0)
    prepupae_daily_rate: float = Field(ge=0)
    biomass_yield: float = Field(ge=0, le=1)
    residue_yield: float = Field(ge=0, le=1)

    @model_validator(mode='after')
    def check_mass_balance(self):
        if self.biomass_yield + self.residue_yield > 1:
            raise ValueError('Dry matter yields cannot exceed the amount processed')
        return self


class MassCalibration(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    version: str = Field(min_length=1, max_length=80)
    held_out_batches: int = Field(ge=2)
    evidence_reference: str = Field(min_length=1, max_length=500)
    # Error for each published quantity, relative to its own mean reference mass.
    relative_mae: dict[Literal['eaten', 'capacity', 'remaining', 'biomass', 'residue', 'harvest'], float]
    scenarios: list[MassScenario] = Field(min_length=2, max_length=20)

    @model_validator(mode='after')
    def check_errors(self):
        if any(not 0 <= error <= 1 for error in self.relative_mae.values()):
            raise ValueError('Relative errors must be between 0 and 1')
        return self


class VisionValidation(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    model_version: str = Field(min_length=1, max_length=100)
    config_version: str = Field(min_length=1, max_length=80)
    model_sha256: str = Field(pattern=r'^[a-f0-9]{64}$')
    held_out_batches: int = Field(ge=2)
    evidence_reference: str = Field(min_length=1, max_length=500)
    precision: float = Field(ge=0.8, le=1)
    recall: float = Field(ge=0.8, le=1)
    milestone_mae_days: float = Field(ge=0, le=2)


class ScaleProfile(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    version: str = Field(min_length=1, max_length=80)
    kg_per_unit: float = Field(gt=0)
    tare_kg: float = Field(ge=0)
    noise_kg: float = Field(gt=0)
    minimum_step_kg: float = Field(gt=0)
    max_gap_seconds: int = Field(default=120, ge=20, le=900)
    mass_calibration: MassCalibration | None = None
    vision_validation: VisionValidation | None = None

    @model_validator(mode='after')
    def check_threshold(self):
        if self.minimum_step_kg < 3 * self.noise_kg:
            raise ValueError('A feeding step must exceed three times the scale noise')
        return self

class BatchCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    loaded_at: AwareDatetime
    age_at_loading_days: float = Field(ge=0, le=41, allow_inf_nan=False)
    harvest_goal: Goal = 'feed'
    inference_enabled: bool = False

    @model_validator(mode='after')
    def valid_time(self):
        if self.loaded_at > datetime.now(timezone.utc):
            raise ValueError('Thời điểm nạp không được ở tương lai')
        return self

class BatchUpdate(BaseModel):
    optimistic_version: int = Field(ge=1)
    harvest_goal: Goal | None = None
    inference_enabled: bool | None = None

class ObservationCreate(BaseModel):
    image_id: UUID

class HarvestCreate(BaseModel):
    goal: Goal
    event_type: Literal['ready', 'partial', 'complete', 'sample', 'emergence', 'eggs']
    observed_at: AwareDatetime
    idempotency_key: str = Field(min_length=1, max_length=100)
    sample_total: int | None = Field(default=None, ge=1)
    sample_pupated: int | None = Field(default=None, ge=0)
    pupation_threshold: float = Field(default=0.8, ge=0.8, le=0.9)
    quantity_kg: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    notes: str = Field(min_length=1, max_length=2000)

    @model_validator(mode='after')
    def valid_sample(self):
        if self.observed_at > datetime.now(timezone.utc):
            raise ValueError('Thời điểm ghi nhận không được ở tương lai')
        if self.sample_pupated is not None and (not self.sample_total or self.sample_pupated > self.sample_total):
            raise ValueError('Số hóa kén phải nằm trong tổng mẫu')
        if self.goal == 'breeding' and self.event_type == 'ready':
            if not self.sample_total or self.sample_pupated is None or self.sample_pupated / self.sample_total < self.pupation_threshold:
                raise ValueError('Cần mẫu đếm tay đạt ngưỡng hóa kén')
        return self

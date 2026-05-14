from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional, Dict, List

class TrainingDataSchema(BaseModel):
    id: UUID
    transaction_id: str
    human_label: str
    features: Optional[Dict] = None
    investigator_id: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

class ActiveModel(BaseModel):
    id: str
    name: str
    pr_auc: Optional[float]
    deployed_at: Optional[str]
    is_champion: bool = False

class ModelMetricsSchema(BaseModel):
    id: str
    name: str
    pr_auc: Optional[float] = None
    deployed_at: Optional[str] = None
    is_champion: bool = False

class ActiveModelsResponse(BaseModel):
    active_models: List[ModelMetricsSchema]
    discovery_timestamp: str

class DriftStatusResponse(BaseModel):
    psi_score: float
    status: str
    last_checked: Optional[str] = None
    feature_store_latency_ms: float

class PipelineStatsResponse(BaseModel):
    next_run: str
    last_run_status: str
    dag_id: str
    labels_processed_today: int

class PromotionRequest(BaseModel):
    tenant: str
    new_champion_name: str

from pydantic import BaseModel, Field
from typing import Optional

class FeatureRequest(BaseModel):
    """The incoming request from the Orchestrator"""
    user_id: str = Field(..., description="Unique identifier for the user")
    device_id: Optional[str] = Field(None, description="Unique identifier for the device")

class FeatureRecord(BaseModel):
    """The enriched historical profile returned to the Orchestrator"""
    user_id: str
    
    # Financial Velocity (Defaults to 0 if no history exists)
    total_spent_30d: float = Field(default=0.0)
    transaction_count_24h: int = Field(default=0)
    
    # Account Risk Metrics
    account_age_days: int = Field(default=0)
    historical_chargeback_rate: float = Field(default=0.0)
    
    # We can add a flag to let the Orchestrator know if this was a "cold start" (no data found)
    is_new_profile: bool = Field(default=True)
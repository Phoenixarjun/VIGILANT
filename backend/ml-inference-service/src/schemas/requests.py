from pydantic import BaseModel, Field
from typing import Dict, Any

class InferenceRequest(BaseModel):
    tenant_id: str = Field(..., description="The ID of the tenant (e.g., 'ieee' or 'cc') to route to the correct model.")
    features: Dict[str, Any] = Field(..., description="Dictionary of feature names to values.")

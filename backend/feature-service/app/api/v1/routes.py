from fastapi import APIRouter, Depends, HTTPException
from app.domain.schemas import FeatureRequest, FeatureRecord
from app.services.feature_service import FeatureService
from app.api.dependencies import get_feature_service

router = APIRouter()

@router.post("/enrich", response_model=FeatureRecord)
async def enrich_features(
    request: FeatureRequest,
    service: FeatureService = Depends(get_feature_service)
):
    """
    Enrich a raw transaction with historical user features.
    Used internally by the Orchestrator.
    """
    try:
        # Pass the validated Pydantic request directly to the service
        record = await service.enrich_profile(request)
        return record
    except Exception as e:
        # Catch unforeseen fatal errors (500s)
        raise HTTPException(status_code=500, detail=str(e))
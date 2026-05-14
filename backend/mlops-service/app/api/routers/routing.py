from fastapi import APIRouter, Depends, HTTPException
from app.api.schemas import PromotionRequest
from app.services.model_routing_service import ModelRoutingService

router = APIRouter(prefix="/api/v1/mlops/models", tags=["routing"])

# Singleton instance or dependency
routing_service = ModelRoutingService()

@router.post("/promote")
async def promote_model(request: PromotionRequest):
    success = routing_service.promote_to_champion(
        tenant=request.tenant,
        model_name=request.new_champion_name
    )
    
    if not success:
        raise HTTPException(status_code=500, detail="Failed to promote model in routing store")
    
    return {"message": "Model promoted successfully", "tenant": request.tenant, "champion": request.new_champion_name}

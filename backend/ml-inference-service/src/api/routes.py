from fastapi import APIRouter, HTTPException
import time
from src.schemas.requests import InferenceRequest
from src.core.registry import registry

router = APIRouter()

@router.post("/score")
async def score_transaction(request: InferenceRequest):
    """
    Score a transaction using the dynamically loaded ONNX model for the given tenant.
    """
    start_time = time.perf_counter()
    
    tenant_id = request.tenant_id
    runner = registry.get_runner(tenant_id)
    
    if not runner:
        raise HTTPException(status_code=400, detail=f"No model loaded for tenant_id: '{tenant_id}'")
    
    try:
        score, model_latency = runner.predict(request.features)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Inference error: {str(e)}")
    
    total_latency_ms = (time.perf_counter() - start_time) * 1000
    
    return {
        "tenant_id": tenant_id,
        "score": score,
        "is_fraud": score > 0.5,
        "latency_ms": total_latency_ms,
        "model_latency_ms": model_latency
    }

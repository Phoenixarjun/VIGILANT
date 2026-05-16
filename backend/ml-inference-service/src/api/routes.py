from fastapi import APIRouter, HTTPException
import time
import logging
from pathlib import Path
from src.schemas.requests import InferenceRequest
from src.core.registry import registry

router = APIRouter()
logger = logging.getLogger("uvicorn.error")

@router.post("/score")
async def score_transaction(request: InferenceRequest):
    """
    Score a transaction using the dynamically loaded ONNX model for the given tenant.
    """
    start_time = time.perf_counter()
    tenant_id = request.tenant_id

    # Entry point logging
    logger.info(f"🔍 [INFERENCE] Score Request - Tenant: '{tenant_id}'")

    runner = registry.get_runner(tenant_id)
    
    if not runner:
        # Graceful handling for "Cold-Start" tenants (e.g., vigilant_ecommerce)
        # return a neutral score instead of 400 Bad Request to allow the system
        # to collect data without orchestration failures.
        total_latency_ms = (time.perf_counter() - start_time) * 1000
        
        logger.info(f"⚠️ [COLD-START] No model found for tenant '{tenant_id}'. Returning default score: 0.0")
        
        return {
            "tenant_id": tenant_id,
            "score": 0.0,
            "is_fraud": False,
            "latency_ms": total_latency_ms,
            "model_latency_ms": 0.0,
            "model_loaded": False
        }
    
    try:
        score, model_latency = runner.predict(request.features)
    except Exception as e:
        import traceback
        error_msg = f"Inference error for tenant '{tenant_id}': {str(e)}"
        logger.error(error_msg)
        logger.error(traceback.format_exc())
        # Log the feature keys that were sent to help identify mismatches
        logger.error(f"Features sent: {list(request.features.keys())}")
        raise HTTPException(status_code=500, detail=error_msg)
    
    total_latency_ms = (time.perf_counter() - start_time) * 1000
    model_name = Path(runner.model_path).name
    logger.info(f"✅ [PREDICTION] Result for '{tenant_id}' using model '{model_name}': {score:.6f}")
    
    return {
        "tenant_id": tenant_id,
        "model_name": model_name,
        "score": score,
        "is_fraud": score > 0.5,
        "latency_ms": total_latency_ms,
        "model_latency_ms": model_latency,
        "model_loaded": True
    }

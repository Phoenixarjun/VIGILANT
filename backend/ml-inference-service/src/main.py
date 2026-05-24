from fastapi import FastAPI
from contextlib import asynccontextmanager
from src.api.routes import router
from src.core.config import settings
from src.core.registry import registry
import logging

from prometheus_fastapi_instrumentator import Instrumentator

logging.basicConfig(level=settings.LOG_LEVEL)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Load all models into the registry on startup
    registry.load_models()
    yield
    print("💤 Shutting down...")

app = FastAPI(
    title="VIGILANT ML Inference Service",
    description="High-performance Dynamic ONNX inference service",
    version="1.0.0",
    lifespan=lifespan
)

# Instrument and Expose Prometheus Metrics
Instrumentator().instrument(app).expose(app, endpoint="/metrics")

app.include_router(router, prefix="/v1")

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "loaded_tenants": list(registry.models.keys())
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

from fastapi import FastAPI
from app.api.v1.routes import router as feature_router

app = FastAPI(
    title="VIGILANT Feature Service",
    description="High-speed historical feature retrieval for ML inference.",
    version="1.0.0"
)

# Register our v1 routes
app.include_router(feature_router, prefix="/api/v1/features", tags=["Features"])

@app.get("/health")
async def health_check():
    """Simple health check for Kubernetes/Docker."""
    return {"status": "healthy", "service": "feature-service"}
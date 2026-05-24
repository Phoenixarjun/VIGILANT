from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from api.routers import metrics, routing
import uvicorn

from prometheus_fastapi_instrumentator import Instrumentator

app = FastAPI(
    title="VIGILANT MLOps BFF",
    description="Backend-For-Frontend for the ML Engineer Dashboard",
    version="1.0.0"
)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Instrument and Expose Prometheus Metrics
Instrumentator().instrument(app).expose(app, endpoint="/metrics")

app.include_router(metrics.router)
app.include_router(routing.router)

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8106)

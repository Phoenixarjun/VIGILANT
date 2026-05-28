import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.endpoints.admin import router as admin_router
from app.api.endpoints.agent import router as agent_router
from app.api.endpoints.investigator import router as investigator_router
from app.api.endpoints.mle import router as mle_router
from app.api.endpoints.ops import router as ops_router
from app.infrastructure.database import engine, Base
# Import models to register them with Base.metadata before create_all
from app.models.domain import AIProviderConfig, AIAnalytics
import uvicorn
from prometheus_fastapi_instrumentator import Instrumentator

from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.sdk.resources import Resource
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

app = FastAPI(
    title="VIGILANT AI Service",
    description="AI Control Room - Secure LLM Provider Management & Analytics",
    version="1.0.0",
)

# OpenTelemetry Instrumentation
zipkin_url = os.getenv("ZIPKIN_URL")
if zipkin_url:
    try:
        from opentelemetry.exporter.zipkin.json import ZipkinExporter
        
        resource = Resource(attributes={"service.name": "ai-service"})
        provider = TracerProvider(resource=resource)
        
        # Configure Zipkin Exporter pointing to Zipkin service
        zipkin_exporter = ZipkinExporter(endpoint=zipkin_url)
        processor = BatchSpanProcessor(zipkin_exporter)
        provider.add_span_processor(processor)
        
        trace.set_tracer_provider(provider)
        FastAPIInstrumentor.instrument_app(app)
        print(f"OpenTelemetry successfully instrumented with Zipkin exporter pointing to {zipkin_url}")
    except Exception as e:
        print(f"Warning: Failed to initialize OpenTelemetry instrumentation: {e}")
else:
    print("Warning: ZIPKIN_URL not configured. OpenTelemetry tracing is disabled.")


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(admin_router)
app.include_router(agent_router, prefix="/api/v1/ai", tags=["AI Agent"])
app.include_router(investigator_router, prefix="/api/v1/ai", tags=["Investigator"])
app.include_router(mle_router, prefix="/api/v1/ai", tags=["ML Engineer"])
app.include_router(ops_router, prefix="/api/v1/ai", tags=["Platform OPS"])

# Expose Prometheus Metrics
Instrumentator().instrument(app).expose(app, endpoint="/metrics")

@app.on_event("startup")
def on_startup():
    # Dynamic schema migration for model_name field
    try:
        from sqlalchemy import text
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE ai_provider_config ADD COLUMN IF NOT EXISTS model_name VARCHAR(100) NOT NULL DEFAULT '';"))
    except Exception as e:
        print(f"Startup migration warning: {e}")
    Base.metadata.create_all(bind=engine)


@app.get("/health")
def health():
    return {"status": "healthy"}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8107)

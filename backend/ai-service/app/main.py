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

app = FastAPI(
    title="VIGILANT AI Service",
    description="AI Control Room - Secure LLM Provider Management & Analytics",
    version="1.0.0",
)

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

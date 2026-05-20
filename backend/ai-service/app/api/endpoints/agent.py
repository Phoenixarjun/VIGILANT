import time
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.infrastructure.database import get_db
from app.models.domain import AIAnalytics, AIProviderConfig
from app.core.orchestrator import AgentOrchestrator

router = APIRouter()

class AIAnalysisDetail(BaseModel):
    velocity: str
    rules: str
    fraud_ring: str

class AIVerdictResponse(BaseModel):
    transaction_id: str
    verdict: str
    risk_score: int
    reasoning: List[str]
    analyses: AIAnalysisDetail

def verify_investigator_role(x_role: str = Header(...)) -> str:
    """
    Enforces role guards. Investigators and Administrators are allowed to query AI verdicts.
    """
    if x_role not in ["INVESTIGATOR", "ADMIN"]:
        raise HTTPException(status_code=403, detail="Unauthorized role context for AI verdict generation")
    return x_role

@router.post("/verdict/{transaction_id}", response_model=AIVerdictResponse, status_code=200)
async def generate_verdict(
    transaction_id: str,
    x_user_id: str = Header(...),
    x_role: str = Depends(verify_investigator_role),
    db: Session = Depends(get_db)
):
    """
    Triggers the LangGraph Saga Orchestrator to gather context from external services,
    run parallel analysis nodes, and synthesize a structured fraud verdict.
    Logs execution statistics for billing, latency tracking, and Langfuse tracing.
    """
    start_time = time.time()
    
    # 1. Execute state machine orchestration
    try:
        orchestrator = AgentOrchestrator(db, user_id=x_user_id, role=x_role)
        result = await orchestrator.execute(transaction_id)
    except HTTPException as he:
        raise he
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI Verdict Saga orchestrator failed: {str(e)}")
        
    latency_ms = int((time.time() - start_time) * 1000)
    
    # 2. Retrieve active provider for telemetry log
    active_provider = db.query(AIProviderConfig).filter(
        AIProviderConfig.is_active == True
    ).first()
    model_name = active_provider.model_name if active_provider else "default-fallback"
    
    # 3. Persist analytics tracking metadata in DB
    try:
        analytics_log = AIAnalytics(
            user_id=x_user_id,
            role=x_role,
            action_type=f"VERDICT_GENERATION_TX_{transaction_id[:8]}",
            model_used=model_name,
            total_tokens=1500, # Simulated average tokens or dynamic from metadata
            latency_ms=latency_ms
        )
        db.add(analytics_log)
        db.commit()
    except Exception as db_err:
        # DB log failures should not block investigator workflows
        db.rollback()
        
    return result

import asyncio
from typing import List
from fastapi import APIRouter, Depends, Header, HTTPException, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.infrastructure.database import get_db
from app.core.orchestrator import run_fraud_analysis

router = APIRouter()

class FraudAnalysisResponse(BaseModel):
    risk_level: str
    reasoning: List[str]
    action: str

@router.post("/analyze/{transaction_id}", response_model=FraudAnalysisResponse, status_code=200)
async def analyze_transaction(
    transaction_id: str,
    x_role: str = Header(..., alias="X-Role"),
    x_user_id: str = Header(..., alias="X-User-Id"),
    db: Session = Depends(get_db)
):
    """
    Trigger the LangGraph Fraud Orchestrator for the specified transaction.
    Requires X-Role header to be exactly 'INVESTIGATOR' and an X-User-Id header.
    """
    # 1. Enforce strict role authorization
    if x_role != "INVESTIGATOR":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. Only the INVESTIGATOR role is authorized to perform this action."
        )

    # 2. Execute fraud analysis with error handling and timeout limits
    try:
        # Wrap execution in a timeout block to prevent thread pool exhaustion or long-running queries
        result = await asyncio.wait_for(
            run_fraud_analysis(transaction_id, db, user_id=x_user_id, role=x_role),
            timeout=45.0
        )
        return result
    except asyncio.TimeoutError:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "error": "TimeoutError",
                "detail": "Fraud analysis timed out while executing state machine nodes or performing LLM inference.",
                "transaction_id": transaction_id
            }
        )
    except Exception as e:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "error": "AnalysisError",
                "detail": f"An error occurred during fraud analysis state transition or LLM parsing: {str(e)}",
                "transaction_id": transaction_id
            }
        )

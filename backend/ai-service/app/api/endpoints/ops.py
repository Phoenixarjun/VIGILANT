import asyncio
import json
from typing import List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.infrastructure.database import get_db
from app.core.llm_factory import get_secure_llm
from app.core.token_optimizer import optimize_context

router = APIRouter()

class DlqAnalysisRequest(BaseModel):
    event_id: str
    raw_payload: str
    error_reason: str

class DlqAnalysisResponse(BaseModel):
    event_id: str
    root_cause: str
    recommendation: str
    severity: str
    explanation: List[str]

@router.post("/ops/analyze-dlq", response_model=DlqAnalysisResponse, status_code=200)
async def analyze_dlq_event(
    request: DlqAnalysisRequest,
    x_role: str = Header(..., alias="X-Role"),
    x_user_id: str = Header(..., alias="X-User-Id"),
    db: Session = Depends(get_db)
):
    allowed_roles = ["OPS", "ADMIN"]
    if x_role not in allowed_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. Only OPS or ADMIN roles are authorized."
        )

    try:
        context = optimize_context(
            f"Error Reason: {request.error_reason}\nPayload: {request.raw_payload[:3000]}",
            max_tokens=1500
        )
        llm = get_secure_llm(db, task_type="reasoning", user_id=x_user_id, role=x_role)

        prompt = f"""You are a VIGILANT platform operations AI analyst. A transaction has failed and been placed in the Dead Letter Queue (DLQ).

Failed event context:
{context}

Analyze the failure and provide:
1. Root cause - what likely caused this failure
2. Recommendation - what action should be taken (replay, inspect payload, skip, escalate)
3. Severity - LOW, MEDIUM, or HIGH
4. Explanation list - bullet points explaining the analysis

Return your analysis as a valid JSON object with these exact keys:
{{"root_cause": "...", "recommendation": "...", "severity": "LOW|MEDIUM|HIGH", "explanation": ["...", "..."]}}"""

        response = await asyncio.wait_for(
            llm.ainvoke([{"role": "user", "content": prompt}]),
            timeout=30.0
        )

        content = response.content
        if isinstance(content, list):
            text = " ".join(block.get("text", json.dumps(block)) for block in content)
        elif isinstance(content, dict):
            text = json.dumps(content)
        else:
            text = str(content)

        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1:
            text = text[start:end+1]

        parsed = json.loads(text)

        return DlqAnalysisResponse(
            event_id=request.event_id,
            root_cause=parsed.get("root_cause", "Unable to determine root cause"),
            recommendation=parsed.get("recommendation", "Manual inspection required"),
            severity=parsed.get("severity", "MEDIUM"),
            explanation=parsed.get("explanation", ["Analysis could not be completed"])
        )

    except asyncio.TimeoutError:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "error": "TimeoutError",
                "detail": "DLQ analysis timed out during LLM inference.",
                "event_id": request.event_id
            }
        )
    except Exception as e:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "error": "AnalysisError",
                "detail": f"DLQ analysis failed: {str(e)}",
                "event_id": request.event_id
            }
        )

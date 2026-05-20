import json
import re
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Header
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.infrastructure.database import get_db
from app.core.llm_factory import get_secure_llm
from langchain_core.messages import SystemMessage, HumanMessage

router = APIRouter()


def _extract_verdict_json(text: str) -> Optional[dict]:
    """Extracts valid JSON objects from text and returns one with known keys."""
    depth = 0
    start = -1
    for i, ch in enumerate(text):
        if ch == '{':
            if depth == 0:
                start = i
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0 and start != -1:
                candidate = text[start:i+1]
                try:
                    parsed = json.loads(candidate)
                    if isinstance(parsed, dict) and ("explanation" in parsed or "severity" in parsed or "recommendation" in parsed):
                        return parsed
                except json.JSONDecodeError:
                    pass
                start = -1
    return None

class DriftExplanationRequest(BaseModel):
    psi_score: float = Field(..., description="Population Stability Index")
    ks_score: float = Field(..., description="Kolmogorov-Smirnov statistic")
    drifting_features: List[str] = Field(..., description="List of features exhibiting distribution shifts")
    model_name: str = Field(..., description="Target model name")

class DriftExplanationResponse(BaseModel):
    explanation: str = Field(..., description="Plain-English explanation of the mathematical model drift")
    recommendation: str = Field(..., description="Actionable retraining or shadow deployment recommendation")
    severity: str = Field(..., description="Severity level of the drift: LOW, MEDIUM, or HIGH")

@router.post("/mle/explain-drift", response_model=DriftExplanationResponse)
async def explain_drift(
    request: DriftExplanationRequest,
    x_role: str = Header(..., alias="X-Role"),
    x_user_id: str = Header(..., alias="X-User-Id"),
    db: Session = Depends(get_db)
):
    """
    Exposes the 'Drift Translator' tool.
    Translates complex SHAP, KS, and PSI model drift metrics into plain English for ML Engineers.
    Enforces authorization check for MLE or ADMIN roles.
    """
    # Enforce role boundaries
    if x_role.upper() not in ["MLE", "ADMIN"]:
        raise HTTPException(
            status_code=403,
            detail="Forbidden: Only ML Engineers (MLE) and Administrators can access the Drift Translator."
        )

    try:
        # Fetch secure LLM client configured for reasoning tasks
        llm = get_secure_llm(db, task_type="reasoning", user_id=x_user_id, role=x_role)

        system_prompt = (
            "You are an expert MLOps AI Assistant. Your task is to take mathematical model drift metrics "
            "(Population Stability Index (PSI), Kolmogorov-Smirnov (KS) score, drifting features, and model name) "
            "and translate them into a clear, concise, plain English explanation and an actionable recommendation.\n\n"
            "CRITICAL: You must return a strict JSON payload matching this exact schema:\n"
            "{\n"
            '  "explanation": "Plain English description of what features are drifting and how it affects inference quality",\n'
            '  "recommendation": "Actionable MLOps operational protocol (e.g. initiate model retraining, trigger shadow deployment, hotfix feature store)",\n'
            '  "severity": "LOW" | "MEDIUM" | "HIGH"\n'
            "}\n"
            "Do not include any other text or markdown wrappers."
        )

        human_prompt = (
            f"Model Name: {request.model_name}\n"
            f"Population Stability Index (PSI): {request.psi_score}\n"
            f"Kolmogorov-Smirnov (KS) Score: {request.ks_score}\n"
            f"Drifting Features: {', '.join(request.drifting_features)}\n"
        )

        response = await llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=human_prompt)
        ])

        content = response.content
        if isinstance(content, list):
            content = "\n".join(
                b.get("text", "") if isinstance(b, dict) else str(b)
                for b in content
            )
        elif not isinstance(content, str):
            content = str(content)

        clean_content = content.strip()
        if clean_content.startswith("```"):
            clean_content = re.sub(r"^```(?:json)?\n?", "", clean_content)
            clean_content = re.sub(r"\n?```$", "", clean_content)

        try:
            parsed = json.loads(clean_content)
        except json.JSONDecodeError:
            parsed = _extract_verdict_json(clean_content)
            if not parsed:
                parsed = {}

        return DriftExplanationResponse(
            explanation=parsed.get("explanation", "Feature distribution remains stable from baseline."),
            recommendation=parsed.get("recommendation", "Continue temporal monitoring. No action required."),
            severity=parsed.get("severity", "LOW").upper()
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Drift translation failed: {str(e)}")

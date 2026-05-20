from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import List

from app.infrastructure.database import get_db
from app.models.domain import AIProviderConfig
from app.core.security import CryptoManager
from app.core.config import settings

router = APIRouter(prefix="/api/v1/admin", tags=["Admin - AI Providers"])


class AIProviderCreate(BaseModel):
    provider_name: str
    model_name: str
    api_key: str


class AIProviderResponse(BaseModel):
    id: int
    provider_name: str
    model_name: str
    is_active: bool

    class Config:
        from_attributes = True


def verify_admin_role(x_role: str = Header(...)) -> str:
    if x_role != "ADMIN":
        raise HTTPException(status_code=403, detail="Admin access required")
    return x_role


class AIProviderToggle(BaseModel):
    is_active: bool


@router.post("/ai-providers", response_model=AIProviderResponse, status_code=201)
def create_provider(
    payload: AIProviderCreate,
    db: Session = Depends(get_db),
    _admin: str = Depends(verify_admin_role),
):
    existing = db.query(AIProviderConfig).filter(
        AIProviderConfig.provider_name == payload.provider_name
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="Provider already exists")

    crypto = CryptoManager(settings.FERNET_ENCRYPTION_KEY)
    encrypted_key = crypto.encrypt(payload.api_key)

    provider = AIProviderConfig(
        provider_name=payload.provider_name,
        model_name=payload.model_name,
        encrypted_api_key=encrypted_key,
    )
    db.add(provider)
    db.commit()
    db.refresh(provider)
    return provider


@router.get("/ai-providers", response_model=List[AIProviderResponse])
def list_providers(
    db: Session = Depends(get_db),
    _admin: str = Depends(verify_admin_role),
):
    providers = db.query(AIProviderConfig).all()
    return providers


@router.patch("/ai-providers/{provider_id}", response_model=AIProviderResponse)
def toggle_provider(
    provider_id: int,
    payload: AIProviderToggle,
    db: Session = Depends(get_db),
    _admin: str = Depends(verify_admin_role),
):
    provider = db.query(AIProviderConfig).filter(AIProviderConfig.id == provider_id).first()
    if not provider:
        raise HTTPException(status_code=404, detail="Provider not found")

    provider.is_active = payload.is_active
    db.commit()
    db.refresh(provider)
    return provider


@router.delete("/ai-providers/{provider_id}", status_code=204)
def delete_provider(
    provider_id: int,
    db: Session = Depends(get_db),
    _admin: str = Depends(verify_admin_role),
):
    provider = db.query(AIProviderConfig).filter(AIProviderConfig.id == provider_id).first()
    if not provider:
        raise HTTPException(status_code=404, detail="Provider not found")

    db.delete(provider)
    db.commit()
    return


from sqlalchemy.orm import Session
from fastapi import HTTPException
from langchain_openai import ChatOpenAI
from langfuse.callback import CallbackHandler

from app.core.config import settings
from app.core.security import CryptoManager
from app.models.domain import AIProviderConfig

def get_secure_llm(db: Session, task_type: str, user_id: str, role: str) -> ChatOpenAI:
    """
    Dynamically routes, configures, and instantiates ChatOpenAI LLM clients
    with built-in Langfuse telemetry, session context, and strict credential security.
    
    Zero raw API keys are ever logged to the console or Langfuse telemetry.
    """
    # 1. Fetch active providers from DB
    active_providers = db.query(AIProviderConfig).filter(
        AIProviderConfig.is_active == True
    ).all()
    
    if not active_providers:
        raise HTTPException(
            status_code=404, 
            detail="No active LLM providers configured. Please configure and activate LLM credentials in the AI Control Room."
        )
        
    # 2. Select provider based on task_type priority
    selected_provider = None
    
    # Priority for routing/tool tasks is NVIDIA; Reasoning/creative is OpenRouter
    if task_type in ["routing", "tool"]:
        # Try to find NVIDIA first
        for p in active_providers:
            if "nvidia" in p.provider_name.lower():
                selected_provider = p
                break
    elif task_type == "reasoning":
        # Try to find OpenRouter first
        for p in active_providers:
            if "openrouter" in p.provider_name.lower():
                selected_provider = p
                break
                
    # Fallback to any active provider if priority match is not found
    if not selected_provider:
        selected_provider = active_providers[0]
        
    # 3. Decrypt API Key securely using CryptoManager
    crypto = CryptoManager(settings.FERNET_ENCRYPTION_KEY)
    try:
        decrypted_api_key = crypto.decrypt(selected_provider.encrypted_api_key)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to securely decrypt API credentials for provider '{selected_provider.provider_name}'."
        )
        
    # 4. Resolve Base URL for API calls
    base_url = "https://integrate.api.nvidia.com/v1"
    if "openrouter" in selected_provider.provider_name.lower():
        base_url = "https://openrouter.ai/api/v1"
        
    # 5. Build Callback Handlers for Langfuse observability
    callbacks = []
    if settings.LANGFUSE_PUBLIC_KEY and settings.LANGFUSE_SECRET_KEY:
        try:
            lf_callback = CallbackHandler(
                public_key=settings.LANGFUSE_PUBLIC_KEY,
                secret_key=settings.LANGFUSE_SECRET_KEY,
                host=settings.LANGFUSE_HOST or "https://cloud.langfuse.com",
                user_id=user_id
            )
            callbacks.append(lf_callback)
        except Exception:
            # Observability failures should not block critical transaction operations (resilient fallback)
            pass
            
    # 6. Instantiate ChatOpenAI client
    llm = ChatOpenAI(
        model=selected_provider.model_name,
        api_key=decrypted_api_key,
        base_url=base_url,
        temperature=0.5,
        callbacks=callbacks
    )
    
    return llm

import json
import os
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Base directory for models - prioritized by env var
MODELS_DIR_STR = os.getenv("MODELS_DIR")
if MODELS_DIR_STR:
    MODELS_DIR = Path(MODELS_DIR_STR)
else:
    # Local development fallback
    try:
        MODELS_DIR = Path(__file__).resolve().parents[4] / "mock_s3_bucket" / "models"
    except IndexError:
        # Fallback for docker or deep structures where parents[4] doesn't exist
        MODELS_DIR = Path("/app/models")

logger.info(f"MLOps Service initialized with MODELS_DIR: {MODELS_DIR}")


def _find_metrics_file(tenant: str) -> Optional[Path]:
    """
    Tries to find the metrics file with fallback logic.
    """
    candidates = [
        MODELS_DIR / tenant / f"vigilant{tenant.capitalize()}_metrics.json",
        MODELS_DIR / tenant / f"vigilant{tenant.capitalize()}.json",
    ]
    
    for candidate in candidates:
        logger.info(f"Checking for metrics file at: {candidate}")
        if candidate.exists():
            logger.info(f"Found metrics file: {candidate}")
            return candidate
            
    logger.error(f"No metrics file found for tenant '{tenant}' in candidates: {candidates}")
    return None


def _load_metrics(tenant: str) -> dict:
    """
    Loads metrics from file with fallback and error handling.
    Returns a default dict if file not found or parsing fails.
    """
    metrics_file = _find_metrics_file(tenant)
    if not metrics_file:
        return {"pr_auc": None}
        
    try:
        content = metrics_file.read_text()
        data = json.loads(content)
        return data
    except (json.JSONDecodeError, OSError) as e:
        logger.error(f"Failed to read or parse metrics file {metrics_file}: {str(e)}")
        return {"pr_auc": None}


def _get_deployed_at(tenant: str) -> Optional[str]:
    """
    Returns the last modified time of the metrics file.
    """
    metrics_file = _find_metrics_file(tenant)
    if not metrics_file:
        return None
    try:
        mtime = datetime.fromtimestamp(metrics_file.stat().st_mtime, tz=timezone.utc)
        return mtime.isoformat()
    except Exception as e:
        logger.error(f"Error getting mtime for {metrics_file}: {str(e)}")
        return None


from app.services.model_routing_service import ModelRoutingService

# Global service instance
routing_service = ModelRoutingService()

def get_active_models() -> dict:
    tenants = [
        ("ieee", "vigilant-ieee-champion"),
        ("cc", "vigilant-cc-champion"),
    ]
    active_models = []
    for tenant, display_name in tenants:
        metrics = _load_metrics(tenant)
        deployed_at = _get_deployed_at(tenant)
        
        # Check Redis for champion status
        current_champion = routing_service.get_current_champion(tenant)
        is_champion = (current_champion == display_name)
        
        active_models.append(
            {
                "id": tenant,
                "name": display_name,
                "pr_auc": metrics.get("pr_auc") if isinstance(metrics, dict) else None,
                "deployed_at": deployed_at,
                "is_champion": is_champion
            }
        )
    return {
        "active_models": active_models,
        "discovery_timestamp": datetime.now(timezone.utc).isoformat(),
    }

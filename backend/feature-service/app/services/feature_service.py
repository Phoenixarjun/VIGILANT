import logging
import random
from app.domain.schemas import FeatureRequest, FeatureRecord
from app.domain.ports import AbstractCacheClient

logger = logging.getLogger(__name__)

class FeatureService:
    """
    Orchestrates the retrieval and enrichment of user features.
    It relies on an injected cache client, adhering to Dependency Inversion.
    """
    
    def __init__(self, cache_client: AbstractCacheClient):
        self.cache_client = cache_client

    async def enrich_profile(self, request: FeatureRequest) -> FeatureRecord:
        """
        Fetches the profile. If missing, injects statistical defaults.
        """
        logger.info(f"Enriching features for user: {request.user_id}")
        
        # 1. Ask the cache for the historical data
        raw_data = await self.cache_client.get_user_profile(request.user_id)
        
        # 2. Handle the "Cold Start" or "Cache Miss" scenario
        if not raw_data:
            logger.warning(f"No history found for {request.user_id}. Injecting randomized load-test defaults.")
            random_age = random.randint(10, 1000)
            return FeatureRecord(
                user_id=request.user_id, 
                account_age_days=random_age,
                is_new_profile=False
            )
            
        try:
            # We unpack the raw dictionary into our Pydantic model
            raw_copy = dict(raw_data)
            raw_copy.pop("is_new_profile", None)
            return FeatureRecord(
                **raw_copy, 
                is_new_profile=False
            )
        except Exception as e:
            # If the data in Valkey is corrupted, fallback to defaults
            logger.error(f"Data corruption for user {request.user_id}: {str(e)}")
            return FeatureRecord(user_id=request.user_id, is_new_profile=True)
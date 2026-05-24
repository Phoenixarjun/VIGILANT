import redis
import os
import logging
from typing import Optional

logger = logging.getLogger(__name__)

class ModelRoutingService:
    def __init__(self):
        self.redis_url = os.getenv("VALKEY_URL", "redis://vigilant-valkey-features:6379/0")
        try:
            self.client = redis.from_url(self.redis_url, decode_responses=True)
            logger.info(f"ModelRoutingService connected to Redis at {self.redis_url}")
        except Exception as e:
            logger.error(f"Failed to connect to Redis: {str(e)}")
            self.client = None

    def promote_to_champion(self, tenant: str, model_name: str) -> bool:
        if not self.client:
            logger.error("Redis client not initialized")
            return False
        
        try:
            key = f"vigilant:routing:champion:{tenant.lower()}"
            self.client.set(key, model_name)
            logger.info(f"Promoted {model_name} to champion for tenant {tenant}")
            return True
        except Exception as e:
            logger.error(f"Error promoting model: {str(e)}")
            return False

    def get_current_champion(self, tenant: str) -> Optional[str]:
        if not self.client:
            return None
        try:
            key = f"vigilant:routing:champion:{tenant.lower()}"
            return self.client.get(key)
        except Exception as e:
            logger.error(f"Error fetching champion: {str(e)}")
            return None

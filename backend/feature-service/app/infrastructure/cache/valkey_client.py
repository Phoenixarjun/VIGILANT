import json
import logging
from typing import Optional
from redis import asyncio as aioredis
from redis.exceptions import RedisError

from app.domain.ports import AbstractCacheClient

logger = logging.getLogger(__name__)

class ValkeyCacheClient(AbstractCacheClient):
    """Concrete implementation of the cache client using async Redis/Valkey."""
    
    def __init__(self, redis_url: str):
        # We initialize a connection pool so we don't open/close connections per request
        self.redis = aioredis.from_url(
            redis_url, 
            encoding="utf-8", 
            decode_responses=True
        )

    async def get_user_profile(self, user_id: str) -> Optional[dict]:
        try:
            # We assume features are stored as JSON strings in Valkey
            # e.g., key: "features:user:U-991"
            key = f"features:user:{user_id}"
            data = await self.redis.get(key)
            
            if data:
                return json.loads(data)
            return None
            
        except Exception as e:
            # If Redis goes down or JSON deserialization fails, we log the error but don't crash the app.
            # We return None so the Service layer can inject the safe defaults.
            logger.error(f"Valkey fetch/decode failed for user {user_id}: {str(e)}")
            return None

    async def is_healthy(self) -> bool:
        try:
            return await self.redis.ping()
        except RedisError:
            return False
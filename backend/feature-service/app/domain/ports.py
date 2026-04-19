from abc import ABC, abstractmethod
from typing import Optional

class AbstractCacheClient(ABC):
    """
    Abstract Base Class defining the contract for any caching system.
    The business logic will depend on THIS, not on Redis directly.
    """
    
    @abstractmethod
    async def get_user_profile(self, user_id: str) -> Optional[dict]:
        """Fetch a user's historical feature profile from the cache."""
        pass
        
    @abstractmethod
    async def is_healthy(self) -> bool:
        """Check if the cache connection is alive."""
        pass
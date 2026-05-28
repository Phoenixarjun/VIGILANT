import pytest
from fastapi.testclient import TestClient
from main import app
from app.api.dependencies import get_feature_service, get_cache_client
from app.domain.ports import AbstractCacheClient
from app.services.feature_service import FeatureService
from typing import Optional

class MockCacheClient(AbstractCacheClient):
    def __init__(self):
        self.data = {}
        self.healthy = True
        self.raise_unhandled = False

    async def get_user_profile(self, user_id: str) -> Optional[dict]:
        if self.raise_unhandled:
            raise Exception("Fatal unhandled database error")
        return self.data.get(user_id)

    async def is_healthy(self) -> bool:
        return self.healthy

@pytest.fixture
def mock_cache_client():
    return MockCacheClient()

@pytest.fixture
def feature_service(mock_cache_client):
    return FeatureService(cache_client=mock_cache_client)

@pytest.fixture
def client(feature_service, mock_cache_client):
    # Register overrides to map our mock service and mock client
    app.dependency_overrides[get_feature_service] = lambda: feature_service
    app.dependency_overrides[get_cache_client] = lambda: mock_cache_client
    
    with TestClient(app) as test_client:
        yield test_client
        
    app.dependency_overrides.clear()

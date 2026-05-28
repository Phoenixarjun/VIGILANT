import os
os.environ["DATABASE_URL"] = "postgresql+asyncpg://postgres:postgres@localhost:5432/postgres"

import pytest
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock
from main import app
from infrastructure.database import get_db

@pytest.fixture
def mock_db_session():
    session = AsyncMock()
    return session

@pytest.fixture
def client(mock_db_session):
    # Override database session dependency injection
    app.dependency_overrides[get_db] = lambda: mock_db_session
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()

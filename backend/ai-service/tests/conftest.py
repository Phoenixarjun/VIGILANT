import os
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from typing import Generator

# Set test env vars BEFORE any app imports to prevent real DB/network access
os.environ["DB_URL"] = "sqlite:///:memory:"
os.environ["FERNET_ENCRYPTION_KEY"] = "5QMQN7WDh3QCSeKMRtmHWqMDL4eyrBWGTuXIw1xKCz8="
os.environ["LANGFUSE_PUBLIC_KEY"] = ""
os.environ["LANGFUSE_SECRET_KEY"] = ""
os.environ["ZIPKIN_URL"] = ""
os.environ["LANGFUSE_HOST"] = ""

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.infrastructure.database import Base, get_db
from app.models.domain import AIProviderConfig, AIAnalytics
from app.main import app
from app.core.config import settings as app_settings

# Reinforce test settings AFTER app import (overrides .env file parsing from config.py)
app_settings.FERNET_ENCRYPTION_KEY = "5QMQN7WDh3QCSeKMRtmHWqMDL4eyrBWGTuXIw1xKCz8="
app_settings.LANGFUSE_PUBLIC_KEY = ""
app_settings.LANGFUSE_SECRET_KEY = ""
app_settings.LANGFUSE_HOST = ""

# Also override os.environ after .env parsing to prevent Langfuse SDK from reading real keys
os.environ["LANGFUSE_PUBLIC_KEY"] = ""
os.environ["LANGFUSE_SECRET_KEY"] = ""
os.environ["LANGFUSE_HOST"] = ""

# Clear startup event handlers that try to connect to real Postgres
app.router.on_startup.clear()

# Build test database engine using SQLite in-memory with StaticPool so all
# connections share the same in-memory database (avoid "no such table" across connections)
test_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="function")
def db_session() -> Generator:
    Base.metadata.create_all(bind=test_engine)
    session = TestSessionLocal()
    try:
        yield session
        session.commit()
    finally:
        session.close()
        Base.metadata.drop_all(bind=test_engine)


@pytest.fixture(scope="function")
def client(db_session) -> Generator:
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture(scope="function")
def seeded_db_session(db_session):
    """Seeds the DB with a sample active provider for tests that need one."""
    from app.core.security import CryptoManager
    crypto = CryptoManager("5QMQN7WDh3QCSeKMRtmHWqMDL4eyrBWGTuXIw1xKCz8=")
    encrypted = crypto.encrypt("nvapi-test-key-12345")

    provider = AIProviderConfig(
        provider_name="nvidia",
        model_name="nvidia/llama-3.1-nemotron-70b-instruct",
        encrypted_api_key=encrypted,
        is_active=True,
    )
    db_session.add(provider)
    db_session.commit()
    return db_session


@pytest.fixture(scope="function")
def seeded_client(seeded_db_session) -> Generator:
    def override_get_db():
        yield seeded_db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def mock_llm():
    """Returns a mock ChatOpenAI-compatible object whose ainvoke returns a verdict JSON string."""
    mock = AsyncMock(spec=["ainvoke"])
    mock.ainvoke = AsyncMock(return_value=MagicMock(
        content='{"risk_level": "HIGH", "reasoning": ["Test reasoning"], "action": "BLOCK"}'
    ))
    return mock

import os
os.environ["VALKEY_URL"] = "redis://localhost:6379/0"

import pytest
from unittest.mock import patch
from fastapi.testclient import TestClient

@pytest.fixture(autouse=True)
def mock_load_models():
    # Globally mock load_models to avoid loading heavy ONNX files repeatedly
    with patch("src.core.registry.registry.load_models") as mock:
        yield mock

@pytest.fixture
def client():
    # Import app inside the fixture after patching environment/methods
    from src.main import app
    with TestClient(app) as test_client:
        yield test_client

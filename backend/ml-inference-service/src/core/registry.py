import os
import json
import logging
import redis
from pathlib import Path
from typing import Dict, Optional, Any
from src.core.config import settings
from src.services.scorer import ONNXRunner

logger = logging.getLogger(__name__)

class ModelRegistry:
    def __init__(self):
        # Nested dict: self.models[tenant_id][model_name] = ONNXRunner
        self.models: Dict[str, Dict[str, ONNXRunner]] = {}
        self.model_base_dir = settings.MODEL_BASE_DIR
        
        # Initialize Redis client for dynamic routing
        try:
            self.redis_client = redis.from_url(settings.VALKEY_URL, decode_responses=True)
            logger.info(f"ModelRegistry connected to Redis at {settings.VALKEY_URL}")
        except Exception as e:
            logger.error(f"Failed to connect to Redis: {str(e)}")
            self.redis_client = None

    def load_models(self):
        """
        Scans the MODEL_BASE_DIR for subdirectories (tenants).
        In each subdirectory, loads all available .onnx models.
        """
        logger.info(f"Scanning for models in {self.model_base_dir}...")
        
        if not self.model_base_dir.exists():
            logger.warning(f"Models directory not found at {self.model_base_dir}")
            return

        for tenant_dir in self.model_base_dir.iterdir():
            if tenant_dir.is_dir():
                tenant_id = tenant_dir.name
                if tenant_id not in self.models:
                    self.models[tenant_id] = {}
                
                # Scan all .onnx files in the tenant directory
                onnx_files = list(tenant_dir.glob("*.onnx"))
                
                for onnx_path in onnx_files:
                    model_name = onnx_path.name
                    
                    # Try to find matching features contract
                    # 1. model_name_features.json (e.g. model.onnx -> model_features.json)
                    # 2. tenant_features.json (fallback)
                    features_path = tenant_dir / f"{onnx_path.stem}_features.json"
                    if not features_path.exists():
                        features_path = tenant_dir / f"{tenant_id}_features.json"
                    
                    if features_path.exists():
                        try:
                            with open(features_path, 'r') as f:
                                contract = json.load(f)
                                expected_features = contract.get("expected_features", [])
                            
                            if not expected_features:
                                logger.error(f"Tenant '{tenant_id}', Model '{model_name}': No 'expected_features' found")
                                continue
                                
                            runner = ONNXRunner(str(onnx_path), expected_features)
                            self.models[tenant_id][model_name] = runner
                            logger.info(f"✅ Loaded model '{model_name}' for tenant '{tenant_id}'")
                        except Exception as e:
                            logger.error(f"❌ Failed to load model '{model_name}' for tenant '{tenant_id}': {str(e)}")
                    else:
                        logger.warning(f"Tenant '{tenant_id}': No features contract found for model {model_name}")

    def get_runner(self, tenant_id: str) -> Optional[ONNXRunner]:
        """
        Retrieve the ONNXRunner for the given tenant_id by checking Redis for the current champion.
        """
        tenant_models = self.models.get(tenant_id)
        if not tenant_models:
            return None

        # 1. Check Redis for champion routing
        champion_name = None
        if self.redis_client:
            try:
                redis_key = f"{settings.VALKEY_CHAMPION_KEY_PREFIX}{tenant_id.lower()}"
                champion_name = self.redis_client.get(redis_key)
                if champion_name:
                    logger.debug(f"Redis routing: Tenant '{tenant_id}' -> Champion '{champion_name}'")
            except Exception as e:
                logger.error(f"Error reading from Redis: {str(e)}")

        # 2. If champion found in Redis, try to return it
        if champion_name:
            # Handle both 'model.onnx' and 'model' (strip extension if needed)
            if champion_name in tenant_models:
                return tenant_models[champion_name]
            
            # Try with extension if user only provided the base name
            if not champion_name.endswith(".onnx"):
                name_with_ext = f"{champion_name}.onnx"
                if name_with_ext in tenant_models:
                    return tenant_models[name_with_ext]
            
            logger.warning(f"Champion model '{champion_name}' from Redis not found for tenant '{tenant_id}'. Falling back.")

        # 3. Fallback: Return the first available model if no champion is set or found
        if tenant_models:
            first_model = list(tenant_models.keys())[0]
            return tenant_models[first_model]
            
        return None

# Singleton registry instance
registry = ModelRegistry()

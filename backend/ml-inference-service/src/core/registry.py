import os
import json
import logging
from pathlib import Path
from typing import Dict, Optional
from src.core.config import settings
from src.services.scorer import ONNXRunner

logger = logging.getLogger(__name__)

class ModelRegistry:
    def __init__(self):
        self.models: Dict[str, ONNXRunner] = {}
        self.model_base_dir = settings.MODEL_BASE_DIR

    def load_models(self):
        """
        Scans the MODEL_BASE_DIR for subdirectories (tenants).
        In each subdirectory, looks for an .onnx model and a _features.json contract.
        If both are found, initializes an ONNXRunner and registers it under the tenant_id.
        """
        logger.info(f"Scanning for models in {self.model_base_dir}...")
        
        if not self.model_base_dir.exists():
            logger.warning(f"Models directory not found at {self.model_base_dir}")
            return

        for tenant_dir in self.model_base_dir.iterdir():
            if tenant_dir.is_dir():
                tenant_id = tenant_dir.name
                onnx_path = None
                features_path = None
                
                # Scan files in the tenant directory
                for file_path in tenant_dir.iterdir():
                    if file_path.suffix == '.onnx':
                        onnx_path = file_path
                    elif file_path.name.endswith('_features.json'):
                        features_path = file_path
                
                if onnx_path and features_path:
                    try:
                        with open(features_path, 'r') as f:
                            contract = json.load(f)
                            expected_features = contract.get("expected_features", [])
                        
                        if not expected_features:
                            logger.error(f"Tenant '{tenant_id}': No 'expected_features' found in {features_path.name}")
                            continue
                            
                        runner = ONNXRunner(str(onnx_path), expected_features)
                        self.models[tenant_id] = runner
                        logger.info(f"✅ Successfully loaded model for tenant: '{tenant_id}' from {onnx_path.name}")
                    except Exception as e:
                        logger.error(f"❌ Failed to load model for tenant '{tenant_id}': {str(e)}")
                else:
                    logger.warning(f"Tenant '{tenant_id}': Missing .onnx or _features.json in {tenant_dir}")

    def get_runner(self, tenant_id: str) -> Optional[ONNXRunner]:
        """
        Retrieve the ONNXRunner for the given tenant_id.
        """
        return self.models.get(tenant_id)

# Singleton registry instance
registry = ModelRegistry()

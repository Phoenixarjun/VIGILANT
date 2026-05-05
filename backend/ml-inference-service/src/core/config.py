from pydantic_settings import BaseSettings
from pathlib import Path

class Settings(BaseSettings):
    APP_NAME: str = "ML Inference Service"
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"
    
    # Path to the mock S3 bucket directory
    MODELS_DIR: Path = Path("../../mock_s3_bucket/models").resolve()

    class Config:
        env_file = ".env"

settings = Settings()

from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",  # Ignore extra environment variables from Docker
        case_sensitive=False
    )
    
    APP_NAME: str = "ML Inference Service"
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"
    PORT: int = 8000
    
    # Base directory for dynamic model scanning
    MODEL_BASE_DIR: Path = Path("/app/models")

    def __init__(self, **values):
        super().__init__(**values)
        # Fallback for local development if /app/models doesn't exist
        if not self.MODEL_BASE_DIR.exists():
            self.MODEL_BASE_DIR = Path(__file__).parent.parent.parent.parent.parent / "mock_s3_bucket" / "models"
            self.MODEL_BASE_DIR = self.MODEL_BASE_DIR.resolve()

settings = Settings()

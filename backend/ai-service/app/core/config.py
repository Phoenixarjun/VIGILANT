import os

# Manually parse .env file if it exists in current or parent directories to populate environment variables
for env_path in [".env", "../.env", "backend/ai-service/.env"]:
    if os.path.exists(env_path):
        with open(env_path) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    key, val = line.split("=", 1)
                    os.environ[key.strip()] = val.strip().strip("'\"")
        break


class Settings:
    PORT: int = int(os.getenv("PORT", "8107"))
    DB_URL: str = os.getenv("DB_URL", "")
    FERNET_ENCRYPTION_KEY: str = os.getenv("FERNET_ENCRYPTION_KEY", "")
    LANGFUSE_PUBLIC_KEY: str = os.getenv("LANGFUSE_PUBLIC_KEY", "")
    LANGFUSE_SECRET_KEY: str = os.getenv("LANGFUSE_SECRET_KEY", "")
    LANGFUSE_HOST: str = os.getenv("LANGFUSE_HOST", "")


settings = Settings()

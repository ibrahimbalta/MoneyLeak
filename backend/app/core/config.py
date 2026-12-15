from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "MoneyLeak Hunter"
    APP_TAGLINE: str = "Find the money your ERP missed."
    APP_ENV: str = "development"
    DEBUG: bool = False

    SECRET_KEY: str = "dev-secret-key-change-in-production-64-bytes-minimum-placeholder"
    SESSION_COOKIE_NAME: str = "mlh_session"
    SESSION_EXPIRE_HOURS: int = 12
    SESSION_COOKIE_SECURE: bool = False
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    DATABASE_URL: str = "sqlite:///./moneyleak_hunter.db"
    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/1"

    MAX_UPLOAD_SIZE_MB: int = 25
    UPLOAD_STORAGE_DIR: str = "./storage/uploads"

    RATE_LIMIT_LOGIN_PER_MINUTE: int = 15
    RATE_LIMIT_API_PER_MINUTE: int = 240

    @property
    def sqlalchemy_database_url(self) -> str:
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def upload_path(self) -> Path:
        path = Path(self.UPLOAD_STORAGE_DIR).resolve()
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()

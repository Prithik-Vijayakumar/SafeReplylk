from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "SafeReply LK"
    debug: bool = False
    enable_docs: bool = True
    database_url: str
    jwt_secret: str
    hash_pepper: str
    extraction_provider: str = "mock_ocr"

    @field_validator("jwt_secret", "hash_pepper")
    @classmethod
    def validate_secret(cls, value: str) -> str:
        if len(value) < 32 or value.startswith("REPLACE_"):
            raise ValueError("Secret must be at least 32 characters and not a placeholder.")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
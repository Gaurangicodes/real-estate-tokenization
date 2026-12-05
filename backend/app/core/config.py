from functools import lru_cache
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_ENV: str = "development"
    DATABASE_URL: str = (
        "postgresql+psycopg://gateway_app:CHANGE_ME@localhost:5432/property_gateway"
    )
    JWT_SECRET: str = "dev-only-change-me-at-least-32-characters-long"
    JWT_EXPIRE_MINUTES: int = 60
    REFRESH_EXPIRE_MINUTES: int = 60 * 24 * 7
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    RPC_URL: str = "http://127.0.0.1:8545"
    CHAIN_ID: int = 31337
    PROPERTY_TOKEN_ADDRESS: str = ""
    DIVIDEND_CONTRACT_ADDRESS: str = ""
    MARKETPLACE_CONTRACT_ADDRESS: str = ""
    DEMO_TOKEN_ADDRESS: str = ""
    BLOCK_EXPLORER_BASE_URL: str = ""

    @model_validator(mode="after")
    def validate_production_settings(self) -> "Settings":
        if self.APP_ENV.lower() == "production":
            if "CHANGE_ME" in self.DATABASE_URL:
                raise ValueError("DATABASE_URL contains placeholder password in production")
            if (
                "change-me" in self.JWT_SECRET.lower()
                or len(self.JWT_SECRET) < 32
            ):
                raise ValueError("JWT_SECRET must be a strong >=32 char secret in production")
            if not self.PROPERTY_TOKEN_ADDRESS:
                raise ValueError("PROPERTY_TOKEN_ADDRESS is required in production")
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

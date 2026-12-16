from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator
from typing import Optional


class Settings(BaseSettings):
    # Database
    DATABASE_URL: str = "sqlite:///./stock_market.db"
    
    # JWT Settings
    SECRET_KEY: str = "change-this-secret-key-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    
    # CORS
    CORS_ORIGINS: str = "*"

    # Background services
    ENABLE_LEGACY_MARKET_MAKER: bool = False
    
    # Supabase & Google Auth
    SUPABASE_URL: str = "https://hexxnpoawtwikpwcbivt.supabase.co"
    SUPABASE_KEY: str = "sb_publishable_ml72dVoZnvdtqoSBy71J2g_gPnfJBmM"

    model_config = SettingsConfigDict(
        env_file=(".env", "backend/.env"),
        case_sensitive=True,
        extra="ignore"
    )

    @field_validator("SECRET_KEY")
    @classmethod
    def validate_secret_key(cls, v: str) -> str:
        insecure_keys = {
            "change-this-secret-key-in-production",
            "your-secret-key-here",
            "secret",
            "password",
            "12345678",
        }
        stripped = v.strip()
        if stripped.lower() in insecure_keys or len(stripped) < 32:
            raise ValueError(
                "Insecure SECRET_KEY detected! A cryptographically secure key of at least 32 characters must be configured in environment."
            )
        return stripped

    @property
    def cors_origins_list(self) -> list[str]:
        if self.CORS_ORIGINS == "*":
            return ["*"]
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",")]


settings = Settings()

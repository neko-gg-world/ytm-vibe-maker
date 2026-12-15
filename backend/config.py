"""Configuration management for VibeSync."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    demo_mode: bool = True
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    ytm_auth_path: str = "browser.json"
    ytm_auth_json: str = ""
    ytm_authorization: str = ""
    ytm_cookie: str = ""
    api_auth_token: str = ""
    database_path: str = "vibesync.db"
    cors_origins: str = "*"

    def resolve_ytm_auth_path(self) -> Path | None:
        """Return the configured YT Music auth file path if it exists on disk."""
        configured = Path(self.ytm_auth_path)
        if configured.is_file():
            return configured
        if self.ytm_auth_path == "browser.json":
            oauth_fallback = Path("oauth.json")
            if oauth_fallback.is_file():
                return oauth_fallback
        return None

    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


def get_settings() -> Settings:
    """Return a fresh Settings instance."""
    return Settings()

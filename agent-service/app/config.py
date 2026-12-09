from functools import lru_cache
from pathlib import Path

from pydantic import AnyHttpUrl, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

SERVICE_ROOT = Path(__file__).resolve().parents[1]


def default_sqlite_path() -> str:
    return str(SERVICE_ROOT / ".data" / "checkpoints.sqlite")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=("../.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    environment: str = Field(default="development", alias="NUVRA_ENV")
    model_provider: str = Field(default="openrouter", alias="NUVRA_PROVIDER")
    openrouter_api_key: str = Field(default="", alias="OPENROUTER_API_KEY")
    openai_api_key: str = Field(default="", alias="OPENAI_API_KEY")
    anthropic_api_key: str = Field(default="", alias="ANTHROPIC_API_KEY")
    reasoning_model: str = Field(default="openai/gpt-4o-mini", alias="NUVRA_REASONING_MODEL")
    planner_model: str = Field(default="openai/gpt-4o-mini", alias="NUVRA_PLANNER_MODEL")
    critic_model: str = Field(default="openai/gpt-4o-mini", alias="NUVRA_CRITIC_MODEL")

    database_url: str = Field(default="", alias="DATABASE_URL")
    agent_service_url: str = Field(default="http://localhost:8000", alias="AGENT_SERVICE_URL")
    web_origin: str = Field(default="http://localhost:3000", alias="NUVRA_WEB_ORIGIN")

    langsmith_tracing: bool = Field(default=False, alias="LANGSMITH_TRACING")
    langsmith_api_key: str = Field(default="", alias="LANGSMITH_API_KEY")

    sqlite_checkpoint_path: str = Field(default_factory=default_sqlite_path, alias="SQLITE_CHECKPOINT_PATH")
    graph_version: str = "proof-agent-v0.1"

    request_timeout_seconds: float = 8.0
    max_body_bytes: int = 350_000
    max_redirects: int = 3
    max_concurrent_runs: int = 2

    cors_origins: list[str | AnyHttpUrl] = []

    @property
    def allowed_origins(self) -> list[str]:
        return [str(origin).rstrip("/") for origin in self.cors_origins] or [
            self.web_origin.rstrip("/")
        ]

    def checkpoint_backend(self) -> str:
        url = self.database_url.strip()
        if url:
            if not url.startswith(("postgres://", "postgresql://")):
                raise RuntimeError("DATABASE_URL must be a postgres or postgresql connection string.")
            return "postgres"
        if self.environment.strip().lower() == "production":
            raise RuntimeError(
                "NUVRA_ENV=production requires DATABASE_URL. The service will not checkpoint to SQLite in production."
            )
        return "sqlite"


@lru_cache
def get_settings() -> Settings:
    return Settings()

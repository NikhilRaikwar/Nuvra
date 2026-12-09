import json
import logging
from tempfile import gettempdir

import pytest

from app.api.run_store import RunStore
from app.config import Settings
from app.logging_config import JsonFormatter
from app.models.llm import create_chat_model
from app.models.schemas import OpportunityInput, ProfileInput, RunCreateRequest, RunStatus


def test_production_requires_postgres(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("NUVRA_ENV", raising=False)
    monkeypatch.delenv("POSTGRES_HOST", raising=False)
    monkeypatch.delenv("POSTGRES_PASSWORD", raising=False)
    settings = Settings(environment="production", database_url="", postgres_host="", postgres_password="")
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        settings.checkpoint_backend()


def test_postgres_parts_form_a_url_without_a_committed_password(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    settings = Settings(
        environment="production",
        database_url="",
        postgres_host="postgres",
        postgres_user="nuvra",
        postgres_db="nuvra",
        postgres_password="x",
    )
    assert settings.checkpoint_backend() == "postgres"
    assert settings.resolved_database_url() == "postgresql://nuvra:x@postgres:5432/nuvra"


def test_non_postgres_url_is_rejected(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    settings = Settings(environment="development", database_url="sqlite:///local.db")
    with pytest.raises(RuntimeError, match="postgres"):
        settings.checkpoint_backend()


def test_development_checkpoint_is_a_stable_sqlite_file(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("SQLITE_CHECKPOINT_PATH", raising=False)
    monkeypatch.delenv("NUVRA_ENV", raising=False)
    settings = Settings(environment="development", database_url="")
    assert settings.checkpoint_backend() == "sqlite"
    assert settings.sqlite_checkpoint_path.endswith(".data/checkpoints.sqlite")
    assert not settings.sqlite_checkpoint_path.startswith(gettempdir())


def test_unknown_provider_is_rejected(monkeypatch):
    monkeypatch.setenv("NUVRA_PROVIDER", "local")
    settings = Settings(model_provider="local")
    with pytest.raises(RuntimeError, match="NUVRA_PROVIDER"):
        create_chat_model(settings, "gpt-4o-mini")


def test_openai_provider_requires_a_key(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    settings = Settings(model_provider="openai", openai_api_key="")
    with pytest.raises(RuntimeError, match="OPENAI_API_KEY"):
        create_chat_model(settings, "gpt-4o-mini")


def test_log_line_is_json():
    record = logging.LogRecord(
        name="nuvra.runs",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="run finished",
        args=(),
        exc_info=None,
    )
    record.event = "run.finished"
    record.run_id = "run-1"
    payload = json.loads(JsonFormatter().format(record))
    assert payload["event"] == "run.finished"
    assert payload["run_id"] == "run-1"
    assert payload["message"] == "run finished"


@pytest.mark.asyncio
async def test_snapshot_rehydrates_from_sqlite(tmp_path, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("NUVRA_ENV", "development")
    settings = Settings(
        environment="development",
        database_url="",
        sqlite_checkpoint_path=str(tmp_path / "checkpoints.sqlite"),
    )
    store = RunStore(settings)
    request = RunCreateRequest(
        opportunity=OpportunityInput(
            text="We need an agentic RAG system with retrieval, traces, and tests.",
            url=None,
        ),
        profile=ProfileInput(
            identity="AI builder",
            resumeText="Built a RAG project with manual approval and tests.",
            githubUrl="",
            portfolioUrl="",
            targetRoles=["AI Engineer"],
        ),
    )
    created = await store.create_run(request)
    await store._tasks[created.runId]
    finished = await store.get(created.runId)
    assert finished is not None
    assert finished.status == RunStatus.completed
    assert finished.proofPacket is not None
    store._snapshots.clear()
    store._inputs.clear()
    restored = await store.get(created.runId)
    assert restored is not None
    assert restored.runId == created.runId
    assert restored.proofPacket is not None
    assert restored.proofPacket.proof_objective
    await store.stop()

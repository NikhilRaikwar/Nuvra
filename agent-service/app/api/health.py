from fastapi import APIRouter

from app.config import get_settings

router = APIRouter()


@router.get("/health")
async def health() -> dict:
    settings = get_settings()
    backend = settings.checkpoint_backend()
    return {
        "status": "ok",
        "service": "nuvra-agent-service",
        "environment": settings.environment,
        "graphVersion": settings.graph_version,
        "checkpointer": backend,
        "durable": backend == "postgres",
    }


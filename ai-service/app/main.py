
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core.config import get_settings
from app.core.logging import configure_logging, get_logger


settings = get_settings()

configure_logging()
logger = get_logger("sentinelai.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(
        "ai_service_starting",
        service=settings.app_name,
        environment=settings.app_env,
    )

    yield

    logger.info("ai_service_shutting_down")


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    lifespan=lifespan,
)


@app.get("/health")
def health() -> dict[str, str]:
    logger.info("health_check_requested")

    return {
        "status": "ok",
        "service": "ai-service",
        "environment": settings.app_env,
    }


@app.get("/api/v1/health")
def api_health() -> dict[str, str]:
    return health()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host=settings.app_host,
        port=settings.app_port,
        reload=settings.app_env == "development",
    )

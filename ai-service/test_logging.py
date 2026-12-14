
from app.core.logging import configure_logging, get_logger


configure_logging()

logger = get_logger("sentinelai.test")

logger.debug("debug_message", component="logging")

logger.info(
    "ai_service_started",
    service="sentinelai-ai",
    environment="development",
)

logger.warning(
    "telemetry_response_slow",
    service="payment-service",
    response_time_ms=2500,
)

logger.error(
    "incident_retrieval_failed",
    incident_id="INV-101",
    error="Telemetry engine unavailable",
)


try:
    raise ValueError("Simulated investigation error")
except ValueError:
    logger.exception(
        "investigation_failed",
        investigation_id="INV-101",
    )

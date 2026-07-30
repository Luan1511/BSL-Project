from contextlib import asynccontextmanager
import asyncio
import logging

from fastapi import FastAPI

from app.api.routers.alerts import router as alerts_router
from app.api.routers.auth import router as auth_router
from app.api.routers.commands import router as commands_router
from app.api.routers.devices import router as devices_router
from app.api.routers.images import router as images_router
from app.api.routers.mqtt import router as mqtt_router
from app.api.routers.telemetry import router as telemetry_router
from app.api.routers.users import router as users_router
from app.core.config import settings
from app.core.logging import configure_logging
from app.database import SessionLocal, initialize_database
from app.mqtt.command_worker import run_command_timeout_worker
from app.mqtt.consumer import MQTTConsumer
from app.mqtt.publisher import MQTTPublisher
from app.repositories.command_repository import CommandRepository
from app.repositories.telemetry_repository import TelemetryRepository
from app.services.command_service import CommandService
from app.services.telemetry_service import TelemetryService

configure_logging()
logger = logging.getLogger(__name__)

_mqtt_consumer: MQTTConsumer | None = None
_command_worker_task: asyncio.Task | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global _mqtt_consumer, _command_worker_task

    # 1. Initialize database schema
    await initialize_database()
    logger.info("Database initialized")

    # 2. Start MQTT consumer (connect to broker + subscribe)
    try:
        # Create a shared DB session for the consumer's lifetime
        _consumer_session = SessionLocal()
        telemetry_service = TelemetryService(TelemetryRepository(_consumer_session))
        command_service = CommandService(CommandRepository(_consumer_session))
        _mqtt_consumer = MQTTConsumer(
            telemetry_service=telemetry_service,
            command_service=command_service,
        )
        _mqtt_consumer.start()
        logger.info("MQTT consumer started with TelemetryService + CommandService")
    except Exception as exc:
        logger.error("MQTT consumer failed to start: %s", exc)

    # 3. Start command lifecycle (timeout / retry) background worker
    try:
        _command_worker_task = asyncio.create_task(
            run_command_timeout_worker(
                session_factory=SessionLocal,
                publisher=MQTTPublisher(),
            ),
            name="command-lifecycle-worker",
        )
        logger.info("Command lifecycle worker started")
    except Exception as exc:
        logger.error("Command lifecycle worker failed to start: %s", exc)

    yield  # Application is running

    # ------------------------------------------------------------------ shutdown
    # 4. Cancel the background worker
    if _command_worker_task is not None and not _command_worker_task.done():
        _command_worker_task.cancel()
        try:
            await _command_worker_task
        except asyncio.CancelledError:
            pass
        logger.info("Command lifecycle worker stopped")

    # 5. Disconnect MQTT consumer
    if _mqtt_consumer is not None:
        _mqtt_consumer.stop()
        logger.info("MQTT consumer stopped")


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(devices_router)
app.include_router(telemetry_router)
app.include_router(commands_router)
app.include_router(images_router)
app.include_router(alerts_router)
app.include_router(users_router)
app.include_router(mqtt_router)


from fastapi import Request
from fastapi.responses import JSONResponse
from app.core.exceptions import (
    AuthenticationError,
    AuthorizationError,
    NotFoundError,
    ValidationError,
)


@app.exception_handler(AuthenticationError)
async def authentication_error_handler(request: Request, exc: AuthenticationError) -> JSONResponse:
    return JSONResponse(status_code=401, content={"detail": str(exc)})


@app.exception_handler(AuthorizationError)
async def authorization_error_handler(request: Request, exc: AuthorizationError) -> JSONResponse:
    return JSONResponse(status_code=403, content={"detail": str(exc)})


@app.exception_handler(NotFoundError)
async def not_found_error_handler(request: Request, exc: NotFoundError) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})


@app.exception_handler(ValidationError)
async def validation_error_handler(request: Request, exc: ValidationError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.get("/", tags=["root"])
async def root() -> dict[str, str]:
    """Root endpoint welcoming users and pointing to Swagger docs."""
    return {
        "message": f"Welcome to {settings.app_name} API",
        "docs": "/docs",
        "health": "/health",
    }


@app.get("/health", tags=["health"])
async def health_check() -> dict[str, object]:
    """System health endpoint — returns component status at a glance."""
    return {
        "status": "ok",
        "environment": settings.app_environment,
        "database": {
            "host": settings.database_host,
            "port": settings.database_port,
            "database": settings.postgres_db,
        },
        "mqtt": {
            "host": settings.mqtt_broker_host,
            "port": settings.mqtt_broker_port,
            "consumer_active": _mqtt_consumer is not None,
            "broker_connected": _mqtt_consumer.client.is_connected if _mqtt_consumer else False,
        },
        "minio": {
            "endpoint": settings.minio_endpoint,
        },
        "workers": {
            "command_lifecycle": _command_worker_task is not None and not _command_worker_task.done(),
        },
    }

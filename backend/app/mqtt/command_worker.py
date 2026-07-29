from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.command import Command

logger = logging.getLogger(__name__)

# Configuration constants
COMMAND_TIMEOUT_SECONDS: int = 30
COMMAND_MAX_RETRIES: int = 3
WORKER_POLL_INTERVAL_SECONDS: float = 10.0

STATUS_PENDING = "pending"
STATUS_SENT = "sent"
STATUS_ACKED = "acked"
STATUS_TIMEOUT = "timeout"
STATUS_FAILED = "failed"


async def run_command_timeout_worker(
    session_factory,
    publisher=None,
) -> None:
    """Background asyncio task that enforces command timeouts and retry logic.

    Runs indefinitely until cancelled.  Every ``WORKER_POLL_INTERVAL_SECONDS``
    seconds it queries for commands that are in ``sent`` state and have
    exceeded ``COMMAND_TIMEOUT_SECONDS``.  For each:
      - If ``retry_count < COMMAND_MAX_RETRIES``  →  re-dispatch (increment retry, reset to pending/sent)
      - Otherwise                                 →  mark as ``failed``

    Args:
        session_factory: Async SQLAlchemy session factory (``async_sessionmaker``).
        publisher:        ``MQTTPublisher`` instance used to re-dispatch retried commands.
    """
    logger.info(
        "Command lifecycle worker started (timeout=%ds, max_retries=%d, interval=%ds)",
        COMMAND_TIMEOUT_SECONDS,
        COMMAND_MAX_RETRIES,
        WORKER_POLL_INTERVAL_SECONDS,
    )

    while True:
        try:
            await _process_timed_out_commands(session_factory, publisher)
        except asyncio.CancelledError:
            logger.info("Command lifecycle worker cancelled")
            raise
        except Exception as exc:
            logger.error("Command lifecycle worker error: %s", exc, exc_info=True)

        await asyncio.sleep(WORKER_POLL_INTERVAL_SECONDS)


async def _process_timed_out_commands(session_factory, publisher) -> None:
    """Find timed-out commands and apply retry / fail logic."""
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=COMMAND_TIMEOUT_SECONDS)

    async with session_factory() as session:
        result = await session.execute(
            select(Command).where(
                Command.status == STATUS_SENT,
                Command.updated_at < cutoff,
            )
        )
        timed_out: list[Command] = list(result.scalars().all())

    if not timed_out:
        return

    logger.info("Found %d timed-out command(s) to process", len(timed_out))

    for command in timed_out:
        async with session_factory() as session:
            # Reload command in new session
            fresh: Command | None = await session.get(Command, command.id)
            if fresh is None or fresh.status != STATUS_SENT:
                # Already handled by another process or ACKed in the meantime
                continue

            if fresh.retry_count < COMMAND_MAX_RETRIES:
                fresh.retry_count += 1
                fresh.status = STATUS_SENT
                fresh.updated_at = datetime.now(timezone.utc)
                await session.commit()
                await session.refresh(fresh)

                if publisher is not None:
                    from fastapi.encoders import jsonable_encoder
                    publisher.publish_command(
                        str(fresh.device_id),
                        jsonable_encoder({
                            "command_id": str(fresh.id),
                            "command": fresh.command,
                            "payload": fresh.payload,
                            "idempotency_key": fresh.idempotency_key,
                            "qos": fresh.qos,
                            "retry_count": fresh.retry_count,
                        }),
                    )
                    logger.info(
                        "Command %s retried (attempt %d/%d) for device %s",
                        fresh.id,
                        fresh.retry_count,
                        COMMAND_MAX_RETRIES,
                        fresh.device_id,
                    )
            else:
                # Exhausted retries → mark as timeout then failed
                fresh.status = STATUS_TIMEOUT
                fresh.updated_at = datetime.now(timezone.utc)
                await session.commit()

                async with session_factory() as fail_session:
                    failed = await fail_session.get(Command, fresh.id)
                    if failed is not None:
                        failed.status = STATUS_FAILED
                        failed.updated_at = datetime.now(timezone.utc)
                        await fail_session.commit()

                logger.warning(
                    "Command %s permanently failed after %d retries for device %s",
                    fresh.id,
                    fresh.retry_count,
                    fresh.device_id,
                )

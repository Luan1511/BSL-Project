from __future__ import annotations

import logging
from typing import Any
from uuid import UUID, uuid4
from datetime import date, datetime

from fastapi import UploadFile

from sqlalchemy.exc import IntegrityError

from app.core.exceptions import NotFoundError
from app.models.image import Image
from app.repositories.device_repository import DeviceRepository
from app.repositories.image_repository import ImageRepository
from app.services.storage_service import StorageError, StorageService
from app.services.waste_level_service import WasteLevelService

logger = logging.getLogger(__name__)

_BUCKET = "bsl-images"


class ImageService:
    """Business logic for image operations backed by MinIO."""

    def __init__(
        self,
        repository: ImageRepository,
        storage_service: StorageService | None = None,
        waste_level_service: WasteLevelService | None = None,
        device_repository: DeviceRepository | None = None,
    ) -> None:
        self.repository = repository
        self.storage = storage_service or StorageService()
        self.waste_level_service = waste_level_service
        self.device_repository = device_repository

    async def list_images(self, device_id: UUID) -> list[Image]:
        """Return all images for a device ordered by creation time desc."""
        return await self.repository.list_by_device(device_id)

    async def get_image(self, image_id: UUID) -> Image:
        """Return a single image record or raise NotFoundError."""
        image = await self.repository.get_by_id(image_id)
        if image is None:
            raise NotFoundError(f"Image {image_id} not found")
        return image

    async def upload_image(
        self,
        device_id: UUID,
        upload: UploadFile,
        captured_at: datetime | None = None,
        *,
        camera_day: date | None = None,
        camera_digest: str | None = None,
        capture_event_id: str | None = None,
        received_at: datetime | None = None,
    ) -> Image:
        """Upload file to MinIO and persist metadata to the database.

        The object key follows the convention:
            ``devices/<device_id>/<uuid>``

        Camera uploads reserve a day only after MinIO has stored the image.
        """
        file_name = upload.filename or "upload"
        object_key = f"devices/{device_id}/{uuid4()}"
        content_type = upload.content_type or "application/octet-stream"

        if self.device_repository:
            device = await self.device_repository.get_by_id(device_id)
            if device is None:
                raise NotFoundError(f"Device {device_id} not found")

        data: bytes = await upload.read()

        try:
            upload_result = await self.storage.upload_bytes(
                data,
                object_name=object_key,
                content_type=content_type,
                bucket=_BUCKET,
            )
            storage_backend = upload_result.get("storage", "unknown")
        except StorageError as exc:
            logger.error("Storage upload failed for device %s / %s: %s", device_id, file_name, exc)
            storage_backend = "error"
        if camera_day and storage_backend != 'minio':
            raise StorageError('Camera image storage is unavailable')

        image = Image(
            device_id=device_id,
            file_name=file_name,
            object_key=object_key,
            content_type=content_type,
            captured_at=captured_at,
            timestamp_source=('device' if camera_day else 'user') if captured_at else 'received',
            analysis_requested=False,
            camera_day=camera_day,
            camera_digest=camera_digest,
            capture_event_id=capture_event_id,
            **({'created_at': received_at} if received_at else {}),
        )
        try:
            saved = await self.repository.create(image)
        except IntegrityError as exc:
            raise NotFoundError(f"Device {device_id} not found") from exc

        logger.info(
            "Image persisted id=%s device=%s key=%s backend=%s",
            saved.id,
            device_id,
            object_key,
            storage_backend,
        )

        # Run AI waste level detection pipeline
        if self.waste_level_service:
            waste_result = await self.waste_level_service.analyze_image_bytes(
                data,
                device_id=device_id,
                image_id=saved.id,
            )
            setattr(saved, "waste_analysis", waste_result)
            logger.info("AI waste analysis for device %s: %s", device_id, waste_result.get("message"))

        return saved

    async def create_image(self, image_data: dict[str, Any]) -> Image:
        """Create an image record directly from metadata (no file upload).

        Used when the ESP32 sends only the object key after uploading
        directly to MinIO via a presigned URL.
        """
        dev_id = image_data.get("device_id")
        if self.device_repository and dev_id:
            device = await self.device_repository.get_by_id(dev_id)
            if device is None:
                raise NotFoundError(f"Device {dev_id} not found")

        image = Image(**image_data)
        try:
            return await self.repository.create(image)
        except IntegrityError as exc:
            raise NotFoundError(f"Device {dev_id} not found") from exc

    async def get_presigned_url(self, image_id: UUID, expires_seconds: int = 3600) -> str | None:
        """Return a temporary presigned URL so the frontend can fetch the image."""
        image = await self.get_image(image_id)
        return await self.storage.get_presigned_url(
            image.object_key,
            bucket=_BUCKET,
            expires_seconds=expires_seconds,
        )

    async def delete_image(self, image_id: UUID) -> None:
        """Delete image from MinIO and remove the database record."""
        image = await self.get_image(image_id)
        deleted = await self.storage.delete_object(image.object_key, bucket=_BUCKET)
        if not deleted:
            logger.warning("Object '%s' could not be deleted from MinIO (continuing)", image.object_key)
        await self.repository.delete(image_id)
        logger.info("Image record %s deleted", image_id)

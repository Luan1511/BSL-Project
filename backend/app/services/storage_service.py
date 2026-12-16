from __future__ import annotations

import asyncio
import io
import logging
from datetime import timedelta
from typing import Any

from app.core.config import settings

logger = logging.getLogger(__name__)

_BUCKET_NAME = "bsl-images"


class StorageError(Exception):
    """Raised when a MinIO storage operation fails."""


class StorageService:
    """Production MinIO object storage service.

    All blocking SDK calls are executed in a thread-pool executor so they
    do not block the asyncio event loop.  When MinIO is unavailable (e.g.
    during unit tests or local development without Docker) every public
    method degrades gracefully and returns a ``storage: "unavailable"``
    marker in its result dict so callers can proceed without crashing.
    """

    def __init__(self) -> None:
        self.endpoint = settings.minio_endpoint
        self.access_key = settings.minio_access_key
        self.secret_key = settings.minio_secret_key
        self._client: Any | None = None
        self._bucket_ensured: bool = False

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _build_client(self) -> Any | None:
        """Lazily construct a synchronous MinIO client."""
        try:
            from minio import Minio  # type: ignore[import]
        except ModuleNotFoundError:
            logger.warning("minio package not installed – storage unavailable")
            return None

        try:
            client = Minio(
                self.endpoint,
                access_key=self.access_key,
                secret_key=self.secret_key,
                secure=False,
            )
            return client
        except Exception as exc:  # pragma: no cover
            logger.error("Failed to build MinIO client: %s", exc)
            return None

    def _get_client(self) -> Any | None:
        if self._client is None:
            self._client = self._build_client()
        return self._client

    def _ensure_bucket_sync(self, bucket: str) -> None:
        """Create bucket if it does not exist (synchronous, called from executor)."""
        client = self._get_client()
        if client is None:
            return
        try:
            if not client.bucket_exists(bucket):
                client.make_bucket(bucket)
                logger.info("Created MinIO bucket: %s", bucket)
        except Exception as exc:
            logger.error("Failed to ensure bucket '%s': %s", bucket, exc)
            raise StorageError(f"Bucket setup failed: {exc}") from exc

    async def _run_in_executor(self, fn, *args) -> Any:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, fn, *args)

    async def ensure_bucket(self, bucket: str = _BUCKET_NAME) -> None:
        """Ensure the target bucket exists (async wrapper)."""
        await self._run_in_executor(self._ensure_bucket_sync, bucket)
        self._bucket_ensured = True

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def upload_bytes(
        self,
        data: bytes,
        object_name: str,
        content_type: str = "application/octet-stream",
        bucket: str = _BUCKET_NAME,
    ) -> dict[str, Any]:
        """Upload raw bytes to MinIO.

        Returns a result dict describing the upload. When MinIO is
        unreachable the dict contains ``storage: "unavailable"`` so
        callers can still persist metadata.
        """
        client = self._get_client()
        if client is None:
            logger.warning("MinIO unavailable; skipping upload of '%s'", object_name)
            return {
                "bucket": bucket,
                "object_name": object_name,
                "size": len(data),
                "content_type": content_type,
                "storage": "unavailable",
            }

        def _upload() -> dict[str, Any]:
            self._ensure_bucket_sync(bucket)
            stream = io.BytesIO(data)
            result = client.put_object(
                bucket,
                object_name,
                stream,
                length=len(data),
                content_type=content_type,
            )
            return {
                "bucket": bucket,
                "object_name": object_name,
                "size": len(data),
                "content_type": content_type,
                "storage": "minio",
                "etag": getattr(result, "etag", None),
            }

        try:
            info = await self._run_in_executor(_upload)
            logger.info("Uploaded '%s' to bucket '%s' (%d bytes)", object_name, bucket, len(data))
            return info
        except StorageError as exc:
            raise
        except Exception as exc:
            logger.error("Upload failed for '%s': %s", object_name, exc)
            raise StorageError(f"Upload failed: {exc}") from exc

    async def upload_fileobj(
        self,
        file_obj: Any,
        object_name: str,
        content_type: str | None = None,
        bucket: str = _BUCKET_NAME,
    ) -> dict[str, Any]:
        """Upload a file-like object (e.g. UploadFile.file) to MinIO."""
        data: bytes = file_obj.read() if hasattr(file_obj, "read") else b""
        return await self.upload_bytes(
            data,
            object_name,
            content_type=content_type or "application/octet-stream",
            bucket=bucket,
        )

    async def get_presigned_url(
        self,
        object_name: str,
        bucket: str = _BUCKET_NAME,
        expires_seconds: int = 3600,
    ) -> str | None:
        """Generate a presigned GET URL valid for *expires_seconds*.

        Returns ``None`` when MinIO is unavailable.
        """
        client = self._get_client()
        if client is None:
            return None

        def _presign() -> str:
            return client.presigned_get_object(
                bucket,
                object_name,
                expires=timedelta(seconds=expires_seconds),
            )

        try:
            url: str = await self._run_in_executor(_presign)
            return url
        except Exception as exc:
            logger.error("Presign failed for '%s': %s", object_name, exc)
            return None

    async def read_bytes(self, object_name: str, max_bytes: int, bucket: str = _BUCKET_NAME) -> bytes:
        client = self._get_client()
        if client is None:
            raise StorageError('Storage is unavailable')

        def read() -> bytes:
            response = client.get_object(bucket, object_name)
            try:
                return response.read(max_bytes + 1)
            finally:
                response.close()
                response.release_conn()

        try:
            return await self._run_in_executor(read)
        except Exception as exc:
            raise StorageError('Could not read stored object') from exc

    async def delete_object(
        self,
        object_name: str,
        bucket: str = _BUCKET_NAME,
    ) -> bool:
        """Delete an object from MinIO. Returns True on success."""
        client = self._get_client()
        if client is None:
            return False

        def _delete() -> None:
            client.remove_object(bucket, object_name)

        try:
            await self._run_in_executor(_delete)
            logger.info("Deleted '%s' from bucket '%s'", object_name, bucket)
            return True
        except Exception as exc:
            logger.error("Delete failed for '%s': %s", object_name, exc)
            return False

    async def stat_object(
        self,
        object_name: str,
        bucket: str = _BUCKET_NAME,
    ) -> dict[str, Any] | None:
        """Return object metadata or None if the object / bucket doesn't exist."""
        client = self._get_client()
        if client is None:
            return None

        def _stat() -> dict[str, Any]:
            stat = client.stat_object(bucket, object_name)
            return {
                "size": stat.size,
                "etag": stat.etag,
                "content_type": stat.content_type,
                "last_modified": stat.last_modified.isoformat() if stat.last_modified else None,
            }

        try:
            return await self._run_in_executor(_stat)
        except Exception:
            return None

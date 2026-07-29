"""Tests for the real MinIO StorageService with graceful fallback."""
from __future__ import annotations

import pytest


def test_storage_service_unavailable_fallback():
    """StorageService should NOT raise when MinIO is unreachable; returns storage=unavailable."""
    import asyncio
    from app.services.storage_service import StorageService

    svc = StorageService()
    # Patch _get_client to simulate no SDK / no broker
    svc._client = None
    svc._build_client = lambda: None  # always return None

    result = asyncio.run(
        svc.upload_bytes(b"hello world", "test/file.jpg", content_type="image/jpeg")
    )
    assert result["storage"] == "unavailable"
    assert result["object_name"] == "test/file.jpg"
    assert result["size"] == 11


def test_presigned_url_returns_none_when_unavailable():
    """get_presigned_url should return None gracefully when MinIO is down."""
    import asyncio
    from app.services.storage_service import StorageService

    svc = StorageService()
    svc._client = None
    svc._build_client = lambda: None

    url = asyncio.run(svc.get_presigned_url("test/file.jpg"))
    assert url is None


def test_delete_returns_false_when_unavailable():
    """delete_object should return False gracefully when MinIO is down."""
    import asyncio
    from app.services.storage_service import StorageService

    svc = StorageService()
    svc._client = None
    svc._build_client = lambda: None

    result = asyncio.run(svc.delete_object("test/file.jpg"))
    assert result is False


def test_stat_returns_none_when_unavailable():
    """stat_object should return None gracefully when MinIO is down."""
    import asyncio
    from app.services.storage_service import StorageService

    svc = StorageService()
    svc._client = None
    svc._build_client = lambda: None

    result = asyncio.run(svc.stat_object("test/file.jpg"))
    assert result is None

from __future__ import annotations

from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.image import Image


class ImageRepository:
    """Repository for image metadata persistence."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list_by_device(self, device_id: UUID) -> list[Image]:
        """Return all images for a device ordered newest first."""
        result = await self.session.execute(
            select(Image).where(Image.device_id == device_id).order_by(Image.created_at.desc())
        )
        return list(result.scalars().all())

    async def get_by_id(self, image_id: UUID) -> Image | None:
        """Return a single image by primary key."""
        result = await self.session.execute(select(Image).where(Image.id == image_id))
        return result.scalar_one_or_none()

    async def create(self, image: Image) -> Image:
        """Persist a new image record."""
        self.session.add(image)
        await self.session.commit()
        await self.session.refresh(image)
        return image

    async def delete(self, image_id: UUID) -> None:
        """Delete an image record by primary key."""
        await self.session.execute(delete(Image).where(Image.id == image_id))
        await self.session.commit()

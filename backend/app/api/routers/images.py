from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, File, status

from app.api.dependencies import get_current_user, get_image_service, get_waste_level_service, require_admin
from app.core.exceptions import NotFoundError
from app.schemas.image import ImageCreate, ImageRead
from app.services.image_service import ImageService
from app.services.waste_level_service import WasteLevelService

router = APIRouter(prefix="/devices/{device_id}/images", tags=["images"])


@router.get("", response_model=list[ImageRead])
async def list_images(
    device_id: UUID,
    service: ImageService = Depends(get_image_service),
    user: dict[str, object] = Depends(get_current_user),
) -> list[ImageRead]:
    """List all image records for a device."""
    images = await service.list_images(device_id)
    return [ImageRead.model_validate(item) for item in images]


@router.get("/{image_id}/url")
async def get_presigned_url(
    device_id: UUID,
    image_id: UUID,
    service: ImageService = Depends(get_image_service),
    user: dict[str, object] = Depends(get_current_user),
) -> dict[str, str | None]:
    """Return a time-limited presigned URL so the browser can download the image directly."""
    try:
        url = await service.get_presigned_url(image_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return {"url": url}


@router.post("", response_model=ImageRead, status_code=status.HTTP_201_CREATED)
async def create_image(
    device_id: UUID,
    payload: ImageCreate,
    service: ImageService = Depends(get_image_service),
    user: dict[str, object] = Depends(get_current_user),
) -> ImageRead:
    """Create an image record from metadata only (ESP32 direct-upload flow)."""
    if not payload.file_name or not payload.object_key:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="file_name and object_key are required",
        )
    image = await service.create_image({"device_id": device_id, **payload.model_dump()})
    return ImageRead.model_validate(image)



@router.post("/upload", response_model=ImageRead, status_code=status.HTTP_201_CREATED)
async def upload_image(
    device_id: UUID,
    file: UploadFile = File(...),
    service: ImageService = Depends(get_image_service),
    user: dict[str, object] = Depends(get_current_user),
) -> ImageRead:
    """Upload a file from the dashboard directly through the backend to MinIO and run AI waste check."""
    image = await service.upload_image(device_id, file)
    return ImageRead.model_validate(image)


@router.post("/analyze-waste")
async def analyze_waste(
    device_id: UUID,
    file: UploadFile = File(...),
    waste_service: WasteLevelService = Depends(get_waste_level_service),
    user: dict[str, object] = Depends(get_current_user),
) -> dict[str, object]:
    """Run AI vision waste level analysis directly on an uploaded image file."""
    data = await file.read()
    result = await waste_service.analyze_image_bytes(data, device_id=device_id)
    return result


@router.delete("/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_image(
    device_id: UUID,
    image_id: UUID,
    service: ImageService = Depends(get_image_service),
    user: dict[str, object] = Depends(require_admin),
) -> Response:
    """Delete an image from MinIO and remove its database record."""
    try:
        await service.delete_image(image_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)

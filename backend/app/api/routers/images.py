from __future__ import annotations

import asyncio
import hashlib
import logging
from uuid import UUID, uuid4
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, File, Form, status
import cv2
import numpy as np
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_session
from app.api.device_access import can_view, can_operate
from app.services.rearing_service import attach_camera_photo

from app.api.dependencies import get_image_service, get_waste_level_service, require_admin
from app.core.exceptions import NotFoundError
from app.models.image import Image
from app.models.device import Device
from app.models.rearing import BatchObservation, RearingBatch
from app.schemas.image import ImageCreate, ImagePredictionRead, ImageRead
from app.services.harvest_forecast import CONFIG_VERSION, MODEL_VERSION
from app.services.image_service import ImageService
from app.services.rearing_journal import photo_report
from app.services.rearing_scale import LOCAL
from app.services.storage_service import StorageError
from app.services.waste_level_service import WasteLevelService

router = APIRouter(prefix="/devices/{device_id}/images", tags=["images"])
MAX_CAMERA_BYTES = 16 * 1024 * 1024


async def reserve_camera_day(session, device_id, day, *, event_id=None, object_key=None, digest=None):
    # Both delivery methods take the same lock until their image metadata commits.
    device = await session.scalar(select(Device.id).where(Device.id == device_id).with_for_update())
    if device is None:
        raise HTTPException(404, 'Không tìm thấy thùng')
    images = select(Image).where(Image.device_id == device_id, Image.camera_day.is_not(None))
    if event_id:
        existing = await session.scalar(images.where(Image.capture_event_id == event_id).order_by(Image.created_at).limit(1))
        if existing:
            return existing
    existing = await session.scalar(images.where(Image.camera_day == day))
    if existing:
        if ((digest and existing.camera_digest == digest)
                or (object_key and object_key in {existing.camera_source_key, existing.object_key})):
            return existing
        raise HTTPException(409, detail={'code': 'camera_day_full', 'date': day.isoformat(), 'image_id': str(existing.id)})
    return None


def camera_type(data: bytes) -> str:
    if len(data) > MAX_CAMERA_BYTES:
        raise HTTPException(413, 'Ảnh quá lớn')
    if data.startswith(b'\xff\xd8\xff'):
        content_type = 'image/jpeg'
    elif data.startswith(b'\x89PNG\r\n\x1a\n'):
        content_type = 'image/png'
    elif data.startswith(b'RIFF') and data[8:12] == b'WEBP':
        content_type = 'image/webp'
    else:
        raise HTTPException(422, 'Ảnh camera phải là JPEG, PNG hoặc WebP')
    try:
        if cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_REDUCED_COLOR_8) is not None:
            return content_type
    except cv2.error:
        pass
    raise HTTPException(422, 'Không đọc được dữ liệu ảnh')

async def link_camera_photo(session, image):
    try:
        await attach_camera_photo(session, image)
        await session.commit()
    except Exception:
        await session.rollback()
        await session.refresh(image)
        logging.getLogger(__name__).exception('Could not link camera image %s to a batch', image.id)

async def scoped_image(service, device_id, image_id):
    try:
        image = await service.get_image(image_id)
    except NotFoundError:
        raise HTTPException(404, 'Không tìm thấy ảnh')
    if image.device_id != device_id:
        raise HTTPException(404, 'Ảnh không thuộc thùng này')
    return image


@router.patch('/{image_id}/capture-time', response_model=ImageRead)
async def confirm_capture(device_id: UUID, image_id: UUID, captured_at: datetime,
                          service: ImageService=Depends(get_image_service), session: AsyncSession=Depends(get_session),
                          user=Depends(can_operate)):
    image = await scoped_image(service, device_id, image_id)
    if captured_at.tzinfo is None or captured_at > datetime.now(timezone.utc):
        raise HTTPException(422, 'Thời điểm chụp phải có múi giờ và không ở tương lai')
    image = await session.scalar(select(Image).where(Image.id == image_id).with_for_update()
                                 .execution_options(populate_existing=True))
    if image is None:
        raise HTTPException(404, 'Không tìm thấy ảnh')
    if image.camera_day and captured_at.astimezone(LOCAL).date() != image.camera_day:
        raise HTTPException(409, 'Không thay đổi ngày của ảnh đã nhận vào nhật ký')
    if image.timestamp_source in ('device', 'user') or await session.scalar(select(BatchObservation.id).where(
        BatchObservation.image_id == image_id, BatchObservation.batch_id.is_not(None)).limit(1)):
        raise HTTPException(409, 'Ảnh đã có thời điểm chụp xác nhận hoặc đã thuộc một lứa')
    image.captured_at, image.timestamp_source = captured_at, 'user'
    await session.commit()
    await link_camera_photo(session, image)
    return ImageRead.model_validate(image)


@router.get('/{image_id}/prediction', response_model=ImagePredictionRead)
async def image_prediction(device_id: UUID, image_id: UUID, service: ImageService = Depends(get_image_service),
                           session: AsyncSession = Depends(get_session), user=Depends(can_view)) -> ImagePredictionRead:
    image = await scoped_image(service, device_id, image_id)
    observation = await session.scalar(select(BatchObservation).where(
        BatchObservation.image_id == image.id, BatchObservation.model_version == MODEL_VERSION,
        BatchObservation.config_version == CONFIG_VERSION))
    trusted_time = image.captured_at if image.timestamp_source in ('device', 'user') else None
    values = {'captured_at': trusted_time, 'received_at': image.created_at}
    if observation is None:
        state = 'pending' if image.analysis_requested else 'not_analyzed'
        return ImagePredictionRead(state=state, **values)
    batch = await session.get(RearingBatch, observation.batch_id) if observation.batch_id else None
    report = await photo_report(session, batch, image, observation.captured_at) if batch else None
    return ImagePredictionRead(
        state=observation.state, batch_id=observation.batch_id, model_version=observation.model_version,
        larvae_count=observation.result.get('larvae_count'), prepupae_count=observation.result.get('prepupae_count'),
        detected_total=observation.result.get('detected_total'), quality_flags=observation.quality_flags,
        batch_report=report, **values,
    )


@router.get("", response_model=list[ImageRead])
async def list_images(
    device_id: UUID,
    current_only: bool = False,
    service: ImageService = Depends(get_image_service),
    session: AsyncSession = Depends(get_session),
    user: dict[str, object] = Depends(can_view),
) -> list[ImageRead]:
    """List device images or the pictures of its active batch."""
    if current_only:
        active_observation = select(BatchObservation.id).join(RearingBatch, RearingBatch.id == BatchObservation.batch_id).where(
            BatchObservation.image_id == Image.id, RearingBatch.status == 'active', RearingBatch.device_id == device_id).exists()
        images = (await session.scalars(select(Image).where(Image.device_id == device_id, active_observation)
            .order_by(Image.camera_day.desc().nullslast(), Image.created_at.desc(), Image.id))).all()
    else:
        images = await service.list_images(device_id)
    return [ImageRead.model_validate(item) for item in images]


@router.get("/{image_id}/url")
async def get_presigned_url(
    device_id: UUID,
    image_id: UUID,
    service: ImageService = Depends(get_image_service),
    user: dict[str, object] = Depends(can_view),
) -> dict[str, str | None]:
    """Return a time-limited presigned URL so the browser can download the image directly."""
    try:
        await scoped_image(service, device_id, image_id)
        url = await service.get_presigned_url(image_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return {"url": url}


@router.get('/{image_id}/content')
async def image_content(device_id: UUID, image_id: UUID, service: ImageService=Depends(get_image_service), user=Depends(can_view)):
    image = await scoped_image(service, device_id, image_id)
    try:
        data = await service.storage.read_bytes(image.object_key, MAX_CAMERA_BYTES)
    except StorageError:
        raise HTTPException(503, 'Ảnh chưa sẵn sàng trên kho lưu trữ')
    if len(data) > MAX_CAMERA_BYTES:
        raise HTTPException(413, 'Ảnh quá lớn')
    # Force a raster content type: uploaded SVG/HTML must never execute on the API origin.
    media = image.content_type if image.content_type in ('image/jpeg', 'image/png', 'image/webp') else 'application/octet-stream'
    return Response(data, media_type=media, headers={'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'})


@router.post("", response_model=ImageRead, status_code=status.HTTP_201_CREATED)
async def create_image(
    device_id: UUID,
    payload: ImageCreate,
    service: ImageService = Depends(get_image_service),
    user: dict[str, object] = Depends(can_operate),
    session: AsyncSession = Depends(get_session),
) -> ImageRead:
    """Create an image record from metadata only (ESP32 direct-upload flow)."""
    if not payload.file_name or not payload.object_key:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="file_name and object_key are required",
        )
    if not payload.object_key.startswith(f'devices/{device_id}/') or '..' in payload.object_key.split('/'):
        raise HTTPException(422, 'Object key không thuộc thùng này')
    received_at = datetime.now(timezone.utc)
    image_data = payload.model_dump()
    if payload.captured_at and 'timestamp_source' not in payload.model_fields_set:
        image_data['timestamp_source'] = 'device'
    captured_at = payload.captured_at if image_data['timestamp_source'] != 'received' else None
    day = (captured_at or received_at).astimezone(LOCAL).date()
    existing = await reserve_camera_day(session, device_id, day,
        event_id=payload.capture_event_id, object_key=payload.object_key)
    if existing:
        await link_camera_photo(session, existing)
        return ImageRead.model_validate(existing)
    stored = await service.storage.stat_object(payload.object_key)
    if not stored or not stored.get('size'):
        raise HTTPException(422, 'Ảnh chưa sẵn sàng trên kho lưu trữ')
    if stored['size'] > MAX_CAMERA_BYTES:
        raise HTTPException(413, 'Ảnh quá lớn')
    # Archive a private copy so a device may reuse the same upload key tomorrow.
    archive_key = f'camera-archive/{device_id}/{uuid4()}'
    try:
        data = await service.storage.read_bytes(payload.object_key, MAX_CAMERA_BYTES)
        content_type = await asyncio.to_thread(camera_type, data)
        copied = await service.storage.upload_bytes(data, archive_key, content_type)
    except StorageError as exc:
        raise HTTPException(503, 'Kho ảnh tạm thời không sẵn sàng') from exc
    if copied.get('storage') != 'minio':
        raise HTTPException(503, 'Kho ảnh tạm thời không sẵn sàng')
    image_data.update(object_key=archive_key, content_type=content_type, camera_source_key=payload.object_key)
    image = await service.create_image({**image_data, 'device_id': device_id, 'analysis_requested': False,
        'camera_day': day, 'camera_digest': hashlib.sha256(data).hexdigest(), 'created_at': received_at})
    await link_camera_photo(session, image)
    return ImageRead.model_validate(image)



@router.post("/upload", response_model=ImageRead, status_code=status.HTTP_201_CREATED)
async def upload_image(
    device_id: UUID,
    file: UploadFile = File(...),
    captured_at: datetime | None = Form(None),
    capture_event_id: str | None = Form(None, min_length=1, max_length=100),
    service: ImageService = Depends(get_image_service),
    user: dict[str, object] = Depends(can_operate),
    session: AsyncSession = Depends(get_session),
) -> ImageRead:
    """Receive one daily camera frame through a multipart upload."""
    received_at = datetime.now(timezone.utc)
    if captured_at and (captured_at.tzinfo is None or captured_at > received_at):
        raise HTTPException(422, 'Thời điểm chụp phải có múi giờ và không ở tương lai')
    data = await file.read(MAX_CAMERA_BYTES + 1)
    if len(data) > MAX_CAMERA_BYTES:
        raise HTTPException(413, 'Ảnh quá lớn')
    if not data:
        raise HTTPException(422, 'Ảnh trống')
    await file.seek(0)
    digest = hashlib.sha256(data).hexdigest()
    day = (captured_at or received_at).astimezone(LOCAL).date()
    existing = await reserve_camera_day(session, device_id, day, event_id=capture_event_id, digest=digest)
    if existing:
        await link_camera_photo(session, existing)
        return ImageRead.model_validate(existing)
    content_type = await asyncio.to_thread(camera_type, data)
    file.headers = type(file.headers)({'content-type': content_type})
    try:
        image = await service.upload_image(device_id, file, captured_at=captured_at, camera_day=day,
            camera_digest=digest, capture_event_id=capture_event_id, received_at=received_at)
    except StorageError as exc:
        raise HTTPException(503, 'Kho ảnh tạm thời không sẵn sàng') from exc
    await link_camera_photo(session, image)
    return ImageRead.model_validate(image)


@router.post("/analyze-waste")
async def analyze_waste(
    device_id: UUID,
    file: UploadFile = File(...),
    waste_service: WasteLevelService = Depends(get_waste_level_service),
    user: dict[str, object] = Depends(can_operate),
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
        image = await scoped_image(service, device_id, image_id)
        if image.camera_day:
            raise HTTPException(409, 'Ảnh trong nhật ký ngày cần được giữ lại')
        await service.delete_image(image_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)

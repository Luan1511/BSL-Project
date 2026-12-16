from datetime import datetime, timezone
from uuid import UUID
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select, func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from app.api.device_access import active_account, can_view, can_operate, check_access
from app.api.dependencies import get_current_user, require_admin
from app.database import get_session
from app.models.device import Device
from app.models.user import User
from app.models.image import Image
from app.models.rearing import (LifecycleProfile, RearingBatch, BatchObservation, HarvestEvent,
                                DeviceAccess, DeviceScaleProfile, InferenceJob)
from app.schemas.rearing import BatchCreate, BatchStart, BatchUpdate, HarvestCreate, ObservationCreate, ScaleProfile
from app.services.harvest_forecast import PROFILE_VERSION, PROFILE, forecast
from app.services.rearing_journal import batch_journal
from app.services.rearing_service import attach_camera_photo

router = APIRouter(prefix='/devices/{device_id}', tags=['rearing'])

@router.get('/harvest-job-status')
async def job_status(device_id: UUID, user=Depends(can_view), session: AsyncSession=Depends(get_session)):
    rows = (await session.execute(select(InferenceJob.state, func.count()).join(BatchObservation,
        BatchObservation.id == InferenceJob.observation_id).join(Image, Image.id == BatchObservation.image_id)
        .where(Image.device_id == device_id).group_by(InferenceJob.state))).all()
    return {'counts': dict(rows), 'automatic_schedule_adjustment': False, 'policy_version': 'age-only-v1'}

def record(obj):
    return {c.name: getattr(obj, c.name) for c in obj.__table__.columns}


def batch_record(batch):
    values = record(batch)
    for internal in ('archived_scale', 'scale_profile', 'audit'):
        values.pop(internal)
    return values

async def get_batch(session, device_id, batch_id, lock=False):
    q = select(RearingBatch).where(RearingBatch.id == batch_id, RearingBatch.device_id == device_id)
    batch = await session.scalar(q.with_for_update() if lock else q)
    if not batch:
        raise HTTPException(404, 'Không tìm thấy lứa trên thùng này')
    return batch

@router.get('/access')
async def own_access(device_id: UUID, user=Depends(get_current_user), session: AsyncSession=Depends(get_session)):
    return {'permission': await check_access(session, user, device_id)}


async def check_grant_target(session, user, device_id, user_id):
    actor = await active_account(session, user)
    if actor.role != 'admin':
        raise HTTPException(403, 'Cần quyền admin hiện hành')
    if not await session.get(Device, device_id) or not await session.get(User, user_id):
        raise HTTPException(404, 'Không tìm thấy thùng hoặc người dùng')


@router.get('/access/{user_id}')
async def read_grant(device_id: UUID, user_id: UUID, user=Depends(require_admin),
                     session: AsyncSession=Depends(get_session)):
    await check_grant_target(session, user, device_id, user_id)
    access = await session.get(DeviceAccess, (device_id, user_id))
    return {'permission': access.permission if access else None}


@router.put('/access/{user_id}')
async def grant(device_id: UUID, user_id: UUID, permission: str=Query(pattern='^(view|operate)$'),
                user=Depends(require_admin), session: AsyncSession=Depends(get_session)):
    await check_grant_target(session, user, device_id, user_id)
    await session.execute(insert(DeviceAccess).values(device_id=device_id, user_id=user_id, permission=permission)
        .on_conflict_do_update(index_elements=[DeviceAccess.device_id, DeviceAccess.user_id], set_={'permission': permission}))
    await session.commit()
    return {'permission': permission}


@router.delete('/access/{user_id}', status_code=204)
async def revoke(device_id: UUID, user_id: UUID, user=Depends(require_admin),
                 session: AsyncSession=Depends(get_session)):
    await check_grant_target(session, user, device_id, user_id)
    access = await session.get(DeviceAccess, (device_id, user_id))
    if access:
        await session.delete(access)
        await session.commit()

@router.post('/rearing-batches', status_code=201)
async def create(device_id: UUID, payload: BatchCreate, user=Depends(can_operate), session: AsyncSession=Depends(get_session)):
    return await create_batch(session, device_id, user, payload.model_dump())


@router.post('/rearing-batches/start', status_code=201)
async def start(device_id: UUID, payload: BatchStart, user=Depends(can_operate), session: AsyncSession=Depends(get_session)):
    return await create_batch(session, device_id, user, {
        **payload.model_dump(), 'loaded_at': datetime.now(timezone.utc), 'harvest_goal': 'feed', 'inference_enabled': False,
    })


async def create_batch(session, device_id, user, values):
    await session.scalar(select(Device).where(Device.id == device_id).with_for_update())
    latest = await session.scalar(select(RearingBatch).where(RearingBatch.device_id == device_id).order_by(RearingBatch.loaded_at.desc()).limit(1))
    if latest and (latest.ended_at is None or latest.ended_at > values['loaded_at']):
        raise HTTPException(409, 'Thời gian lứa chồng lấn với lứa đã có')
    if not await session.get(LifecycleProfile, PROFILE_VERSION):
        session.add(LifecycleProfile(version=PROFILE_VERSION, definition=PROFILE))
        await session.flush()
    last_number = await session.scalar(select(func.max(RearingBatch.batch_number)).where(RearingBatch.device_id == device_id))
    number = (last_number or 0) + 1
    scale = await session.get(DeviceScaleProfile, device_id)
    if 'name' not in values:
        values['name'] = f'Lứa số {number}'
    batch = RearingBatch(device_id=device_id, created_by=UUID(str(user['sub'])), lifecycle_profile_version=PROFILE_VERSION,
                         batch_number=number, scale_profile=scale.definition if scale else None, **values)
    session.add(batch)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, 'Thùng đã có lứa hoặc khoảng thời gian chồng lấn')
    return batch_record(batch)


@router.put('/rearing-scale')
async def configure_scale(device_id: UUID, payload: ScaleProfile, user=Depends(require_admin), session: AsyncSession=Depends(get_session)):
    actor = await session.get(User, UUID(str(user['sub'])))
    if not actor or not actor.is_active or actor.role != 'admin':
        raise HTTPException(403, 'Cần quyền admin hiện hành')
    device = await session.scalar(select(Device).where(Device.id == device_id).with_for_update())
    if not device:
        raise HTTPException(404, 'Không tìm thấy thùng')
    current = await session.get(DeviceScaleProfile, device_id)
    definition = payload.model_dump(mode='json')
    if current and current.definition['version'] == payload.version and current.definition != definition:
        raise HTTPException(409, 'Hãy dùng mã phiên bản mới khi thay đổi hiệu chuẩn')
    await session.merge(DeviceScaleProfile(device_id=device_id, definition=definition))
    await session.commit()
    return {'version': payload.version, 'applies_to': 'next_batch'}


@router.post('/rearing-batches/{batch_id}/close')
async def close(device_id: UUID, batch_id: UUID, user=Depends(can_operate), session: AsyncSession=Depends(get_session)):
    await session.scalar(select(Device).where(Device.id == device_id).with_for_update())
    batch = await get_batch(session, device_id, batch_id, True)
    if batch.status == 'ended':
        return batch_record(batch)
    batch.ended_at = datetime.now(timezone.utc)
    batch.status = 'ended'
    batch.optimistic_version += 1
    batch.audit = [*batch.audit, {'at': batch.ended_at.isoformat(), 'by': str(user['sub']), 'action': 'close'}]
    batch.archived_scale = await batch_journal(session, batch, freeze=True)
    await session.commit()
    return batch_record(batch)


@router.get('/rearing-batches/{batch_id}/daily')
async def daily(device_id: UUID, batch_id: UUID, offset: int=Query(0, ge=0), limit: int=Query(30, ge=1, le=100),
                user=Depends(can_view), session: AsyncSession=Depends(get_session)):
    batch = await get_batch(session, device_id, batch_id)
    return await batch_journal(session, batch, offset=offset, limit=limit)

@router.get('/rearing-batches')
async def batches(device_id: UUID, status: str | None=None, offset: int=Query(0, ge=0), limit: int=Query(30, ge=1, le=100),
                  user=Depends(can_view), session: AsyncSession=Depends(get_session)):
    q = select(RearingBatch).where(RearingBatch.device_id == device_id)
    if status:
        q = q.where(RearingBatch.status == status)
    return [batch_record(b) for b in (await session.scalars(q.order_by(RearingBatch.loaded_at.desc()).offset(offset).limit(limit))).all()]


@router.get('/rearing-batches/{batch_id}')
async def batch_detail(device_id: UUID, batch_id: UUID, user=Depends(can_view), session: AsyncSession=Depends(get_session)):
    return batch_record(await get_batch(session, device_id, batch_id))

@router.patch('/rearing-batches/{batch_id}')
async def update(device_id: UUID, batch_id: UUID, payload: BatchUpdate, user=Depends(can_operate), session: AsyncSession=Depends(get_session)):
    batch = await get_batch(session, device_id, batch_id, True)
    if batch.optimistic_version != payload.optimistic_version or batch.status != 'active':
        raise HTTPException(409, 'Lứa đã thay đổi hoặc kết thúc; hãy tải lại')
    changes = payload.model_dump(exclude_unset=True, exclude={'optimistic_version'})
    if any(v is None for v in changes.values()):
        raise HTTPException(422, 'Giá trị không được để trống')
    batch.audit = [*batch.audit, {'at': datetime.now(timezone.utc).isoformat(), 'by': str(user['sub']), 'changes': changes}]
    for key, value in changes.items():
        setattr(batch, key, value)
    batch.optimistic_version += 1
    await session.commit()
    return batch_record(batch)

@router.get('/rearing-batches/{batch_id}/forecast')
async def predict(device_id: UUID, batch_id: UUID, user=Depends(can_view), session: AsyncSession=Depends(get_session)):
    batch = await get_batch(session, device_id, batch_id)
    profile = await session.get(LifecycleProfile, batch.lifecycle_profile_version)
    events = (await session.scalars(select(HarvestEvent).where(HarvestEvent.batch_id == batch_id))).all()
    return forecast(batch, profile.definition, events=events)

@router.post('/rearing-batches/{batch_id}/observations', status_code=202)
async def observe(device_id: UUID, batch_id: UUID, payload: ObservationCreate, user=Depends(can_operate), session: AsyncSession=Depends(get_session)):
    batch = await get_batch(session, device_id, batch_id)
    image = await session.get(Image, payload.image_id)
    if not image or image.device_id != device_id:
        raise HTTPException(404, 'Ảnh không thuộc thùng này')
    assigned = await attach_camera_photo(session, image)
    if assigned != batch_id:
        raise HTTPException(422, 'Thời điểm chụp thiếu hoặc nằm ngoài lứa')
    await session.commit()
    return {'state': 'linked'}

@router.get('/rearing-batches/{batch_id}/observations')
async def observations(device_id: UUID, batch_id: UUID, offset: int=Query(0, ge=0), limit: int=Query(30, ge=1, le=100),
                       user=Depends(can_view), session: AsyncSession=Depends(get_session)):
    await get_batch(session, device_id, batch_id)
    q = select(BatchObservation).where(BatchObservation.batch_id == batch_id)
    rows = (await session.scalars(q.order_by(BatchObservation.captured_at.desc()).offset(offset).limit(limit))).all()
    all_rows = (await session.scalars(q.order_by(BatchObservation.captured_at))).all()
    # One representative per day: repeated photos are not independent population samples.
    days = {}
    seen_hashes = set()
    for o in all_rows:
        if o.state == 'completed' and not o.quality_flags:
            day = o.captured_at.astimezone(ZoneInfo('Asia/Ho_Chi_Minh')).date().isoformat()
            if o.content_hash and o.content_hash in seen_hashes:
                continue
            if o.content_hash:
                seen_hashes.add(o.content_hash)
            days.setdefault(day, {'date': day, 'observation_id': o.id, **o.result})
    return {'items': [record(o) for o in rows], 'daily': list(days.values()), 'daily_policy': 'first_eligible_image_per_local_day',
            'total': len(all_rows)}

@router.post('/rearing-batches/{batch_id}/harvest-events', status_code=201)
async def harvest(device_id: UUID, batch_id: UUID, payload: HarvestCreate, user=Depends(can_operate), session: AsyncSession=Depends(get_session)):
    batch = await get_batch(session, device_id, batch_id, True)
    previous = await session.scalar(select(HarvestEvent).where(HarvestEvent.batch_id == batch_id, HarvestEvent.idempotency_key == payload.idempotency_key))
    data = jsonable_encoder(payload.model_dump(exclude={'goal', 'event_type', 'observed_at', 'idempotency_key'}))
    if previous:
        if previous.data != data or previous.goal != payload.goal or previous.event_type != payload.event_type or previous.observed_at != payload.observed_at:
            raise HTTPException(409, 'Khóa lặp đã được dùng cho nội dung khác')
        return record(previous)
    if batch.status != 'active' or payload.observed_at < batch.loaded_at:
        raise HTTPException(422, 'Lứa đã kết thúc hoặc ghi nhận trước lúc nạp')
    last_obs = await session.scalar(select(func.max(BatchObservation.captured_at)).where(BatchObservation.batch_id == batch_id))
    last_event = await session.scalar(select(func.max(HarvestEvent.observed_at)).where(HarvestEvent.batch_id == batch_id))
    if payload.event_type == 'complete' and any(t and t >= payload.observed_at for t in (last_obs, last_event)):
        raise HTTPException(409, 'Thời điểm đóng lứa phải sau nhật ký đã lưu')
    event = HarvestEvent(batch_id=batch_id, goal=payload.goal, event_type=payload.event_type, observed_at=payload.observed_at,
                         idempotency_key=payload.idempotency_key, recorded_by=UUID(str(user['sub'])), data=data)
    session.add(event)
    if payload.event_type == 'complete':
        batch.ended_at, batch.status = payload.observed_at, 'ended'
        batch.archived_scale = await batch_journal(session, batch, freeze=True)
    batch.optimistic_version += 1
    await session.commit()
    return record(event)

@router.get('/rearing-batches/{batch_id}/harvest-events')
async def events(device_id: UUID, batch_id: UUID, user=Depends(can_view), session: AsyncSession=Depends(get_session)):
    await get_batch(session, device_id, batch_id)
    return [record(e) for e in (await session.scalars(select(HarvestEvent).where(HarvestEvent.batch_id == batch_id).order_by(HarvestEvent.observed_at.desc()))).all()]

@router.post('/rearing-batches/{batch_id}/observations/{observation_id}/retry')
async def retry(device_id: UUID, batch_id: UUID, observation_id: UUID, user=Depends(can_operate), session: AsyncSession=Depends(get_session)):
    await get_batch(session, device_id, batch_id)
    obs = await session.get(BatchObservation, observation_id)
    if not obs or obs.batch_id != batch_id:
        raise HTTPException(404, 'Không tìm thấy quan sát')
    job = await session.scalar(select(InferenceJob).where(InferenceJob.observation_id == observation_id).with_for_update())
    if not job or job.state != 'failed':
        raise HTTPException(409, 'Chỉ xử lý lại công việc đã lỗi')
    job.state, job.attempts, job.retry_at, job.last_error = 'pending', 0, datetime.now(timezone.utc), None
    obs.state = 'pending'
    await session.commit()
    return {'state': 'pending'}

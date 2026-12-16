from sqlalchemy import select, or_, and_
from sqlalchemy.dialects.postgresql import insert
from app.models.image import Image
from app.models.rearing import BatchObservation, InferenceJob, RearingBatch
from app.services.harvest_forecast import MODEL_VERSION, CONFIG_VERSION
from app.services.rearing_scale import LOCAL

async def lock_image(session, image):
    return await session.scalar(select(Image).where(Image.id == image.id).with_for_update()
                                .execution_options(populate_existing=True))


async def camera_batch(session, image, trusted_time):
    effective_time = trusted_time or (image.created_at if image.camera_day else None)
    if not effective_time:
        return None
    batch = await session.scalar(select(RearingBatch).where(
        RearingBatch.device_id == image.device_id,
        RearingBatch.loaded_at <= effective_time,
        or_(RearingBatch.ended_at.is_(None), RearingBatch.ended_at > effective_time)).with_for_update())
    if batch and not trusted_time:
        previous = await session.scalar(select(RearingBatch.ended_at).where(
            RearingBatch.device_id == image.device_id, RearingBatch.ended_at <= batch.loaded_at,
            RearingBatch.id != batch.id).order_by(RearingBatch.ended_at.desc()).limit(1))
        if previous and previous.astimezone(LOCAL).date() == effective_time.astimezone(LOCAL).date():
            return None
    return batch


async def attach_camera_photo(session, image):
    """Attach a saved frame to its batch without creating a model job."""
    image = await lock_image(session, image)
    if image is None:
        return None
    trusted_time = image.captured_at if image.timestamp_source in ('device', 'user') else None
    batch = await camera_batch(session, image, trusted_time)
    observation = await session.scalar(select(BatchObservation).where(BatchObservation.image_id == image.id)
        .order_by(BatchObservation.batch_id.is_(None), BatchObservation.id).limit(1).with_for_update())
    if observation and observation.batch_id:
        return observation.batch_id
    if not batch:
        return None
    if observation:
        observation.batch_id = batch.id
        observation.captured_at = trusted_time or image.created_at
    else:
        session.add(BatchObservation(batch_id=batch.id, image_id=image.id,
            captured_at=trusted_time or image.created_at, source='image', state='not_analyzed',
            model_version='camera', config_version='manual-v1', result={}, quality_flags=[]))
    return batch.id


async def attach_image(session, image):
    """Queue an image for the optional legacy model worker."""
    image = await lock_image(session, image)
    if image is None:
        return None
    trusted_time = image.captured_at if image.timestamp_source in ('device', 'user') else None
    batch = await camera_batch(session, image, trusted_time)
    batch_id = batch.id if batch and (image.camera_day or batch.inference_enabled) else None

    observation = await session.scalar(select(BatchObservation).where(
        BatchObservation.image_id == image.id, BatchObservation.model_version == MODEL_VERSION,
        BatchObservation.config_version == CONFIG_VERSION).with_for_update())
    if observation:
        if observation.batch_id is None and trusted_time:
            observation.batch_id = batch_id
            observation.captured_at = trusted_time
            observation.quality_flags = [flag for flag in observation.quality_flags if flag != 'timestamp_unconfirmed']
        return observation.batch_id

    if image.analysis_requested or batch_id:
        observation_id = (await session.execute(insert(BatchObservation).values(
            batch_id=batch_id, image_id=image.id, captured_at=trusted_time or image.created_at,
            source='image', state='pending', model_version=MODEL_VERSION, config_version=CONFIG_VERSION,
            result={}, quality_flags=[] if trusted_time else ['timestamp_unconfirmed'],
        ).returning(BatchObservation.id))).scalar_one()
        session.add(InferenceJob(observation_id=observation_id))
    return batch_id

async def reconcile_images(session, limit=100):
    # Include failed-to-enqueue records without allowing an old unassigned page to starve new images.
    current_prediction = select(BatchObservation.id).where(BatchObservation.image_id == Image.id,
        BatchObservation.model_version == MODEL_VERSION, BatchObservation.config_version == CONFIG_VERSION)
    eligible = select(RearingBatch.id).where(RearingBatch.device_id == Image.device_id,
        RearingBatch.inference_enabled.is_(True), RearingBatch.loaded_at <= Image.captured_at,
        or_(RearingBatch.ended_at.is_(None), RearingBatch.ended_at > Image.captured_at)).exists()
    attached = current_prediction.where(BatchObservation.batch_id.is_not(None)).exists()
    images = (await session.scalars(select(Image).where(or_(
        and_(Image.analysis_requested.is_(True), ~current_prediction.exists()),
        and_(eligible, Image.timestamp_source.in_(['device', 'user']), ~attached),
    )).order_by(Image.created_at, Image.id).limit(limit))).all()
    for image in images:
        await attach_image(session, image)
        # Release image and batch locks before picking up the next frame.
        await session.commit()

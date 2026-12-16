"""CPU inference worker with row leases, bounded retry and crash reconciliation."""
import asyncio
import hashlib
import logging
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import cv2
import numpy as np
from sqlalchemy import select, or_, and_
from app.database import SessionLocal
from app.models.image import Image
from app.models.rearing import BatchObservation, InferenceJob, RearingBatch
from app.services.storage_service import StorageService
from app.services.rearing_service import reconcile_images

log = logging.getLogger(__name__)

def infer(model, raw, model_hash):
    image = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError('Không đọc được ảnh')
    flags = []
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    if gray.mean() < 25:
        flags.append('dark_image')
    if cv2.Laplacian(gray, cv2.CV_64F).var() < 20:
        flags.append('blurred_image')
    prediction = model.predict(image, imgsz=640, conf=0.262, iou=0.7, max_det=300, device='cpu', verbose=False)[0]
    boxes = [{'class_id': int(c), 'confidence': float(s), 'xyxy': xy}
             for c, s, xy in zip(prediction.boxes.cls.cpu().tolist(), prediction.boxes.conf.cpu().tolist(), prediction.boxes.xyxy.cpu().tolist())]
    larvae, prepupae = sum(b['class_id'] == 0 for b in boxes), sum(b['class_id'] == 1 for b in boxes)
    total = larvae + prepupae
    return {'larvae_count': larvae, 'prepupae_count': prepupae, 'detected_total': total,
            'prepupae_box_ratio': prepupae / total if total else None, 'boxes': boxes,
            'model_sha256': model_hash, 'denominator': 'detected_boxes_in_image',
            'class_mapping': {'0': 'au_trung', '1': 'tien_nhong'},
            'occlusion_status': 'not_assessed', 'policy_version': 'age-only-v1'}, flags

def read_object(key):
    client = StorageService()._get_client()
    response = client.get_object('bsl-images', key)
    try:
        return response.read()
    finally:
        response.close()
        response.release_conn()

async def run_once(model, model_hash):
    now = datetime.now(timezone.utc)
    async with SessionLocal() as s:
        await reconcile_images(s)
        await s.commit()
        eligible = or_(and_(InferenceJob.state.in_(['pending', 'retry']), InferenceJob.retry_at <= now),
                       and_(InferenceJob.state == 'running', InferenceJob.lease_until < now))
        job = await s.scalar(select(InferenceJob).where(eligible).order_by(InferenceJob.retry_at).with_for_update(skip_locked=True).limit(1))
        if not job:
            return False
        obs = await s.get(BatchObservation, job.observation_id)
        image = await s.get(Image, obs.image_id) if obs.image_id else None
        batch = await s.get(RearingBatch, obs.batch_id) if obs.batch_id else None
        if batch and not batch.inference_enabled and image and not image.analysis_requested:
            job.retry_at = now + timedelta(minutes=1)
            job.state = 'retry'
            await s.commit()
            return True
        if job.attempts >= 3:
            job.state, obs.state = 'failed', 'failed'
            job.last_error = 'Vượt số lần thử hoặc worker hết thời gian'
            await s.commit()
            return True
        job.state, obs.state = 'running', 'running'
        job.attempts += 1
        job.lease_until = now + timedelta(minutes=10)
        lease = job.lease_until
        jid, oid, key = job.id, obs.id, image.object_key if image else None
        await s.commit()
    try:
        if not key:
            raise ValueError('Ảnh đã bị xóa')
        raw = await asyncio.to_thread(read_object, key)
        digest = hashlib.sha256(raw).hexdigest()
        result, flags = await asyncio.to_thread(infer, model, raw, model_hash)
        async with SessionLocal() as s:
            job = await s.scalar(select(InferenceJob).where(InferenceJob.id == jid).with_for_update())
            if job.lease_until != lease or job.state != 'running':
                return True
            obs = await s.get(BatchObservation, oid)
            batch_id = obs.batch_id
            if batch_id:
                await s.scalar(select(RearingBatch.id).where(RearingBatch.id == batch_id).with_for_update())
            obs = await s.scalar(select(BatchObservation).where(BatchObservation.id == oid).with_for_update()
                                 .execution_options(populate_existing=True))
            duplicate = batch_id is not None and await s.scalar(select(BatchObservation.id).where(
                BatchObservation.batch_id == batch_id, BatchObservation.content_hash == digest,
                BatchObservation.id != oid, BatchObservation.state == 'completed').limit(1))
            obs.content_hash, obs.result = digest, result
            obs.quality_flags = [*obs.quality_flags, *flags, *(['duplicate_content'] if duplicate else [])]
            obs.state, job.state, job.lease_until, job.last_error = 'completed', 'completed', None, None
            await s.commit()
    except Exception as exc:
        log.exception('Inference failed: %s', jid)
        async with SessionLocal() as s:
            job = await s.scalar(select(InferenceJob).where(InferenceJob.id == jid).with_for_update())
            if job.lease_until != lease or job.state != 'running':
                return True
            obs = await s.get(BatchObservation, oid)
            job.state = 'failed' if job.attempts >= 3 else 'retry'
            obs.state = job.state
            job.last_error = str(exc)[:2000]
            obs.result = {'error': job.last_error}
            job.retry_at, job.lease_until = datetime.now(timezone.utc) + timedelta(seconds=30 * job.attempts), None
            await s.commit()
    return True

async def main():
    from ultralytics import YOLO
    path = Path(os.environ.get('HARVEST_MODEL_PATH', '/models/best.pt'))
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    expected = os.environ.get('HARVEST_MODEL_SHA256')
    if not expected or digest != expected:
        raise RuntimeError('Model hash mismatch; pin HARVEST_MODEL_SHA256 before running')
    model = YOLO(str(path))
    # The supplied checkpoint stores numeric names. Its pinned metrics.json defines the mapping.
    if model.names not in ({0: 'au_trung', 1: 'tien_nhong'}, {0: '0', 1: '1'}):
        raise RuntimeError(f'Unexpected labels: {model.names}')
    log.info('Harvest model ready for image analysis (SHA256 %s)', digest)
    while True:
        try:
            busy = await run_once(model, digest)
        except Exception:
            log.exception('Worker database/reconciliation error')
            busy = False
        await asyncio.sleep(0.5 if busy else 5)

if __name__ == '__main__':
    logging.basicConfig(level=logging.INFO)
    asyncio.run(main())

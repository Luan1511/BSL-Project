"""Real-model smoke test, restricted to disposable databases; not a model accuracy evaluation."""
import asyncio
import sys
import hashlib
from datetime import datetime, timedelta, timezone
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from uuid import uuid4
from fastapi import UploadFile
import httpx
from io import BytesIO
from sqlalchemy import select
from ultralytics import YOLO
from app.core.config import settings
from app.core.security import create_access_token
from app.database import SessionLocal, engine
from app.models.user import User
from app.models.device import Device
from app.models.rearing import LifecycleProfile, RearingBatch, BatchObservation, InferenceJob
from app.repositories.image_repository import ImageRepository
from app.services.image_service import ImageService
from app.services.rearing_service import attach_image
from app.services.harvest_forecast import PROFILE, PROFILE_VERSION
from app.harvest_worker import run_once
from app.main import app

async def main():
    assert settings.postgres_db.endswith(('_staging','_test')), 'Disposable DB only'
    path=Path('/models/best.pt')
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    assert digest=='1884078fab9dd4ff5f47c6d5ea9fc2d084ed4d70e53851dc5c8ad13724468559'
    model=YOLO(str(path));assert model.names in ({0:'au_trung',1:'tien_nhong'},{0:'0',1:'1'}),model.names
    device,user,bid=uuid4(),uuid4(),uuid4()
    async with SessionLocal() as s:
        s.add(User(id=user,email=f'{user}@smoke.local',password_hash='unused',role='admin',is_active=True))
        s.add(Device(id=device,device_id=str(device)))
        await s.commit()
        service=ImageService(ImageRepository(s))
        raw=Path('/samples/1.jpg').read_bytes()
        source_key = f'devices/{device}/today.jpg'
        saved = await service.storage.upload_bytes(raw, source_key, 'image/jpeg')
        assert saved['storage'] == 'minio'
    auth = {'Authorization': f'Bearer {create_access_token(str(user), "admin")}'}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test', headers=auth) as client:
        path = f'/devices/{device}/images'
        body = {'file_name': 'today.jpg', 'object_key': source_key, 'capture_event_id': str(uuid4())}
        accepted = await client.post(path, json=body)
        assert accepted.status_code == 201, accepted.text
        camera_id = accepted.json()['id']
        assert accepted.json()['object_key'].startswith(f'camera-archive/{device}/')
        assert (await client.post(path, json=body)).json()['id'] == camera_id
    await run_once(model,digest)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test', headers=auth) as client:
        status = await client.get(f'{path}/{camera_id}/prediction')
        assert status.json()['state'] == 'completed', status.text
        archived = await client.get(f'{path}/{camera_id}/content')
        assert archived.content == raw and archived.headers['content-type'] == 'image/jpeg'
    async with SessionLocal() as s:
        s.add(RearingBatch(id=bid,device_id=device,created_by=user,name='Model smoke only',
            batch_number=1,
            loaded_at=datetime.now(timezone.utc)-timedelta(days=1),age_at_loading_days=5,harvest_goal='feed',
            lifecycle_profile_version=PROFILE_VERSION,inference_enabled=True))
        await s.commit()
        service=ImageService(ImageRepository(s))
        raw=Path('/samples/1.jpg').read_bytes()
        images=[]
        for data in (raw,raw,b'not an image'):
            image=await service.upload_image(device,UploadFile(filename='same.jpg',file=BytesIO(data)),captured_at=datetime.now(timezone.utc))
            images.append(image)
            await attach_image(s,image);await s.commit()
        assert len({i.object_key for i in images})==3
    for _ in range(5):
        await run_once(model,digest)
        async with SessionLocal() as s:
            jobs=(await s.scalars(select(InferenceJob).join(BatchObservation).where(BatchObservation.batch_id==bid))).all()
            for j in jobs:
                if j.state=='retry':j.retry_at=datetime.now(timezone.utc)-timedelta(seconds=1)
            await s.commit()
    async with SessionLocal() as s:
        obs=(await s.scalars(select(BatchObservation).where(BatchObservation.batch_id==bid))).all()
        assert sum(o.state=='completed' for o in obs)==2
        assert sum(o.state=='failed' for o in obs)==1
        assert sum('duplicate_content' in o.quality_flags for o in obs)==1
        for o in obs:
            if o.state=='completed':assert o.result['model_sha256']==digest
        print({'model_labels':model.names,'image_analyzed_without_batch':True,'completed_batch_predictions':2,
               'duplicate_excluded':1,'corrupt_image_failed_after_retries':1,'unique_object_keys':3})
    await engine.dispose()

asyncio.run(main())

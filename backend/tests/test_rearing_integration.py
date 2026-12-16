"""Run only against a disposable PostgreSQL DB with REARING_INTEGRATION=1."""
import asyncio
import os
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4
import httpx
import pytest
import cv2
import numpy as np
from sqlalchemy import select

JPEG = cv2.imencode('.jpg', np.zeros((16, 16, 3), np.uint8))[1].tobytes()
OTHER_JPEG = cv2.imencode('.jpg', np.full((16, 16, 3), 120, np.uint8))[1].tobytes()

@pytest.mark.skipif(os.environ.get('REARING_INTEGRATION')!='1',reason='Needs disposable migrated PostgreSQL')
def test_rearing_end_to_end(monkeypatch):
    from app.services.storage_service import StorageService

    async def ready_object(self, object_name, bucket='bsl-images'):
        return {'size': len(JPEG)}

    async def stored_upload(self, *args, **kwargs):
        return {'storage': 'minio'}

    async def stored_image(self, *args, **kwargs):
        return JPEG

    monkeypatch.setattr(StorageService, 'stat_object', ready_object)
    monkeypatch.setattr(StorageService, 'upload_bytes', stored_upload)
    monkeypatch.setattr(StorageService, 'read_bytes', stored_image)
    asyncio.run(scenario())

async def scenario():
    from app.main import app
    from app.database import SessionLocal, engine
    from app.core.security import create_access_token
    from app.models.user import User
    from app.models.device import Device
    from app.models.image import Image
    from app.models.telemetry import Telemetry
    from app.models.rearing import DeviceAccess, InferenceJob, BatchObservation
    from app.services.rearing_service import attach_camera_photo
    admin,operator,other,device,other_device=[uuid4() for _ in range(5)]
    async with SessionLocal() as s:
        for uid,role in [(admin,'admin'),(operator,'viewer'),(other,'viewer')]:
            s.add(User(id=uid,email=f'{uid}@test.local',password_hash='unused',role=role,is_active=True))
        s.add_all([Device(id=device,device_id=str(device)),Device(id=other_device,device_id=str(other_device))])
        await s.commit()
        s.add(DeviceAccess(device_id=device,user_id=operator,permission='operate'))
        await s.commit()
    def auth(uid,role='viewer'): return {'Authorization':f'Bearer {create_access_token(str(uid),role)}'}
    root=f'/devices/{device}/rearing-batches'
    loaded=datetime.now(timezone.utc)-timedelta(days=4)
    body={'name':'Integration batch','loaded_at':loaded.isoformat(),'age_at_loading_days':5.5,'harvest_goal':'feed','inference_enabled':True}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test',headers=auth(operator)) as c:
        admin_headers = auth(admin, 'admin')
        assert {item['id'] for item in (await c.get('/devices')).json()} == {str(device)}
        assert (await c.get('/devices', headers=auth(other))).json() == []
        assert {str(device), str(other_device)} <= {item['id'] for item in (await c.get('/devices', headers=admin_headers)).json()}
        assert (await c.get(f'/devices/{other_device}', headers=auth(operator))).status_code == 403
        grant = f'/devices/{device}/access/{other}'
        assert (await c.put(grant, params={'permission':'view'})).status_code == 403
        assert (await c.put(grant, params={'permission':'view'}, headers=admin_headers)).status_code == 200
        assert {item['id'] for item in (await c.get('/devices', headers=auth(other))).json()} == {str(device)}
        assert (await c.get(root, headers=auth(other))).status_code == 200
        assert (await c.post(f'{root}/start', json={'initial_larvae_kg':2,'age_at_loading_days':4}, headers=auth(other))).status_code == 403
        assert (await c.delete(grant, headers=admin_headers)).status_code == 204
        assert (await c.get('/devices', headers=auth(other))).json() == []
        assert (await c.get(root,headers=auth(other))).status_code==403
        images_path = f'/devices/{device}/images'
        response = await c.post(images_path, json={
            'file_name': 'camera.jpg', 'object_key': f'devices/{device}/{uuid4()}', 'content_type': 'image/jpeg',
        })
        assert response.status_code == 201
        camera_id = response.json()['id']
        received_at = response.json()['created_at']
        prediction_url = f'{images_path}/{camera_id}/prediction'
        unassigned = (await c.get(prediction_url)).json()
        assert unassigned['state'] == 'not_analyzed' and unassigned['batch_id'] is None and unassigned['captured_at'] is None
        assert (await c.get(prediction_url, headers=auth(other))).status_code == 403
        assert (await c.get(f'/devices/{other_device}/images/{camera_id}/prediction', headers=auth(admin,'admin'))).status_code == 404
        async with SessionLocal() as s:
            observation = await s.scalar(select(BatchObservation).where(BatchObservation.image_id == UUID(camera_id)))
            assert observation is None
        a,b=await asyncio.gather(c.post(root,json=body),c.post(root,json=body))
        assert sorted([a.status_code,b.status_code])==[201,409]
        batch=(a if a.status_code==201 else b).json(); bid=batch['id']
        path=f'{root}/{bid}'
        r=(await c.get(f'{path}/forecast')).json()
        assert 9.5<=r['age_days']<9.6 and len(r['windows'])==5
        assert (await c.get(f'/devices/{other_device}/rearing-batches/{bid}/forecast',headers=auth(admin,'admin'))).status_code==404
        assert (await c.patch(path,json={'optimistic_version':1,'harvest_goal':'self_crawl'})).status_code==200
        assert (await c.patch(path,json={'optimistic_version':1,'harvest_goal':'feed'})).status_code==409
        image_id=uuid4()
        async with SessionLocal() as s:
            img=Image(id=image_id,device_id=device,file_name='same.jpg',object_key=f'devices/{device}/{uuid4()}',captured_at=loaded+timedelta(days=1),timestamp_source='device')
            s.add(img);await s.commit()
            await attach_camera_photo(s,img);await attach_camera_photo(s,img);await s.commit()
            jobs=(await s.scalars(select(InferenceJob).join(BatchObservation, BatchObservation.id == InferenceJob.observation_id).where(BatchObservation.image_id == image_id))).all()
            assert jobs == []
        assert (await c.get(f'/devices/{other_device}/images/{image_id}/url',headers=auth(admin,'admin'))).status_code==404
        assert (await c.get(f'/devices/{device}/images/{image_id}/content',headers=auth(other))).status_code==403
        assert (await c.post(f'{path}/observations',json={'image_id':str(image_id)})).status_code==202
        journal=(await c.get(f'{path}/observations')).json();assert journal['total']==1
        confirmed = await c.patch(f'{images_path}/{camera_id}/capture-time', params={'captured_at': received_at})
        assert confirmed.status_code == 200
        assert (await c.get(f'{path}/observations')).json()['total'] == 2
        daily = (await c.get(f'{path}/daily')).json()
        assert len(daily['rows']) >= 5 and daily['rows'][0]['photo']['id'] == camera_id
        assert any(row['photo'] is None for row in daily['rows'])
        assert daily['rows'][0]['scale']['feeding_status'] == 'insufficient_data'
        active_images = (await c.get(images_path, params={'current_only': True})).json()
        assert {item['id'] for item in active_images} == {camera_id, str(image_id)}
        event={'goal':'partial','event_type':'partial','observed_at':datetime.now(timezone.utc).isoformat(),'idempotency_key':'partial-1','notes':'Thu mẫu'}
        one=await c.post(f'{path}/harvest-events',json=event);two=await c.post(f'{path}/harvest-events',json=event)
        assert one.status_code==201 and one.json()['id']==two.json()['id']
        assert (await c.get(root,params={'status':'active'})).json()[0]['id']==bid
        event.update(event_type='complete',idempotency_key='end-1',observed_at=datetime.now(timezone.utc).isoformat())
        assert (await c.post(f'{path}/harvest-events',json=event)).status_code==201
        assert (await c.get(root,params={'status':'active'})).json()==[]
        newbody={'initial_larvae_kg': 2, 'age_at_loading_days': 4}
        new_batch = await c.post(f'{root}/start', json=newbody)
        assert new_batch.status_code == 201 and new_batch.json()['batch_number'] == 2
        new_id = new_batch.json()['id']
        assert (await c.get(f'{root}/{new_id}/daily')).json()['rows'][0]['photo'] is None
        assert (await c.post(images_path, json={'file_name': 'new.jpg', 'object_key': f'devices/{device}/{uuid4()}'})).status_code == 409
        ended = await c.post(f'{root}/{new_id}/close')
        assert ended.status_code == 200 and ended.json()['status'] == 'ended'
        assert (await c.get(images_path, params={'current_only': True})).json() == []
        assert (await c.post(f'{root}/{new_id}/close')).json()['ended_at'] == ended.json()['ended_at']
        assert [b['batch_number'] for b in (await c.get(root, params={'status': 'ended'})).json()] == [2, 1]
        late_at = (loaded+timedelta(days=2)).isoformat()
        late_payload = {'file_name': 'late.jpg', 'object_key': f'devices/{device}/{uuid4()}', 'captured_at': late_at}
        a, b = await asyncio.gather(c.post(images_path, json=late_payload), c.post(f'{images_path}/upload',
            data={'captured_at': late_at}, files={'file': ('other.jpg', OTHER_JPEG, 'image/jpeg')}))
        assert sorted([a.status_code,b.status_code]) == [201,409]
        late_image = (a if a.status_code == 201 else b).json()
        archived_daily = (await c.get(f'{path}/daily')).json()
        assert any(row['photo'] and row['photo']['id'] == late_image['id'] for row in archived_daily['rows'])
        duplicate = await c.post(images_path,json=late_payload) if a.status_code==201 else await c.post(f'{images_path}/upload',
            data={'captured_at': late_at}, files={'file': ('other.jpg', OTHER_JPEG, 'image/jpeg')})
        assert duplicate.status_code == 201 and duplicate.json()['id'] == late_image['id']
        async with SessionLocal() as s:
            jobs = (await s.scalars(select(InferenceJob).join(BatchObservation).where(BatchObservation.image_id == UUID(late_image['id'])))).all()
            assert jobs == []
        reused = {**late_payload, 'captured_at': (loaded + timedelta(days=3)).isoformat()}
        next_day = await c.post(images_path, json=reused)
        assert next_day.status_code == 201 and next_day.json()['id'] != late_image['id']
        assert next_day.json()['object_key'].startswith(f'camera-archive/{device}/')
        assert next_day.json()['object_key'] != late_image['object_key']
        other_root = f'/devices/{other_device}/rearing-batches'
        configured = await c.put(f'/devices/{other_device}/rearing-scale', headers=admin_headers,
            json={'version': 'pilot', 'kg_per_unit': 1, 'tare_kg': 1, 'noise_kg': 0.025, 'minimum_step_kg': 0.1})
        assert configured.status_code == 200
        yesterday = datetime.now(timezone.utc).replace(hour=2, minute=0, second=0, microsecond=0)-timedelta(days=1)
        response = await c.post(other_root, json={**body, 'loaded_at': yesterday.isoformat()}, headers=admin_headers)
        assert response.json()['batch_number'] == 1
        scale_path = f"{other_root}/{response.json()['id']}"
        async with SessionLocal() as s:
            s.add_all([Telemetry(device_id=other_device, time=yesterday+timedelta(seconds=offset),
                                 weight=3 if offset < 20 else 8) for offset in range(0, 45, 5)])
            await s.commit()
        before = (await c.get(f'{scale_path}/daily', headers=admin_headers)).json()
        assert before['rows'][-1]['scale']['fed_kg'] == 5
        assert (await c.post(f'{scale_path}/close', headers=admin_headers)).status_code == 200
        after = (await c.get(f'{scale_path}/daily', headers=admin_headers)).json()
        assert after['rows'][-1]['scale'] == before['rows'][-1]['scale']
    await engine.dispose()

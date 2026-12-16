from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
import pytest
from pydantic import ValidationError
from app.services.harvest_forecast import PROFILE, forecast
from app.schemas.rearing import BatchCreate, HarvestCreate

def batch(age=5):
    return SimpleNamespace(loaded_at=datetime(2026,12,10,2,tzinfo=timezone.utc), age_at_loading_days=age,
        ended_at=None, harvest_goal='feed', lifecycle_profile_version='bsf-lifecycle-v1')

def test_reference_example_and_year_rollover():
    b=batch()
    result=forecast(b,PROFILE,as_of=b.loaded_at+timedelta(days=4))
    assert result['days_in_bin']==4 and result['age_days']==9
    assert result['stage']=='Ấu trùng lớn'
    windows={w['goal']:w for w in result['windows']}
    assert windows['feed']['seconds_remaining']==3*86400
    assert windows['partial']['calendar_status']=='past'
    assert windows['breeding']['baseline_window']['end']==datetime(2027,1,6,2,tzinfo=timezone.utc)
    assert all(w['estimated_window'] is None for w in result['windows'])

@pytest.mark.parametrize('age,stage',[(0,'Ấu trùng non'),(7,'Ấu trùng lớn'),(14,'Tiền nhộng'),(20,'Nhộng'),(32,'Ruồi trưởng thành')])
def test_half_open_stage_boundaries(age,stage):
    b=batch(age)
    assert forecast(b,PROFILE,as_of=b.loaded_at)['stage']==stage

def test_exact_end_and_fractional_age():
    b=batch(12.5)
    r=forecast(b,PROFILE,as_of=b.loaded_at)
    assert r['age_days']==12.5
    w=next(w for w in r['windows'] if w['goal']=='feed')
    assert w['calendar_status']=='in_window'
    end=forecast(b,PROFILE,as_of=b.loaded_at+timedelta(days=2.5))
    assert next(w for w in end['windows'] if w['goal']=='feed')['calendar_status']=='past'

def test_ai_never_shifts_calendar_and_ended_batch_freezes_age():
    b=batch(); b.ended_at=b.loaded_at+timedelta(days=4)
    obs=SimpleNamespace(captured_at=b.loaded_at,state='completed',result={'prepupae_count':1})
    r=forecast(b,PROFILE,[obs],as_of=b.loaded_at+timedelta(days=20))
    assert r['age_days']==9 and r['evidence_status']=='needs_check'
    assert r['auto_adjust_enabled'] is False

def test_invalid_loading_and_breeding_confirmation():
    with pytest.raises(ValidationError):
        BatchCreate(name='x', loaded_at=datetime.now(timezone.utc)+timedelta(days=1), age_at_loading_days=5)
    with pytest.raises(ValidationError):
        BatchCreate(name='x', loaded_at=datetime.now(timezone.utc), age_at_loading_days=float('nan'))
    with pytest.raises(ValidationError):
        HarvestCreate(goal='breeding',event_type='ready',observed_at=datetime.now(timezone.utc),
                      idempotency_key='x',notes='mẫu',sample_total=100,sample_pupated=79)


def test_validated_distinct_days_only_shift_feed_and_self_crawl():
    b = batch()
    model_hash = 'a' * 64
    b.scale_profile = {'vision_validation': {'model_version': 'pilot', 'config_version': 'v1', 'model_sha256': model_hash}}
    observations = [SimpleNamespace(captured_at=b.loaded_at + timedelta(days=days), state='completed',
        quality_flags=[], model_version='pilot', config_version='v1', content_hash=str(days),
        result={'model_sha256': model_hash, 'prepupae_count': 5, 'prepupae_box_ratio': 0.6}) for days in (7, 8)]
    assert not forecast(b, PROFILE, observations, as_of=b.loaded_at+timedelta(days=7))['auto_adjust_enabled']
    f = forecast(b, PROFILE, observations, as_of=b.loaded_at+timedelta(days=8))
    assert {w['goal'] for w in f['windows'] if w['estimated_window']} == {'feed', 'self_crawl'}
    observations[1].content_hash = observations[0].content_hash
    assert not forecast(b, PROFILE, observations, as_of=b.loaded_at+timedelta(days=8))['auto_adjust_enabled']

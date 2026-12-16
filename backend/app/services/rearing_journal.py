"""Read current and archived daily reports from the same batch and image records."""
from datetime import datetime, time, timedelta, timezone

from fastapi.encoders import jsonable_encoder
from sqlalchemy import select

from app.models.image import Image
from app.models.rearing import BatchObservation, HarvestEvent, LifecycleProfile
from app.services.harvest_forecast import forecast
from app.services.rearing_scale import LOCAL, coverage, estimate_masses, feeding_steps, scale_samples


def local_midnight(day):
    return datetime.combine(day, time.min, LOCAL)


async def journal_inputs(session, batch):
    profile = await session.get(LifecycleProfile, batch.lifecycle_profile_version)
    source = await session.execute(select(BatchObservation, Image).join(Image, Image.id == BatchObservation.image_id)
        .where(BatchObservation.batch_id == batch.id)
        .order_by(BatchObservation.captured_at, Image.created_at, BatchObservation.id))
    events = (await session.scalars(select(HarvestEvent).where(HarvestEvent.batch_id == batch.id))).all()
    return profile.definition, source.all(), events


def at_time(batch, profile, events, cutoff):
    recorded = [event for event in events if event.observed_at <= cutoff]
    return forecast(batch, profile, events=recorded, as_of=cutoff)


def scale_day(batch, start, cutoff, plateaus, steps, gaps, forecast_at_cutoff):
    # Only a step whose second plateau is already confirmed can affect a forecast.
    known_steps = [step for step in steps if step[1] <= cutoff]
    known_plateaus = [plateau for plateau in plateaus if plateau[0] <= cutoff]
    day_steps = [step for step in known_steps if step[0] >= start]
    complete = coverage(known_plateaus, gaps, start, cutoff, batch.scale_profile)
    total_complete = coverage(known_plateaus, gaps, batch.loaded_at, cutoff, batch.scale_profile)
    return {
        'feeding_status': 'measured' if complete else 'partial' if day_steps else 'insufficient_data',
        'fed_kg': round(sum(step[2] for step in day_steps), 3) if complete or day_steps else None,
        'cumulative_fed_kg': round(sum(step[2] for step in known_steps), 3) if known_steps or total_complete else None,
        'cumulative_status': 'measured' if total_complete else 'partial' if known_steps else 'insufficient_data',
        'bin_net_kg': round(known_plateaus[-1][1], 3) if known_plateaus and complete else None,
        'scale_version': batch.scale_profile['version'] if batch.scale_profile else None,
        'estimates': estimate_masses(batch, known_steps, cutoff, total_complete, forecast_at_cutoff['windows']),
    }


def daily_photos(observations):
    days = {}
    for observation, image in observations:
        day = observation.captured_at.astimezone(LOCAL).date()
        existing = days.get(day)
        # Prioritize the reserved daily image. Keep a legacy fallback for untouched days.
        if existing is None or (existing[1].camera_day != day and image.camera_day == day):
            days[day] = (observation, image)
    return days


async def batch_journal(session, batch, *, freeze=False, as_of=None, offset=0, limit=366):
    cutoff = batch.ended_at or as_of or datetime.now(timezone.utc)
    profile, observations, events = await journal_inputs(session, batch)
    photos = daily_photos(observations)
    first_day = batch.loaded_at.astimezone(LOCAL).date()
    last_moment = cutoff - timedelta(microseconds=1) if batch.ended_at and cutoff > batch.loaded_at else cutoff
    last_day = last_moment.astimezone(LOCAL).date()
    total_days = (last_day - first_day).days + 1
    archive = batch.archived_scale or {}
    if not archive:
        plateaus, steps, gaps = feeding_steps(await scale_samples(session, batch, cutoff), batch.scale_profile)
    else:
        plateaus, steps, gaps = [], [], []
    rows = []
    daily_archive, photo_archive, forecast_archive = {}, {}, {}
    for index in range(offset, min(total_days, offset + limit) if not freeze else total_days):
        day = last_day - timedelta(days=index)
        start = max(batch.loaded_at, local_midnight(day))
        end = min(last_moment, local_midnight(day + timedelta(days=1)) - timedelta(microseconds=1))
        pair = photos.get(day)
        picture = photo_summary(*pair) if pair else None
        frozen = archive.get('forecasts', {}).get(day.isoformat())
        timeline = frozen if frozen and frozen.get('policy_version') == 'age-only-v1' else at_time(batch, profile, events, end)
        scale = archive.get('daily', {}).get(day.isoformat()) if archive else scale_day(
            batch, start, end, plateaus, steps, gaps, timeline)
        rows.append({'day': day, 'day_number': (day - first_day).days + 1, 'photo': picture,
                     'forecast': timeline, 'scale': scale})
        if freeze:
            daily_archive[day.isoformat()] = scale
            forecast_archive[day.isoformat()] = timeline
            if pair:
                observation, image = pair
                moment = observation.captured_at
                photo_archive[str(image.id)] = scale_day(batch, start, moment, plateaus, steps, gaps,
                                                         at_time(batch, profile, events, moment))
    if freeze:
        return jsonable_encoder({'daily': daily_archive, 'photos': photo_archive, 'forecasts': forecast_archive})
    return {'batch_id': batch.id, 'rows': rows, 'total': total_days, 'offset': offset}


def photo_summary(observation, image):
    return {'id': image.id, 'file_name': image.file_name, 'state': observation.state,
            'captured_at': image.captured_at, 'received_at': image.created_at,
            'timestamp_source': image.timestamp_source, 'model_version': observation.model_version,
            'larvae_count': observation.result.get('larvae_count'),
            'prepupae_count': observation.result.get('prepupae_count'),
            'quality_flags': observation.quality_flags}


async def photo_report(session, batch, image, moment):
    profile, _, events = await journal_inputs(session, batch)
    timeline = at_time(batch, profile, events, moment)
    if batch.archived_scale is not None:
        scale = batch.archived_scale.get('photos', {}).get(str(image.id))
    else:
        plateaus, steps, gaps = feeding_steps(await scale_samples(session, batch, moment), batch.scale_profile)
        start = max(batch.loaded_at, local_midnight(moment.astimezone(LOCAL).date()))
        scale = scale_day(batch, start, moment, plateaus, steps, gaps, timeline)
    return {'forecast': timeline, 'scale': scale}

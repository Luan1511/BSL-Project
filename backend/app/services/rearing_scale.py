"""Detect measured feeding steps and simulate only calibrated mass scenarios."""
from datetime import datetime, timedelta
from math import isfinite
from statistics import median
from zoneinfo import ZoneInfo

from sqlalchemy import select

from app.models.telemetry import Telemetry

LOCAL = ZoneInfo('Asia/Ho_Chi_Minh')
METRICS = ('eaten', 'capacity', 'remaining', 'biomass', 'residue', 'harvest')


async def scale_samples(session, batch, cutoff):
    if not batch.scale_profile:
        return []
    query = select(Telemetry.time, Telemetry.weight).where(
        Telemetry.device_id == batch.device_id, Telemetry.time >= batch.loaded_at,
        Telemetry.time <= cutoff, Telemetry.weight.is_not(None),
    ).order_by(Telemetry.time, Telemetry.id)
    return (await session.execute(query)).all()


def feeding_steps(samples, profile):
    """Only compare stable plateaus across a short, continuously sampled transition."""
    if not profile:
        return [], [], []
    noise = profile['noise_kg']
    minimum = profile['minimum_step_kg']
    gap = timedelta(seconds=profile['max_gap_seconds'])
    plateaus, steps, gaps = [], [], []
    window = []
    previous_sample = None
    previous_plateau = None
    for timestamp, raw in samples:
        if not isfinite(raw) or (previous_sample and timestamp <= previous_sample):
            continue
        if previous_sample and timestamp - previous_sample > gap:
            gaps.append((previous_sample, timestamp))
            window.clear()
            previous_plateau = None
        previous_sample = timestamp
        kg = raw * profile['kg_per_unit'] - profile['tare_kg']
        if not isfinite(kg) or kg < -noise:
            gaps.append((timestamp, timestamp))
            window.clear()
            previous_plateau = None
            continue
        window.append((timestamp, max(0.0, kg)))
        while len(window) >= 4 and timestamp - window[1][0] >= timedelta(seconds=10):
            window.pop(0)
        if len(window) < 3 or timestamp - window[0][0] < timedelta(seconds=10):
            continue
        values = [value for _, value in window]
        if max(values) - min(values) > noise:
            continue
        stable = median(values)
        if previous_plateau:
            prior_time, prior_weight = previous_plateau
            delta = stable - prior_weight
            if timestamp - prior_time > gap:
                gaps.append((prior_time, timestamp))
            elif delta >= minimum:
                steps.append((window[0][0], timestamp, round(delta, 4)))
            elif delta <= -minimum:
                # Unloading or a reset cannot be treated as food consumed.
                gaps.append((prior_time, timestamp))
        previous_plateau = (timestamp, stable)
        plateaus.append(previous_plateau)
    return plateaus, steps, gaps


def coverage(plateaus, gaps, start, end, profile):
    if not plateaus or not profile:
        return False
    tolerance = timedelta(seconds=profile['max_gap_seconds'])
    return (any(abs(mark - start) <= tolerance for mark, _ in plateaus)
            and any(abs(mark - end) <= tolerance for mark, _ in plateaus)
            and not any((a < end and b > start) or (a == b and start <= a <= end) for a, b in gaps))


def simulate_mass(initial_kg, loaded_at, initial_age, steps, cutoff, scenario):
    """Propagate a dry-matter balance, converting back using fitted moisture fractions."""
    biomass = initial_kg * scenario['larvae_dry_fraction']
    food = residue = 0.0
    consumed_today = total_consumed = 0.0
    today = cutoff.astimezone(LOCAL).date()
    time = loaded_at
    next_feed = iter(steps)
    event = next(next_feed, None)
    while time < cutoff:
        while event is not None and event[0] <= time:
            food += event[2] * scenario['feed_dry_fraction']
            event = next(next_feed, None)
        tomorrow = datetime.combine(time.astimezone(LOCAL).date() + timedelta(days=1), datetime.min.time(), LOCAL)
        end = min(cutoff, time + timedelta(hours=1), event[0] if event else cutoff, tomorrow)
        age = initial_age + (time - loaded_at).total_seconds() / 86400
        rate = feeding_rate(scenario, age)
        consumed = min(food, rate * biomass * (end - time).total_seconds() / 86400)
        food -= consumed
        biomass += consumed * scenario['biomass_yield']
        residue += consumed * scenario['residue_yield']
        total_consumed += consumed
        if time.astimezone(LOCAL).date() == today:
            consumed_today += consumed
        time = end
    while event is not None and event[0] <= cutoff:
        food += event[2] * scenario['feed_dry_fraction']
        event = next(next_feed, None)
    age = initial_age + (cutoff - loaded_at).total_seconds() / 86400
    fraction = scenario['feed_dry_fraction']
    return {
        'eaten': consumed_today / fraction,
        'eaten_total': total_consumed / fraction,
        'capacity': max(0.0, feeding_rate(scenario, age) * biomass - consumed_today) / fraction,
        'remaining': food / fraction,
        'biomass': biomass / scenario['larvae_dry_fraction'],
        'residue': residue / scenario['residue_dry_fraction'],
    }


def feeding_rate(scenario, age):
    if age < 7:
        return scenario['young_daily_rate']
    if age < 14:
        return scenario['large_daily_rate']
    if age < 20:
        return scenario['prepupae_daily_rate']
    return 0.0


def estimate_masses(batch, steps, cutoff, complete, windows):
    calibration = (batch.scale_profile or {}).get('mass_calibration')
    result = {metric: {'status': 'insufficient_data', 'range_kg': None}
              for metric in (*METRICS, 'eaten_total')}
    if not complete or not calibration or not batch.initial_larvae_kg:
        return result
    errors = calibration['relative_mae']
    scenarios = calibration['scenarios']
    values = [simulate_mass(batch.initial_larvae_kg, batch.loaded_at, batch.age_at_loading_days,
                            steps, cutoff, scenario) for scenario in scenarios]

    def interval(numbers):
        return {'status': 'estimated', 'range_kg': [round(min(numbers), 3), round(max(numbers), 3)],
                'model_version': calibration['version']}

    for name in values[0]:
        if errors.get('eaten' if name == 'eaten_total' else name, 1) <= 0.2:
            result[name] = interval([sample[name] for sample in values])
    if errors.get('harvest', 1) <= 0.2:
        result['harvest'] = {'status': 'estimated', 'scenario': 'no_additional_feed', 'by_goal': {}}
        for window in windows:
            schedule = window['estimated_window'] or window['baseline_window']
            if window['goal'] == 'adult' or schedule['end'] <= cutoff:
                continue
            target = max(cutoff, schedule['start'])
            masses = [simulate_mass(batch.initial_larvae_kg, batch.loaded_at, batch.age_at_loading_days,
                                    steps, target, scenario)['biomass'] for scenario in scenarios]
            result['harvest']['by_goal'][window['goal']] = interval(masses)
    return result

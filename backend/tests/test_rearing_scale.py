from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from app.services.rearing_scale import coverage, estimate_masses, feeding_steps


START = datetime(2026, 12, 10, 2, tzinfo=timezone.utc)
PROFILE = {'version': 'test-scale', 'kg_per_unit': 1, 'tare_kg': 1,
           'noise_kg': 0.025, 'minimum_step_kg': 0.1, 'max_gap_seconds': 120}


def readings(start, baseline, change):
    offsets = (0, 5, 10, 15, 20, 25, 30, 35, 40)
    return [(start + timedelta(seconds=offset), baseline if offset < 20 else baseline + change) for offset in offsets]


def test_ten_days_of_measured_feeding_and_outages():
    # Samples around each feed are sufficient to measure each step. The gaps between them
    # still prevent claiming an uninterrupted record of all intake for the lứa.
    points = []
    for day in range(10):
        points.extend(readings(START + timedelta(days=day), 3 + day, 5))
    plateaus, steps, gaps = feeding_steps(points, PROFILE)
    assert len(steps) == 10 and sum(step[2] for step in steps) == 50
    assert not coverage(plateaus, gaps, START, points[-1][0], PROFILE)
    assert coverage(plateaus, gaps, START, START + timedelta(seconds=40), PROFILE)


def test_scale_reset_drift_duplicates_and_unconfirmed_feed():
    points = readings(START, 3, -1)
    points.extend([(START + timedelta(seconds=45), 2.8), (START + timedelta(seconds=45), 2.8)])
    plateaus, steps, gaps = feeding_steps(points, PROFILE)
    assert not steps and gaps
    assert not coverage(plateaus, gaps, START, points[-1][0], PROFILE)
    slow_drift = [(START + timedelta(seconds=5 * i), 3 + 0.003 * i) for i in range(60)]
    assert feeding_steps(slow_drift, PROFILE)[1] == []


def test_estimated_mass_requires_validation_and_intake_coverage():
    batch = SimpleNamespace(scale_profile=PROFILE, initial_larvae_kg=2, loaded_at=START, age_at_loading_days=4)
    end = START + timedelta(hours=24)
    steps = [(START, START, 5)]
    assert estimate_masses(batch, steps, end, True, [])['eaten']['range_kg'] is None
    scenario = {'feed_dry_fraction': 0.2, 'larvae_dry_fraction': 0.3, 'residue_dry_fraction': 0.4,
                'young_daily_rate': 1, 'large_daily_rate': 1.5, 'prepupae_daily_rate': 0.1,
                'biomass_yield': 0.2, 'residue_yield': 0.5}
    batch.scale_profile = {**PROFILE, 'mass_calibration': {'version': 'test', 'scenarios': [scenario, scenario],
                           'relative_mae': {'eaten': 0.15, 'remaining': 0.1, 'biomass': 0.25}}}
    assert estimate_masses(batch, steps, end, False, [])['eaten']['range_kg'] is None
    result = estimate_masses(batch, steps, end, True, [])
    assert result['eaten']['status'] == 'estimated'
    assert abs(result['eaten_total']['range_kg'][0] + result['remaining']['range_kg'][0] - 5) < 0.002
    assert result['biomass']['range_kg'] is None

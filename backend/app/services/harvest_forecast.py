"""Age calculations use elapsed UTC hours; image evidence cannot shift the MVP calendar."""
from datetime import datetime, timedelta, timezone
from math import ceil
from zoneinfo import ZoneInfo

PROFILE_VERSION = 'bsf-lifecycle-v1'
MODEL_VERSION = 'yolo11s-640-v2'
CONFIG_VERSION = 'conf0262-iou07-640-v1'
PROFILE = {
    'hatch_reference_days': 4,
    'stages': [(0, 7, 'Ấu trùng non'), (7, 14, 'Ấu trùng lớn'), (14, 20, 'Tiền nhộng'),
               (20, 32, 'Nhộng'), (32, 41, 'Ruồi trưởng thành')],
    'windows': {
        'partial': [7, 8, 'Thu tỉa', 'Kiểm tra mẫu đạt kích thước phù hợp'],
        'feed': [12, 15, 'Thu làm thức ăn', 'Mẫu đạt kích thước, phần lớn còn ở pha ấu trùng'],
        'self_crawl': [14, 20, 'Thu tự bò', 'Xác nhận tiền nhộng đã bò ra máng'],
        'breeding': [20, 32, 'Thu nhộng làm giống', 'Đếm mẫu hóa kén đạt ngưỡng 80–90%'],
        'adult': [32, 41, 'Ruồi trưởng thành / thu trứng', 'Ghi nhận vũ hóa; thu trứng cần dữ liệu đàn sinh sản'],
    },
    'source_notes': 'Mốc tham chiếu do người dùng cung cấp; cần xác nhận thực tế. Trứng: 4 ngày trước nở.',
}

LOCAL = ZoneInfo('Asia/Ho_Chi_Minh')


def verified_transition_shift(batch, observations, as_of, hatch):
    validation = (getattr(batch, 'scale_profile', None) or {}).get('vision_validation')
    if not validation:
        return 0, []
    eligible = {}
    seen_content = set()
    for observation in sorted(observations, key=lambda item: item.captured_at):
        when, result = observation.captured_at, observation.result
        age = (when - hatch).total_seconds() / 86400
        digest = getattr(observation, 'content_hash', None)
        if (when > as_of or not 12 <= age < 14 or observation.state != 'completed' or observation.quality_flags
                or not digest or digest in seen_content or observation.model_version != validation['model_version']
                or observation.config_version != validation['config_version'] or result.get('model_sha256') != validation['model_sha256']
                or result.get('prepupae_count', 0) < 3 or (result.get('prepupae_box_ratio') or 0) < 0.5):
            continue
        seen_content.add(digest)
        eligible.setdefault(when.astimezone(LOCAL).date(), (when, age))
    if len(eligible) < 2:
        return 0, []
    evidence = list(eligible.values())
    return min(2, int(14 - evidence[0][1])), [item[0] for item in evidence]

def forecast(batch, profile, observations=(), events=(), as_of=None):
    as_of = as_of or datetime.now(timezone.utc)
    effective = min(as_of, batch.ended_at) if batch.ended_at else as_of
    days = (effective - batch.loaded_at).total_seconds() / 86400
    age = batch.age_at_loading_days + days
    hatch = batch.loaded_at - timedelta(days=batch.age_at_loading_days)
    shift, evidence = verified_transition_shift(batch, observations, effective, hatch)
    stage = next((label for start, end, label in profile['stages'] if start <= age < end), 'Ngoài khoảng tham chiếu')
    windows = []
    for goal in ('partial', 'feed', 'self_crawl', 'breeding', 'adult'):
        start, end, label, criteria = profile['windows'][goal]
        begin, finish = hatch + timedelta(days=start), hatch + timedelta(days=end)
        estimated = None
        if shift and goal in ('feed', 'self_crawl'):
            end_early = finish - timedelta(days=shift)
            # Preserve the calendar of windows that had already closed before the second confirming image.
            if finish > evidence[1]:
                estimated = {'start': begin if goal == 'feed' else begin - timedelta(days=shift), 'end': end_early}
        state = 'upcoming' if effective < begin else 'in_window' if effective < finish else 'past'
        seconds = ((begin if state == 'upcoming' else finish) - effective).total_seconds()
        ready = any(e.goal == goal and e.event_type == 'ready' for e in events)
        windows.append({'goal': goal, 'label': label, 'criteria': criteria, 'selected': goal == batch.harvest_goal,
                        'baseline_window': {'start': begin, 'end': finish}, 'estimated_window': estimated,
                        'status': 'confirmed_ready' if ready else state, 'calendar_status': state,
                        'seconds_remaining': seconds, 'days_remaining': ceil(abs(seconds) / 86400)})
    last = max((o.captured_at for o in observations), default=None)
    positive = any(o.state == 'completed' and not getattr(o, 'quality_flags', [])
                   and o.result.get('prepupae_count', 0) > 0 for o in observations)
    return {'as_of': as_of, 'days_in_bin': days, 'age_days': age, 'stage': stage,
            'lifecycle_stages': profile['stages'], 'hatch_reference_days': profile['hatch_reference_days'],
            'profile_version': batch.lifecycle_profile_version, 'model_version': MODEL_VERSION,
            'policy_version': 'validated-transition-v1' if shift else 'age-only-v1', 'auto_adjust_enabled': bool(shift), 'windows': windows,
            'last_observed_at': last, 'evidence_dates': evidence,
            'evidence_status': 'adjusted' if shift else 'needs_check' if positive else 'age_only',
            'evidence_reasons': [f'Ảnh đủ điều kiện ở nhiều ngày cho thấy tiền nhộng sớm hơn lịch gốc khoảng {shift} ngày.' if shift else
                                 'Có dấu hiệu tiền nhộng: cần kiểm tra mẫu, chưa đổi lịch.' if positive else
                                 'Giữ lịch theo tuổi; không phát hiện tiền nhộng không có nghĩa là không có.'],
            'camera_status': 'no_recent_observation' if not last or (as_of-last).total_seconds()>86400 else 'recent_observation'}

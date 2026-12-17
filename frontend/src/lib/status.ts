// Shared look of bin statuses: one colour role per tone (dot, soft badge, bar, text)
export type Tone = 'normal' | 'warning' | 'critical' | 'overload' | 'inactive';

export const toneOf = (status: string): Tone => {
  switch (status) {
    case 'warning':
    case 'near_full': return 'warning';
    case 'critical':
    case 'full': return 'critical';
    case 'overload': return 'overload';
    case 'inactive': return 'inactive';
    default: return 'normal';
  }
};

export const toneClass: Record<Tone, { dot: string; badge: string; bar: string; text: string }> = {
  normal: { dot: 'bg-status-normal', badge: 'border-status-normal/25 bg-status-normal/8 text-status-normal', bar: 'bg-status-normal', text: 'text-status-normal' },
  warning: { dot: 'bg-status-warning', badge: 'border-status-warning/25 bg-status-warning/8 text-status-warning', bar: 'bg-status-warning', text: 'text-status-warning' },
  critical: { dot: 'bg-status-critical', badge: 'border-status-critical/25 bg-status-critical/8 text-status-critical', bar: 'bg-status-critical', text: 'text-status-critical' },
  overload: { dot: 'bg-status-overload', badge: 'border-status-overload/25 bg-status-overload/8 text-status-overload', bar: 'bg-status-overload', text: 'text-status-overload' },
  inactive: { dot: 'bg-status-inactive', badge: 'border-status-inactive/25 bg-status-inactive/8 text-status-inactive', bar: 'bg-status-inactive', text: 'text-status-inactive' },
};

export const statusLabel = (status: string): string => {
  switch (status) {
    case 'normal': return 'Bình thường';
    case 'near_full': return 'Gần đầy rác';
    case 'full': return 'Đã đầy rác';
    case 'overload': return 'Quá tải';
    case 'inactive': return 'Ngừng hoạt động';
    default: return status;
  }
};

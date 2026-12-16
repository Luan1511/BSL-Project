import { api } from '@/lib/api';

export type Goal = 'partial' | 'feed' | 'self_crawl' | 'breeding' | 'adult';
export const goals: Record<Goal, string> = { partial: 'Thu tỉa', feed: 'Thu làm thức ăn', self_crawl: 'Thu tự bò', breeding: 'Thu nhộng làm giống', adult: 'Ruồi trưởng thành / thu trứng' };
export interface Batch {
  id: string;
  batch_number: number;
  status: 'active' | 'ended';
  loaded_at: string;
  ended_at: string | null;
  age_at_loading_days: number;
  initial_larvae_kg: number | null;
}
export interface Milestone { goal: Goal; label: string; selected: boolean; baseline_window: { start: string; end: string }; estimated_window: { start: string; end: string } | null; status: string; calendar_status: string; seconds_remaining: number; criteria: string }
export interface Forecast { age_days: number; days_in_bin: number; stage: string; windows: Milestone[]; evidence_reasons: string[]; last_observed_at: string | null; auto_adjust_enabled: boolean; lifecycle_stages: [number, number, string][]; hatch_reference_days: number }
export interface ImageRecord { id: string; file_name: string; captured_at: string | null; created_at: string; timestamp_source: 'device' | 'user' | 'received'; camera_day?: string | null }
export interface MassEstimate { status: 'estimated' | 'insufficient_data'; range_kg?: [number, number] | null; by_goal?: Partial<Record<Goal, MassEstimate>> }
export interface ScaleReport {
  feeding_status: 'measured' | 'partial' | 'insufficient_data';
  cumulative_status: 'measured' | 'partial' | 'insufficient_data';
  fed_kg: number | null;
  cumulative_fed_kg: number | null;
  bin_net_kg: number | null;
  scale_version: string | null;
  estimates: Partial<Record<'eaten' | 'eaten_total' | 'capacity' | 'remaining' | 'biomass' | 'residue' | 'harvest', MassEstimate>>;
}
export interface BatchReport { forecast: Forecast; scale: ScaleReport | null }
export interface DailyPhoto {
  id: string; file_name: string; captured_at: string | null; received_at: string; timestamp_source: ImageRecord['timestamp_source'];
}
export interface DailyRow extends BatchReport { day: string; day_number: number; photo: DailyPhoto | null }
export interface DailyJournal { batch_id: string; rows: DailyRow[]; total: number; offset: number }
export type DevicePermission = 'view' | 'operate';
const root = (device: string) => `/devices/${device}/rearing-batches`;
const accessPath = (device: string, user: string) => `/devices/${device}/access/${user}`;
export const rearingApi = {
  batches: async (device: string, status: Batch['status'], offset=0) => (await api.get<Batch[]>(root(device), { params: { status, offset, limit: 20 } })).data,
  batch: async (device: string, batch: string) => (await api.get<Batch>(`${root(device)}/${batch}`)).data,
  start: async (device: string, body: { initial_larvae_kg: number; age_at_loading_days: number }) => (await api.post<Batch>(`${root(device)}/start`, body)).data,
  close: async (device: string, batch: string) => (await api.post<Batch>(`${root(device)}/${batch}/close`, null, { timeout: 60000 })).data,
  daily: async (device: string, batch: string, offset=0) => (await api.get<DailyJournal>(`${root(device)}/${batch}/daily`, { params: { offset, limit: 14 } })).data,
  permission: async (device: string) => (await api.get<{ permission: DevicePermission | 'admin' }>(`/devices/${device}/access`)).data.permission,
  userPermission: async (device: string, user: string) => (await api.get<{ permission: DevicePermission | null }>(accessPath(device, user))).data.permission,
  setUserPermission: async (device: string, user: string, permission: DevicePermission) =>
    (await api.put<{ permission: DevicePermission }>(accessPath(device, user), null, { params: { permission } })).data.permission,
  revokeUserPermission: async (device: string, user: string) => { await api.delete(accessPath(device, user)); },
};

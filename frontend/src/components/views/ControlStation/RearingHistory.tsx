'use client';

import { useLanguage } from '@/components/common/Language';
import { useEffect, useState } from 'react';
import type { BinData } from '@/data/mockData';
import { apiErrorMessage } from '@/hooks/useApi';
import { type Batch, rearingApi } from '@/lib/rearing';
import { BatchJournal, journalButton } from './RearingReport';
import { localDateTime } from './RearingMetrics';

interface Props {
  bins: BinData[];
  deviceId: string;
  batchId?: string;
  current?: boolean;
  onNavigate: (deviceId: string, batchId?: string) => void;
  onActive: (deviceId: string) => void;
}

export default function RearingHistory({ bins, deviceId, batchId, current = false, onNavigate, onActive }: Props) {
  const { t, locale } = useLanguage();
  const [list, setList] = useState<Batch[] | null>(null);
  const [detail, setDetail] = useState<Batch | null>(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (current) {
          const batches = await rearingApi.batches(deviceId, 'active');
          if (active) setList(batches);
        } else if (batchId) {
          const batch = await rearingApi.batch(deviceId, batchId);
          if (batch.status !== 'ended') throw new Error('Lứa chưa kết thúc');
          if (active) setDetail(batch);
        } else {
          const batches = await rearingApi.batches(deviceId, 'ended', offset);
          if (active) setList(batches);
        }
      } catch (err) {
        if (active) setError(apiErrorMessage(err, 'Không tải được lịch sử lứa đã kết thúc.'));
      }
    }
    void load();
    return () => { active = false; };
  }, [deviceId, batchId, offset, current]);

  return <section className="flex flex-col gap-6 text-on-surface">
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <h1 className="page-title">{current ? t('Nhật ký nuôi') : t('Lịch sử nuôi')}</h1>
        <p className="page-subtitle">{current ? t('Lứa đang nuôi') : t('Các lứa đã kết thúc')}</p>
      </div>
      <div className="flex items-end gap-2">
        <label className="flex flex-1 flex-col gap-1.5 md:w-72 md:flex-none">
          <span className="eyebrow">{t("Thùng")}</span>
          <select className="input" value={deviceId} onChange={event => onNavigate(event.target.value)}>
            {bins.map(bin => <option key={bin.id} value={bin.id}>{bin.name}</option>)}
          </select>
        </label>
        <button className="btn btn-secondary h-10" onClick={() => onActive(deviceId)}>{current ? t('Về Trạm Điều Khiển') : t('Lứa đang nuôi')}</button>
      </div>
    </div>
    {error && <p role="alert" className="rounded-lg border border-status-critical/30 bg-status-critical/5 px-4 py-3 text-sm text-status-critical">{t(error)}</p>}
    <div className="card space-y-3">
    {current ? (
      list?.[0] ? <BatchJournal deviceId={deviceId} batch={list[0]} />
        : list ? <p>{t("Chưa có lứa đang nuôi.")}</p> : !error && <p role="status">{t("Đang tải nhật ký…")}</p>
    ) : batchId ? <>
      <button className={journalButton} onClick={() => onNavigate(deviceId)}>{t("← Tất cả lứa đã kết thúc")}</button>
      {detail ? <BatchJournal deviceId={deviceId} batch={detail} /> : !error && <p>{t("Đang mở hồ sơ lứa…")}</p>}
    </> : <>
      {list === null ? !error && <p className="py-6 text-center text-sm text-muted">{t("Đang tải lịch sử…")}</p> : list.length === 0 && <p className="py-6 text-center text-sm text-muted">{t("Chưa có lứa đã kết thúc trên trang này.")}</p>}
      {list?.map(batch => <button key={batch.id} onClick={() => onNavigate(deviceId, batch.id)}
        className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-outline p-3 text-left hover:bg-surface-highest">
        <strong>{t('Lứa số {number}', { number: batch.batch_number })}</strong>
        <span className="text-sm text-muted">{localDateTime(batch.loaded_at, locale)} → {batch.ended_at && localDateTime(batch.ended_at, locale)}</span>
      </button>)}
      {(offset > 0 || list?.length === 20) && <div className="flex gap-2">
        <button className={journalButton} disabled={!offset} onClick={() => setOffset(offset - 20)}>{t("Lứa mới hơn")}</button>
        <button className={journalButton} disabled={list?.length !== 20} onClick={() => setOffset(offset + 20)}>{t("Lứa cũ hơn")}</button>
      </div>}
    </>}
    </div>
  </section>;
}

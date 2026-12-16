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

  return <section className="card space-y-4 p-4 text-on-surface">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">{current ? t('Nhật ký nuôi') : t('Lịch sử nuôi')}</h2>
      <button className={journalButton} onClick={() => onActive(deviceId)}>{current ? t('Về Trạm Điều Khiển') : t('Lứa đang nuôi')}</button>
    </div>
    <label className="block max-w-lg text-sm">{t("Thùng")}<select className="mt-1 w-full rounded-lg border border-outline bg-surface-highest p-2" value={deviceId}
        onChange={event => onNavigate(event.target.value)}>
        {bins.map(bin => <option key={bin.id} value={bin.id}>{bin.name}</option>)}
      </select>
    </label>
    {error && <p role="alert" className="text-sm text-red-600">{t(error)}</p>}
    {current ? (
      list?.[0] ? <BatchJournal deviceId={deviceId} batch={list[0]} />
        : list ? <p>{t("Chưa có lứa đang nuôi.")}</p> : !error && <p role="status">{t("Đang tải nhật ký…")}</p>
    ) : batchId ? <>
      <button className={journalButton} onClick={() => onNavigate(deviceId)}>{t("← Tất cả lứa đã kết thúc")}</button>
      {detail ? <BatchJournal deviceId={deviceId} batch={detail} /> : !error && <p>{t("Đang mở hồ sơ lứa…")}</p>}
    </> : <>
      {list === null ? !error && <p>{t("Đang tải lịch sử…")}</p> : list.length === 0 && <p>{t("Chưa có lứa đã kết thúc trên trang này.")}</p>}
      {list?.map(batch => <button key={batch.id} onClick={() => onNavigate(deviceId, batch.id)}
        className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-outline p-3 text-left hover:bg-surface-highest">
        <strong>{t('Lứa số {number}', { number: batch.batch_number })}</strong>
        <span className="text-sm opacity-70">{localDateTime(batch.loaded_at, locale)} → {batch.ended_at && localDateTime(batch.ended_at, locale)}</span>
      </button>)}
      {(offset > 0 || list?.length === 20) && <div className="flex gap-2">
        <button className={journalButton} disabled={!offset} onClick={() => setOffset(offset - 20)}>{t("Lứa mới hơn")}</button>
        <button className={journalButton} disabled={list?.length !== 20} onClick={() => setOffset(offset + 20)}>{t("Lứa cũ hơn")}</button>
      </div>}
    </>}
  </section>;
}

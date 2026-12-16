'use client';

import { useLanguage } from '@/components/common/Language';
import { type FormEvent, useEffect, useState } from 'react';
import { apiErrorMessage } from '@/hooks/useApi';
import { type Batch, rearingApi } from '@/lib/rearing';
import { journalButton } from './RearingReport';
import { kg, formatNumber } from './RearingMetrics';

export default function RearingPanel({ deviceId, onHistory, onJournal }: {
  deviceId: string;
  onHistory: (batchId?: string) => void;
  onJournal: () => void;
}) {
  const { t, locale } = useLanguage();
  const [current, setCurrent] = useState<Batch | null | undefined>();
  const [weight, setWeight] = useState('');
  const [age, setAge] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [canOperate, setCanOperate] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([rearingApi.batches(deviceId, 'active'), rearingApi.permission(deviceId)]).then(([batches, permission]) => {
      if (active) {
        setCurrent(batches[0] ?? null);
        setCanOperate(permission !== 'view');
        setError('');
      }
    }).catch(err => {
      if (active) setError(apiErrorMessage(err, 'Không tải được lứa đang nuôi.'));
    });
    return () => { active = false; };
  }, [deviceId, revision]);

  async function start(event: FormEvent) {
    event.preventDefault();
    if (!canOperate || busy) return;
    setBusy(true);
    setError('');
    try {
      const batch = await rearingApi.start(deviceId, { initial_larvae_kg: Number(weight), age_at_loading_days: Number(age) });
      setCurrent(batch);
      setWeight('');
      setAge('');
    } catch (err) {
      setError(apiErrorMessage(err, 'Không thể bắt đầu lứa.'));
    } finally {
      setBusy(false);
    }
  }

  async function close() {
    if (!current || !canOperate || busy) return;
    setBusy(true);
    setError('');
    try {
      const closed = await rearingApi.close(deviceId, current.id);
      setCurrent(null);
      setConfirm(false);
      onHistory(closed.id);
    } catch (err) {
      setError(apiErrorMessage(err, 'Không thể kết thúc lứa.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-4 p-4 text-on-surface">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{t("Lứa đang nuôi")}</h3>
        <button type="button" className={journalButton} onClick={() => onHistory()}>{t("Lịch sử nuôi")}</button>
      </div>
      {error && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-red-600">
        {t(error)}<button type="button" className={journalButton} onClick={() => setRevision(previous => previous + 1)}>{t("Tải lại")}</button>
      </div>}
      {current === undefined && !error && <p role="status">{t("Đang tải lứa nuôi…")}</p>}
      {current === null && !canOperate && <p className="text-sm opacity-70">{t("Chưa có lứa đang nuôi.")}</p>}
      {current === null && canOperate && (
        <form onSubmit={start} className="grid gap-3 sm:grid-cols-2">
          <label>{t("Khối lượng sâu ban đầu (kg)")}<input type="number" required min="0.001" step="0.001" value={weight} onChange={e => setWeight(e.target.value)}
              className="mt-1 w-full rounded-lg border border-outline bg-surface-highest p-2" />
          </label>
          <label>{t("Tuổi sâu sau nở (ngày)")}<input type="number" required min="0" max="41" step="0.1" value={age} onChange={e => setAge(e.target.value)}
              className="mt-1 w-full rounded-lg border border-outline bg-surface-highest p-2" />
          </label>
          <div className="sm:col-span-2">
            <button disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{t("Bắt đầu lứa")}</button>
          </div>
        </form>
      )}
      {current && <>
        <div>
          <h4 className="text-base font-semibold">{t('Lứa số {number}', { number: current.batch_number })}</h4>
          <p className="text-sm opacity-70">
            {current.initial_larvae_kg == null ? t('Chưa ghi khối lượng ban đầu') : t('Nạp {weight}', { weight: kg(current.initial_larvae_kg, locale) })} · {t('{age} ngày tuổi lúc nạp', { age: formatNumber(current.age_at_loading_days, locale) })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={journalButton} onClick={onJournal}>{t("Nhật ký nuôi")}</button>
          {canOperate && !confirm && <button type="button" className={journalButton} onClick={() => setConfirm(true)}>{t("Kết thúc lứa")}</button>}
        </div>
        {canOperate && confirm && (
          <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-outline p-3 text-sm">
            <span>{t('Đưa Lứa số {number} và toàn bộ nhật ký vào Lịch sử nuôi?', { number: current.batch_number })}</span>
            <button disabled={busy} className={journalButton} onClick={close}>{t("Xác nhận kết thúc")}</button>
            <button disabled={busy} className={journalButton} onClick={() => setConfirm(false)}>{t("Hủy")}</button>
          </div>
        )}
      </>}
    </section>
  );
}

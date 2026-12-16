'use client';

import { useLanguage } from '@/components/common/Language';
import { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { api } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/useApi';
import { type Batch, type DailyJournal, type DailyPhoto, rearingApi } from '@/lib/rearing';

import { kg, formatNumber, localDateTime, ReportNumbers, HarvestWindows } from './RearingMetrics';

export const journalButton = 'rounded-lg border border-outline px-3 py-2 text-sm text-on-surface hover:bg-surface-highest disabled:opacity-45';

function DayPhoto({ deviceId, photo, expanded, onInfo }: { deviceId: string; photo: DailyPhoto; expanded: boolean; onInfo: () => void }) {
  const { t, locale } = useLanguage();
  const [src, setSrc] = useState<string | null>();
  useEffect(() => {
    let active = true;
    let url: string | undefined;
    api.get(`/devices/${deviceId}/images/${photo.id}/content`, { responseType: 'blob' }).then(response => {
      if (!active) return;
      url = URL.createObjectURL(response.data);
      setSrc(url);
    }).catch(() => { if (active) setSrc(null); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [deviceId, photo.id]);

  return <div className={`space-y-1 text-sm ${expanded ? '' : 'max-w-[280px]'}`}>
    <div className={`relative overflow-hidden rounded-lg bg-surface-highest ${expanded && src ? '' : 'aspect-[4/3]'}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={t("Ảnh thùng trong ngày")} className={expanded ? 'max-h-[440px] w-full object-contain' : 'h-full w-full object-cover'} />
      ) : <span className="grid h-full place-items-center opacity-65">{src === null ? t('Ảnh chưa sẵn sàng') : t('Đang tải ảnh…')}</span>}
      <button type="button" className="absolute right-2 top-2 rounded-md bg-black/80 px-2 py-1 text-xs text-white" aria-expanded={expanded} onClick={onInfo}>
        {expanded ? t('Ẩn thông tin') : t('Xem thông tin')}
      </button>
    </div>
    <p>{photo.captured_at && photo.timestamp_source !== 'received'
      ? t('Chụp lúc {time}', { time: localDateTime(photo.captured_at, locale) })
      : t('Nhận lúc {time}', { time: localDateTime(photo.received_at, locale) })} (UTC+7)</p>
  </div>;
}

export function BatchJournal({ deviceId, batch }: { deviceId: string; batch: Batch }) {
  const { t, locale } = useLanguage();
  const [journal, setJournal] = useState<DailyJournal | null>(null);
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const next = await rearingApi.daily(deviceId, batch.id, offset);
        if (active) { setJournal(next); setError(''); }
      } catch (err) {
        if (active) {
          if (isAxiosError(err) && [401, 403].includes(err.response?.status ?? 0)) setJournal(null);
          setError(apiErrorMessage(err, 'Không tải được nhật ký lứa.'));
        }
      } finally {
        if (active) timer = setTimeout(refresh, 5000);
      }
    }
    void refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [deviceId, batch.id, offset]);

  const visible = journal?.offset === offset ? journal : null;
  return <section className="space-y-4">
    <div>
      <h4 className="text-base font-semibold">{t('Lứa số {number}', { number: batch.batch_number })}</h4>
      <p className="text-sm opacity-70">
        {t('Bắt đầu {time}', { time: localDateTime(batch.loaded_at, locale) })} · {batch.initial_larvae_kg == null ? t('Chưa ghi khối lượng ban đầu') : t('Nạp {weight}', { weight: kg(batch.initial_larvae_kg, locale) })} · {t('{age} ngày tuổi', { age: formatNumber(batch.age_at_loading_days, locale) })}
      </p>
      {batch.ended_at && <p className="text-sm opacity-70">{t('Kết thúc {time}', { time: localDateTime(batch.ended_at, locale) })}</p>}
    </div>
    {error && <p role="alert" className="text-sm text-red-600">{t(error)}</p>}
    <h5 className="font-semibold">{t("Nhật ký từng ngày")}</h5>
    {!visible && !error && <p role="status" className="text-sm">{t("Đang tải nhật ký…")}</p>}
    {visible?.rows.map(row => {
      const isOpen = open === row.day;
      return <article key={row.day} className="space-y-3 rounded-lg border border-outline p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h6 className="text-sm font-semibold">{t('Ngày {number}', { number: row.day_number })} · {row.day.split('-').reverse().join('/')} (UTC+7)</h6>
          <button className={journalButton} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : row.day)}>{isOpen ? t('Ẩn chi tiết') : t('Xem số liệu và dự báo')}</button>
        </div>
        {row.photo ? <DayPhoto key={row.photo.id} deviceId={deviceId} photo={row.photo} expanded={isOpen} onInfo={() => setOpen(isOpen ? null : row.day)} />
          : <p className="text-sm opacity-65">{t("Chưa nhận ảnh trong ngày.")}</p>}
        {isOpen && <>
          <ReportNumbers report={row} />
          <HarvestWindows report={row} />
        </>}
      </article>;
    })}
    {visible && visible.total > 14 && <div className="flex gap-2">
      <button className={journalButton} disabled={!offset} onClick={() => setOffset(offset - 14)}>{t("Ngày mới hơn")}</button>
      <button className={journalButton} disabled={offset + 14 >= visible.total} onClick={() => setOffset(offset + 14)}>{t("Ngày cũ hơn")}</button>
    </div>}
  </section>;
}

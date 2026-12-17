"use client";

import { useLanguage } from '@/components/common/Language';
import RearingPanel from './RearingPanel';
import type { ImageRecord } from '@/lib/rearing';
import { useState, useEffect, useCallback } from 'react';
import { BinData } from '@/data/mockData';
import { useApi, type TelemetryRow } from '@/hooks/useApi';
import TelemetryChart, { ch4Of } from './TelemetryChart';
import PhotoArchive from './PhotoArchive';
import { Fan, History, Camera, Droplet, Zap, RefreshCw } from 'lucide-react';
import { statusLabel, toneClass, toneOf } from '@/lib/status';

interface ControlStationProps {
  initialBinId: string | null;
  bins: BinData[];
  isAdmin: boolean;
  onSelectBin?: (id: string) => void;
  onOpenHistory: (deviceId: string, batchId?: string) => void;
  onOpenJournal: (deviceId: string) => void;
}

export default function ControlStation({ initialBinId, bins, isAdmin, onSelectBin, onOpenHistory, onOpenJournal }: ControlStationProps) {
  const { t } = useLanguage();
  const [selectedBin, setSelectedBin] = useState(initialBinId || bins[0].id);
  const [ch1, setCh1] = useState(false);
  const [ch3, setCh3] = useState(false);
  const [resetEsp, setResetEsp] = useState(false);

  const [history, setHistory] = useState<{ deviceId: string; images: ImageRecord[] } | null>(null);

  const currentBin = bins.find(b => b.id === selectedBin) || bins[0];
  const { sendCommand, getDeviceImages, getDeviceImageUrl } = useApi();

  // Số đo mới nhất do biểu đồ tải về; gắn với thùng để không hiện nhầm số của thùng trước.
  const [latestReading, setLatestReading] = useState<{ deviceId: string; row: TelemetryRow | null } | null>(null);
  const binId = currentBin.id;
  const onLatest = useCallback((row: TelemetryRow | null) => setLatestReading({ deviceId: binId, row }), [binId]);
  const reading = latestReading?.deviceId === binId ? latestReading.row : null;
  const ch4 = reading ? ch4Of(reading) : null;
  const weightNow: number | null = reading?.weight ?? null;
  // Trạng thái relay thật do thiết bị báo về (kèm số đo); chưa có thì dùng trạng thái bấm trên web.
  const flagOf = (key: string) => typeof reading?.metrics?.[key] === 'boolean' ? (reading.metrics[key] as boolean) : null;
  const fanOn = flagOf('relay_1') ?? ch1;
  const pumpOn = flagOf('relay_3') ?? ch3;
  const fanAuto = flagOf('fan_auto') === true;
  const readingTime = reading?.timestamp
    ? new Date(reading.timestamp).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;
  const isLoadingHistory = history?.deviceId !== currentBin.id;
  const latestImageId = isLoadingHistory ? undefined : history.images[0]?.id;
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      const images = await getDeviceImages(currentBin.id, true);
      if (active) {
        setHistory({ deviceId: currentBin.id, images });
        timer = setTimeout(load, 5000);
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [currentBin.id, getDeviceImages]);

  const [latestImage, setLatestImage] = useState<{ id: string; url: string } | null>(null);
  const latestImageUrl = latestImage?.id === latestImageId ? latestImage?.url : null;

  useEffect(() => {
    let active = true;
    let blobUrl: string | null = null;
    if (latestImageId) getDeviceImageUrl(currentBin.id, latestImageId).then((u: string | null) => {
      blobUrl = u;
      if (active) setLatestImage(u ? { id: latestImageId, url: u } : null);
      else if(u) URL.revokeObjectURL(u);
    });
    return () => { active = false; if(blobUrl) URL.revokeObjectURL(blobUrl); };
  }, [latestImageId, currentBin.id, getDeviceImageUrl]);

  const handleCommand = async (command: string, state: boolean, setter: any) => {
    setter(state);
    await sendCommand(currentBin.id, command, state ? {} : {});
  };

  const tone = toneClass[toneOf(currentBin.status)];
  const metrics: { label: string; value: string; unit?: string }[] = [
    ...(ch4 !== null ? [{ label: 'Khí Metan (CH₄)', value: ch4.toFixed(2), unit: 'PPM' }] : []),
    { label: 'Khối lượng', value: weightNow === null ? '—' : weightNow.toFixed(2), unit: 'kg' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="page-title">{t("Trạm Điều Khiển")}</h1>
          <p className="page-subtitle">{t("Giám sát và quản lý hoạt động thùng")}</p>
        </div>
        <label className="flex flex-col gap-1.5 md:w-72">
          <span className="eyebrow">{t("CHỌN THÙNG")}</span>
          <select
            value={selectedBin}
            onChange={(e) => {
              setSelectedBin(e.target.value);
              onSelectBin?.(e.target.value);
            }}
            className="input"
          >
            {bins.map(b => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </label>
      </div>

      {/* Status and latest readings in one strip */}
      <div className="flex flex-col gap-2">
        <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-outline bg-outline ${metrics.length === 2 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
          <div className="flex flex-col gap-1.5 bg-surface p-5">
            <span className="eyebrow">{t("Trạng Thái")}</span>
            <span className={`flex items-center gap-2 text-lg font-semibold ${tone.text}`}>
              <span className={`h-2.5 w-2.5 rounded-full ${tone.dot}`} />
              {t(currentBin.status === 'critical' ? 'Đã đầy rác' : currentBin.status === 'warning' ? 'Gần đầy rác' : statusLabel(currentBin.status))}
            </span>
          </div>
          <div className="flex flex-col gap-1.5 bg-surface p-5">
            <span className="eyebrow">{t("Cập nhật lần cuối")}</span>
            <span className="text-lg font-semibold text-on-surface">{t(currentBin.lastUpdate)}</span>
          </div>
          {metrics.map(m => (
            <div key={m.label} className="flex flex-col gap-1.5 bg-surface p-5">
              <span className="eyebrow">{t(m.label)}</span>
              <span className="flex items-baseline gap-1">
                <span className="num text-lg font-semibold text-on-surface">{m.value}</span>
                {m.unit && <span className="text-xs text-subtle">{m.unit}</span>}
              </span>
            </div>
          ))}
        </div>
        {readingTime && (
          <p className="text-xs text-subtle">{t("Số đo mới nhất lúc")} {readingTime}</p>
        )}
      </div>

      {/* Relay Controls */}
      {isAdmin && (
        <section className="flex flex-col gap-3">
          <h2 className="eyebrow">{t("ĐIỀU KHIỂN RELAY")}</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <RelayControl
              icon={Fan}
              title={t("Quạt thông gió")}
              subtitle={fanAuto ? t("Tự bật vì khí metan cao") : t("Relay CH1 — Bật/tắt quạt")}
              badge={fanAuto ? t("Tự động") : undefined}
              isOn={fanOn} onChange={(val: boolean) => handleCommand(val ? 'fan_on' : 'fan_off', val, setCh1)}
            />
            <RelayControl
              icon={Droplet}
              title={t("Phun vi sinh")} subtitle={t("Relay CH3 — Bật/tắt bơm phun")}
              isOn={pumpOn} onChange={(val: boolean) => handleCommand(val ? 'pump_on' : 'pump_off', val, setCh3)}
            />
            <RelayControl
              icon={Zap}
              title={t("Reset Hệ Thống")} subtitle={t('Khởi động lại ESP32')}
              isOn={resetEsp} onChange={(val: boolean) => handleCommand('reset', val, setResetEsp)}
              isPulse
            />
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Latest camera photo */}
        <div className="overflow-hidden rounded-xl border border-outline bg-surface lg:col-span-3">
          <div className={`relative w-full overflow-hidden bg-on-surface ${latestImageUrl ? 'aspect-[4/3]' : 'aspect-[16/9] min-h-[200px]'}`}>
             {latestImageUrl ? (
               <img src={latestImageUrl} alt={t('Ảnh camera mới nhất')} className="absolute inset-0 w-full h-full object-cover" />
             ) : (
               <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-white">
                 <span className="opacity-40">{isLoadingHistory ? <RefreshCw className="animate-spin" size={28} /> : <Camera size={28} />}</span>
                 {!isLoadingHistory && <span className="max-w-sm text-sm text-white/75">{t("Chưa có ảnh của lứa đang nuôi. Xem ảnh cũ ở mục Lịch sử ảnh camera bên dưới.")}</span>}
               </div>
             )}

             <div className="pointer-events-none absolute inset-0 flex flex-col justify-end p-3">
                <div className="pointer-events-auto flex justify-end gap-2">
                   <button
                     className="glass flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-black/60"
                     onClick={() => onOpenJournal(currentBin.id)}
                   >
                    <History size={16} />
                    <span>{t("Ảnh lứa đang nuôi")}</span>
                   </button>
                </div>
             </div>
          </div>
        </div>

        <div className="lg:col-span-2">
          <RearingPanel key={currentBin.id} deviceId={currentBin.id} onHistory={batchId => onOpenHistory(currentBin.id, batchId)}
            onJournal={() => onOpenJournal(currentBin.id)} />
        </div>
      </div>

      {/* Chart */}
      <TelemetryChart key={`chart-${currentBin.id}`} deviceId={currentBin.id} onLatest={onLatest} />

      <PhotoArchive key={`photos-${currentBin.id}`} deviceId={currentBin.id} />
    </div>
  );
}

function RelayControl({ icon: Icon, title, subtitle, isOn, onChange, isPulse, badge }: {
  icon: typeof Zap; title: string; subtitle: string; isOn: boolean; onChange: (value: boolean) => void; isPulse?: boolean; badge?: string;
}) {
  const { t } = useLanguage();
  return (
    <div className="card flex items-center justify-between gap-3 !p-4">
       <div className="flex min-w-0 items-center gap-3">
         <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${isOn && !isPulse ? 'bg-primary-soft text-primary' : 'bg-surface-highest text-muted'}`}>
           <Icon size={20} />
         </div>
         <div className="flex min-w-0 flex-col">
           <span className="flex items-center gap-2 truncate text-sm font-semibold text-on-surface">
             {title}
             {badge && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary">{badge}</span>}
           </span>
           <span className="truncate text-xs text-subtle">{subtitle}</span>
         </div>
       </div>

       {isPulse ? (
         <button
           className={`btn h-8 shrink-0 px-3 text-xs ${isOn ? 'bg-status-critical text-white' : 'btn-secondary'}`}
           onClick={() => {
             if (!isOn) {
               onChange(true);
               setTimeout(() => onChange(false), 2000);
             }
           }}
           disabled={isOn}
         >
           {isOn ? t('Đang gửi...') : t('Khởi động lại')}
         </button>
       ) : (
         <button
           type="button"
           role="switch"
           aria-checked={isOn}
           aria-label={title}
           className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${isOn ? 'bg-primary' : 'bg-outline-strong'}`}
           onClick={() => onChange(!isOn)}
         >
           <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${isOn ? 'translate-x-5' : ''}`} />
         </button>
       )}
    </div>
  );
}

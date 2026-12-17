"use client";

import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '@/components/common/Language';
import { useApi, type TelemetryRow } from '@/hooks/useApi';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceArea } from 'recharts';

const RANGES = [
  { id: 'today', label: 'Hôm nay' },
  { id: '24h', label: '24h' },
  { id: '7d', label: '7 ngày' },
  { id: '30d', label: '30 ngày' },
  { id: 'all', label: 'Tất cả' },
] as const;
type RangeId = typeof RANGES[number]['id'];

const HOURS: Record<string, number> = { '24h': 24, '7d': 24 * 7, '30d': 24 * 30 };

export const ch4Of = (row: TelemetryRow): number | null =>
  typeof row.metrics?.ch4_ppm === 'number' ? (row.metrics.ch4_ppm as number) : null;

const rangeStart = (id: RangeId, now: number): number => {
  if (id === 'all') return 0;
  if (id === 'today') {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  return now - HOURS[id] * 3600_000;
};

const fmtDate = (ms: number, withYear = false) =>
  new Date(ms).toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', ...(withYear ? { year: 'numeric' } : {}), hour: '2-digit', minute: '2-digit',
  });

interface Props {
  deviceId: string;
  /** Reports the newest reading so the cards above the chart can show it. */
  onLatest?: (row: TelemetryRow | null) => void;
}

export default function TelemetryChart({ deviceId, onLatest }: Props) {
  const { t } = useLanguage();
  const { getDeviceTelemetry } = useApi();
  const [rows, setRows] = useState<TelemetryRow[] | null>(null);
  const [picked, setPicked] = useState<RangeId | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      const data = await getDeviceTelemetry(deviceId);
      if (!active) return;
      setRows(data);
      onLatest?.(data[0] ?? null);
      timer = setTimeout(load, 10000);
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [deviceId, getDeviceTelemetry, onLatest]);

  const points = useMemo(() => (rows ?? [])
    .filter(r => r.timestamp)
    .map(r => ({ ts: new Date(r.timestamp as string).getTime(), ch4: ch4Of(r), weight: r.weight,
      fan: typeof r.metrics?.relay_1 === 'boolean' ? (r.metrics.relay_1 as boolean) : null }))
    .sort((a, b) => a.ts - b.ts), [rows]);

  // Mặc định "Hôm nay"; nếu hôm nay chưa có số đo (dữ liệu cũ) thì hiện toàn bộ.
  const hasToday = points.some(p => p.ts >= rangeStart('today', Date.now()));
  const range: RangeId = picked ?? (hasToday ? 'today' : 'all');

  const visible = useMemo(() => {
    const from = rangeStart(range, Date.now());
    return points.filter(p => p.ts >= from);
  }, [points, range]);

  // Khoảng thời gian quạt chạy (từ trạng thái relay ghi kèm số đo), tô nền trên biểu đồ.
  const fanSpans = useMemo(() => {
    const spans: { from: number; to: number }[] = [];
    let start: number | null = null;
    for (const p of visible) {
      if (p.fan === true && start === null) start = p.ts;
      if (p.fan === false && start !== null) { spans.push({ from: start, to: p.ts }); start = null; }
    }
    if (start !== null && visible.length) spans.push({ from: start, to: visible[visible.length - 1].ts });
    return spans;
  }, [visible]);

  const has = (key: 'ch4' | 'weight') => visible.some(p => p[key] !== null && p[key] !== undefined);
  const showCh4 = has('ch4');
  const showWeight = has('weight');
  const wide = range === '30d' || range === 'all' || range === '7d';

  return (
    <div className="card flex flex-col gap-4">
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <h2 className="text-base font-semibold text-on-surface">{t("Biến Động Môi Trường")}</h2>
        <select
          value={range}
          onChange={e => setPicked(e.target.value as RangeId)}
          className="input h-9 w-auto pr-8 text-[13px]"
        >
          {RANGES.map(r => <option key={r.id} value={r.id}>{t(r.label)}</option>)}
        </select>
      </div>

      {rows === null ? (
        <div className="py-16 text-center text-sm text-subtle">{t("Đang tải dữ liệu...")}</div>
      ) : visible.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted flex flex-col items-center gap-3">
          <span>{t("Chưa có số đo trong khoảng thời gian này.")}</span>
          {points.length > 0 && (
            <button className="btn btn-secondary h-8 px-3 text-xs" onClick={() => setPicked('all')}>
              {t("Xem toàn bộ")} ({points.length})
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="text-xs text-subtle">
            {visible.length} {t("số đo")} · {fmtDate(visible[0].ts, true)} → {fmtDate(visible[visible.length - 1].ts, true)}
          </div>
          <div className="w-full">
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={visible}>
                <CartesianGrid vertical={false} stroke="var(--color-outline)" />
                <XAxis
                  dataKey="ts" type="number" scale="time" domain={['dataMin', 'dataMax']}
                  tickCount={wide ? 7 : 6} minTickGap={40}
                  tickFormatter={(v: number) => new Date(v).toLocaleString('vi-VN', wide
                    ? { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit' })}
                  stroke="var(--color-outline-strong)" tick={{ fill: 'var(--color-subtle)' }} tickLine={false} fontSize={12}
                />
                <YAxis yAxisId="left" stroke="var(--color-outline-strong)" tick={{ fill: 'var(--color-subtle)' }} tickLine={false} axisLine={false} fontSize={12} width={48} />
                {showCh4 && showWeight && (
                  <YAxis yAxisId="right" orientation="right" stroke="var(--color-outline-strong)" tick={{ fill: 'var(--color-subtle)' }} tickLine={false} axisLine={false} fontSize={12} width={48} />
                )}
                <Tooltip
                  labelFormatter={(v) => fmtDate(Number(v), true)}
                  contentStyle={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-outline)', borderRadius: 10, boxShadow: '0 12px 32px rgba(16,24,20,0.12)', fontSize: 12 }}
                />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                {fanSpans.map(s => (
                  <ReferenceArea key={s.from} yAxisId="left" x1={s.from} x2={s.to} fill="var(--color-primary)" fillOpacity={0.08}
                    label={{ value: t('Quạt chạy'), position: 'insideTopLeft', fontSize: 11, fill: 'var(--color-primary)' }} />
                ))}
                {showCh4 && (
                  <Line yAxisId={showWeight ? 'right' : 'left'} type="monotone" dataKey="ch4" name="CH₄ (ppm)" stroke="var(--color-chart-ch4)"
                    strokeWidth={2} dot={visible.length < 60} connectNulls isAnimationActive={false} />
                )}
                {showWeight && (
                  <Line yAxisId="left" type="monotone" dataKey="weight" name={t("Khối lượng") + " (kg)"} stroke="var(--color-chart-weight)"
                    strokeWidth={2} dot={visible.length < 60} connectNulls isAnimationActive={false} />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <ReadingsTable points={visible} />
        </>
      )}
    </div>
  );
}

const TABLE_PAGE = 12;
const cell = (v: number | null | undefined, digits: number) => (v === null || v === undefined ? '—' : v.toFixed(digits));

/** Bảng số đo chi tiết (mới nhất trước) của khoảng thời gian đang chọn. */
function ReadingsTable({ points }: { points: { ts: number; ch4: number | null; weight: number | null }[] }) {
  const { t } = useLanguage();
  const [shown, setShown] = useState(TABLE_PAGE);
  const rows = useMemo(() => [...points].reverse(), [points]);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-on-surface">{t("Số đo chi tiết")}</h3>
      <div className="overflow-x-auto">
        <table className="num w-full text-[13px] text-on-surface">
          <thead>
            <tr className="table-head text-left">
              <th className="px-3 py-2 font-semibold">{t("Thời điểm")}</th>
              <th className="px-3 py-2 font-semibold">CH₄ (ppm)</th>
              <th className="px-3 py-2 font-semibold">{t("Khối lượng")} (kg)</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map(p => (
              <tr key={p.ts} className="border-t border-outline">
                <td className="px-3 py-2 whitespace-nowrap text-muted">{fmtDate(p.ts, true)}</td>
                <td className="px-3 py-2">{cell(p.ch4, 2)}</td>
                <td className="px-3 py-2">{cell(p.weight, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown < rows.length && (
        <button type="button" className="btn btn-secondary self-center"
          onClick={() => setShown(n => n + TABLE_PAGE)}>
          {t("Xem thêm")} ({rows.length - shown})
        </button>
      )}
    </div>
  );
}

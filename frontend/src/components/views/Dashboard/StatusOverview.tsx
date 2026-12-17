"use client";

import { useLanguage } from '@/components/common/Language';
import { BellRing, ChevronRight, Gauge } from 'lucide-react';
import { BinData } from '@/data/mockData';
import { toneClass, toneOf, type Tone } from '@/lib/status';

interface DashboardProps {
  bins: BinData[];
  onNavigateToControl?: (id: string) => void;
}

export default function Dashboard({ bins, onNavigateToControl }: DashboardProps) {
  const { t } = useLanguage();
  const normalCount = bins.filter(b => b.status === 'normal').length;
  const nearFullCount = bins.filter(b => b.status === 'warning' || b.status === 'near_full').length;
  const fullCount = bins.filter(b => b.status === 'critical' || b.status === 'full').length;
  const overloadCount = bins.filter(b => b.status === 'overload').length;

  const stats: { label: string; value: number; subtext: string; tone: Tone }[] = [
    { label: 'BÌNH THƯỜNG', value: normalCount, subtext: 'Hoạt động tốt', tone: 'normal' },
    { label: 'GẦN ĐẦY', value: nearFullCount, subtext: 'Cần chú ý', tone: 'warning' },
    { label: 'ĐÃ ĐẦY', value: fullCount, subtext: 'Cần thu gom', tone: 'critical' },
    { label: 'QUÁ TẢI', value: overloadCount, subtext: 'Xử lý ngay lập tức', tone: 'overload' },
  ];

  const recentAlerts = bins.filter(b => b.status === 'warning' || b.status === 'critical' || b.status === 'near_full' || b.status === 'full');

  const scheduleBins = [...bins].sort((a, b) => b.fill - a.fill).slice(0, 3);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="page-title">{t("Tổng Quan Hệ Thống")}</h1>
        <p className="page-subtitle">{t("Trạng thái hoạt động và cảnh báo mới nhất")}</p>
      </div>

      {/* Status counts: one strip, one cell per status */}
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-outline bg-surface lg:grid-cols-4">
        {stats.map((stat, i) => (
          <div
            key={stat.label}
            className={`flex flex-col gap-1 p-5 ${i % 2 === 1 ? 'border-l border-outline' : ''} ${i >= 2 ? 'border-t border-outline lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}
          >
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${toneClass[stat.tone].dot}`} />
              <span className="eyebrow">{t(stat.label)}</span>
            </div>
            <span className="num mt-1 text-[28px] font-semibold leading-none tracking-tight text-on-surface">{stat.value}</span>
            <span className="truncate text-xs text-muted">{t(stat.subtext)}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Bins that need attention */}
        <section className="overflow-hidden rounded-xl border border-outline bg-surface lg:col-span-3">
          <header className="flex items-center justify-between gap-3 border-b border-outline px-5 py-4">
            <div className="flex items-center gap-2">
              <BellRing size={17} className="text-status-warning" />
              <h2 className="text-sm font-semibold text-on-surface">{t("Thùng Cần Chú Ý")}</h2>
            </div>
            <span className={`badge num ${toneClass.warning.badge}`}>
              {t('{count} thùng', { count: recentAlerts.length })}
            </span>
          </header>

          {recentAlerts.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-subtle">{t("Không có thùng cảnh báo")}</p>
          ) : (
            <ul className="divide-y divide-outline">
              {recentAlerts.map(bin => {
                const tone = toneOf(bin.status);
                const statusLabel = tone === 'critical' ? t('Đã đầy rác') : t('Gần đầy');
                return (
                  <li key={bin.id}>
                    <button
                      className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-surface-highest/70"
                      onClick={() => onNavigateToControl?.(bin.id)}
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-on-surface">{bin.name}</span>
                          <span className={`badge ${toneClass[tone].badge}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${toneClass[tone].dot}`} />
                            {statusLabel}
                          </span>
                        </div>
                        <span className="truncate text-[13px] text-muted">{bin.location || '—'}</span>
                      </div>
                      <dl className="num hidden shrink-0 grid-cols-3 gap-5 text-right sm:grid">
                        <div>
                          <dt className="text-[11px] text-subtle">{t("Mức đầy")}</dt>
                          <dd className="text-[13px] font-medium text-on-surface">{bin.hasWeight === false ? '—' : `${bin.fill}%`}</dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-subtle">{t("Khối lượng")}</dt>
                          <dd className="text-[13px] font-medium text-on-surface">{bin.hasWeight === false ? '—' : `${bin.weight?.toFixed(1) || 0} kg`}</dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-subtle">{t("Amonia")}</dt>
                          <dd className="text-[13px] font-medium text-on-surface">{bin.gasText ?? `${bin.ammonia} ppm`}</dd>
                        </div>
                      </dl>
                      <ChevronRight size={16} className="shrink-0 text-subtle" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Bins ranked by fill level */}
        <section className="overflow-hidden rounded-xl border border-outline bg-surface lg:col-span-2">
          <header className="flex items-center gap-2 border-b border-outline px-5 py-4">
            <Gauge size={17} className="text-primary" />
            <h2 className="text-sm font-semibold text-on-surface">{t("Thùng Theo Mức Đầy")}</h2>
          </header>

          {scheduleBins.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-subtle">{t("Chưa có dữ liệu lịch thu gom")}</p>
          ) : (
            <ul className="divide-y divide-outline">
              {scheduleBins.map(bin => {
                const tone = toneOf(bin.status);
                return (
                  <li key={bin.id}>
                    <button
                      className="flex w-full flex-col gap-2 px-5 py-3.5 text-left transition-colors hover:bg-surface-highest/70"
                      onClick={() => onNavigateToControl?.(bin.id)}
                    >
                      <div className="flex w-full items-center justify-between gap-3">
                        <span className="truncate text-[13px] font-medium text-on-surface">
                          {bin.name}{bin.location ? ` — ${bin.location}` : ''}
                        </span>
                        <span className="num shrink-0 text-[13px] font-semibold text-on-surface">{bin.hasWeight === false ? '—' : `${bin.fill}%`}</span>
                      </div>
                      {bin.hasWeight !== false && (
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-highest">
                          <div className={`h-full rounded-full ${toneClass[tone].bar}`} style={{ width: `${Math.min(100, Math.max(0, bin.fill))}%` }} />
                        </div>
                      )}
                      <span className="truncate text-xs text-subtle">
                        {[
                          bin.gasText && bin.gasText !== '—' ? bin.gasText : null,
                          `${t("Cập nhật")} ${t(bin.lastUpdate)}`,
                        ].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

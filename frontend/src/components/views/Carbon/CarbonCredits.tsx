"use client";

import { useLanguage } from '@/components/common/Language';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BadgeCheck, Coins, FileDown, Leaf, Recycle, Table2, type LucideIcon } from 'lucide-react';
import { BinData } from '@/data/mockData';
import { Product } from '@/data/cooperative';
import MockBadge from '@/components/common/MockBadge';

interface CarbonCreditsProps {
  bins: BinData[];
}

// Simulation assumptions — shown on the page so the figures are never mistaken for audited data
const EMISSION_FACTOR = 0.5; // kg CO2e avoided per kg organic waste kept out of landfill
const CREDIT_PRICE_VND = 200000; // per credit (1 credit = 1 t CO2e)
const SERIES_COLOR = '#2a78d6'; // categorical slot 1, validated against the light surface

const seed = (s: string) => Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export default function CarbonCredits({ bins }: CarbonCreditsProps) {
  const { t, locale, language } = useLanguage();
  const fmt = (n: number, digits = 0) => n.toLocaleString(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
  const vnd = (value: number) => value.toLocaleString(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
  const [showTable, setShowTable] = useState(false);

  const { months, devices, totals } = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 12 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 11 + i, 1));

    const devices = bins.map((bin) => {
      const h = seed(bin.id);
      // daily throughput inside the catalog's 4 – 5.5 kg/day range
      const dailyKg = Product.dailyKgMin + ((h % 16) / 15) * (Product.dailyKgMax - Product.dailyKgMin);
      const startIndex = h % 5; // months before this device went live
      const perMonth = months.map((m, i) => {
        if (i < startIndex) return 0;
        const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
        const utilisation = 0.82 + (((h >> (i % 8)) % 15) / 100);
        return days * dailyKg * utilisation;
      });
      const wasteKg = perMonth.reduce((a, b) => a + b, 0);
      const co2eKg = wasteKg * EMISSION_FACTOR;
      return { bin, dailyKg, perMonth, wasteKg, co2eKg, verified: h % 3 !== 0 };
    });

    const totalsByMonth = months.map((m, i) => ({
      label: `${String(m.getMonth() + 1).padStart(2, '0')}/${String(m.getFullYear()).slice(2)}`,
      co2eKg: Math.round(devices.reduce((s, d) => s + d.perMonth[i] * EMISSION_FACTOR, 0)),
    }));
    const wasteKg = devices.reduce((s, d) => s + d.wasteKg, 0);
    const co2eT = devices.reduce((s, d) => s + d.co2eKg, 0) / 1000;
    const verifiedT = devices.filter((d) => d.verified).reduce((s, d) => s + d.co2eKg, 0) / 1000;
    return { months: totalsByMonth, devices, totals: { wasteKg, co2eT, verifiedT } };
  }, [bins]);

  const ledger = useMemo(() => {
    const issued = Math.floor(totals.verifiedT * 100) / 100;
    return [
      { batch: 'Đợt 1 · Q1/2026', amount: +(issued * 0.35).toFixed(2), status: 'Đã cấp', buyer: 'Đã chuyển nhượng cho đối tác ESG' },
      { batch: 'Đợt 2 · Q2/2026', amount: +(issued * 0.4).toFixed(2), status: 'Đã cấp', buyer: 'Lưu ký trong ví HTX' },
      { batch: 'Đợt 3 · Q3/2026', amount: +(issued * 0.25).toFixed(2), status: 'Đang thẩm định', buyer: '—' },
      { batch: 'Đợt 4 · Q4/2026', amount: +Math.max(0, totals.co2eT - issued).toFixed(2), status: 'Đang tích lũy', buyer: '—' },
    ];
  }, [totals]);

  const exportCsv = () => {
    const rows = [
      ['Thiết bị', 'Công suất TB (kg/ngày)', 'Rác đã xử lý (kg)', 'Giảm phát thải (kg CO2e)', 'Tín chỉ ước tính (tCO2e)', 'Trạng thái'].map(label => t(label)),
      ...devices.map((d) => [d.bin.name, d.dailyKg.toFixed(2), d.wasteKg.toFixed(1), d.co2eKg.toFixed(1), (d.co2eKg / 1000).toFixed(3), t(d.verified ? 'Đã thẩm định' : 'Chờ thẩm định')]),
      [],
      [t('Giả định dùng cho dữ liệu mô phỏng. {factor} kg CO2e/kg rác hữu cơ, 1 tín chỉ = 1 tCO2e.', { factor: fmt(EMISSION_FACTOR, 1) })],
    ];
    const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const filename = language === 'vi' ? 'bao-cao-esg-carbon' : 'carbon-esg-report';
    const a = Object.assign(document.createElement('a'), { href: url, download: `${filename}-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-on-surface mb-1">{t("Tín Chỉ Carbon")}</h2>
          <p className="text-sm text-on-surface opacity-50">{t("Quy đổi lượng rác hữu cơ đã xử lý thành giảm phát thải CO₂e và tín chỉ carbon")}</p>
        </div>
        <div className="flex items-center gap-2">
          <MockBadge />
          <button onClick={exportCsv} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90">
            <FileDown size={14} /> {t("Xuất báo cáo ESG (CSV)")}</button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat icon={Recycle} label={t("Rác hữu cơ đã xử lý (12 tháng)")} value={`${fmt(totals.wasteKg)} kg`} />
        <Stat icon={Leaf} label={t("Giảm phát thải tương đương")} value={`${fmt(totals.co2eT, 2)} tCO₂e`} />
        <Stat icon={BadgeCheck} label={t("Tín chỉ đã thẩm định")} value={t('{count} tín chỉ', { count: fmt(totals.verifiedT, 2) })} />
        <Stat icon={Coins} label={t("Giá trị ước tính")} value={vnd(totals.verifiedT * CREDIT_PRICE_VND)} />
      </div>

      <div className="card flex flex-col gap-3">
        <div className="flex justify-between items-center gap-2">
          <h3 className="text-base font-semibold text-on-surface">{t("Giảm phát thải theo tháng (kg CO₂e)")}</h3>
          <button onClick={() => setShowTable((v) => !v)} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-outline text-xs text-on-surface hover:bg-black/5">
            <Table2 size={13} /> {showTable ? t('Xem biểu đồ') : t('Xem bảng')}
          </button>
        </div>
        {showTable ? (
          <table className="w-full text-sm">
            <tbody>
              {months.map((m) => (
                <tr key={m.label} className="border-t border-outline first:border-t-0">
                  <td className="py-1.5 text-on-surface opacity-70">{t("Tháng")} {m.label}</td>
                  <td className="py-1.5 text-right font-medium text-on-surface">{fmt(m.co2eKg)} kg CO₂e</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={months} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-outline)" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--color-outline)' }} tick={{ fill: 'var(--color-on-surface)', fontSize: 12, opacity: 0.6 }} />
              <YAxis tickLine={false} axisLine={false} width={44} tick={{ fill: 'var(--color-on-surface)', fontSize: 12, opacity: 0.6 }} tickFormatter={(v) => (v >= 1000 ? `${fmt(v / 1000, 1)}K` : String(v))} />
              <Tooltip
                cursor={{ fill: 'rgba(0,0,0,0.04)' }}
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <div className="bg-surface border border-outline rounded-lg shadow-md px-3 py-2 text-xs">
                      <div className="text-on-surface opacity-60 mb-0.5">{t("Tháng")} {label}</div>
                      <div className="flex items-center gap-1.5 font-semibold text-on-surface">
                        <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: SERIES_COLOR }} />
                        {fmt(Number(payload[0].value))} kg CO₂e
                      </div>
                    </div>
                  ) : null
                }
              />
              <Bar dataKey="co2eKg" fill={SERIES_COLOR} radius={[4, 4, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        )}
        <p className="text-[11px] text-on-surface opacity-50">
          {t('Giả định mô phỏng: công suất {min}–{max} kg/ngày/thiết bị (theo catalog), hệ số {factor} kg CO₂e tránh phát thải cho mỗi kg rác hữu cơ không chôn lấp, 1 tín chỉ = 1 tCO₂e, giá {price}/tín chỉ.', {
            min: fmt(Product.dailyKgMin), max: fmt(Product.dailyKgMax, 1), factor: fmt(EMISSION_FACTOR, 1), price: vnd(CREDIT_PRICE_VND),
          })}
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="card !p-0 overflow-x-auto">
          <div className="px-5 py-3 border-b border-outline text-sm font-semibold text-on-surface">{t("Theo thiết bị")}</div>
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold tracking-wide text-on-surface opacity-50 uppercase">
                <th className="px-5 py-2.5">{t("Thiết bị")}</th><th className="px-5 py-2.5 text-right">{t("Rác (kg)")}</th>
                <th className="px-5 py-2.5 text-right">CO₂e (kg)</th><th className="px-5 py-2.5">{t("Trạng thái")}</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.bin.id} className="border-t border-outline">
                  <td className="px-5 py-3 font-medium text-on-surface">{d.bin.name}</td>
                  <td className="px-5 py-3 text-right text-on-surface">{fmt(d.wasteKg)}</td>
                  <td className="px-5 py-3 text-right text-on-surface">{fmt(d.co2eKg)}</td>
                  <td className="px-5 py-3">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${d.verified ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}>
                      {d.verified ? t('Đã thẩm định') : t('Chờ thẩm định')}
                    </span>
                  </td>
                </tr>
              ))}
              {devices.length === 0 && <tr><td colSpan={4} className="px-5 py-8 text-center text-on-surface opacity-50">{t("Chưa có thiết bị nào.")}</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="card !p-0 overflow-x-auto">
          <div className="px-5 py-3 border-b border-outline text-sm font-semibold text-on-surface">{t("Sổ tín chỉ carbon")}</div>
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold tracking-wide text-on-surface opacity-50 uppercase">
                <th className="px-5 py-2.5">{t("Đợt")}</th><th className="px-5 py-2.5 text-right">{t("Tín chỉ")}</th>
                <th className="px-5 py-2.5">{t("Trạng thái")}</th><th className="px-5 py-2.5">{t("Ghi chú")}</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((l) => (
                <tr key={l.batch} className="border-t border-outline">
                  <td className="px-5 py-3 font-medium text-on-surface">{t(l.batch)}</td>
                  <td className="px-5 py-3 text-right text-on-surface">{fmt(l.amount, 2)}</td>
                  <td className="px-5 py-3">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${l.status === 'Đã cấp' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}>{t(l.status)}</span>
                  </td>
                  <td className="px-5 py-3 text-on-surface opacity-70">{t(l.buyer)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="card !p-4 flex items-center gap-3">
      <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-surface-highest text-on-surface flex-shrink-0">
        <Icon size={22} />
      </div>
      <div className="flex flex-col min-w-0">
        <span className="text-xs text-on-surface opacity-60">{label}</span>
        <span className="text-xl font-semibold text-on-surface truncate">{value}</span>
      </div>
    </div>
  );
}

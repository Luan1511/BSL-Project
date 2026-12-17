"use client";

import { useLanguage } from '@/components/common/Language';
import { BinData } from '@/data/mockData';
import { ChevronRight, Download } from 'lucide-react';
import { statusLabel, toneClass, toneOf } from '@/lib/status';

interface FleetListProps {
  bins: BinData[];
  isAdmin: boolean;
  onNavigateToControl?: (id: string) => void;
}

const ammoniaClass = (ammonia: number) => {
  if (ammonia >= 50) return 'text-status-critical';
  if (ammonia >= 20) return 'text-status-warning';
  return 'text-on-surface';
};

function StatusBadge({ status }: { status: string }) {
  const { t } = useLanguage();
  const tone = toneClass[toneOf(status)];
  return (
    <span className={`badge ${tone.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {t(statusLabel(status))}
    </span>
  );
}

function FillBar({ bin }: { bin: BinData }) {
  if (bin.hasWeight === false) return <span className="text-[13px] text-subtle">—</span>;
  const tone = toneClass[toneOf(bin.status)];
  return (
    <div className="flex items-center gap-3">
      <div className="h-1.5 w-full max-w-[140px] overflow-hidden rounded-full bg-surface-highest">
        <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${Math.min(100, Math.max(0, bin.fill))}%` }} />
      </div>
      <span className="num w-10 shrink-0 text-right text-[13px] font-medium text-on-surface">{bin.fill}%</span>
    </div>
  );
}

export default function FleetList({ bins, isAdmin, onNavigateToControl }: FleetListProps) {
  const { t } = useLanguage();
  const emptyMessage = isAdmin
    ? t("Hệ thống chưa có thùng nào.")
    : t("Tài khoản này chưa được cấp quyền xem thùng. Hãy đăng nhập bằng tài khoản admin hoặc yêu cầu admin cấp quyền.");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="page-title">{t("Danh Sách Thùng")}</h1>
          <p className="page-subtitle">{t("Giám sát thực tế tất cả các thùng")}</p>
        </div>
        <button className="btn btn-secondary w-full md:w-auto">
          <Download size={16} />
          {t("Xuất Báo Cáo")}
        </button>
      </div>

      {/* Phone: one card per bin */}
      <div className="flex flex-col gap-3 md:hidden">
        {bins.length === 0 ? (
          <div className="card text-center text-sm text-muted" role="status">{emptyMessage}</div>
        ) : bins.map(bin => (
          <button key={bin.id} className="card flex flex-col gap-3 !p-4 text-left transition-colors hover:border-outline-strong" onClick={() => onNavigateToControl?.(bin.id)}>
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-sm font-semibold text-on-surface">{bin.name}</span>
              <StatusBadge status={bin.status} />
            </div>
            <span className="text-[13px] text-muted">{bin.location || '—'}</span>
            <div className="flex w-full flex-col gap-1.5">
              <span className="text-xs text-subtle">{t("Mức đầy")}</span>
              <FillBar bin={bin} />
            </div>
            <div className="flex w-full items-center justify-between text-xs">
              <span className={`font-medium ${ammoniaClass(bin.ammonia)}`}>{bin.gasText ?? `${bin.ammonia} ppm`}</span>
              <span className="text-subtle">{t(bin.lastUpdate)}</span>
            </div>
          </button>
        ))}
      </div>

      {/* Desktop: table */}
      <div className="hidden overflow-hidden rounded-xl border border-outline bg-surface md:block">
        <table className="w-full border-collapse text-left">
          <thead className="table-head">
            <tr>
              <th scope="col" className="px-5 py-3 font-semibold">{t("TÊN THÙNG")}</th>
              <th scope="col" className="px-5 py-3 font-semibold">{t("ĐỊA ĐIỂM")}</th>
              <th scope="col" className="px-5 py-3 font-semibold">{t("TRẠNG THÁI")}</th>
              <th scope="col" className="px-5 py-3 font-semibold">{t("MỨC ĐẦY")}</th>
              <th scope="col" className="px-5 py-3 font-semibold">{t("CHỈ SỐ KHÍ")}</th>
              <th scope="col" className="px-5 py-3 font-semibold">{t("CẬP NHẬT")}</th>
              <th scope="col" className="w-10 px-3 py-3"><span className="sr-only">{t("Mở")}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline border-t border-outline">
            {bins.length === 0 ? (
              <tr><td colSpan={7} className="px-5 py-10 text-center text-sm text-muted" role="status">{emptyMessage}</td></tr>
            ) : bins.map(bin => (
              <tr
                key={bin.id}
                className="cursor-pointer transition-colors hover:bg-surface-highest/60"
                onClick={() => onNavigateToControl?.(bin.id)}
              >
                <td className="px-5 py-3.5 font-semibold whitespace-nowrap text-on-surface">{bin.name}</td>
                <td className="max-w-[260px] truncate px-5 py-3.5 text-[13px] text-muted">{bin.location || '—'}</td>
                <td className="px-5 py-3.5"><StatusBadge status={bin.status} /></td>
                <td className="px-5 py-3.5"><FillBar bin={bin} /></td>
                <td className={`num px-5 py-3.5 text-[13px] font-medium ${ammoniaClass(bin.ammonia)}`}>{bin.gasText ?? `${bin.ammonia} ppm`}</td>
                <td className="px-5 py-3.5 text-[13px] text-subtle">{t(bin.lastUpdate)}</td>
                <td className="px-3 py-3.5 text-subtle"><ChevronRight size={16} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

"use client";

import { useLanguage } from '@/components/common/Language';
import { useEffect, useState } from 'react';
import { BinData } from '@/data/mockData';
import { WifiOff, AlertTriangle, AlertCircle, AlertOctagon, CheckCircle } from 'lucide-react';

interface FleetListProps {
  bins: BinData[];
  onNavigateToControl?: (id: string) => void;
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'warning':
    case 'near_full': return 'var(--color-status-warning)';
    case 'critical':
    case 'full': return 'var(--color-status-critical)';
    case 'overload': return 'purple';
    case 'inactive': return 'var(--color-status-inactive)';
    default: return 'var(--color-status-normal)';
  }
};

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'inactive': return WifiOff;
    case 'warning':
    case 'near_full': return AlertTriangle;
    case 'critical':
    case 'full': return AlertCircle;
    case 'overload': return AlertOctagon;
    default: return CheckCircle;
  }
};

const getStatusLabel = (status: string) => {
  switch (status) {
    case 'normal': return 'Bình thường';
    case 'near_full': return 'Gần đầy rác';
    case 'full': return 'Đã đầy rác';
    case 'overload': return 'Quá tải';
    case 'inactive': return 'Ngừng hoạt động';
    default: return status;
  }
};

const getAmmoniaColor = (ammonia: number) => {
  if (ammonia >= 50) return 'var(--color-status-critical)';
  if (ammonia >= 20) return 'var(--color-status-warning)';
  return 'var(--color-on-surface)';
};

export default function FleetList({ bins, onNavigateToControl }: FleetListProps) {
  const { t } = useLanguage();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  return (
    <div className="flex flex-col">
      <div className="flex flex-col md:flex-row justify-between md:items-start gap-3 mb-4">
        <div className="flex flex-col">
          <h2 className="text-lg font-semibold text-on-surface mb-1">{t("Danh Sách Thùng")}</h2>
          <p className="text-[13px] md:text-sm text-on-surface opacity-50">{t("Giám sát thực tế tất cả các thùng")}</p>
        </div>
        <button className="w-full md:w-auto bg-primary text-on-primary px-5 py-3 rounded-[10px] font-medium text-sm">{t("Xuất Báo Cáo")}</button>
      </div>

      {isMobile ? (
        <div className="flex flex-col gap-3">
          {bins.map(bin => {
            const Icon = getStatusIcon(bin.status);
            const color = getStatusColor(bin.status);
            return (
              <div key={bin.id} className="card p-3.5 cursor-pointer" onClick={() => onNavigateToControl?.(bin.id)}>
                <div className="flex justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Icon size={16} color={color} />
                    <span className="text-sm font-semibold font-mono text-on-surface">{bin.name}</span>
                  </div>
                  <div className="px-2 py-[3px] rounded font-semibold text-[11px]" style={{ color, backgroundColor: `${color}1A` }}>
                    {t(getStatusLabel(bin.status))}
                  </div>
                </div>

                <div className="text-[13px] font-medium text-on-surface mb-2.5">{bin.location || '—'}</div>

                <div className="flex justify-between mb-1.5">
                  <span className="text-xs text-on-surface opacity-50">{t("Mức đầy")}</span>
                  <span className="text-xs font-semibold text-on-surface">{bin.fill}%</span>
                </div>
                
                <div className="h-1.5 bg-outline rounded overflow-hidden mb-2.5">
                  <div className="h-full rounded" style={{ width: `${bin.fill}%`, backgroundColor: color }} />
                </div>

                <div className="flex justify-between items-center">
                  <div className="flex items-center text-xs font-medium">
                    <span style={{ color: getAmmoniaColor(bin.ammonia) }}>{bin.ammonia} ppm</span>
                  </div>
                  <span className="text-[11px] text-on-surface opacity-50">{t(bin.lastUpdate)}</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-surface rounded-[10px] border border-outline overflow-hidden">
          <div className="flex p-[12px_20px] bg-surface-highest text-[11px] font-semibold text-on-surface tracking-wide opacity-50">
            <div className="flex-[2]">{t("TÊN THÙNG")}</div>
            <div className="flex-[4]">{t("ĐỊA ĐIỂM")}</div>
            <div className="flex-[3]">{t("MỨC ĐẦY")}</div>
            <div className="flex-[2]">{t("KHÍ AMONIA")}</div>
            <div className="flex-[2]">{t("CẬP NHẬT")}</div>
          </div>
          
          <div className="flex flex-col">
            {bins.map(bin => {
              const Icon = getStatusIcon(bin.status);
              const color = getStatusColor(bin.status);
              return (
                <div 
                  key={bin.id} 
                  className="flex p-[14px_20px] border-b border-outline cursor-pointer transition-colors duration-200 hover:bg-black/5 last:border-b-0"
                  onClick={() => onNavigateToControl?.(bin.id)}
                >
                  <div className="flex-[2] flex items-center">
                    <div className="flex items-center gap-2">
                      <Icon size={16} color={color} />
                      <span className="text-[13px] font-semibold font-mono text-on-surface">{bin.name}</span>
                    </div>
                  </div>
                  <div className="flex-[4] flex items-center">
                    <span className="text-[13px] font-medium text-on-surface">{bin.location || '—'}</span>
                  </div>
                  <div className="flex-[3] flex items-center">
                    <div className="w-full flex flex-col pr-5">
                      <span className="text-xs text-on-surface opacity-50 mb-1">{bin.fill}%</span>
                      <div className="h-1.5 bg-outline rounded overflow-hidden">
                        <div className="h-full rounded" style={{ width: `${bin.fill}%`, backgroundColor: color }} />
                      </div>
                    </div>
                  </div>
                  <div className="flex-[2] flex items-center">
                    <span className="text-[13px] font-medium" style={{ color: getAmmoniaColor(bin.ammonia) }}>
                      {bin.ammonia} ppm
                    </span>
                  </div>
                  <div className="flex-[2] flex items-center">
                    <span className="text-xs text-on-surface opacity-50">{t(bin.lastUpdate)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

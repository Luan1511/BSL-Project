"use client";

import { useLanguage } from '@/components/common/Language';
import { AlertTriangle, CheckCircle, AlertCircle, AlertOctagon, Calendar, BellRing, ChevronRight } from 'lucide-react';
import { BinData } from '@/data/mockData';

interface DashboardProps {
  bins: BinData[];
  onNavigateToControl?: (id: string) => void;
}

const getStatusColorClass = (status: string, opacity: boolean = false) => {
  switch (status) {
    case 'warning':
    case 'near_full': return opacity ? 'bg-amber-500/10 text-amber-500' : 'text-amber-500 bg-amber-500';
    case 'critical':
    case 'full': return opacity ? 'bg-red-500/10 text-red-500' : 'text-red-500 bg-red-500';
    case 'overload': return opacity ? 'bg-purple-500/10 text-purple-500' : 'text-purple-500 bg-purple-500';
    default: return opacity ? 'bg-emerald-500/10 text-emerald-500' : 'text-emerald-500 bg-emerald-500';
  }
};

const getStatusIconColor = (status: string) => {
  switch (status) {
    case 'warning':
    case 'near_full': return 'var(--color-status-warning)';
    case 'critical':
    case 'full': return 'var(--color-status-critical)';
    case 'overload': return 'purple';
    default: return 'var(--color-status-normal)';
  }
};

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'warning':
    case 'near_full': return AlertTriangle;
    case 'critical':
    case 'full': return AlertCircle;
    case 'overload': return AlertOctagon;
    default: return CheckCircle;
  }
};

export default function Dashboard({ bins, onNavigateToControl }: DashboardProps) {
  const { t } = useLanguage();
  const normalCount = bins.filter(b => b.status === 'normal').length;
  const nearFullCount = bins.filter(b => b.status === 'warning' || b.status === 'near_full').length;
  const fullCount = bins.filter(b => b.status === 'critical' || b.status === 'full').length;
  const overloadCount = bins.filter(b => b.status === 'overload').length;

  const stats = [
    { label: 'BÌNH THƯỜNG', value: normalCount, subtext: 'Hoạt động tốt', color: 'normal' },
    { label: 'GẦN ĐẦY', value: nearFullCount, subtext: 'Cần chú ý', color: 'warning' },
    { label: 'ĐÃ ĐẦY', value: fullCount, subtext: 'Cần thu gom', color: 'critical' },
    { label: 'QUÁ TẢI', value: overloadCount, subtext: 'Xử lý ngay lập tức', color: 'overload' },
  ];

  const recentAlerts = bins.filter(b => b.status === 'warning' || b.status === 'critical' || b.status === 'near_full' || b.status === 'full');
  
  const scheduleBins = [...bins].sort((a, b) => b.fill - a.fill).slice(0, 3);

  return (
    <div className="flex flex-col">
      {/* Status Overview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => {
          const Icon = getStatusIcon(stat.color);
          const iconColor = getStatusIconColor(stat.color);
          return (
            <div key={i} className="card">
              <div className="flex justify-between items-start mb-1.5">
                <div className="flex flex-col">
                  <span className="text-[11px] font-semibold text-on-surface opacity-50 tracking-wide mb-1.5">
                    {t(stat.label)}
                  </span>
                  <span className="text-[26px] font-semibold text-on-surface">
                    {stat.value}
                  </span>
                </div>
                <Icon size={24} color={iconColor} />
              </div>
              <span className="text-xs text-on-surface opacity-50 block whitespace-nowrap overflow-hidden text-ellipsis">
                {t(stat.subtext)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="h-6" />

      <h2 className="text-lg font-semibold text-on-surface mb-1">{t("Tổng Quan Hệ Thống")}</h2>
      <p className="text-sm text-on-surface opacity-50">{t("Trạng thái hoạt động và cảnh báo mới nhất")}</p>
      
      <div className="h-4" />

      {/* Alerts Summary */}
      <div className="card !p-0 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-outline">
          <div className="flex items-center gap-2">
            <BellRing size={18} className="text-amber-500" />
            <h3 className="text-sm font-semibold text-on-surface">{t("Thùng Cần Chú Ý")}</h3>
          </div>
          <div className="px-2 py-0.5 rounded text-[11px] font-semibold text-amber-500 bg-amber-500/15">
            {t('{count} thùng', { count: recentAlerts.length })}
          </div>
        </div>

        <div className="flex flex-col p-2 gap-1.5">
          {recentAlerts.length === 0 ? (
            <p className="text-xs text-on-surface opacity-50 p-2">{t("Không có thùng cảnh báo")}</p>
          ) : (
            recentAlerts.map(bin => {
              const statusLabel = bin.status === 'critical' ? t('Đã đầy rác') : (bin.status === 'warning' ? t('Gần đầy') : t('Bình thường'));
              const bgClass = bin.status === 'critical' ? 'bg-red-500' : 'bg-amber-500';
              const textClass = bin.status === 'critical' ? 'text-red-500 bg-red-500/10' : 'text-amber-500 bg-amber-500/10';
              
              return (
                <div 
                  key={bin.id} 
                  className="flex items-start p-2 rounded-lg cursor-pointer transition-colors duration-200 hover:bg-black/5"
                  onClick={() => onNavigateToControl?.(bin.id)}
                >
                  <div className={`w-2 h-2 rounded-full mt-1.5 mr-2.5 ${bgClass}`} />
                  <div className="flex-1 flex flex-col">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[13px] font-semibold font-mono text-on-surface">{bin.name}</span>
                      <span className={`px-1.5 py-[1px] rounded text-[10px] font-semibold ${textClass}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <span className="text-[13px] font-medium text-on-surface mb-1">{bin.location || '—'}</span>
                    <div className="flex flex-wrap gap-2 text-[11px] text-on-surface opacity-60">
                      <span>{t("Mức đầy")} {bin.fill}%</span>
                      <span className="opacity-60">·</span>
                      <span>{t("Khối lượng")} {bin.weight?.toFixed(1) || 0}kg</span>
                      <span className="opacity-60">·</span>
                      <span>{t("Amonia")} {bin.ammonia} ppm</span>
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-on-surface opacity-30 ml-2 mt-2" />
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="h-4" />

      {/* Schedule */}
      <div className="card !p-0 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-outline">
          <div className="flex items-center gap-2">
            <Calendar size={18} className="text-primary" />
            <h3 className="text-sm font-semibold text-on-surface">{t("Lịch Thu Gom Sắp Tới")}</h3>
          </div>
        </div>
        
        <div className="flex flex-col p-2">
          {scheduleBins.length === 0 ? (
            <p className="text-xs text-on-surface opacity-50 p-2">{t("Chưa có dữ liệu lịch thu gom")}</p>
          ) : (
            scheduleBins.map((bin, index) => {
              const iconColor = getStatusIconColor(bin.status);
              const badgeClass = getStatusColorClass(bin.status, true);

              return (
                <div key={bin.id}>
                  {index > 0 && <div className="h-px bg-outline opacity-30 my-2" />}
                  <div 
                    className="flex items-center p-2 rounded-lg cursor-pointer transition-colors duration-200 hover:bg-black/5"
                    onClick={() => onNavigateToControl?.(bin.id)}
                  >
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center mr-3 ${badgeClass}`}>
                      <AlertCircle size={18} />
                    </div>
                    <div className="flex-1 flex flex-col">
                      <span className="text-[13px] font-medium text-on-surface mb-0.5">{bin.name} — {bin.location || '—'}</span>
                      <span className="text-xs text-on-surface opacity-50">
                        {index === 0 ? t('Ưu tiên 1 - Hôm nay') : index === 1 ? t('Ưu tiên 2 - Hôm nay') : t('Ưu tiên tiếp theo')}
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-on-surface opacity-30 ml-2" />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

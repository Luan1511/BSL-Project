"use client";

import { useLanguage } from '@/components/common/Language';
import RearingPanel from './RearingPanel';
import type { ImageRecord } from '@/lib/rearing';
import { useState, useEffect } from 'react';
import { BinData } from '@/data/mockData';
import { useApi } from '@/hooks/useApi';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Layers, History, Camera, Droplet, Wind, Zap, RefreshCw } from 'lucide-react';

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

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-on-surface mb-1">{t("Trạm Điều Khiển")}</h2>
      <p className="text-sm text-on-surface opacity-50 mb-4">{t("Giám sát và quản lý hoạt động thùng")}</p>

      {/* Select Bin */}
      <div className="card p-[12px_16px] flex flex-col gap-2">
        <label className="text-[11px] font-semibold text-on-surface opacity-50 tracking-wide">{t("CHỌN THÙNG")}</label>
        <select 
          value={selectedBin} 
          onChange={(e) => {
            setSelectedBin(e.target.value);
            onSelectBin?.(e.target.value);
          }}
          className="p-2.5 bg-surface-highest border border-outline rounded-lg text-on-surface text-sm outline-none"
        >
          {bins.map(b => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
      </div>

      <RearingPanel key={currentBin.id} deviceId={currentBin.id} onHistory={batchId => onOpenHistory(currentBin.id, batchId)}
        onJournal={() => onOpenJournal(currentBin.id)} />

      {/* Status Row */}
      <div className="flex mb-5">
        <div className="card flex-1 grid grid-cols-2 gap-4 py-6 shadow-md border border-outline">
          <div className="flex flex-col items-center justify-center text-center border-r border-outline">
            <span className="text-sm font-semibold text-on-surface opacity-60 tracking-wider mb-2 uppercase">{t("Trạng Thái")}</span>
            <span className="text-2xl font-bold tracking-tight uppercase" style={{color: currentBin.status === 'critical' ? 'var(--color-status-critical)' : 'var(--color-status-normal)'}}>
              {currentBin.status === 'normal' ? t('Bình thường') : currentBin.status === 'critical' ? t('ĐÃ ĐẦY') : t('BÌNH THƯỜNG')}
            </span>
          </div>
          <div className="flex flex-col items-center justify-center text-center">
            <span className="text-sm font-semibold text-on-surface opacity-60 tracking-wider mb-2 uppercase">{t("Cập nhật lần cuối")}</span>
            <span className="text-2xl font-bold text-on-surface tracking-tight">{t(currentBin.lastUpdate)}</span>
          </div>
        </div>
      </div>

      {/* Camera Feed */}
      <div className="flex justify-center">
        <div className="card w-full max-w-[800px] !p-0 overflow-hidden">
          <div className="aspect-[4/3] bg-black relative w-full overflow-hidden">
             {latestImageUrl ? (
               <img src={latestImageUrl} alt={t('Ảnh camera mới nhất')} className="absolute inset-0 w-full h-full object-cover" />
             ) : (
               <div className="absolute inset-0 flex items-center justify-center opacity-20 text-white">
                 {isLoadingHistory ? <RefreshCw className="animate-spin" size={32} /> : <Camera size={32} />}
               </div>
             )}
             
             {/* Action Buttons */}
             <div className="absolute inset-0 flex flex-col justify-end p-3 pointer-events-none">
                <div className="flex justify-end gap-2 pointer-events-auto">
                   <button 
                     className="glass flex items-center gap-2 px-4 py-2.5 rounded-[10px] text-white text-[13px] font-medium border-none cursor-pointer hover:opacity-90"
                     onClick={() => onOpenJournal(currentBin.id)}
                   >
                    <History size={16} />
                    <span>{t("Ảnh lứa đang nuôi")}</span>
                   </button>
                </div>
             </div>
          </div>
        </div>
      </div>

      {/* Environmental Data */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center text-amber-500 bg-amber-500/10">
            <Wind size={24} />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-medium text-on-surface">{t("Khí Amonia")}</span>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-semibold text-on-surface">{currentBin.ammonia.toFixed(4)}</span>
              <span className="text-xs text-on-surface opacity-50">PPM</span>
            </div>
          </div>
        </div>

        <div className="card flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center text-emerald-500 bg-emerald-500/10">
             <Droplet size={24} />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-medium text-on-surface">{t("Khối lượng")}</span>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-semibold text-on-surface">{(currentBin.weight || 0).toFixed(2)}</span>
              <span className="text-xs text-on-surface opacity-50">kg</span>
            </div>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="card flex flex-col gap-4">
         <div className="flex justify-between items-center">
           <h3 className="text-base font-semibold text-on-surface">{t("Biến Động Môi Trường")}</h3>
           <select className="px-3 py-1.5 bg-surface-highest border border-outline rounded-md text-on-surface text-xs outline-none">
             <option>{t('Hôm nay')}</option>
             <option>24h</option>
           </select>
         </div>
         <div className="w-full">
           <ResponsiveContainer width="100%" height={300}>
             <LineChart data={[]}>
               <CartesianGrid strokeDasharray="3 3" stroke="var(--color-outline)" />
               <XAxis dataKey="time" stroke="var(--color-on-surface)" opacity={0.5} fontSize={12} />
               <YAxis stroke="var(--color-on-surface)" opacity={0.5} fontSize={12} />
               <Tooltip contentStyle={{backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-outline)'}} />
               <Line type="monotone" dataKey="ammonia" stroke="#F59E0B" strokeWidth={3} dot={{r: 4}} />
             </LineChart>
           </ResponsiveContainer>
         </div>
      </div>

      {/* Relay Controls */}
      {isAdmin && (
        <div className="mt-2">
          <h3 className="text-[11px] font-semibold text-on-surface opacity-50 tracking-wide mb-2.5">{t("ĐIỀU KHIỂN RELAY")}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <RelayControl 
              icon={Layers} iconColor="#8B5CF6"
              title={t("Quạt thông gió")} subtitle={t("Relay CH1 — Bật/tắt quạt")}
              isOn={ch1} onChange={(val: boolean) => handleCommand(val ? 'fan_on' : 'fan_off', val, setCh1)}
            />
            <RelayControl 
              icon={Droplet} iconColor="#3B82F6"
              title={t("Phun vi sinh")} subtitle={t("Relay CH3 — Bật/tắt bơm phun")}
              isOn={ch3} onChange={(val: boolean) => handleCommand(val ? 'pump_on' : 'pump_off', val, setCh3)}
            />
            <RelayControl 
              icon={Zap} iconColor="#EF4444"
              title={t("Reset Hệ Thống")} subtitle={t('Khởi động lại ESP32')}
              isOn={resetEsp} onChange={(val: boolean) => handleCommand('reset', val, setResetEsp)}
              isPulse
            />
          </div>
        </div>
      )}

    </div>
  );
}

function RelayControl({ icon: Icon, iconColor, title, subtitle, isOn, onChange, isPulse }: any) {
  const { t } = useLanguage();
  return (
    <div className="card flex justify-between items-center p-4">
       <div className="flex items-center gap-3">
         <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{backgroundColor: `${iconColor}1A`}}>
           <Icon size={24} color={iconColor} />
         </div>
         <div className="flex flex-col">
           <span className="text-[15px] font-semibold text-on-surface">{title}</span>
           <span className="text-xs text-on-surface opacity-50">{subtitle}</span>
         </div>
       </div>

       {isPulse ? (
         <button 
           className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-sm ${isOn ? 'bg-red-500 text-white cursor-not-allowed' : 'bg-surface-highest text-on-surface border border-outline hover:bg-black/5 active:scale-95'}`}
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
         <div 
           className={`w-[50px] h-[28px] rounded-full relative cursor-pointer transition-colors duration-300 ${isOn ? 'bg-emerald-500' : 'bg-outline'}`}
           onClick={() => onChange(!isOn)}
         >
           <div 
             className={`w-6 h-6 bg-white rounded-full absolute top-[2px] left-[2px] transition-transform duration-300 shadow-sm ${isOn ? 'translate-x-[22px]' : ''}`} 
           />
         </div>
       )}
    </div>
  );
}

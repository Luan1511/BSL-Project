"use client";

import { useState, useEffect } from 'react';
import { BinData, MockData } from '@/data/mockData';
import { useApi } from '@/hooks/useApi';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Layers, History, Camera, Droplet, Wind, Zap, RefreshCw, X, Image as ImageIcon } from 'lucide-react';

interface ControlStationProps {
  initialBinId: string | null;
  bins: BinData[];
  isAdmin: boolean;
  onSelectBin?: (id: string) => void;
}

export default function ControlStation({ initialBinId, bins, isAdmin, onSelectBin }: ControlStationProps) {
  const [selectedBin, setSelectedBin] = useState(initialBinId || bins[0].id);
  const [ch1, setCh1] = useState(false);
  const [ch2, setCh2] = useState(false);
  const [ch3, setCh3] = useState(false);
  const [resetEsp, setResetEsp] = useState(false);
  const [captureReq, setCaptureReq] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyImages, setHistoryImages] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  const currentBin = bins.find(b => b.id === selectedBin) || bins[0];
  const { sendCommand, getDeviceImages, getDeviceImageUrl } = useApi();

  useEffect(() => {
    let active = true;
    setIsLoadingHistory(true);
    getDeviceImages(currentBin.id).then((imgs: any[]) => {
      if (!active) return;
      const sorted = (imgs || []).sort((a: any, b: any) => new Date(b.created_at || b.timestamp).getTime() - new Date(a.created_at || a.timestamp).getTime());
      setHistoryImages(sorted);
      setIsLoadingHistory(false);
    });
    return () => { active = false; };
  }, [currentBin.id, getDeviceImages]);

  const [latestImageUrl, setLatestImageUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const latestImage = historyImages[0];
    if (latestImage) {
      if (latestImage.object_key) {
        setLatestImageUrl(`/api/image?key=${encodeURIComponent(latestImage.object_key)}`);
      } else {
        getDeviceImageUrl(currentBin.id, latestImage.id).then((u: string) => {
          if (!active) return;
          if (u) {
            try {
              const urlObj = new URL(u);
              let path = urlObj.pathname;
              if (path.startsWith('/bsl-images/')) {
                const key = path.substring('/bsl-images/'.length);
                setLatestImageUrl(`/api/image?key=${encodeURIComponent(key)}`);
                return;
              }
            } catch (e) {}
            setLatestImageUrl(u);
          }
        });
      }
    } else {
      setLatestImageUrl(null);
    }
    return () => { active = false; };
  }, [historyImages, currentBin.id, getDeviceImageUrl]);

  const handleCapture = () => {
    setCaptureReq(true);
    // TODO: Call API to capture image if supported
    setTimeout(() => setCaptureReq(false), 2000);
  };

  const handleCommand = async (command: string, state: boolean, setter: any) => {
    setter(state);
    await sendCommand(currentBin.id, command, state ? {} : {});
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-on-surface mb-1">Trạm Điều Khiển</h2>
      <p className="text-sm text-on-surface opacity-50 mb-4">Giám sát và quản lý hoạt động thùng</p>

      {/* Select Bin */}
      <div className="card p-[12px_16px] flex flex-col gap-2">
        <label className="text-[11px] font-semibold text-on-surface opacity-50 tracking-wide">CHỌN THÙNG</label>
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

      {/* Status Row */}
      <div className="flex mb-5">
        <div className="card flex-1 grid grid-cols-2 gap-4 py-6 shadow-md border border-outline">
          <div className="flex flex-col items-center justify-center text-center border-r border-outline">
            <span className="text-sm font-semibold text-on-surface opacity-60 tracking-wider mb-2 uppercase">Trạng Thái</span>
            <span className="text-2xl font-bold tracking-tight uppercase" style={{color: currentBin.status === 'critical' ? 'var(--color-status-critical)' : 'var(--color-status-normal)'}}>
              {currentBin.status === 'normal' ? 'Bình thường' : currentBin.status === 'critical' ? 'ĐÃ ĐẦY' : 'BÌNH THƯỜNG'}
            </span>
          </div>
          <div className="flex flex-col items-center justify-center text-center">
            <span className="text-sm font-semibold text-on-surface opacity-60 tracking-wider mb-2 uppercase">Cập nhật lần cuối</span>
            <span className="text-2xl font-bold text-on-surface tracking-tight">{currentBin.lastUpdate}</span>
          </div>
        </div>
      </div>

      {/* Camera Feed */}
      <div className="flex justify-center">
        <div className="card w-full max-w-[800px] !p-0 overflow-hidden">
          <div className="aspect-[4/3] bg-black relative w-full overflow-hidden">
             {latestImageUrl ? (
               <img src={latestImageUrl} alt="Latest camera feed" className="absolute inset-0 w-full h-full object-cover" />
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
                     onClick={() => setIsHistoryOpen(true)}
                   >
                     <History size={16} />
                     <span>Lịch sử</span>
                   </button>
                   {isAdmin && (
                     <button className="glass flex items-center gap-2 px-4 py-2.5 rounded-[10px] text-white text-[13px] font-medium border-none cursor-pointer hover:opacity-90 disabled:opacity-50" onClick={handleCapture} disabled={captureReq}>
                       {captureReq ? <RefreshCw size={16} className="animate-spin" /> : <Camera size={16} />}
                       <span>{captureReq ? 'Đang Chụp...' : 'Chụp Hình'}</span>
                     </button>
                   )}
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
            <span className="text-sm font-medium text-on-surface">Khí Amonia</span>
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
            <span className="text-sm font-medium text-on-surface">Khối lượng</span>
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
           <h3 className="text-base font-semibold text-on-surface">Biến Động Môi Trường</h3>
           <select className="px-3 py-1.5 bg-surface-highest border border-outline rounded-md text-on-surface text-xs outline-none">
             <option>Today</option>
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
          <h3 className="text-[11px] font-semibold text-on-surface opacity-50 tracking-wide mb-2.5">ĐIỀU KHIỂN RELAY</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <RelayControl 
              icon={Layers} iconColor="#8B5CF6"
              title="Quạt thông gió" subtitle="Relay CH1 — Bật/tắt quạt"
              isOn={ch1} onChange={(val: boolean) => handleCommand(val ? 'fan_on' : 'fan_off', val, setCh1)}
            />
            <RelayControl 
              icon={Droplet} iconColor="#3B82F6"
              title="Phun vi sinh" subtitle="Relay CH3 — Bật/tắt bơm phun"
              isOn={ch3} onChange={(val: boolean) => handleCommand(val ? 'pump_on' : 'pump_off', val, setCh3)}
            />
            <RelayControl 
              icon={Zap} iconColor="#EF4444"
              title="Reset Hệ Thống" subtitle="Reset ESP32"
              isOn={resetEsp} onChange={(val: boolean) => handleCommand('reset', val, setResetEsp)}
              isPulse
            />
          </div>
        </div>
      )}

      {/* History Modal */}
      {isHistoryOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[2000] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-surface w-full max-w-4xl rounded-xl shadow-2xl border border-outline flex flex-col max-h-[85vh] overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-4 md:p-5 border-b border-outline flex justify-between items-center bg-surface-highest">
              <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
                <History size={20} className="text-primary" /> Lịch sử hình ảnh — {currentBin.name}
              </h3>
              <button 
                className="p-2 rounded-lg hover:bg-black/5 transition-colors"
                onClick={() => setIsHistoryOpen(false)}
              >
                <X size={20} className="text-on-surface opacity-70" />
              </button>
            </div>
            
            <div className="p-4 md:p-6 flex-1 overflow-y-auto">
               {isLoadingHistory ? (
                 <div className="flex flex-col items-center justify-center py-10 opacity-50">
                   <RefreshCw size={32} className="animate-spin mb-4" />
                   <span className="text-sm">Đang tải danh sách ảnh...</span>
                 </div>
               ) : historyImages.length === 0 ? (
                 <div className="flex flex-col items-center justify-center py-10 opacity-50">
                   <ImageIcon size={48} className="mb-4 opacity-30" />
                   <span className="text-sm">Chưa có hình ảnh nào được lưu.</span>
                 </div>
               ) : (
                 <div className="grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-6">
                   {historyImages.map(img => (
                     <ImageItem key={img.id} deviceId={currentBin.id} image={img} getDeviceImageUrl={getDeviceImageUrl} />
                   ))}
                 </div>
               )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ImageItem({ deviceId, image, getDeviceImageUrl }: { deviceId: string, image: any, getDeviceImageUrl: any }) {
  const [url, setUrl] = useState<string | null>(null);
  
  useEffect(() => {
    let active = true;
    getDeviceImageUrl(deviceId, image.id).then((u: string) => {
      if (active && u) {
        if (image.object_key) {
          setUrl(`/api/image?key=${encodeURIComponent(image.object_key)}`);
        } else {
          try {
            const urlObj = new URL(u);
            let path = urlObj.pathname;
            if (path.startsWith('/bsl-images/')) {
              const key = path.substring('/bsl-images/'.length);
              setUrl(`/api/image?key=${encodeURIComponent(key)}`);
              return;
            }
          } catch (e) {}
          setUrl(u);
        }
      }
    });
    return () => { active = false; };
  }, [deviceId, image.id, getDeviceImageUrl]);

  const rawTime = image.created_at || image.timestamp;
  let dateStr = 'Thời gian không xác định';
  if (rawTime) {
    const d = new Date(rawTime);
    if (!isNaN(d.getTime())) {
      dateStr = d.toLocaleString('vi-VN', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="aspect-[4/3] bg-surface-highest rounded-lg border border-outline overflow-hidden relative group cursor-pointer">
        {url ? (
          <img src={url} alt={image.filename} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center opacity-20">
             <RefreshCw size={24} className="animate-spin" />
          </div>
        )}
        
        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          <span className="bg-white/20 text-white backdrop-blur-md px-4 py-2 rounded-lg text-sm font-semibold border border-white/10">
            Xem chi tiết
          </span>
        </div>
      </div>
      <span className="text-xs font-semibold text-on-surface opacity-60 text-center">
        {dateStr}
      </span>
    </div>
  );
}

function RelayControl({ icon: Icon, iconColor, title, subtitle, isOn, onChange, isPulse }: any) {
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
           {isOn ? 'Đang gửi...' : 'Khởi động lại'}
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

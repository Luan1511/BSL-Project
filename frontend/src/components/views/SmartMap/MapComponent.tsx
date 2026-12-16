"use client";

import { useLanguage } from '@/components/common/Language';
import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { BinData } from '@/data/mockData';
import { useApi } from '@/hooks/useApi';

interface MapComponentProps {
  bins: BinData[];
  onNavigateToControl?: (id: string) => void;
  initialBinId?: string | null;
  isAdmin?: boolean;
  refreshData?: () => void;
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

const getStatusLabel = (status: string) => {
  switch (status) {
    case 'normal': return 'Bình thường';
    case 'near_full': return 'Gần đầy';
    case 'full': return 'Đã đầy';
    case 'overload': return 'Quá tải';
    case 'inactive': return 'Ngừng HĐ';
    default: return status;
  }
};

// Component to handle auto-centering when initialBinId changes
function MapCenterController({ bins, initialBinId }: { bins: BinData[], initialBinId?: string | null }) {
  const map = useMap();
  useEffect(() => {
    if (initialBinId) {
      const bin = bins.find(b => b.id === initialBinId);
      if (bin && bin.lat !== null && bin.lng !== null) {
        map.setView([bin.lat, bin.lng], 15);
      }
    }
  }, [initialBinId, bins, map]);
  return null;
}

// Component to handle map clicks
function MapEventHandler({ isEditMode, onMapClick }: { isEditMode: boolean, onMapClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      if (isEditMode) {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
}

export default function MapComponent({ bins, onNavigateToControl, initialBinId, isAdmin, refreshData }: MapComponentProps) {
  const { t } = useLanguage();
  const defaultCenter: [number, number] = [16.0544, 108.2022]; // Da Nang
  
  // States for Edit Mode
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedEditBinId, setSelectedEditBinId] = useState<string>('');
  const [tempLat, setTempLat] = useState<number | null>(null);
  const [tempLng, setTempLng] = useState<number | null>(null);
  const { updateDevice, loading: updating } = useApi();

  const createCustomIcon = (bin: BinData, isSelected: boolean) => {
    const color = getStatusColor(bin.status);
    const html = `
      <div class="flex items-center justify-center relative w-full h-full">
        ${bin.status !== 'inactive' ? `<div class="absolute w-full h-full rounded-full border-2 opacity-0 animate-[ripple_2s_infinite_ease-out] z-[1]" style="border-color: ${color}"></div>` : ''}
        <div class="w-6 h-6 bg-white border-2 rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.3)] z-[2]" style="border-color: ${color}"></div>
      </div>
    `;

    return L.divIcon({
      html,
      className: '',
      iconSize: [48, 48],
      iconAnchor: [24, 24],
      popupAnchor: [0, -24],
    });
  };

  const createTempIcon = () => {
    const html = `
      <div class="flex items-center justify-center relative w-full h-full">
        <div class="absolute w-full h-full rounded-full border-2 opacity-50 animate-ping border-blue-500"></div>
        <div class="w-6 h-6 bg-blue-500 border-2 border-white rounded-full shadow-lg z-[2]"></div>
      </div>
    `;

    return L.divIcon({
      html,
      className: '',
      iconSize: [48, 48],
      iconAnchor: [24, 24],
    });
  };

  return (
    <div className="w-full h-full rounded-[10px] border border-outline overflow-hidden relative">
      <MapContainer 
        center={defaultCenter} 
        zoom={12} 
        style={{ width: '100%', height: '100%' }}
        minZoom={10}
        maxZoom={18}
      >
        <MapCenterController bins={bins} initialBinId={initialBinId} />
        <MapEventHandler 
          isEditMode={isEditMode} 
          onMapClick={(lat, lng) => {
            setTempLat(lat);
            setTempLng(lng);
          }} 
        />
        
        <TileLayer
          url="https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
          attribution="&copy; Google Maps"
        />

        {bins.filter(bin => bin.lat !== null && bin.lng !== null).map(bin => (
          <Marker 
            key={bin.id} 
            position={[bin.lat as number, bin.lng as number]}
            icon={createCustomIcon(bin, initialBinId === bin.id)}
          >
            <Popup>
              <div className="flex flex-col gap-2 min-w-[200px]">
                <div className="flex justify-between items-center border-b border-outline pb-2 mb-1">
                  <span className="font-semibold text-sm">{bin.name}</span>
                  <span className="px-1.5 py-[1px] rounded text-[10px] font-semibold" style={{backgroundColor: `${getStatusColor(bin.status)}1A`, color: getStatusColor(bin.status)}}>
                    {t(getStatusLabel(bin.status))}
                  </span>
                </div>
                <span className="text-xs font-medium opacity-80">{bin.location || bin.name}</span>
                <div className="flex justify-between text-xs mt-1">
                  <span>{t("Mức đầy")}</span>
                  <strong>{bin.fill}%</strong>
                </div>
                <div className="h-1 bg-outline rounded-sm mt-1">
                  <div className="h-full rounded-sm" style={{ width: `${bin.fill}%`, backgroundColor: getStatusColor(bin.status) }} />
                </div>
                <button 
                  className="mt-2 bg-primary text-on-primary border-none rounded-md p-2 w-full text-xs font-medium cursor-pointer"
                  onClick={() => onNavigateToControl?.(bin.id)}
                >{t("Xem Chi Tiết")}</button>
              </div>
            </Popup>
          </Marker>
        ))}

        {isEditMode && tempLat !== null && tempLng !== null && (
          <Marker position={[tempLat, tempLng]} icon={createTempIcon()} />
        )}
      </MapContainer>

      {/* Admin Panel Overlay */}
      {isAdmin && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 md:left-14 md:translate-x-0 z-[1000]">
          {!isEditMode ? (
            <button 
              className="flex items-center gap-2 bg-[#1c1c1e] text-white px-5 py-2.5 rounded-full shadow-lg hover:bg-black transition-all active:scale-95"
              onClick={() => {
                setIsEditMode(true);
                if (bins.length > 0 && !selectedEditBinId) {
                  setSelectedEditBinId(bins[0].id);
                  setTempLat(bins[0].lat);
                  setTempLng(bins[0].lng);
                }
              }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19.9 9.5a8 8 0 0 0-15.8 0c0 6 7.9 12.5 7.9 12.5s7.9-6.5 7.9-12.5z"/>
                <circle cx="12" cy="9.5" r="3"/>
                <path d="M18 2v6" />
                <path d="M15 5h6" />
              </svg>
              <span className="font-bold text-[15px] tracking-wide">{t("Thêm Thùng")}</span>
            </button>
          ) : (
            <div className="bg-surface p-4 rounded-xl shadow-xl border border-outline animate-in fade-in zoom-in duration-200">
              <div className="flex items-center justify-between mb-3 gap-4">
                <h3 className="text-sm font-bold m-0 text-on-surface">{t("Quản lý Tọa Độ")}</h3>
                <button 
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-colors"
                  onClick={() => setIsEditMode(false)}
                >{t("Hủy / Đóng")}</button>
              </div>
              
              <div className="flex flex-col gap-3 min-w-[250px]">
                <div>
                  <label className="text-xs font-semibold mb-1 block text-on-surface opacity-80">{t("Chọn thùng rác:")}</label>
                  <select 
                    className="w-full text-sm p-2 border border-outline bg-surface text-on-surface rounded-md focus:outline-none focus:border-primary"
                    value={selectedEditBinId}
                    onChange={(e) => {
                      setSelectedEditBinId(e.target.value);
                      const b = bins.find(bin => bin.id === e.target.value);
                      if (b) {
                        setTempLat(b.lat);
                        setTempLng(b.lng);
                      }
                    }}
                  >
                    <option value="" disabled>{t("-- Chọn thùng rác --")}</option>
                    {bins.map(b => (
                      <option key={b.id} value={b.id}>{b.name} ({b.id.slice(0,8)}...)</option>
                    ))}
                  </select>
                </div>
                <div className="text-[11px] opacity-60 italic text-on-surface mt-1">{t("👉 Click vào bản đồ để thả ghim vị trí mới.")}</div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="text-[10px] font-semibold block text-on-surface opacity-80 mb-1">{t("Vĩ độ (Lat):")}</label>
                    <input 
                      type="number" 
                      className="w-full text-xs p-1.5 border border-outline bg-surface text-on-surface rounded focus:outline-none focus:border-primary"
                      value={tempLat ?? ''} 
                      onChange={(e) => setTempLat(parseFloat(e.target.value))}
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] font-semibold block text-on-surface opacity-80 mb-1">{t("Kinh độ (Lng):")}</label>
                    <input 
                      type="number" 
                      className="w-full text-xs p-1.5 border border-outline bg-surface text-on-surface rounded focus:outline-none focus:border-primary"
                      value={tempLng ?? ''} 
                      onChange={(e) => setTempLng(parseFloat(e.target.value))}
                    />
                  </div>
                </div>
                
                <div className="flex gap-2 mt-2">
                  <button 
                    className="flex-1 bg-emerald-600 text-white text-xs font-semibold py-2 rounded-md disabled:opacity-50 hover:bg-emerald-700 transition-colors"
                    disabled={updating || !selectedEditBinId || tempLat === null || tempLng === null}
                    onClick={async () => {
                      if (selectedEditBinId && tempLat !== null && tempLng !== null) {
                        await updateDevice(selectedEditBinId, { lat: tempLat, long: tempLng });
                        refreshData?.();
                        setIsEditMode(false); // Auto close on save
                      }
                    }}
                  >
                    {updating ? t('Đang lưu...') : t('Lưu Vị Trí')}
                  </button>
                  <button 
                    className="flex-1 bg-red-600/10 text-red-500 border border-red-500/30 text-xs font-semibold py-2 rounded-md disabled:opacity-50 hover:bg-red-500 hover:text-white transition-colors"
                    disabled={updating || !selectedEditBinId}
                    onClick={async () => {
                      if (selectedEditBinId) {
                        await updateDevice(selectedEditBinId, { lat: null, long: null });
                        setTempLat(null);
                        setTempLng(null);
                        refreshData?.();
                        setIsEditMode(false); // Auto close on delete
                      }
                    }}
                  >{t("Xóa Tọa Độ")}</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Legend */}
      <div className="absolute top-3 right-3 bg-surface p-3 rounded-lg border border-outline shadow-md z-[1000]">
        <div className="text-[10px] font-bold text-on-surface opacity-50 tracking-wide mb-2">{t("CHÚ THÍCH")}</div>
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-3 h-3 rounded-full bg-emerald-500"></div>
          <span className="text-[11px] font-medium text-on-surface">{t("Bình thường")}</span>
        </div>
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-3 h-3 rounded-full bg-amber-500"></div>
          <span className="text-[11px] font-medium text-on-surface">{t("Gần đầy rác")}</span>
        </div>
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-3 h-3 rounded-full bg-red-500"></div>
          <span className="text-[11px] font-medium text-on-surface">{t("Đã đầy rác")}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-gray-500"></div>
          <span className="text-[11px] font-medium text-on-surface">{t("Ngừng hoạt động")}</span>
        </div>
      </div>
      
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes ripple {
          0% { transform: scale(1); opacity: 0.8; }
          100% { transform: scale(2); opacity: 0; }
        }
      `}} />
    </div>
  );
}

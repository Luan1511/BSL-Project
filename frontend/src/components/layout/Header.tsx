"use client";

import { LanguageSwitch, useLanguage } from '@/components/common/Language';
import { useState, useEffect, useRef } from 'react';
import { Search, Bell, Settings, Menu, AlertTriangle, AlertCircle } from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import AccountMenu from '@/components/layout/AccountMenu';

interface HeaderProps {
  toggleSidebar: () => void;
  isAdmin: boolean;
  onOpenAccount: () => void;
}

export default function Header({ toggleSidebar, isAdmin, onOpenAccount }: HeaderProps) {
  const { t, locale } = useLanguage();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [isLoadingNotif, setIsLoadingNotif] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const { getAllAlerts } = useApi();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    let active = true;
    if (isNotifOpen) {
      setIsLoadingNotif(true);
      getAllAlerts().then((data) => {
        if (active) {
          const sorted = (data || []).sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          setNotifications(sorted);
          setIsLoadingNotif(false);
        }
      });
    }
    return () => { active = false; };
  }, [isNotifOpen, getAllAlerts]);

  return (
    <div className="p-3 md:p-[12px_20px] bg-surface border-b border-outline flex items-center gap-2 md:gap-4">
      {/* Mobile Menu Button */}
      <button 
        className="md:hidden bg-transparent border-none p-2 rounded-[10px] text-on-surface flex items-center justify-center"
        onClick={toggleSidebar}
        aria-label={t('Mở menu')}
      >
        <Menu size={22} />
      </button>

      {/* Mobile Logo */}
      <div className="md:hidden flex">
         <div className="w-8 h-8 bg-primary rounded-lg" />
      </div>

      {/* Search Bar */}
      <div className="min-w-0 flex-1 max-w-none md:max-w-[360px]">
        <div className="flex items-center bg-surface-highest rounded-[10px] p-[8px_12px] md:p-[10px_16px] gap-2.5">
          <Search size={18} className="text-on-surface opacity-50" />
          <input 
            type="text" 
            placeholder={t("Tìm kiếm thùng, địa điểm...")}
            aria-label={t('Tìm kiếm thùng, địa điểm...')}
            className="w-full min-w-0 flex-1 bg-transparent border-none outline-none text-sm text-on-surface placeholder:text-on-surface placeholder:opacity-50"
          />
        </div>
      </div>

      <div className="hidden flex-1 md:block" />

      <LanguageSwitch />

      {/* Action Buttons */}
      <div className="relative" ref={notifRef}>
        <button 
          className="bg-transparent border-none p-2 rounded-[10px] text-on-surface flex items-center justify-center hover:bg-black/5 transition-colors"
          onClick={() => setIsNotifOpen(!isNotifOpen)}
          aria-label={t('Thông báo')}
        >
          <Bell size={22} />
        </button>

        {isNotifOpen && (
          <div className="absolute right-0 top-full mt-2 w-80 max-h-[400px] bg-surface rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] border border-outline flex flex-col z-[1000] overflow-hidden">
            <div className="p-4 border-b border-outline bg-surface-highest">
              <h3 className="font-semibold text-on-surface">{t("Thông báo hệ thống")}</h3>
            </div>
            <div className="flex-1 overflow-y-auto">
              {isLoadingNotif ? (
                <div className="p-6 text-center text-sm text-on-surface opacity-50">{t("Đang tải...")}</div>
              ) : notifications.length === 0 ? (
                <div className="p-6 text-center text-sm text-on-surface opacity-50">{t("Không có thông báo nào.")}</div>
              ) : (
                <div className="flex flex-col">
                  {notifications.map(notif => (
                    <div key={notif.id} className="p-3 border-b border-outline hover:bg-black/5 cursor-pointer flex gap-3 last:border-b-0">
                      <div className={`mt-0.5 flex-shrink-0 ${notif.severity === 'critical' ? 'text-red-500' : notif.severity === 'warning' ? 'text-amber-500' : 'text-blue-500'}`}>
                        {notif.severity === 'critical' ? <AlertCircle size={18} /> : notif.severity === 'warning' ? <AlertTriangle size={18} /> : <Bell size={18} />}
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[13px] text-on-surface font-medium leading-snug">{
                          notif.device_id && typeof notif.metadata_payload?.is_full === 'boolean'
                            ? notif.metadata_payload.is_full
                              ? t('Cảnh báo: Thùng nuôi {device} đã đạt ngưỡng rác đầy!', { device: notif.device_id })
                              : t('Kiểm tra mức rác {device}: Chưa đầy (Tỉ lệ băng keo: {visibility})', {
                                  device: notif.device_id, visibility: notif.metadata_payload.visibility_percent ?? '—',
                                })
                            : t(notif.message)
                        }</span>
                        <span className="text-[11px] text-on-surface opacity-50">
                          {new Date(notif.created_at).toLocaleString(locale, {
                            day: '2-digit', month: '2-digit', year: 'numeric',
                            hour: '2-digit', minute: '2-digit'
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <button aria-label={t('Cấu Hình')} className="hidden md:flex bg-transparent border-none p-2 rounded-[10px] text-on-surface items-center justify-center hover:bg-black/5 transition-colors">
        <Settings size={22} />
      </button>

      {/* Avatar — account menu (profile, user management, logout) */}
      <AccountMenu isAdmin={isAdmin} onOpenAccount={onOpenAccount} />
    </div>
  );
}

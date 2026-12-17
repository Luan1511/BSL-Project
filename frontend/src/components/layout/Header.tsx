"use client";

import { LanguageSwitch, useLanguage } from '@/components/common/Language';
import { useState, useEffect, useRef } from 'react';
import { Search, Bell, Settings, Menu, AlertTriangle, AlertCircle, Sprout } from 'lucide-react';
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
    <div className="flex h-16 shrink-0 items-center gap-2 border-b border-outline bg-surface px-3 md:gap-3 md:px-6">
      {/* Mobile Menu Button */}
      <button
        className="icon-btn md:hidden"
        onClick={toggleSidebar}
        aria-label={t('Mở menu')}
      >
        <Menu size={20} />
      </button>

      {/* Mobile Logo */}
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary md:hidden">
        <Sprout size={18} strokeWidth={2.2} />
      </div>

      {/* Search Bar */}
      <div className="min-w-0 flex-1 md:max-w-[340px]">
        <label className="flex h-9 items-center gap-2 rounded-lg border border-outline bg-surface-highest/70 px-3 transition-colors focus-within:border-primary focus-within:bg-surface">
          <Search size={16} className="shrink-0 text-subtle" />
          <input
            type="text"
            placeholder={t("Tìm kiếm thùng, địa điểm...")}
            aria-label={t('Tìm kiếm thùng, địa điểm...')}
            className="w-full min-w-0 flex-1 border-none bg-transparent text-sm text-on-surface outline-none placeholder:text-subtle"
          />
        </label>
      </div>

      <div className="hidden flex-1 md:block" />

      <LanguageSwitch />

      {/* Action Buttons */}
      <div className="relative" ref={notifRef}>
        <button
          className={`icon-btn ${isNotifOpen ? 'bg-surface-highest text-on-surface' : ''}`}
          onClick={() => setIsNotifOpen(!isNotifOpen)}
          aria-label={t('Thông báo')}
          aria-expanded={isNotifOpen}
        >
          <Bell size={19} />
        </button>

        {isNotifOpen && (
          <div className="absolute right-0 top-full z-[1000] mt-2 flex max-h-[420px] w-[340px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border border-outline bg-surface shadow-[0_16px_40px_rgba(16,24,20,0.12)]">
            <div className="border-b border-outline px-4 py-3">
              <h3 className="text-sm font-semibold text-on-surface">{t("Thông báo hệ thống")}</h3>
            </div>
            <div className="flex-1 overflow-y-auto">
              {isLoadingNotif ? (
                <div className="p-6 text-center text-sm text-subtle">{t("Đang tải...")}</div>
              ) : notifications.length === 0 ? (
                <div className="p-6 text-center text-sm text-subtle">{t("Không có thông báo nào.")}</div>
              ) : (
                <div className="flex flex-col p-1.5">
                  {notifications.map(notif => (
                    <div key={notif.id} className="flex cursor-pointer gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-surface-highest">
                      <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${notif.severity === 'critical' ? 'bg-status-critical/10 text-status-critical' : notif.severity === 'warning' ? 'bg-status-warning/10 text-status-warning' : 'bg-primary-soft text-primary'}`}>
                        {notif.severity === 'critical' ? <AlertCircle size={15} /> : notif.severity === 'warning' ? <AlertTriangle size={15} /> : <Bell size={15} />}
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[13px] font-medium leading-snug text-on-surface">{
                          notif.device_id && typeof notif.metadata_payload?.is_full === 'boolean'
                            ? notif.metadata_payload.is_full
                              ? t('Cảnh báo: Thùng nuôi {device} đã đạt ngưỡng rác đầy!', { device: notif.device_id })
                              : t('Kiểm tra mức rác {device}: Chưa đầy (Tỉ lệ băng keo: {visibility})', {
                                  device: notif.device_id, visibility: notif.metadata_payload.visibility_percent ?? '—',
                                })
                            : t(notif.message)
                        }</span>
                        <span className="num text-[11px] text-subtle">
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
      <button aria-label={t('Cấu Hình')} className="icon-btn hidden md:inline-flex">
        <Settings size={19} />
      </button>

      {/* Avatar — account menu (profile, user management, logout) */}
      <AccountMenu isAdmin={isAdmin} onOpenAccount={onOpenAccount} />
    </div>
  );
}

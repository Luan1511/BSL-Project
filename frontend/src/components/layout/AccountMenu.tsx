"use client";

import { useLanguage } from '@/components/common/Language';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Info, LogOut, UserCog, Users } from 'lucide-react';
import { useApi, UserAccount } from '@/hooks/useApi';
import { logout } from '@/lib/auth';

interface AccountMenuProps {
  isAdmin: boolean;
  onOpenAccount: () => void;
}

// Name initials ("Nguyễn Văn An" → "NA"); without a name, only the email's local part ("admin@…" → "A")
const initialsOf = (me: UserAccount | null) => {
  const source = me?.full_name?.trim() || me?.email?.split('@')[0] || '';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
};

export default function AccountMenu({ isAdmin, onOpenAccount }: AccountMenuProps) {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [me, setMe] = useState<UserAccount | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const { getMe } = useApi();

  useEffect(() => {
    let active = true;
    getMe().then((user) => active && setMe(user)).catch(() => {});
    return () => { active = false; };
  }, [getMe]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const openAccount = () => {
    setIsOpen(false);
    onOpenAccount();
  };

  const initials = initialsOf(me);

  return (
    <div className="relative flex-shrink-0" ref={ref}>
      <button
        aria-label={t("Tài khoản")}
        title={me?.email ?? t('Tài khoản')}
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className={`flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-[13px] font-semibold text-primary transition-shadow ${isOpen ? 'ring-2 ring-primary/30' : 'hover:ring-2 hover:ring-primary/20'}`}
      >
        {initials}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full z-[1000] mt-2 w-72 overflow-hidden rounded-xl border border-outline bg-surface shadow-[0_16px_40px_rgba(16,24,20,0.12)]">
          <div className="flex items-center gap-3 border-b border-outline p-4">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
              {initials}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold text-on-surface truncate">{me?.full_name || me?.email || t('Tài khoản')}</span>
              {me?.full_name && <span className="text-xs text-muted truncate">{me.email}</span>}
              <span className={`mt-1 w-fit rounded-full px-2 py-0.5 text-[10px] font-semibold ${isAdmin ? 'bg-primary-soft text-primary' : 'bg-surface-highest text-muted'}`}>
                {isAdmin ? t('Quản trị viên') : t('Người dùng')}
              </span>
            </div>
          </div>

          <div className="p-1.5 flex flex-col">
            <MenuItem icon={UserCog} label={t("Tài khoản của tôi")} hint={t("Thông tin, đổi mật khẩu")} onClick={openAccount} />
            {isAdmin && <MenuItem icon={Users} label={t("Quản lý người dùng")} hint={t("Thêm, phân quyền, khóa tài khoản")} onClick={openAccount} />}
            <Link href="/about" className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface-highest text-left">
              <Info size={18} className="text-muted" />
              <span className="text-sm text-on-surface">{t("Giới thiệu HTX")}</span>
            </Link>
          </div>

          <div className="p-1.5 border-t border-outline">
            <button onClick={logout} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-status-critical/10 text-left">
              <LogOut size={18} className="text-status-critical" />
              <span className="text-sm font-medium text-status-critical">{t("Đăng xuất")}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon: Icon, label, hint, onClick }: { icon: typeof UserCog; label: string; hint: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface-highest text-left">
      <Icon size={18} className="text-muted flex-shrink-0" />
      <span className="flex flex-col">
        <span className="text-sm text-on-surface">{label}</span>
        <span className="text-[11px] text-subtle">{hint}</span>
      </span>
    </button>
  );
}

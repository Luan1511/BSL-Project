"use client";

import { useLanguage } from '@/components/common/Language';
import Link from 'next/link';
import { LayoutDashboard, Map as MapIcon, List, SlidersHorizontal, Settings, ShieldAlert, Eye, ShieldCheck, Leaf, Info, LogOut, History, Sprout, type LucideIcon } from 'lucide-react';
import { logout } from '@/lib/auth';

interface SidebarProps {
  activeView: number;
  setActiveView: (index: number) => void;
  isAdmin: boolean;
}

// view = index in VIEW_SLUGS (app/page.tsx)
const menuGroups: { label: string; items: { icon: LucideIcon; label: string; view: number }[] }[] = [
  {
    label: 'Giám sát',
    items: [
      { icon: LayoutDashboard, label: 'Tổng Quan', view: 0 },
      { icon: MapIcon, label: 'Bản Đồ Thông Minh', view: 1 },
      { icon: List, label: 'Danh Sách Thùng', view: 2 },
      { icon: SlidersHorizontal, label: 'Trạm Điều Khiển', view: 3 },
      { icon: History, label: 'Lịch sử nuôi', view: 7 },
    ],
  },
  {
    label: 'Vận hành',
    items: [
      { icon: ShieldCheck, label: 'Bảo Hành & Vật Tư', view: 4 },
      { icon: Leaf, label: 'Tín Chỉ Carbon', view: 5 },
    ],
  },
];

const itemClass = 'flex h-9 w-full items-center gap-3 rounded-lg px-3 text-left text-[13.5px] font-medium transition-colors';

export default function Sidebar({ activeView, setActiveView, isAdmin }: SidebarProps) {
  const { t } = useLanguage();
  return (
    <div className="flex h-full w-[248px] flex-col border-r border-outline bg-surface">
      {/* Brand */}
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-outline px-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary">
          <Sprout size={20} strokeWidth={2.2} />
        </div>
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-sm font-semibold text-on-surface">Smart BSFL</span>
          <span className="truncate text-xs text-muted">{t("Thành Phố Đà Nẵng")}</span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4" aria-label={t('Điều hướng')}>
        {menuGroups.map(group => (
          <div key={group.label} className="flex flex-col gap-0.5">
            <span className="eyebrow mb-1 px-3">{t(group.label)}</span>
            {group.items.map(item => {
              const Icon = item.icon;
              const isActive = activeView === item.view;
              return (
                <button
                  key={item.view}
                  onClick={() => setActiveView(item.view)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`${itemClass} ${isActive ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-surface-highest hover:text-on-surface'}`}
                >
                  <Icon size={18} strokeWidth={isActive ? 2.2 : 1.9} className="shrink-0" />
                  <span className="truncate">{t(item.label)}</span>
                </button>
              );
            })}
          </div>
        ))}

        <div className="flex flex-col gap-0.5">
          <span className="eyebrow mb-1 px-3">{t('Hợp tác xã')}</span>
          <Link href="/about" className={`${itemClass} text-muted hover:bg-surface-highest hover:text-on-surface`}>
            <Info size={18} strokeWidth={1.9} className="shrink-0" />
            <span className="truncate">{t("Giới Thiệu HTX")}</span>
          </Link>
        </div>
      </nav>

      {/* Role + settings + sign out */}
      <div className="flex flex-col gap-0.5 border-t border-outline p-3">
        <div className={`mb-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${isAdmin ? 'bg-primary-soft text-primary' : 'bg-surface-highest text-muted'}`}>
          {isAdmin ? <ShieldAlert size={15} /> : <Eye size={15} />}
          <span>{isAdmin ? t('Quản Trị Viên') : t('Người dùng')}</span>
        </div>
        <button className={`${itemClass} text-muted hover:bg-surface-highest hover:text-on-surface`}>
          <Settings size={18} strokeWidth={1.9} className="shrink-0" />
          <span>{t("Cấu Hình")}</span>
        </button>
        <button onClick={logout} className={`${itemClass} text-status-critical hover:bg-status-critical/10`}>
          <LogOut size={18} strokeWidth={1.9} className="shrink-0" />
          <span>{t("Đăng Xuất")}</span>
        </button>
      </div>
    </div>
  );
}

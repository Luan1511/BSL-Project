"use client";

import { LayoutDashboard, Map as MapIcon, List, SlidersHorizontal, Settings, ShieldAlert, Eye } from 'lucide-react';

interface SidebarProps {
  activeView: number;
  setActiveView: (index: number) => void;
  isAdmin: boolean;
}

const menuItems = [
  { icon: LayoutDashboard, label: 'Tổng Quan' },
  { icon: MapIcon, label: 'Bản Đồ Thông Minh' },
  { icon: List, label: 'Danh Sách Thùng' },
  { icon: SlidersHorizontal, label: 'Trạm Điều Khiển' },
];

export default function Sidebar({ activeView, setActiveView, isAdmin }: SidebarProps) {
  return (
    <div className="w-[260px] h-full bg-surface border-r border-outline flex flex-col">
      {/* Logo */}
      <div className="p-5 border-b border-outline flex items-center gap-3">
        <div className="w-9 h-9 bg-primary rounded-[10px] flex items-center justify-center">
           <div className="w-6 h-6 bg-white rounded flex-shrink-0" />
        </div>
        <div className="flex flex-col">
          <span className="font-semibold text-sm text-on-surface">Smart BSFL</span>
          <span className="text-xs text-on-surface opacity-50">Thành Phố Đà Nẵng</span>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex-1 p-5 py-5 px-3 flex flex-col gap-1 overflow-y-auto">
        {menuItems.map((item, index) => {
          const Icon = item.icon;
          const isActive = activeView === index;
          return (
            <button
              key={index}
              onClick={() => setActiveView(index)}
              className={`flex items-center gap-3 p-3 px-4 rounded-[10px] w-full text-left transition-all duration-200 
                ${isActive ? 'bg-surface-highest' : 'hover:bg-black/5 bg-transparent'}`}
            >
              <Icon size={20} className={isActive ? 'text-primary opacity-100' : 'text-on-surface opacity-70'} />
              <span className={`text-sm font-medium ${isActive ? 'text-on-surface opacity-100' : 'text-on-surface opacity-70'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Mode badge */}
      <div className="px-3 mb-2">
        <div 
          className={`flex w-full items-center gap-2 p-2 px-3 rounded-lg border transition-colors duration-200 ${isAdmin ? 'bg-black/10 border-black/30 text-primary' : 'bg-gray-500/10 border-gray-500/30 text-on-surface opacity-60'}`}
        >
          {isAdmin ? <ShieldAlert size={16} /> : <Eye size={16} />}
          <div className="flex flex-col text-left">
            <span className="text-xs font-semibold">{isAdmin ? 'Quản Trị Viên' : 'Người dùng'}</span>
          </div>
        </div>
      </div>

      {/* Settings */}
      <div className="p-3 border-t border-outline">
        <button className="flex items-center gap-3 p-3 px-4 bg-transparent hover:bg-black/5 rounded-[10px] w-full text-left transition-all duration-200">
          <Settings size={20} className="text-on-surface opacity-70" />
          <span className="text-sm font-medium text-on-surface opacity-70">Cấu Hình</span>
        </button>
      </div>
    </div>
  );
}

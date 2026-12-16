"use client";

import dynamic from 'next/dynamic';
import { BinData } from '@/data/mockData';
import { useLanguage } from '@/components/common/Language';

function MapLoading() {
  const { t } = useLanguage();
  return <div className="flex h-full w-full items-center justify-center bg-surface">
    <span role="status">{t('Đang tải bản đồ…')}</span>
  </div>;
}

// Dynamically import the map component with SSR disabled
const MapComponent = dynamic(() => import('./MapComponent'), {
  ssr: false,
  loading: MapLoading,
});

interface SmartMapProps {
  bins: BinData[];
  onNavigateToControl?: (id: string) => void;
  initialBinId?: string | null;
  isAdmin?: boolean;
  refreshData?: () => void;
}

export default function SmartMap(props: SmartMapProps) {
  return <MapComponent {...props} />;
}

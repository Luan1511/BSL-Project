"use client";

import dynamic from 'next/dynamic';
import { BinData } from '@/data/mockData';

// Dynamically import the map component with SSR disabled
const MapComponent = dynamic(() => import('./MapComponent'), {
  ssr: false,
  loading: () => (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--surface)' }}>
      <span>Loading map...</span>
    </div>
  )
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

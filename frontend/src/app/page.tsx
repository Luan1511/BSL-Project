"use client";

import { useState, useEffect } from 'react';
import Sidebar from '@/components/layout/Sidebar';
import Header from '@/components/layout/Header';
import StatusOverview from '@/components/views/Dashboard/StatusOverview';
import SmartMap from '@/components/views/SmartMap/SmartMap';
import FleetList from '@/components/views/FleetList/FleetList';
import ControlStation from '@/components/views/ControlStation/ControlStation';
import { useApi } from '@/hooks/useApi';
import { BinData } from '@/data/mockData';

export default function Home() {
  const [activeView, setActiveView] = useState(0);
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [controlBinId, setControlBinId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [bins, setBins] = useState<BinData[]>([]);
  const { getDevices, loading } = useApi();
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    // Check Auth
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('access_token');
      if (!token) {
        window.location.href = '/login';
        return;
      }
      setIsAuthenticated(true);
    }

    // Check if the URL has #admin
    if (typeof window !== 'undefined') {
      setIsAdmin(window.location.hash === '#admin');
      
      const handleHashChange = () => {
        setIsAdmin(window.location.hash === '#admin');
      };
      
      window.addEventListener('hashchange', handleHashChange);
      return () => window.removeEventListener('hashchange', handleHashChange);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      refreshData();
    }
  }, [isAuthenticated, getDevices]);

  const refreshData = () => {
    getDevices().then((data) => setBins(data));
  };

  const toggleSidebar = () => setSidebarOpen(!isSidebarOpen);

  if (!isAuthenticated) {
    return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">Đang tải...</div>;
  }

  const renderContent = () => {
    switch (activeView) {
      case 0:
        return (
          <div className="p-4 md:p-6 w-full max-w-[1200px] mx-auto">
            <StatusOverview bins={bins} onNavigateToControl={(id) => {
              setControlBinId(id);
              setActiveView(3);
            }} />
          </div>
        );
      case 1:
        return (
          <div className="p-4 md:p-6 w-full h-[calc(100vh-70px)]">
            <SmartMap bins={bins} isAdmin={isAdmin} refreshData={refreshData} />
          </div>
        );
      case 2:
        return (
          <div className="p-4 md:p-6 w-full max-w-[1200px] mx-auto">
            <FleetList bins={bins} onNavigateToControl={(id) => {
              setControlBinId(id);
              setActiveView(3);
            }} />
          </div>
        );
      case 3:
        return (
          <div className="p-4 md:p-6 w-full max-w-[1200px] mx-auto">
            <ControlStation 
              bins={bins} 
              initialBinId={controlBinId} 
              isAdmin={isAdmin} 
            />
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden">
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-20 md:hidden transition-all"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`fixed md:relative z-30 h-full transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
        <Sidebar 
          activeView={activeView} 
          setActiveView={(v) => {
            setActiveView(v);
            setSidebarOpen(false);
          }}
          isAdmin={isAdmin}
        />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full w-full overflow-hidden">
        <Header toggleSidebar={toggleSidebar} />
        
        <main className="flex-1 overflow-y-auto">
          {renderContent()}
        </main>
      </div>
    </div>
  );
}

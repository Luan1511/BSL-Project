"use client";

import { useLanguage } from '@/components/common/Language';
import { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from '@/components/layout/Sidebar';
import Header from '@/components/layout/Header';
import StatusOverview from '@/components/views/Dashboard/StatusOverview';
import SmartMap from '@/components/views/SmartMap/SmartMap';
import FleetList from '@/components/views/FleetList/FleetList';
import ControlStation from '@/components/views/ControlStation/ControlStation';
import RearingHistory from '@/components/views/ControlStation/RearingHistory';
import WarrantyCenter, { WarrantyTab } from '@/components/views/Warranty/WarrantyCenter';
import CarbonCredits from '@/components/views/Carbon/CarbonCredits';
import AccountManager from '@/components/views/Accounts/AccountManager';
import { apiErrorMessage, useApi } from '@/hooks/useApi';
import { BinData } from '@/data/mockData';
import { getTokenRole } from '@/lib/auth';

// URL hash per view (index = sidebar order), e.g. "#bao-hanh/orders" or "#tram-dieu-khien/<bin id>",
// so a refresh or Back/Forward keeps the page that was open.
const VIEW_SLUGS = ['tong-quan', 'ban-do', 'danh-sach', 'tram-dieu-khien', 'bao-hanh', 'tin-chi-carbon', 'tai-khoan', 'lich-su-nuoi', 'nhat-ky-nuoi'];
const CONTROL_VIEW = 3;
const WARRANTY_VIEW = 4;
const ACCOUNT_VIEW = 6; // opened from the header avatar menu, not the sidebar
const REARING_HISTORY_VIEW = 7;
const REARING_JOURNAL_VIEW = 8;

const parseHash = (): { view: number; param: string | null } => {
  const [slug, ...rest] = decodeURIComponent(window.location.hash.replace(/^#/, '')).split('/');
  const view = VIEW_SLUGS.indexOf(slug);
  return { view: view === -1 ? 0 : view, param: rest.join('/') || null };
};

export default function Home() {
  const { t } = useLanguage();
  const [activeView, setActiveView] = useState(0);
  const [viewParam, setViewParam] = useState<string | null>(null);
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [bins, setBins] = useState<BinData[]>([]);
  const [binsLoaded, setBinsLoaded] = useState(false);
  const [binsError, setBinsError] = useState('');
  const { getDevices } = useApi();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  const applyHash = useCallback(() => {
    const { view, param } = parseHash();
    setActiveView(view);
    setViewParam(param);
  }, []);

  // replace = true for in-page changes (selected bin, sub-tab) so Back skips them
  const navigate = useCallback((view: number, param: string | null = null, replace = false) => {
    setActiveView(view);
    setViewParam(param);
    const hash = `#${VIEW_SLUGS[view]}${param ? `/${encodeURIComponent(param)}` : ''}`;
    if (window.location.hash !== hash) {
      window.history[replace ? 'replaceState' : 'pushState'](null, '', hash);
    }
  }, []);

  useEffect(() => {
    // Check Auth
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('access_token');
      if (!token) {
        window.location.href = '/login';
        return;
      }
      setIsAuthenticated(true);
      // Admin UI follows the role in the login token
      setIsAdmin(getTokenRole(token) === 'admin');
      applyHash();
      window.addEventListener('popstate', applyHash);
      return () => window.removeEventListener('popstate', applyHash);
    }
  }, [applyHash]);

  const refreshData = useCallback(() => {
    return getDevices().then((data) => {
      setBins(data);
      setBinsError('');
    }).catch(error => {
      setBins([]);
      setBinsError(apiErrorMessage(error, 'Không tải được danh sách thùng.'));
    }).finally(() => setBinsLoaded(true));
  }, [getDevices]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshData();
    const refreshOnFocus = () => { void refreshData(); };
    window.addEventListener('focus', refreshOnFocus);
    // Live readings land in the database every few seconds; poll while the tab is visible.
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void refreshData(); }, 15000);
    return () => { window.removeEventListener('focus', refreshOnFocus); clearInterval(timer); };
  }, [isAuthenticated, refreshData]);

  const toggleSidebar = () => setSidebarOpen(!isSidebarOpen);

  const openControl = (id: string) => navigate(CONTROL_VIEW, id);

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [activeView]);

  if (!isAuthenticated) {
    return <div className="min-h-screen bg-bg flex items-center justify-center text-sm text-muted">{t("Đang tải...")}</div>;
  }

  const waitForBins = (content: () => React.ReactNode) => {
    if (!binsLoaded) {
      return <div className="py-20 text-center text-sm text-subtle">{t("Đang tải dữ liệu thiết bị...")}</div>;
    }
    if (binsError) return <div className="card flex flex-wrap items-center gap-3 text-sm" role="alert">
      {t(binsError)}
      <button className="btn btn-secondary" onClick={refreshData}>{t("Tải lại")}</button>
    </div>;
    return content();
  };

  const renderContent = () => {
    switch (activeView) {
      case 0:
        return (
          <div className="w-full max-w-[1240px] mx-auto px-4 py-5 md:px-8 md:py-7">
            <StatusOverview bins={bins} onNavigateToControl={openControl} />
          </div>
        );
      case 1:
        return (
          <div className="isolate w-full h-[calc(100vh-64px)] p-4 md:p-6">
            <SmartMap bins={bins} isAdmin={isAdmin} refreshData={refreshData} onNavigateToControl={openControl} />
          </div>
        );
      case 2:
        return (
          <div className="w-full max-w-[1240px] mx-auto px-4 py-5 md:px-8 md:py-7">
            {waitForBins(() => <FleetList bins={bins} isAdmin={isAdmin} onNavigateToControl={openControl} />)}
          </div>
        );
      case CONTROL_VIEW:
        return (
          <div className="w-full max-w-[1240px] mx-auto px-4 py-5 md:px-8 md:py-7">
            {waitForBins(() => viewParam && !bins.some(bin => bin.id === viewParam) ? (
              <div className="card text-sm text-muted" role="status">{t("Không tìm thấy thùng trong danh sách bạn được phép xem.")}</div>
            ) : bins.length === 0 ? (
              <div className="card text-sm text-muted text-center">{isAdmin ? t('Chưa có thiết bị nào.') : t('Bạn chưa được cấp quyền trên thùng nào.')}</div>
            ) : (
              <ControlStation
                // remount when the bin comes from the URL (Back/Forward, links from other views)
                key={viewParam ?? 'default'}
                bins={bins}
                initialBinId={viewParam}
                isAdmin={isAdmin}
                onSelectBin={(id) => navigate(CONTROL_VIEW, id, true)}
                onOpenHistory={(id, batchId) => navigate(REARING_HISTORY_VIEW, batchId ? `${id}/${batchId}` : id)}
                onOpenJournal={(id) => navigate(REARING_JOURNAL_VIEW, id)}
              />
            ))}
          </div>
        );
      case WARRANTY_VIEW:
        return (
          <div className="w-full max-w-[1240px] mx-auto px-4 py-5 md:px-8 md:py-7">
            {waitForBins(() => (
              <WarrantyCenter bins={bins} tab={viewParam} onTabChange={(tab: WarrantyTab) => navigate(WARRANTY_VIEW, tab, true)} />
            ))}
          </div>
        );
      case 5:
        return (
          <div className="w-full max-w-[1240px] mx-auto px-4 py-5 md:px-8 md:py-7">
            {waitForBins(() => <CarbonCredits bins={bins} />)}
          </div>
        );
      case ACCOUNT_VIEW:
        return (
          <div className="w-full max-w-[1240px] mx-auto px-4 py-5 md:px-8 md:py-7">
            <AccountManager isAdmin={isAdmin} bins={bins} />
          </div>
        );
      case REARING_HISTORY_VIEW:
      case REARING_JOURNAL_VIEW:
        return <div className="w-full max-w-[1240px] mx-auto px-4 py-5 md:px-8 md:py-7">
          {waitForBins(() => {
            const [requestedDevice, batchId] = (viewParam ?? '').split('/');
            const bin = requestedDevice ? bins.find(item => item.id === requestedDevice) : bins[0];
            const current = activeView === REARING_JOURNAL_VIEW;
            return bin ? <RearingHistory key={`${activeView}/${bin.id}/${batchId ?? ''}`} bins={bins} deviceId={bin.id} batchId={batchId}
              current={current} onActive={openControl} onNavigate={(id, batch) => navigate(activeView, batch ? `${id}/${batch}` : id)} />
              : <p>{requestedDevice ? t('Không tìm thấy thùng trong danh sách bạn được phép xem.') : t('Chưa có thùng được cấp quyền để xem nhật ký nuôi.')}</p>;
          })}
        </div>;
      default:
        return null;
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-bg">
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-on-surface/25 backdrop-blur-[2px] z-20 md:hidden transition-all"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`fixed md:relative z-30 h-full transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
        <Sidebar
          activeView={activeView === REARING_JOURNAL_VIEW ? CONTROL_VIEW : activeView}
          setActiveView={(v) => {
            navigate(v);
            setSidebarOpen(false);
          }}
          isAdmin={isAdmin}
        />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full w-full overflow-hidden">
        <Header toggleSidebar={toggleSidebar} isAdmin={isAdmin} onOpenAccount={() => navigate(ACCOUNT_VIEW)} />

        <main ref={mainRef} className="flex-1 overflow-y-auto">
          {renderContent()}
        </main>
      </div>
    </div>
  );
}

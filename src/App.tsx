import React, { useEffect, useState } from 'react';
import {
  LayoutGrid,
  Radar,
  Route,
  Clock,
  Camera,
  ShieldCheck,
  Users,
  SlidersHorizontal,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { io } from 'socket.io-client';
import { clearSession, getSocketBaseUrl, getStoredUser, getToken } from './api/client';
import { OrbitUser } from './types/orbit';
import { LoginView } from './views/LoginView';
import { OverviewView } from './views/OverviewView';
import { LiveFleetView } from './views/LiveFleetView';
import { RouteReplayView } from './views/RouteReplayView';
import { SessionsView } from './views/SessionsView';
import { PhotosView } from './views/PhotosView';
import { GeofencesView } from './views/GeofencesView';
import { UsersView } from './views/UsersView';
import { SettingsView } from './views/SettingsView';

interface NavSection {
  title: string;
  items: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }>;
}

export default function App() {
  const [user, setUser] = useState<OrbitUser | null>(() => (getToken() ? getStoredUser() : null));
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [replayTarget, setReplayTarget] = useState<{ userId?: string; date?: string }>({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [liveTick, setLiveTick] = useState(0);

  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener('orbit:auth-expired', onExpired);
    return () => window.removeEventListener('orbit:auth-expired', onExpired);
  }, []);

  useEffect(() => {
    if (!user) return;
    const token = getToken();
    const socket = io(getSocketBaseUrl(), {
      transports: ['websocket', 'polling'],
      auth: { token },
    });

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('footprint:live', () => setLiveTick((t) => t + 1));
    socket.on('attendance:updated', () => setLiveTick((t) => t + 1));

    return () => {
      socket.disconnect();
    };
  }, [user?.id]);

  if (!user) {
    return <LoginView onLoginSuccess={(u) => setUser(u)} />;
  }

  const isAdmin = String(user.role).toUpperCase() === 'ADMIN';

  const sections: NavSection[] = [
    {
      title: 'Telemetry',
      items: [
        { id: 'overview', label: 'Overview', icon: LayoutGrid },
        { id: 'live-map', label: 'Live Fleet Radar', icon: Radar, adminOnly: true },
        { id: 'replay', label: 'Route Replay', icon: Route },
        { id: 'sessions', label: 'Tracking Sessions', icon: Clock },
      ],
    },
    {
      title: 'Visual Logs',
      items: [{ id: 'photos', label: 'GPS-Tagged Photos', icon: Camera }],
    },
    {
      title: 'Administration',
      items: [
        { id: 'geofences', label: 'Geofence Zones', icon: ShieldCheck, adminOnly: true },
        { id: 'users', label: 'Team Directory', icon: Users, adminOnly: true },
        { id: 'settings', label: 'System Policy', icon: SlidersHorizontal, adminOnly: true },
      ],
    },
  ]
    .map((sec) => ({
      ...sec,
      items: sec.items.filter((i) => !i.adminOnly || isAdmin),
    }))
    .filter((sec) => sec.items.length > 0);

  const flatItems = sections.flatMap((s) => s.items);

  const openReplay = (userId: string, date: string) => {
    setReplayTarget({ userId, date });
    setActiveTab('replay');
    setMobileMenuOpen(false);
  };

  const handleLogout = () => {
    clearSession();
    setUser(null);
  };

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-[#FFFFFF] border-r border-[#DCE7E0] select-none">
      {/* Brand Lockup */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-[#E7EFEA]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#E6F4EA] border border-[#C6E4D0] flex items-center justify-center overflow-hidden">
            <img src="./orbit-logo.png" alt="Orbit" className="w-7 h-7 rounded-md object-cover" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold text-[#0F1F17] tracking-tight">Orbit</div>
            <div className="text-[10px] font-medium text-[#5C7265]">Operations Console</div>
          </div>
        </div>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[#4B5E53] hover:bg-[#EFF5F1]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        {sections.map((section) => (
          <div key={section.title}>
            <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#7A8D82]">
              {section.title}
            </div>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                      active
                        ? 'bg-[#E8F5EC] text-[#14532D] font-semibold'
                        : 'text-[#4B5E53] hover:bg-[#F3F8F5] hover:text-[#0F1F17]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#15803D]' : 'text-[#6D8074]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account Footer */}
      <div className="p-3.5 border-t border-[#E7EFEA] bg-[#FAFCFB]">
        <div className="flex items-center gap-2.5 mb-3 px-1">
          <div className="w-8 h-8 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center text-xs font-bold shrink-0">
            {(user.name || 'OB').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[#0F1F17] truncate">{user.name}</div>
            <div className="text-[11px] text-[#64786C] truncate">{user.email}</div>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full py-2 px-3 rounded-lg bg-white border border-[#DCE7E0] text-[#4B5E53] hover:text-[#0F1F17] hover:bg-[#EFF5F1] text-xs font-medium flex items-center justify-center gap-1.5 transition"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6FAF7] text-[#0F1F17]">
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">{renderSidebar()}</aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F1F17]/30 backdrop-blur-[1px] lg:hidden flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="w-60 h-full" onClick={(e) => e.stopPropagation()}>
            {renderSidebar()}
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Crisp Light Header */}
        <header className="h-14 bg-white/95 backdrop-blur border-b border-[#DCE7E0] px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-[#DCE7E0] text-[#4B5E53]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#64786C]">
              <span className="hidden sm:inline">Orbit Operations</span>
              <span className="hidden sm:inline text-[#C2D4C9]">/</span>
              <span className="text-sm font-semibold text-[#0F1F17]">
                {flatItems.find((i) => i.id === activeTab)?.label || 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] font-medium text-[#166534]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  socketConnected ? 'bg-[#16A34A]' : 'bg-[#86EFAC]'
                }`}
              />
              {socketConnected ? 'Stream Connected' : 'Synced'}
            </div>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-[#EFF5F1] border border-[#DCE7E0] text-[10px] font-semibold uppercase tracking-wide text-[#4B5E53]">
              {user.role}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1380px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              currentUser={user}
              onNavigate={setActiveTab}
              onOpenReplay={openReplay}
              liveTick={liveTick}
            />
          )}
          {activeTab === 'live-map' && isAdmin && (
            <LiveFleetView onOpenReplay={openReplay} liveTick={liveTick} />
          )}
          {activeTab === 'replay' && (
            <RouteReplayView
              currentUser={user}
              initialUserId={replayTarget.userId}
              initialDate={replayTarget.date}
            />
          )}
          {activeTab === 'sessions' && (
            <SessionsView currentUser={user} onOpenReplay={openReplay} />
          )}
          {activeTab === 'photos' && <PhotosView currentUser={user} />}
          {activeTab === 'geofences' && isAdmin && <GeofencesView />}
          {activeTab === 'users' && isAdmin && <UsersView />}
          {activeTab === 'settings' && isAdmin && <SettingsView />}
        </main>
      </div>
    </div>
  );
}

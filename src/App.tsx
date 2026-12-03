import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Radio,
  Route,
  Clock,
  Camera,
  ShieldCheck,
  Users,
  Sliders,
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

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, adminOnly: false },
    { id: 'live-map', label: 'Live Fleet Map', icon: Radio, adminOnly: true },
    { id: 'replay', label: 'Route Replay', icon: Route, adminOnly: false },
    { id: 'sessions', label: 'Tracking Sessions', icon: Clock, adminOnly: false },
    { id: 'photos', label: 'Geo-Tagged Photos', icon: Camera, adminOnly: false },
    { id: 'geofences', label: 'Geofence Zones', icon: ShieldCheck, adminOnly: true },
    { id: 'users', label: 'Users', icon: Users, adminOnly: true },
    { id: 'settings', label: 'System Settings', icon: Sliders, adminOnly: true },
  ].filter((item) => !item.adminOnly || isAdmin);

  const openReplay = (userId: string, date: string) => {
    setReplayTarget({ userId, date });
    setActiveTab('replay');
    setMobileMenuOpen(false);
  };

  const handleLogout = () => {
    clearSession();
    setUser(null);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#060B16] text-white border-r border-slate-800/80">
      <div className="p-5 flex items-center justify-between border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <img src="./orbit-logo.png" alt="Orbit" className="w-9 h-9 rounded-xl" />
          <div>
            <div className="font-black text-base tracking-tight text-white">Orbit</div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">
              Web Command
            </div>
          </div>
        </div>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                active
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-cyan-300' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80 space-y-3">
        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#0B1224] border border-slate-800">
          <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center font-black text-xs text-white shrink-0">
            {(user.name || 'OB').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">{user.name}</div>
            <div className="text-[10px] font-bold text-cyan-400 uppercase">{user.role}</div>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full py-2.5 rounded-xl border border-slate-800 text-slate-300 hover:bg-rose-500/15 hover:text-rose-300 hover:border-rose-500/30 text-xs font-bold flex items-center justify-center gap-2 transition"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F7FB]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 lg:hidden flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="w-64 h-full" onClick={(e) => e.stopPropagation()}>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/90 backdrop-blur border-b border-slate-200/80 px-4 sm:px-7 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-extrabold text-slate-900">
              {navItems.find((i) => i.id === activeTab)?.label || 'Dashboard'}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold ${
                socketConnected
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  socketConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              {socketConnected ? 'Live Stream Active' : 'Polling Mode'}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-7 max-w-[1440px] w-full mx-auto">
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

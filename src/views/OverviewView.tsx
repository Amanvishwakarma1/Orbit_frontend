import React, { useEffect, useState } from 'react';
import { Users, Radio, Camera, ShieldCheck, RefreshCw, MapPin, Clock, ArrowUpRight } from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { GeoPhoto, GeofenceZone, LiveLocation, OrbitUser, TrackingSession } from '../types/orbit';
import { OrbitMap } from '../components/OrbitMap';

interface OverviewViewProps {
  currentUser: OrbitUser;
  onNavigate: (tab: string) => void;
  onOpenReplay: (userId: string, date: string) => void;
  liveTick: number;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  currentUser,
  onNavigate,
  onOpenReplay,
  liveTick,
}) => {
  const isAdmin = String(currentUser.role).toUpperCase() === 'ADMIN';
  const [users, setUsers] = useState<OrbitUser[]>([]);
  const [liveLocations, setLiveLocations] = useState<LiveLocation[]>([]);
  const [photos, setPhotos] = useState<GeoPhoto[]>([]);
  const [sessions, setSessions] = useState<TrackingSession[]>([]);
  const [zones, setZones] = useState<GeofenceZone[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const [usersRes, liveRes, mediaRes, sessionsRes, zonesRes] = await Promise.all([
        isAdmin ? apiRequest<OrbitUser[]>('/employees').catch(() => []) : Promise.resolve([currentUser]),
        isAdmin ? apiRequest<LiveLocation[]>('/footprints/live').catch(() => []) : Promise.resolve([]),
        apiRequest<GeoPhoto[]>(isAdmin ? '/media' : `/media?userId=${encodeURIComponent(currentUser.id)}`).catch(() => []),
        apiRequest<TrackingSession[]>(
          isAdmin ? '/attendance' : `/attendance/employee/${encodeURIComponent(currentUser.id)}`
        ).catch(() => []),
        apiRequest<GeofenceZone[]>('/geofences').catch(() => []),
      ]);
      setUsers(usersRes || []);
      setLiveLocations(liveRes || []);
      setPhotos(mediaRes || []);
      setSessions(sessionsRes || []);
      setZones(zonesRes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [liveTick]);

  const activeTodayCount = sessions.filter(
    (s) => s.date === new Date().toISOString().split('T')[0] && !s.checkOut
  ).length;

  const mapMarkers = liveLocations
    .filter((l) => l.latitude && l.longitude)
    .map((l) => ({
      id: l.employeeId,
      latitude: Number(l.latitude),
      longitude: Number(l.longitude),
      title: l.name,
      subtitle: `${l.provider || 'GPS'} • ${new Date(l.timestamp).toLocaleTimeString()}`,
      color: l.is_checked_in ? '#10B981' : '#4F46E5',
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Telemetry Overview</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live GPS field status, active sessions, and geotagged visual field logs
          </p>
        </div>
        <button
          onClick={loadData}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 transition shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Snapshot
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Registered Users</p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{users.length}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Radio className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">
              {isAdmin ? 'Live Tracked (24h)' : 'Active Session Today'}
            </p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">
              {isAdmin ? liveLocations.length : activeTodayCount}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-cyan-50 text-cyan-600 flex items-center justify-center">
            <Camera className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">GPS-Tagged Photos</p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{photos.length}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Geofence Zones</p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{zones.length}</p>
          </div>
        </div>
      </div>

      {/* Live Radar + Recent Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                {isAdmin ? 'Live Fleet Map Preview' : 'Configured Geofence Zones'}
              </h3>
              <p className="text-xs text-slate-500">
                {isAdmin
                  ? `${mapMarkers.length} user(s) with recent GPS coordinates`
                  : `${zones.length} boundary zones configured`}
              </p>
            </div>
            <button
              onClick={() => onNavigate(isAdmin ? 'live-map' : 'replay')}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
            >
              Open Full Map <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <OrbitMap
            markers={mapMarkers}
            circles={zones.map((z) => ({
              id: z.id,
              latitude: Number(z.latitude),
              longitude: Number(z.longitude),
              radius: Number(z.radius),
              color: '#06B6D4',
            }))}
            fitBoundsKey={`overview-${mapMarkers.length}-${zones.length}`}
            className="h-[340px] w-full rounded-xl overflow-hidden border border-slate-100"
          />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-extrabold text-slate-900">Recent Tracking Sessions</h3>
            <button
              onClick={() => onNavigate('sessions')}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700"
            >
              View All
            </button>
          </div>
          <div className="space-y-3 overflow-y-auto max-h-[340px] pr-1">
            {sessions.slice(0, 6).map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{s.userName || s.userId}</p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3" />
                    {s.date} • {s.workingHours || 'In Progress'}
                  </p>
                </div>
                <button
                  onClick={() => onOpenReplay(s.userId, s.date)}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-600 text-[11px] font-bold hover:bg-indigo-100 shrink-0"
                >
                  Replay
                </button>
              </div>
            ))}
            {sessions.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-12">No tracking sessions yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Recent Geo-Tagged Photos */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Latest GPS-Tagged Photos</h3>
            <p className="text-xs text-slate-500">Captured and synced from Orbit field devices</p>
          </div>
          <button
            onClick={() => onNavigate('photos')}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
          >
            Open Gallery <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {photos.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-10">No geotagged photos uploaded yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {photos.slice(0, 4).map((p) => (
              <div
                key={p.id}
                onClick={() => onNavigate('photos')}
                className="cursor-pointer group rounded-xl overflow-hidden border border-slate-200 bg-slate-50 hover:border-indigo-300 transition"
              >
                <div className="h-40 bg-slate-900 overflow-hidden relative">
                  <img
                    src={resolveAssetUrl(p.cloudinaryUrl || p.fileUrl)}
                    alt={p.userName}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/70 text-[10px] font-bold text-cyan-300">
                    {p.latitude && p.longitude
                      ? `${Number(p.latitude).toFixed(4)}, ${Number(p.longitude).toFixed(4)}`
                      : 'No GPS'}
                  </span>
                </div>
                <div className="p-3">
                  <p className="text-xs font-bold text-slate-900 truncate">{p.userName || p.userId}</p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5 flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0 text-indigo-500" />
                    {p.address || 'Location verified'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

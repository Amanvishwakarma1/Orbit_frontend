import React, { useEffect, useState } from 'react';
import { Users, Radio, Camera, ShieldCheck, RefreshCw, MapPin, Clock, ArrowRight } from 'lucide-react';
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
      const [usersRes, liveRes, mediaRes, sessionsRes, zonesRes] = await Promise.all([
        isAdmin ? apiRequest<OrbitUser[]>('/employees').catch(() => []) : Promise.resolve([currentUser]),
        isAdmin ? apiRequest<LiveLocation[]>('/footprints/live').catch(() => []) : Promise.resolve([]),
        apiRequest<GeoPhoto[]>(
          isAdmin ? '/media' : `/media?userId=${encodeURIComponent(currentUser.id)}`
        ).catch(() => []),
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

  const today = new Date().toISOString().split('T')[0];
  const activeTodayCount = sessions.filter((s) => s.date === today && !s.checkOut).length;

  const mapMarkers = liveLocations
    .filter((l) => l.latitude && l.longitude)
    .map((l) => ({
      id: l.employeeId,
      latitude: Number(l.latitude),
      longitude: Number(l.longitude),
      title: l.name,
      subtitle: `${l.provider || 'GPS'} • ${new Date(l.timestamp).toLocaleTimeString()}`,
      color: l.is_checked_in ? '#16A34A' : '#64748B',
    }));

  const kpis = [
    {
      label: 'Registered Users',
      value: users.length,
      meta: isAdmin ? 'Active team accounts' : 'Your account',
      icon: Users,
    },
    {
      label: isAdmin ? 'Tracked (Last 24h)' : 'Active Session Today',
      value: isAdmin ? liveLocations.length : activeTodayCount,
      meta: isAdmin ? `${activeTodayCount} currently clocked in` : 'Today shift status',
      icon: Radio,
    },
    {
      label: 'GPS-Tagged Photos',
      value: photos.length,
      meta: 'Uploaded & verified',
      icon: Camera,
    },
    {
      label: 'Geofence Zones',
      value: zones.length,
      meta: 'Office perimeters',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F1F17] tracking-tight">Operations Overview</h1>
          <p className="text-xs text-[#5C7265] mt-0.5">
            Live GPS/cellular tracking activity, geofence boundaries, and uploaded field captures
          </p>
        </div>
        <button
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#D4E2D9] text-xs font-medium text-[#2F4438] hover:bg-[#EFF5F1] transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#15803D] ${loading ? 'animate-spin' : ''}`} />
          Refresh Data
        </button>
      </div>

      {/* Consistent Monochromatic KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="bg-white rounded-xl border border-[#DCE7E0] p-4.5 p-5 flex items-start justify-between"
            >
              <div>
                <p className="text-xs font-medium text-[#5C7265]">{item.label}</p>
                <p className="text-2xl font-bold text-[#0F1F17] tabular-nums mt-1.5">{item.value}</p>
                <p className="text-[11px] text-[#7A8D82] mt-1">{item.meta}</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-[#EAF5EE] border border-[#D3EBD9] text-[#15803D] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Main 12-Col Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Map Panel */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-[#DCE7E0] p-5">
          <div className="flex items-center justify-between mb-3.5">
            <div>
              <h2 className="text-sm font-semibold text-[#0F1F17]">
                {isAdmin ? 'Live Fleet Coverage' : 'Configured Office Geofences'}
              </h2>
              <p className="text-xs text-[#64786C]">
                {isAdmin
                  ? `${mapMarkers.length} device pin(s) plotted alongside ${zones.length} zone(s)`
                  : `${zones.length} boundary zone(s) active`}
              </p>
            </div>
            <button
              onClick={() => onNavigate(isAdmin ? 'live-map' : 'replay')}
              className="text-xs font-semibold text-[#15803D] hover:text-[#14532D] inline-flex items-center gap-1"
            >
              Expand Map <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <OrbitMap
            markers={mapMarkers}
            circles={zones.map((z) => ({
              id: z.id,
              latitude: Number(z.latitude),
              longitude: Number(z.longitude),
              radius: Number(z.radius),
              color: '#16A34A',
            }))}
            fitBoundsKey={`overview-${mapMarkers.length}-${zones.length}`}
            className="h-[340px] w-full rounded-lg overflow-hidden border border-[#E7EFEA]"
          />
        </div>

        {/* Sessions Timeline */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-[#DCE7E0] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-sm font-semibold text-[#0F1F17]">Recent Sessions</h2>
            <button
              onClick={() => onNavigate('sessions')}
              className="text-xs font-semibold text-[#15803D] hover:text-[#14532D]"
            >
              View All
            </button>
          </div>
          <div className="space-y-2.5 overflow-y-auto max-h-[340px] pr-1">
            {sessions.slice(0, 7).map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-lg bg-[#F9FCFA] border border-[#E5EFE8] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#0F1F17] truncate">
                      {s.userName || s.userId}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#EAF5EE] text-[#166534] text-[10px] font-semibold">
                      {(s.work_mode || s.workMode || 'FIELD').toUpperCase()}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64786C] flex items-center gap-1 mt-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {s.date} &bull; {s.workingHours || 'Active'}
                  </p>
                </div>
                <button
                  onClick={() => onOpenReplay(s.userId, s.date)}
                  className="px-2.5 py-1 rounded-md bg-white border border-[#D4E2D9] text-[#15803D] text-[11px] font-semibold hover:bg-[#EAF5EE] shrink-0"
                >
                  Replay
                </button>
              </div>
            ))}
            {sessions.length === 0 && (
              <p className="text-xs text-[#7A8D82] text-center py-12">
                No tracking sessions recorded yet.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Recent Geo-Tagged Photos Strip */}
      <div className="bg-white rounded-xl border border-[#DCE7E0] p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-[#0F1F17]">Recent GPS-Tagged Captures</h2>
            <p className="text-xs text-[#64786C]">Verified location stamps from field uploads</p>
          </div>
          <button
            onClick={() => onNavigate('photos')}
            className="text-xs font-semibold text-[#15803D] hover:text-[#14532D] inline-flex items-center gap-1"
          >
            Open Photo Gallery <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {photos.length === 0 ? (
          <p className="text-xs text-[#7A8D82] text-center py-10">
            No geotagged photos uploaded yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {photos.slice(0, 4).map((p) => (
              <div
                key={p.id}
                onClick={() => onNavigate('photos')}
                className="cursor-pointer group rounded-lg overflow-hidden border border-[#DCE7E0] bg-white hover:border-[#15803D] transition"
              >
                <div className="h-36 bg-[#EFF5F1] overflow-hidden">
                  <img
                    src={resolveAssetUrl(p.cloudinaryUrl || p.fileUrl)}
                    alt={p.userName}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300"
                  />
                </div>
                <div className="p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F1F17] truncate">
                      {p.userName || p.userId}
                    </span>
                    <span className="text-[10px] font-mono text-[#15803D] tabular-nums">
                      {p.latitude && p.longitude
                        ? `${Number(p.latitude).toFixed(3)}, ${Number(p.longitude).toFixed(3)}`
                        : 'No GPS'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5C7265] truncate flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0 text-[#15803D]" />
                    {p.address || 'Coordinates verified'}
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

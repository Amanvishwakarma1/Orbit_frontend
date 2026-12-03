import React, { useEffect, useState } from 'react';
import { RefreshCw, Navigation, Radio } from 'lucide-react';
import { apiRequest } from '../api/client';
import { LiveLocation } from '../types/orbit';
import { OrbitMap } from '../components/OrbitMap';

interface LiveFleetViewProps {
  onOpenReplay: (userId: string, date: string) => void;
  liveTick: number;
}

export const LiveFleetView: React.FC<LiveFleetViewProps> = ({ onOpenReplay, liveTick }) => {
  const [locations, setLocations] = useState<LiveLocation[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadLive = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<LiveLocation[]>('/footprints/live');
      setLocations(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLive();
  }, [liveTick]);

  const valid = locations.filter((l) => l.latitude && l.longitude);
  const focused = valid.find((l) => l.employeeId === selectedUserId) || null;
  const today = new Date().toISOString().split('T')[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Live Fleet Radar</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Active coordinates reported over the last 24 hours ({valid.length} tracked)
          </p>
        </div>
        <button
          onClick={loadLive}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500 transition shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Pins
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3">
          <OrbitMap
            markers={valid.map((l) => ({
              id: l.employeeId,
              latitude: Number(l.latitude),
              longitude: Number(l.longitude),
              title: l.name,
              subtitle: `${l.provider || 'GPS'} (±${Math.round(Number(l.accuracy) || 0)}m) • ${new Date(
                l.timestamp
              ).toLocaleTimeString()}`,
              color: l.employeeId === selectedUserId ? '#F59E0B' : l.is_checked_in ? '#10B981' : '#4F46E5',
            }))}
            center={
              focused
                ? { latitude: Number(focused.latitude), longitude: Number(focused.longitude) }
                : undefined
            }
            zoom={15}
            fitBoundsKey={focused ? undefined : `live-${valid.length}`}
            className="h-[560px] w-full rounded-xl overflow-hidden"
          />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex flex-col max-h-[586px]">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-emerald-500" /> Tracked Devices ({valid.length})
          </h3>
          <div className="space-y-2.5 overflow-y-auto flex-1 pr-1">
            {valid.map((u) => {
              const selected = u.employeeId === selectedUserId;
              return (
                <div
                  key={u.employeeId}
                  onClick={() => setSelectedUserId(u.employeeId)}
                  className={`p-3 rounded-xl border cursor-pointer transition ${
                    selected
                      ? 'bg-indigo-50/70 border-indigo-400'
                      : 'bg-slate-50 border-slate-100 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">{u.name}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        u.is_checked_in
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {u.is_checked_in ? 'ACTIVE' : 'IDLE'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                    <Navigation className="w-3 h-3 text-indigo-500" />
                    {Number(u.latitude).toFixed(5)}, {Number(u.longitude).toFixed(5)}
                  </p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[10px] text-slate-400">
                      {new Date(u.timestamp).toLocaleTimeString()}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenReplay(u.employeeId, today);
                      }}
                      className="text-[11px] font-bold text-indigo-600 hover:underline"
                    >
                      Replay Day →
                    </button>
                  </div>
                </div>
              );
            })}
            {valid.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-12">
                No active device pings recorded in the last 24h.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

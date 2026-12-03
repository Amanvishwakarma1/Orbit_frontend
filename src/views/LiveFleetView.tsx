import React, { useEffect, useState } from 'react';
import { RefreshCw, Search, Navigation } from 'lucide-react';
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
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'ACTIVE'>('ALL');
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

  const valid = locations.filter((l) => {
    if (!l.latitude || !l.longitude) return false;
    if (filterMode === 'ACTIVE' && !l.is_checked_in) return false;
    const q = search.trim().toLowerCase();
    if (q && !l.name.toLowerCase().includes(q) && !l.employeeId.toLowerCase().includes(q)) return false;
    return true;
  });

  const focused = valid.find((l) => l.employeeId === selectedUserId) || null;
  const today = new Date().toISOString().split('T')[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F1F17] tracking-tight">Live Fleet Radar</h1>
          <p className="text-xs text-[#5C7265] mt-0.5">
            Real-time and recent 24h coordinates across connected devices ({valid.length} displayed)
          </p>
        </div>
        <button
          onClick={loadLive}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Pins
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-xl border border-[#DCE7E0] p-3">
          <OrbitMap
            markers={valid.map((l) => ({
              id: l.employeeId,
              latitude: Number(l.latitude),
              longitude: Number(l.longitude),
              title: l.name,
              subtitle: `${l.provider || 'GPS'} (±${Math.round(Number(l.accuracy) || 0)}m) • ${new Date(
                l.timestamp
              ).toLocaleTimeString()}`,
              color: l.employeeId === selectedUserId ? '#14532D' : l.is_checked_in ? '#16A34A' : '#64748B',
            }))}
            center={
              focused
                ? { latitude: Number(focused.latitude), longitude: Number(focused.longitude) }
                : undefined
            }
            zoom={15}
            fitBoundsKey={focused ? undefined : `live-${valid.length}`}
            className="h-[560px] w-full rounded-lg overflow-hidden"
          />
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-[#DCE7E0] p-4 flex flex-col max-h-[586px]">
          <div className="space-y-2.5 mb-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7A8D82] absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by operator or ID..."
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
              />
            </div>

            <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#EFF5F1] border border-[#DCE7E0] text-xs font-medium">
              <button
                onClick={() => setFilterMode('ALL')}
                className={`py-1.5 rounded-md transition ${
                  filterMode === 'ALL' ? 'bg-white text-[#0F1F17] shadow-sm font-semibold' : 'text-[#5C7265]'
                }`}
              >
                All Tracked
              </button>
              <button
                onClick={() => setFilterMode('ACTIVE')}
                className={`py-1.5 rounded-md transition ${
                  filterMode === 'ACTIVE' ? 'bg-white text-[#15803D] shadow-sm font-semibold' : 'text-[#5C7265]'
                }`}
              >
                Active Shift
              </button>
            </div>
          </div>

          <div className="space-y-2 overflow-y-auto flex-1 pr-1">
            {valid.map((u) => {
              const selected = u.employeeId === selectedUserId;
              return (
                <div
                  key={u.employeeId}
                  onClick={() => setSelectedUserId(u.employeeId)}
                  className={`p-3 rounded-lg border cursor-pointer transition ${
                    selected
                      ? 'bg-[#EAF5EE] border-[#15803D]'
                      : 'bg-[#FAFCFB] border-[#E7EFEA] hover:border-[#BBF7D0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F1F17] truncate">{u.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        u.is_checked_in
                          ? 'bg-[#DCFCE7] text-[#166534]'
                          : 'bg-[#EEF2F0] text-[#5C7265]'
                      }`}
                    >
                      {u.is_checked_in ? 'Active' : 'Idle'}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-[#4B5E53] mt-1 flex items-center gap-1 tabular-nums">
                    <Navigation className="w-3 h-3 text-[#15803D]" />
                    {Number(u.latitude).toFixed(5)}, {Number(u.longitude).toFixed(5)}
                  </p>
                  <div className="flex items-center justify-between mt-2 text-[11px]">
                    <span className="text-[#7A8D82]">
                      {u.provider || 'GPS'} &bull; {new Date(u.timestamp).toLocaleTimeString()}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenReplay(u.employeeId, today);
                      }}
                      className="font-semibold text-[#15803D] hover:underline"
                    >
                      Inspect Route →
                    </button>
                  </div>
                </div>
              );
            })}
            {valid.length === 0 && (
              <p className="text-xs text-[#7A8D82] text-center py-12">
                No matching live devices reported in the last 24h.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

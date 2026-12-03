import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Route as RouteIcon } from 'lucide-react';
import { apiRequest } from '../api/client';
import { DailyRouteResponse, FootprintPoint, OrbitUser } from '../types/orbit';
import { OrbitMap } from '../components/OrbitMap';

interface RouteReplayViewProps {
  currentUser: OrbitUser;
  initialUserId?: string;
  initialDate?: string;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const rad = (v: number) => (v * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const RouteReplayView: React.FC<RouteReplayViewProps> = ({
  currentUser,
  initialUserId,
  initialDate,
}) => {
  const isAdmin = String(currentUser.role).toUpperCase() === 'ADMIN';
  const [users, setUsers] = useState<OrbitUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState(initialUserId || currentUser.id);
  const [date, setDate] = useState(initialDate || new Date().toISOString().split('T')[0]);
  const [routeData, setRouteData] = useState<DailyRouteResponse | null>(null);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 5>(1);
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isAdmin) {
      apiRequest<OrbitUser[]>('/employees')
        .then((list) => {
          setUsers(list);
          if (!initialUserId && list.length > 0 && !selectedUserId) {
            setSelectedUserId(list[0].id);
          }
        })
        .catch(() => setUsers([currentUser]));
    } else {
      setUsers([currentUser]);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (initialUserId) setSelectedUserId(initialUserId);
    if (initialDate) setDate(initialDate);
  }, [initialUserId, initialDate]);

  const loadRoute = async () => {
    if (!selectedUserId) return;
    setLoading(true);
    setPlaying(false);
    try {
      const res = await apiRequest<DailyRouteResponse>(
        `/footprints/employee/${encodeURIComponent(selectedUserId)}/daily?date=${date}`
      );
      setRouteData(res);
      const pts = res.footprints || [];
      setCursor(pts.length > 0 ? pts.length - 1 : 0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoute();
  }, [selectedUserId, date]);

  const points: FootprintPoint[] = useMemo(() => routeData?.footprints || [], [routeData]);

  useEffect(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (!playing || points.length < 2) return;

    const ms = Math.max(120, Math.round(700 / speed));
    timerRef.current = window.setInterval(() => {
      setCursor((prev) => {
        if (prev >= points.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, ms);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [playing, speed, points.length]);

  const distanceKm = useMemo(() => {
    let meters = 0;
    for (let i = 1; i < points.length; i++) {
      meters += haversineMeters(
        Number(points[i - 1].latitude),
        Number(points[i - 1].longitude),
        Number(points[i].latitude),
        Number(points[i].longitude)
      );
    }
    return (meters / 1000).toFixed(2);
  }, [points]);

  const visible = points.slice(0, cursor + 1);
  const active = visible[visible.length - 1] || null;

  const markers = useMemo(() => {
    if (visible.length === 0) return [];
    const list = [
      {
        id: 'start',
        latitude: Number(visible[0].latitude),
        longitude: Number(visible[0].longitude),
        title: 'Route Origin',
        subtitle: new Date(visible[0].timestamp).toLocaleTimeString(),
        color: '#16A34A',
        radius: 7,
      },
    ];
    if (active) {
      list.push({
        id: 'current',
        latitude: Number(active.latitude),
        longitude: Number(active.longitude),
        title: 'Selected Waypoint',
        subtitle: `${new Date(active.timestamp).toLocaleTimeString()} • ${active.provider || 'GPS'} (±${Math.round(
          Number(active.accuracy) || 0
        )}m)`,
        color: '#14532D',
        radius: 8,
      });
    }
    return list;
  }, [visible, active]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F1F17] tracking-tight">Historical Route Replay</h1>
          <p className="text-xs text-[#5C7265] mt-0.5">
            Verify field movements, distance covered, and raw vs accepted coordinate pings
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {users.length > 0 && (
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white border border-[#D4E2D9] text-xs font-medium text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.id})
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 rounded-lg bg-white border border-[#D4E2D9] text-xs font-medium text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
          />
          <button
            onClick={loadRoute}
            className="px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <RouteIcon className="w-3.5 h-3.5" />
            {loading ? 'Loading...' : 'Load Route'}
          </button>
        </div>
      </div>

      {/* Unified Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-[#DCE7E0]">
          <p className="text-xs font-medium text-[#5C7265]">Valid Waypoints</p>
          <p className="text-xl font-bold text-[#0F1F17] tabular-nums mt-1">{points.length}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-[#DCE7E0]">
          <p className="text-xs font-medium text-[#5C7265]">Distance Covered</p>
          <p className="text-xl font-bold text-[#15803D] tabular-nums mt-1">{distanceKm} km</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-[#DCE7E0]">
          <p className="text-xs font-medium text-[#5C7265]">Raw Device Pings</p>
          <p className="text-xl font-bold text-[#0F1F17] tabular-nums mt-1">
            {routeData?.totalRaw ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-[#DCE7E0]">
          <p className="text-xs font-medium text-[#5C7265]">Playback Rate</p>
          <p className="text-xl font-bold text-[#0F1F17] tabular-nums mt-1">{speed}x</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#DCE7E0] p-4 space-y-3.5">
        <OrbitMap
          markers={markers}
          polylines={
            visible.length > 1
              ? [
                  {
                    coordinates: visible.map((p) => ({
                      latitude: Number(p.latitude),
                      longitude: Number(p.longitude),
                    })),
                    color: '#15803D',
                    weight: 4,
                  },
                ]
              : []
          }
          fitBoundsKey={`replay-${selectedUserId}-${date}-${points.length}`}
          className="h-[460px] w-full rounded-lg overflow-hidden border border-[#E7EFEA]"
        />

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E7EFEA]">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setPlaying(false);
                setCursor(0);
              }}
              className="p-2 rounded-lg bg-[#EFF5F1] text-[#3B4E43] hover:bg-[#DCE7E0]"
              title="Reset to start"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                if (points.length < 2) return;
                if (cursor >= points.length - 1) setCursor(0);
                setPlaying((p) => !p);
              }}
              className="px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Pause' : 'Play Route'}
            </button>
            <button
              onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 5 : 1))}
              className="px-3 py-2 rounded-lg bg-[#EAF5EE] text-[#14532D] border border-[#C6E4D0] text-xs font-semibold tabular-nums"
            >
              {speed}x
            </button>
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(0, points.length - 1)}
            value={cursor}
            onChange={(e) => {
              setPlaying(false);
              setCursor(Number(e.target.value));
            }}
            className="flex-1 min-w-[180px] accent-[#15803D]"
          />

          <span className="text-xs font-medium font-mono text-[#4B5E53] tabular-nums">
            {active
              ? `${new Date(active.timestamp).toLocaleTimeString()} • ${cursor + 1}/${points.length}`
              : '0 / 0'}
          </span>
        </div>
      </div>
    </div>
  );
};

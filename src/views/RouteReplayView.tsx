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
        title: 'Start of Route',
        subtitle: new Date(visible[0].timestamp).toLocaleTimeString(),
        color: '#10B981',
        radius: 8,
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
        color: '#4F46E5',
        radius: 9,
      });
    }
    return list;
  }, [visible, active]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Historical Route Replay</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Step-by-step breadcrumb playback, distance, and coverage audit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {users.length > 0 && (
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800"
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
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800"
          />
          <button
            onClick={loadRoute}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500 transition inline-flex items-center gap-1.5"
          >
            <RouteIcon className="w-3.5 h-3.5" />
            {loading ? 'Loading...' : 'Load Route'}
          </button>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Valid Waypoints</p>
          <p className="text-xl font-black text-slate-900 mt-0.5">{points.length}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Distance Covered</p>
          <p className="text-xl font-black text-indigo-600 mt-0.5">{distanceKm} km</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Total Raw Pings</p>
          <p className="text-xl font-black text-slate-900 mt-0.5">{routeData?.totalRaw ?? 0}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Current Speed</p>
          <p className="text-xl font-black text-cyan-600 mt-0.5">{speed}x</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-4">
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
                    color: '#4F46E5',
                    weight: 4,
                  },
                ]
              : []
          }
          fitBoundsKey={`replay-${selectedUserId}-${date}-${points.length}`}
          className="h-[460px] w-full rounded-xl overflow-hidden"
        />

        {/* Playback Controls */}
        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setPlaying(false);
                setCursor(0);
              }}
              className="p-2.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
              title="Reset"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                if (points.length < 2) return;
                if (cursor >= points.length - 1) setCursor(0);
                setPlaying((p) => !p);
              }}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500 inline-flex items-center gap-1.5"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {playing ? 'Pause' : 'Play Route'}
            </button>
            <button
              onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 5 : 1))}
              className="px-3 py-2.5 rounded-xl bg-indigo-50 text-indigo-600 text-xs font-extrabold"
            >
              {speed}x Speed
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
            className="flex-1 min-w-[180px] accent-indigo-600"
          />

          <span className="text-xs font-bold text-slate-600">
            {active
              ? `${new Date(active.timestamp).toLocaleTimeString()} (${cursor + 1}/${points.length})`
              : '0 / 0'}
          </span>
        </div>
      </div>
    </div>
  );
};

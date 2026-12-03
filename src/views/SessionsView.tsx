import React, { useEffect, useState } from 'react';
import { RefreshCw, Route } from 'lucide-react';
import { apiRequest } from '../api/client';
import { OrbitUser, TrackingSession } from '../types/orbit';

interface SessionsViewProps {
  currentUser: OrbitUser;
  onOpenReplay: (userId: string, date: string) => void;
}

export const SessionsView: React.FC<SessionsViewProps> = ({ currentUser, onOpenReplay }) => {
  const isAdmin = String(currentUser.role).toUpperCase() === 'ADMIN';
  const [sessions, setSessions] = useState<TrackingSession[]>([]);
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const qs = dateFilter ? `?date=${dateFilter}` : '';
      const endpoint = isAdmin
        ? `/attendance${qs}`
        : `/attendance/employee/${encodeURIComponent(currentUser.id)}`;
      const list = await apiRequest<TrackingSession[]>(endpoint);
      const filtered =
        !isAdmin && dateFilter ? list.filter((s) => String(s.date).startsWith(dateFilter)) : list;
      setSessions(filtered || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, [dateFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Tracking Sessions</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Daily start/stop logs across Field GPS and Office Geofence modes
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800"
          />
          {dateFilter && (
            <button
              onClick={() => setDateFilter('')}
              className="px-3 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-600 hover:bg-slate-200"
            >
              Show All
            </button>
          )}
          <button
            onClick={loadSessions}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-indigo-300"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-5">Date</th>
                <th className="py-3.5 px-5">User</th>
                <th className="py-3.5 px-5">Mode</th>
                <th className="py-3.5 px-5">Started</th>
                <th className="py-3.5 px-5">Ended</th>
                <th className="py-3.5 px-5">Duration</th>
                <th className="py-3.5 px-5">Status</th>
                <th className="py-3.5 px-5">Route</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {sessions.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70 transition">
                  <td className="py-3.5 px-5 font-semibold text-slate-800">{s.date}</td>
                  <td className="py-3.5 px-5">
                    <div className="font-bold text-slate-900">{s.userName || s.userId}</div>
                    <div className="text-[11px] text-slate-400">{s.userId}</div>
                  </td>
                  <td className="py-3.5 px-5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        (s.work_mode || s.workMode).toUpperCase() === 'OFFICE'
                          ? 'bg-cyan-50 text-cyan-700'
                          : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {(s.work_mode || s.workMode || 'FIELD').toUpperCase()}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-slate-600">{s.checkIn || '-'}</td>
                  <td className="py-3.5 px-5 text-slate-600">{s.checkOut || '-'}</td>
                  <td className="py-3.5 px-5 font-bold text-slate-800">{s.workingHours || '-'}</td>
                  <td className="py-3.5 px-5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        s.checkOut
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-5">
                    <button
                      onClick={() => onOpenReplay(s.userId, s.date)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-600 font-bold hover:bg-indigo-100"
                    >
                      <Route className="w-3 h-3" /> Replay
                    </button>
                  </td>
                </tr>
              ))}
              {sessions.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No tracking sessions match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

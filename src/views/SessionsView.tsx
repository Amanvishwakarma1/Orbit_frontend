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
          <h1 className="text-xl font-bold text-[#0F1F17] tracking-tight">Tracking Sessions</h1>
          <p className="text-xs text-[#5C7265] mt-0.5">
            Recorded start/stop sessions across Field GPS and Office Geofence modes
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-white border border-[#D4E2D9] text-xs font-medium text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
          />
          {dateFilter && (
            <button
              onClick={() => setDateFilter('')}
              className="px-3 py-2 rounded-lg bg-[#EFF5F1] border border-[#DCE7E0] text-xs font-medium text-[#4B5E53] hover:text-[#0F1F17]"
            >
              Show All
            </button>
          )}
          <button
            onClick={loadSessions}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#D4E2D9] text-xs font-medium text-[#2F4438] hover:bg-[#EFF5F1]"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#15803D] ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#DCE7E0] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F3F8F5] border-b border-[#DCE7E0] text-[11px] font-semibold uppercase tracking-wider text-[#5C7265]">
                <th className="py-3 px-5">Date</th>
                <th className="py-3 px-5">Operator</th>
                <th className="py-3 px-5">Mode</th>
                <th className="py-3 px-5">Started</th>
                <th className="py-3 px-5">Ended</th>
                <th className="py-3 px-5">Duration</th>
                <th className="py-3 px-5">Status</th>
                <th className="py-3 px-5 text-right">Route</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF2EE] text-xs tabular-nums">
              {sessions.map((s) => (
                <tr key={s.id} className="hover:bg-[#F9FCFA] transition-colors">
                  <td className="py-3 px-5 font-medium text-[#0F1F17]">{s.date}</td>
                  <td className="py-3 px-5">
                    <div className="font-semibold text-[#0F1F17]">{s.userName || s.userId}</div>
                    <div className="text-[11px] text-[#7A8D82] font-mono">{s.userId}</div>
                  </td>
                  <td className="py-3 px-5">
                    <span className="px-2 py-0.5 rounded bg-[#EFF5F1] border border-[#DCE7E0] text-[#2F4438] text-[10px] font-semibold">
                      {(s.work_mode || s.workMode || 'FIELD').toUpperCase()}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-[#4B5E53]">{s.checkIn || '-'}</td>
                  <td className="py-3 px-5 text-[#4B5E53]">{s.checkOut || '-'}</td>
                  <td className="py-3 px-5 font-semibold text-[#0F1F17]">{s.workingHours || '-'}</td>
                  <td className="py-3 px-5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        !s.checkOut
                          ? 'bg-[#DCFCE7] text-[#166534]'
                          : 'bg-[#EFF5F1] text-[#5C7265]'
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-right">
                    <button
                      onClick={() => onOpenReplay(s.userId, s.date)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-[#D4E2D9] text-[#15803D] font-semibold hover:bg-[#EAF5EE]"
                    >
                      <Route className="w-3 h-3" /> Replay
                    </button>
                  </td>
                </tr>
              ))}
              {sessions.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#7A8D82]">
                    No tracking sessions match the selected date.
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

import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { SystemSettings } from '../types/orbit';

export const SettingsView: React.FC = () => {
  const [form, setForm] = useState<SystemSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    apiRequest<SystemSettings>('/settings').then(setForm).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setSavedMsg('');
    try {
      const updated = await apiRequest<SystemSettings>('/settings', {
        method: 'PUT',
        body: form,
      });
      setForm(updated);
      setSavedMsg(`Live policy updated to v${updated.config_version}. Mobile clients sync automatically.`);
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return <div className="p-8 text-xs text-slate-500">Loading remote system configuration...</div>;
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Remote Tracking Policy</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Changes published here propagate live to Orbit Android devices
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-extrabold">
          Config v{form.config_version}
        </span>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">Location Provider</label>
          <select
            value={form.location_provider}
            onChange={(e) => setForm({ ...form, location_provider: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
          >
            <option value="GPS Preferred">GPS Preferred</option>
            <option value="GPS Only">GPS Only</option>
            <option value="Cellular Only">Cellular Only</option>
            <option value="GPS + Cellular">GPS + Cellular</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">Update Interval</label>
          <select
            value={form.location_update_interval}
            onChange={(e) => setForm({ ...form, location_update_interval: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
          >
            <option value="10 Seconds">10 Seconds</option>
            <option value="30 Seconds">30 Seconds</option>
            <option value="60 Seconds">60 Seconds</option>
            <option value="120 Seconds">120 Seconds</option>
            <option value="300 Seconds">300 Seconds</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">Shift Start (HH:MM)</label>
          <input
            value={form.punch_in_start}
            onChange={(e) => setForm({ ...form, punch_in_start: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">Punch-In End</label>
          <input
            value={form.punch_in_end}
            onChange={(e) => setForm({ ...form, punch_in_end: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">Shift End (HH:MM)</label>
          <input
            value={form.punch_out_time}
            onChange={(e) => setForm({ ...form, punch_out_time: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">Grace Minutes</label>
          <input
            type="number"
            value={form.grace_minutes}
            onChange={(e) => setForm({ ...form, grace_minutes: Number(e.target.value) })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">Max Working Cap (mins)</label>
          <input
            type="number"
            value={form.max_working_minutes}
            onChange={(e) => setForm({ ...form, max_working_minutes: Number(e.target.value) })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">GPS Ratio Count</label>
          <input
            type="number"
            value={form.gps_ratio_count}
            onChange={(e) => setForm({ ...form, gps_ratio_count: Number(e.target.value) })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">Cellular Ratio Count</label>
          <input
            type="number"
            value={form.cellular_ratio_count}
            onChange={(e) => setForm({ ...form, cellular_ratio_count: Number(e.target.value) })}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-3 pt-2 flex flex-wrap items-center justify-between gap-4">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-3 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500 inline-flex items-center gap-2 shadow-sm"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Publishing...' : 'Publish Live Configuration'}
          </button>

          {savedMsg && (
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600">
              <CheckCircle2 className="w-4 h-4" /> {savedMsg}
            </div>
          )}
        </div>
      </form>
    </div>
  );
};

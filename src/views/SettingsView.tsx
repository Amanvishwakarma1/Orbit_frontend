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
      setSavedMsg(`Published policy v${updated.config_version}. Devices sync automatically.`);
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return <div className="p-8 text-xs text-[#5C7265]">Loading remote policy configuration...</div>;
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0F1F17] tracking-tight">System Policy</h1>
          <p className="text-xs text-[#5C7265] mt-0.5">
            Remote sampling rates, location provider priority, and session boundaries
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-md bg-[#EAF5EE] border border-[#C6E4D0] text-[#14532D] text-xs font-semibold tabular-nums">
          Config v{form.config_version}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="bg-white rounded-xl border border-[#DCE7E0] p-5 space-y-4">
          <div className="border-b border-[#EBF2EE] pb-2.5">
            <h2 className="text-sm font-semibold text-[#0F1F17]">Telemetry Sampling</h2>
            <p className="text-xs text-[#64786C]">Controls Android background GPS vs cellular fallback</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4B5E53] mb-1">Location Provider</label>
              <select
                value={form.location_provider}
                onChange={(e) => setForm({ ...form, location_provider: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17]"
              >
                <option value="GPS Preferred">GPS Preferred</option>
                <option value="GPS Only">GPS Only</option>
                <option value="Cellular Only">Cellular Only</option>
                <option value="GPS + Cellular">GPS + Cellular</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5E53] mb-1">Update Interval</label>
              <select
                value={form.location_update_interval}
                onChange={(e) => setForm({ ...form, location_update_interval: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17]"
              >
                <option value="10 Seconds">10 Seconds</option>
                <option value="30 Seconds">30 Seconds</option>
                <option value="60 Seconds">60 Seconds</option>
                <option value="120 Seconds">120 Seconds</option>
                <option value="300 Seconds">300 Seconds</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5E53] mb-1">GPS Ratio Count</label>
              <input
                type="number"
                value={form.gps_ratio_count}
                onChange={(e) => setForm({ ...form, gps_ratio_count: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5E53] mb-1">Cellular Ratio Count</label>
              <input
                type="number"
                value={form.cellular_ratio_count}
                onChange={(e) => setForm({ ...form, cellular_ratio_count: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE7E0] p-5 space-y-4">
          <div className="border-b border-[#EBF2EE] pb-2.5">
            <h2 className="text-sm font-semibold text-[#0F1F17]">Session Schedule &amp; Bounds</h2>
            <p className="text-xs text-[#64786C]">Defines tracking reminder schedule and watchdog caps</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4B5E53] mb-1">Shift Start</label>
              <input
                value={form.punch_in_start}
                onChange={(e) => setForm({ ...form, punch_in_start: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5E53] mb-1">Punch-In End</label>
              <input
                value={form.punch_in_end}
                onChange={(e) => setForm({ ...form, punch_in_end: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5E53] mb-1">Shift End</label>
              <input
                value={form.punch_out_time}
                onChange={(e) => setForm({ ...form, punch_out_time: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5E53] mb-1">Grace (mins)</label>
              <input
                type="number"
                value={form.grace_minutes}
                onChange={(e) => setForm({ ...form, grace_minutes: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5E53] mb-1">Max Session (mins)</label>
              <input
                type="number"
                value={form.max_working_minutes}
                onChange={(e) => setForm({ ...form, max_working_minutes: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-2 transition"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Publishing...' : 'Publish Live Policy'}
          </button>

          {savedMsg && (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
              <CheckCircle2 className="w-4 h-4" /> {savedMsg}
            </div>
          )}
        </div>
      </form>
    </div>
  );
};

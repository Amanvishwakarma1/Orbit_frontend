import React, { useEffect, useState } from 'react';
import { Trash2, Plus } from 'lucide-react';
import { apiRequest } from '../api/client';
import { GeofenceZone } from '../types/orbit';
import { OrbitMap } from '../components/OrbitMap';

export const GeofencesView: React.FC = () => {
  const [zones, setZones] = useState<GeofenceZone[]>([]);
  const [name, setName] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState('250');
  const [saving, setSaving] = useState(false);

  const loadZones = async () => {
    const list = await apiRequest<GeofenceZone[]>('/geofences');
    setZones(Array.isArray(list) ? list : []);
  };

  useEffect(() => {
    loadZones();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/geofences', {
        method: 'POST',
        body: {
          name: name.trim(),
          latitude: Number(latitude),
          longitude: Number(longitude),
          radius: Number(radius),
        },
      });
      setName('');
      await loadZones();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this geofence zone?')) return;
    await apiRequest(`/geofences/${id}`, { method: 'DELETE' });
    loadZones();
  };

  const draftLat = parseFloat(latitude);
  const draftLng = parseFloat(longitude);
  const hasDraft = !isNaN(draftLat) && !isNaN(draftLng);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Geofence Zones</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Click anywhere on the map to pin an Office Tracking perimeter
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-4">
          <OrbitMap
            markers={[
              ...zones.map((z) => ({
                id: z.id,
                latitude: Number(z.latitude),
                longitude: Number(z.longitude),
                title: z.name,
                subtitle: `${z.radius}m radius`,
                color: '#10B981',
              })),
              ...(hasDraft
                ? [
                    {
                      id: 'draft',
                      latitude: draftLat,
                      longitude: draftLng,
                      title: name || 'New Pin',
                      color: '#4F46E5',
                    },
                  ]
                : []),
            ]}
            circles={[
              ...zones.map((z) => ({
                id: `c-${z.id}`,
                latitude: Number(z.latitude),
                longitude: Number(z.longitude),
                radius: Number(z.radius),
                color: '#10B981',
              })),
              ...(hasDraft
                ? [
                    {
                      id: 'c-draft',
                      latitude: draftLat,
                      longitude: draftLng,
                      radius: Number(radius) || 250,
                      color: '#4F46E5',
                    },
                  ]
                : []),
            ]}
            fitBoundsKey={hasDraft ? undefined : `gf-${zones.length}`}
            onMapClick={(c) => {
              setLatitude(c.latitude.toFixed(6));
              setLongitude(c.longitude.toFixed(6));
            }}
            className="h-[380px] w-full rounded-xl overflow-hidden"
          />

          <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
            <input
              type="text"
              placeholder="Zone Name (e.g. Orbit HQ)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
            />
            <input
              type="number"
              step="any"
              placeholder="Latitude"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              required
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
            />
            <input
              type="number"
              step="any"
              placeholder="Longitude"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              required
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
            />
            <div className="sm:col-span-2 flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600 shrink-0">Radius (m):</label>
              <input
                type="number"
                min={25}
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> {saving ? 'Saving...' : 'Add Geofence Zone'}
            </button>
          </form>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <h3 className="text-sm font-extrabold text-slate-900 mb-3">
            Configured Zones ({zones.length})
          </h3>
          <div className="space-y-2.5">
            {zones.map((z) => (
              <div
                key={z.id}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">{z.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {Number(z.latitude).toFixed(5)}, {Number(z.longitude).toFixed(5)} • {z.radius}m
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(z.id)}
                  className="p-2 rounded-lg text-rose-500 hover:bg-rose-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {zones.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-8">No geofence zones yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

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
        <h1 className="text-xl font-bold text-[#0F1F17] tracking-tight">Geofence Zones</h1>
        <p className="text-xs text-[#5C7265] mt-0.5">
          Click anywhere on the map to pin coordinates for Office Geofenced tracking
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-xl border border-[#DCE7E0] p-4 space-y-4">
          <OrbitMap
            markers={[
              ...zones.map((z) => ({
                id: z.id,
                latitude: Number(z.latitude),
                longitude: Number(z.longitude),
                title: z.name,
                subtitle: `${z.radius}m radius`,
                color: '#16A34A',
              })),
              ...(hasDraft
                ? [
                    {
                      id: 'draft',
                      latitude: draftLat,
                      longitude: draftLng,
                      title: name || 'Selected Coordinate',
                      color: '#14532D',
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
                color: '#16A34A',
              })),
              ...(hasDraft
                ? [
                    {
                      id: 'c-draft',
                      latitude: draftLat,
                      longitude: draftLng,
                      radius: Number(radius) || 250,
                      color: '#14532D',
                    },
                  ]
                : []),
            ]}
            fitBoundsKey={hasDraft ? undefined : `gf-${zones.length}`}
            onMapClick={(c) => {
              setLatitude(c.latitude.toFixed(6));
              setLongitude(c.longitude.toFixed(6));
            }}
            className="h-[390px] w-full rounded-lg overflow-hidden border border-[#E7EFEA]"
          />

          <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-[#EBF2EE]">
            <input
              type="text"
              placeholder="Zone Name (e.g. Regional Hub)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
            />
            <input
              type="number"
              step="any"
              placeholder="Latitude"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              required
              className="px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs font-mono text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
            />
            <input
              type="number"
              step="any"
              placeholder="Longitude"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              required
              className="px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs font-mono text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
            />
            <div className="sm:col-span-2 flex items-center gap-2">
              <label className="text-xs font-medium text-[#4B5E53] shrink-0">Radius (m):</label>
              <input
                type="number"
                min={25}
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="sm:col-span-2 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Geofence Zone'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-[#DCE7E0] p-5">
          <h2 className="text-sm font-semibold text-[#0F1F17] mb-3">
            Configured Zones ({zones.length})
          </h2>
          <div className="space-y-2.5">
            {zones.map((z) => (
              <div
                key={z.id}
                className="p-3 rounded-lg bg-[#F9FCFA] border border-[#E5EFE8] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0F1F17] truncate">{z.name}</p>
                  <p className="text-[11px] font-mono text-[#5C7265] mt-0.5 tabular-nums">
                    {Number(z.latitude).toFixed(5)}, {Number(z.longitude).toFixed(5)} &bull; {z.radius}m
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(z.id)}
                  className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-[#FEF2F2]"
                  title="Remove zone"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {zones.length === 0 && (
              <p className="text-xs text-[#7A8D82] text-center py-8">No geofence zones yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

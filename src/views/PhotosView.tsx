import React, { useEffect, useState } from 'react';
import { MapPin, Trash2, X, ExternalLink, RefreshCw, Calendar } from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { GeoPhoto, OrbitUser } from '../types/orbit';
import { OrbitMap } from '../components/OrbitMap';

interface PhotosViewProps {
  currentUser: OrbitUser;
}

export const PhotosView: React.FC<PhotosViewProps> = ({ currentUser }) => {
  const isAdmin = String(currentUser.role).toUpperCase() === 'ADMIN';
  const [users, setUsers] = useState<OrbitUser[]>([]);
  const [photos, setPhotos] = useState<GeoPhoto[]>([]);
  const [userFilter, setUserFilter] = useState(isAdmin ? '' : currentUser.id);
  const [dateFilter, setDateFilter] = useState('');
  const [selected, setSelected] = useState<GeoPhoto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isAdmin) {
      apiRequest<OrbitUser[]>('/employees').then(setUsers).catch(() => {});
    }
  }, [isAdmin]);

  const loadPhotos = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (userFilter) params.set('userId', userFilter);
      if (dateFilter) params.set('date', dateFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const list = await apiRequest<GeoPhoto[]>(`/media${qs}`);
      setPhotos(Array.isArray(list) ? list : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPhotos();
  }, [userFilter, dateFilter]);

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this geotagged photo permanently?')) return;
    await apiRequest(`/media/${id}`, { method: 'DELETE' });
    setSelected(null);
    loadPhotos();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Geo-Tagged Photo Gallery</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Offline-resilient photos synced with verified GPS coordinates and address metadata
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800"
            >
              <option value="">All Users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.id})
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800"
          />
          {(dateFilter || (isAdmin && userFilter)) && (
            <button
              onClick={() => {
                setDateFilter('');
                if (isAdmin) setUserFilter('');
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-600 hover:bg-slate-200"
            >
              Clear
            </button>
          )}
          <button
            onClick={loadPhotos}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {photos.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-14 text-center text-sm text-slate-400">
          {loading ? 'Loading geotagged photos...' : 'No geotagged photos match your current filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {photos.map((p) => {
            const imgUrl = resolveAssetUrl(p.cloudinaryUrl || p.fileUrl);
            const dt = p.timestamp ? new Date(Number(p.timestamp)).toLocaleString() : p.date || '';
            return (
              <div
                key={p.id}
                onClick={() => setSelected(p)}
                className="cursor-pointer group bg-white rounded-2xl overflow-hidden border border-slate-200/80 shadow-sm hover:border-indigo-400 transition flex flex-col"
              >
                <div className="h-48 bg-slate-900 relative overflow-hidden">
                  <img
                    src={imgUrl}
                    alt={p.userName}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/80 to-transparent flex items-center justify-between text-[10px] text-white font-semibold">
                    <span className="text-cyan-300 font-bold">
                      {p.latitude && p.longitude
                        ? `${Number(p.latitude).toFixed(5)}, ${Number(p.longitude).toFixed(5)}`
                        : 'No GPS'}
                    </span>
                    {p.accuracy ? <span>±{Math.round(p.accuracy)}m</span> : null}
                  </div>
                </div>
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-extrabold text-slate-900 truncate">{p.userName}</p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-600">
                        {p.userId}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2 mt-1 flex items-start gap-1">
                      <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                      <span>{p.address || 'Coordinates verified on device'}</span>
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-400 flex items-center gap-1 pt-2 border-t border-slate-100">
                    <Calendar className="w-3 h-3" /> {dt}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detailed Lightbox + Embedded GPS Map */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-2 max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-950 flex items-center justify-center max-h-[60vh] md:max-h-[85vh]">
              <img
                src={resolveAssetUrl(selected.cloudinaryUrl || selected.fileUrl)}
                alt={selected.userName}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="p-6 flex flex-col justify-between overflow-y-auto gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-black text-slate-900">{selected.userName}</h3>
                    <p className="text-xs text-slate-500">
                      Captured {new Date(Number(selected.timestamp)).toLocaleString()}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelected(null)}
                    className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs space-y-1.5">
                  <div>
                    <span className="font-bold text-slate-500">Coordinates:</span>{' '}
                    <span className="font-mono font-bold text-indigo-600">
                      {selected.latitude && selected.longitude
                        ? `${Number(selected.latitude).toFixed(6)}, ${Number(selected.longitude).toFixed(6)}`
                        : 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-500">Accuracy:</span>{' '}
                    {selected.accuracy ? `±${Math.round(selected.accuracy)} meters` : 'N/A'}
                  </div>
                  <div>
                    <span className="font-bold text-slate-500">Address:</span>{' '}
                    {selected.address || 'Coordinates recorded'}
                  </div>
                </div>

                {selected.latitude && selected.longitude && (
                  <div className="mt-4">
                    <OrbitMap
                      center={{
                        latitude: Number(selected.latitude),
                        longitude: Number(selected.longitude),
                      }}
                      zoom={16}
                      markers={[
                        {
                          id: selected.id,
                          latitude: Number(selected.latitude),
                          longitude: Number(selected.longitude),
                          title: selected.userName,
                          subtitle: selected.address || 'Capture Location',
                          color: '#4F46E5',
                        },
                      ]}
                      className="h-52 w-full rounded-2xl overflow-hidden border border-slate-200"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <a
                  href={resolveAssetUrl(selected.cloudinaryUrl || selected.fileUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-50 text-indigo-600 text-xs font-bold hover:bg-indigo-100"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Full Image
                </a>
                <button
                  onClick={() => handleDelete(selected.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Photo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

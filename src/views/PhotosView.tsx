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
          <h1 className="text-xl font-bold text-[#0F1F17] tracking-tight">GPS-Tagged Photos</h1>
          <p className="text-xs text-[#5C7265] mt-0.5">
            Field photos captured offline/online with verified coordinates and street lookup
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white border border-[#D4E2D9] text-xs font-medium text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
            >
              <option value="">All Operators</option>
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
            className="px-3 py-2 rounded-lg bg-white border border-[#D4E2D9] text-xs font-medium text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
          />
          {(dateFilter || (isAdmin && userFilter)) && (
            <button
              onClick={() => {
                setDateFilter('');
                if (isAdmin) setUserFilter('');
              }}
              className="px-3 py-2 rounded-lg bg-[#EFF5F1] border border-[#DCE7E0] text-xs font-medium text-[#4B5E53]"
            >
              Clear
            </button>
          )}
          <button
            onClick={loadPhotos}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {photos.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#DCE7E0] p-14 text-center text-xs text-[#7A8D82]">
          {loading ? 'Loading geotagged photos...' : 'No geotagged photos match your filters.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {photos.map((p) => {
            const imgUrl = resolveAssetUrl(p.cloudinaryUrl || p.fileUrl);
            const dt = p.timestamp ? new Date(Number(p.timestamp)).toLocaleString() : p.date || '';
            return (
              <div
                key={p.id}
                onClick={() => setSelected(p)}
                className="cursor-pointer group bg-white rounded-xl overflow-hidden border border-[#DCE7E0] hover:border-[#15803D] transition flex flex-col"
              >
                <div className="h-44 bg-[#EFF5F1] relative overflow-hidden">
                  <img
                    src={imgUrl}
                    alt={p.userName}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300"
                  />
                  {p.latitude && p.longitude && (
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-white/95 border border-[#DCE7E0] text-[10px] font-mono font-semibold text-[#15803D] tabular-nums">
                      {Number(p.latitude).toFixed(5)}, {Number(p.longitude).toFixed(5)}
                    </span>
                  )}
                </div>
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#0F1F17] truncate">{p.userName}</p>
                      <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-[#EFF5F1] text-[#4B5E53]">
                        {p.userId}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5C7265] line-clamp-2 mt-1 flex items-start gap-1">
                      <MapPin className="w-3 h-3 text-[#15803D] shrink-0 mt-0.5" />
                      <span>{p.address || 'Coordinates verified on capture'}</span>
                    </p>
                  </div>
                  <p className="text-[11px] text-[#7A8D82] flex items-center gap-1 pt-2 border-t border-[#EBF2EE] tabular-nums">
                    <Calendar className="w-3 h-3" /> {dt}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Photo & Location Inspector Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-[#0F1F17]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#DCE7E0] max-w-4xl w-full overflow-hidden shadow-xl grid grid-cols-1 md:grid-cols-2 max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0F1F17] flex items-center justify-center max-h-[55vh] md:max-h-[85vh]">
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
                    <h3 className="text-base font-bold text-[#0F1F17]">{selected.userName}</h3>
                    <p className="text-xs text-[#64786C] tabular-nums">
                      Captured {new Date(Number(selected.timestamp)).toLocaleString()}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelected(null)}
                    className="p-1.5 rounded-lg border border-[#DCE7E0] text-[#4B5E53] hover:bg-[#EFF5F1]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-4 p-3.5 rounded-lg bg-[#F6FAF7] border border-[#DCE7E0] text-xs space-y-1.5">
                  <div>
                    <span className="font-semibold text-[#4B5E53]">Coordinates:</span>{' '}
                    <span className="font-mono font-semibold text-[#15803D] tabular-nums">
                      {selected.latitude && selected.longitude
                        ? `${Number(selected.latitude).toFixed(6)}, ${Number(selected.longitude).toFixed(6)}`
                        : 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#4B5E53]">Accuracy:</span>{' '}
                    <span className="tabular-nums">
                      {selected.accuracy ? `±${Math.round(selected.accuracy)} meters` : 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#4B5E53]">Address:</span>{' '}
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
                          color: '#15803D',
                        },
                      ]}
                      className="h-52 w-full rounded-lg overflow-hidden border border-[#DCE7E0]"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#E7EFEA]">
                <a
                  href={resolveAssetUrl(selected.cloudinaryUrl || selected.fileUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EAF5EE] border border-[#C6E4D0] text-[#14532D] text-xs font-semibold hover:bg-[#DCFCE7]"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Full Resolution
                </a>
                <button
                  onClick={() => handleDelete(selected.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-semibold hover:bg-[#FEE2E2]"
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

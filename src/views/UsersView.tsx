import React, { useEffect, useState } from 'react';
import { UserPlus, Edit3, Trash2, Search, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { OrbitUser } from '../types/orbit';

export const UsersView: React.FC = () => {
  const [users, setUsers] = useState<OrbitUser[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OrbitUser | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'EMPLOYEE' | 'ADMIN'>('EMPLOYEE');
  const [mode, setMode] = useState<'FIELD' | 'OFFICE'>('FIELD');
  const [location, setLocation] = useState('');
  const [phoneNo, setPhoneNo] = useState('');

  const loadUsers = async () => {
    const list = await apiRequest<OrbitUser[]>('/employees');
    setUsers(Array.isArray(list) ? list : []);
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const openModal = (u?: OrbitUser) => {
    setEditing(u || null);
    setName(u?.name || '');
    setEmail(u?.email || '');
    setPassword('');
    setRole(String(u?.role || 'EMPLOYEE').toUpperCase() === 'ADMIN' ? 'ADMIN' : 'EMPLOYEE');
    setMode(String(u?.jobTitle || 'FIELD').toUpperCase().includes('OFFICE') ? 'OFFICE' : 'FIELD');
    setLocation(u?.location || '');
    setPhoneNo(u?.phoneNo || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: any = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        jobTitle: mode,
        designation: mode,
        location: location.trim(),
        phoneNo: phoneNo.trim(),
      };
      if (password.trim()) payload.password = password.trim();

      if (editing) {
        await apiRequest(`/employees/${editing.id}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/employees', { method: 'POST', body: payload });
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: OrbitUser) => {
    if (!window.confirm(`Delete user ${u.name} (${u.id})?`)) return;
    try {
      await apiRequest(`/employees/${u.id}`, { method: 'DELETE' });
      loadUsers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F1F17] tracking-tight">Team Directory</h1>
          <p className="text-xs text-[#5C7265] mt-0.5">
            Provision field accounts, default tracking modes, and administrator access
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#7A8D82] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search name, email or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-2 rounded-lg bg-white border border-[#D4E2D9] text-xs text-[#0F1F17] w-56 focus:outline-none focus:border-[#15803D]"
            />
          </div>
          <button
            onClick={() => openModal()}
            className="px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <UserPlus className="w-3.5 h-3.5" /> Add User
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#DCE7E0] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F3F8F5] border-b border-[#DCE7E0] text-[11px] font-semibold uppercase tracking-wider text-[#5C7265]">
                <th className="py-3 px-5">User ID</th>
                <th className="py-3 px-5">Operator</th>
                <th className="py-3 px-5">Role</th>
                <th className="py-3 px-5">Default Mode</th>
                <th className="py-3 px-5">Base Location</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF2EE] text-xs">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-[#F9FCFA] transition-colors">
                  <td className="py-3 px-5 font-mono font-semibold text-[#15803D]">{u.id}</td>
                  <td className="py-3 px-5">
                    <div className="font-semibold text-[#0F1F17]">{u.name}</div>
                    <div className="text-[11px] text-[#64786C]">{u.email}</div>
                  </td>
                  <td className="py-3 px-5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        u.role === 'ADMIN'
                          ? 'bg-[#DCFCE7] text-[#14532D]'
                          : 'bg-[#EFF5F1] text-[#4B5E53]'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="py-3 px-5 font-medium text-[#2F4438]">
                    {u.jobTitle || 'FIELD'}
                  </td>
                  <td className="py-3 px-5 text-[#5C7265]">{u.location || '-'}</td>
                  <td className="py-3 px-5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => openModal(u)}
                        className="p-1.5 rounded-lg border border-[#DCE7E0] text-[#3B4E43] hover:bg-[#EAF5EE] hover:text-[#15803D]"
                        title="Edit user"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(u)}
                        className="p-1.5 rounded-lg border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2]"
                        title="Delete user"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F1F17]/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#DCE7E0] max-w-md w-full p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#0F1F17]">
                {editing ? 'Edit Operator Account' : 'Create Operator Account'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg border border-[#DCE7E0] text-[#5C7265]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#4B5E53] mb-1">Full Name *</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5E53] mb-1">Email *</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5E53] mb-1">
                  {editing ? 'New Password (optional)' : 'Initial Password *'}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required={!editing}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4B5E53] mb-1">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'EMPLOYEE' | 'ADMIN')}
                    className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
                  >
                    <option value="EMPLOYEE">Field Operator</option>
                    <option value="ADMIN">Administrator</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B5E53] mb-1">Default Mode</label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as 'FIELD' | 'OFFICE')}
                    className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
                  >
                    <option value="FIELD">Field (GPS)</option>
                    <option value="OFFICE">Office (Geofence)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4B5E53] mb-1">Base Location</label>
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="City / Hub"
                    className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B5E53] mb-1">Phone</label>
                  <input
                    value={phoneNo}
                    onChange={(e) => setPhoneNo(e.target.value)}
                    placeholder="+1 555..."
                    className="w-full px-3 py-2 rounded-lg bg-[#FAFCFB] border border-[#D4E2D9] text-xs text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold mt-2 transition"
              >
                {saving ? 'Saving...' : editing ? 'Update Account' : 'Create Account'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { Lock, Mail, Server, ArrowRight, CheckCircle2, AlertCircle, MapPin, Camera, ShieldCheck } from 'lucide-react';
import { apiRequest, getApiBaseUrl, saveSession, setCustomApiUrl } from '../api/client';
import { OrbitUser } from '../types/orbit';

interface LoginViewProps {
  onLoginSuccess: (user: OrbitUser) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [serverInput, setServerInput] = useState(getApiBaseUrl());
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (serverInput.trim() !== getApiBaseUrl()) {
        setCustomApiUrl(serverInput);
      }
      const data = await apiRequest<{ token: string; user: OrbitUser }>('/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      saveSession(data.token, data.user);
      onLoginSuccess(data.user);
    } catch (err: any) {
      setError(err.message || 'Unable to sign in. Check your credentials and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6FAF7] grid grid-cols-1 lg:grid-cols-12">
      {/* Editorial Light-Sage Information Panel */}
      <div className="hidden lg:flex lg:col-span-6 bg-[#ECF5EF] border-r border-[#D6E6DC] p-12 flex-col justify-between">
        <div className="flex items-center gap-3">
          <img
            src="./orbit-logo.png"
            alt="Orbit"
            className="w-9 h-9 rounded-lg border border-[#C6E4D0]"
          />
          <div>
            <div className="text-sm font-bold text-[#0F1F17]">Orbit Operations</div>
            <div className="text-[11px] text-[#567060]">Field Telemetry &amp; Geo-Verification</div>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#CFE3D6] text-xs font-semibold text-[#15803D]">
            Live Field Visibility Platform
          </div>
          <h1 className="text-3xl font-bold text-[#0F1F17] tracking-tight leading-tight">
            Monitor field routes, geofence sessions, and GPS-verified photo logs in one place.
          </h1>
          <p className="text-sm text-[#4B5E53] leading-relaxed">
            Built for reliable cellular/GPS breadcrumb tracking and offline-first field photo capture across mobile teams.
          </p>

          <div className="space-y-3 pt-2">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/80 border border-[#DCE7E0]">
              <MapPin className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[#0F1F17]">Real-Time Fleet &amp; Route Replay</div>
                <div className="text-[11px] text-[#5C7265]">Audit daily paths with accuracy filtering and distance summaries.</div>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/80 border border-[#DCE7E0]">
              <Camera className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[#0F1F17]">Timestamped Geo-Photo Verification</div>
                <div className="text-[11px] text-[#5C7265]">Inspect uploaded site photos pinned alongside coordinates.</div>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/80 border border-[#DCE7E0]">
              <ShieldCheck className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[#0F1F17]">Geofence Perimeters &amp; Remote Policy</div>
                <div className="text-[11px] text-[#5C7265]">Configure office boundaries and sampling intervals remotely.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-[#6B8073]">
          Orbit Web Dashboard &bull; Connected to MongoDB Cloud Backend
        </div>
      </div>

      {/* Sign-In Form Surface */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12 bg-white">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2.5 lg:hidden mb-8">
            <img src="./orbit-logo.png" alt="Orbit" className="w-9 h-9 rounded-lg border border-[#DCE7E0]" />
            <div>
              <div className="text-base font-bold text-[#0F1F17]">Orbit</div>
              <div className="text-xs text-[#5C7265]">Operations Console</div>
            </div>
          </div>

          <h2 className="text-2xl font-bold text-[#0F1F17] tracking-tight">Sign in</h2>
          <p className="text-sm text-[#5C7265] mt-1 mb-7">
            Enter your Orbit workspace credentials to view telemetry data.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#3B4E43] mb-1.5">
                Work Email or User ID
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#73857A] absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@orbit.app"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 bg-[#FAFCFB] border border-[#D4E2D9] rounded-lg text-sm text-[#0F1F17] placeholder-[#8DA095] focus:outline-none focus:border-[#15803D] focus:ring-2 focus:ring-[#DCFCE7]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3B4E43] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#73857A] absolute left-3.5 top-3" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 bg-[#FAFCFB] border border-[#D4E2D9] rounded-lg text-sm text-[#0F1F17] placeholder-[#8DA095] focus:outline-none focus:border-[#15803D] focus:ring-2 focus:ring-[#DCFCE7]"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs rounded-lg p-3">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
            >
              <span>{loading ? 'Signing in...' : 'Continue to Dashboard'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E7EFEA]">
            <button
              type="button"
              onClick={() => setShowServerConfig((v) => !v)}
              className="w-full flex items-center justify-between text-xs text-[#5C7265] hover:text-[#15803D] transition"
            >
              <span className="flex items-center gap-1.5 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                <span className="truncate font-mono text-[11px]">{getApiBaseUrl()}</span>
              </span>
              <span className="font-medium underline ml-2 shrink-0">Edit URL</span>
            </button>

            {showServerConfig && (
              <div className="mt-3 relative">
                <Server className="w-3.5 h-3.5 text-[#73857A] absolute left-3 top-2.5" />
                <input
                  type="url"
                  value={serverInput}
                  onChange={(e) => setServerInput(e.target.value)}
                  placeholder="https://orbit-backend-j2rw.onrender.com/api"
                  className="w-full pl-8 pr-3 py-2 bg-[#FAFCFB] border border-[#D4E2D9] rounded-lg text-xs font-mono text-[#0F1F17] focus:outline-none focus:border-[#15803D]"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

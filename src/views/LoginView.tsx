import React, { useState } from 'react';
import { Lock, Mail, Server, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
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
      setError(err.message || 'Unable to authenticate with Orbit backend.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060B16] flex items-center justify-center p-6 relative overflow-hidden">
      {/* Ambient Aerospace Glow */}
      <div className="absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-indigo-600/20 blur-[120px] pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-[520px] h-[520px] rounded-full bg-cyan-500/15 blur-[120px] pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        <div className="flex flex-col items-center text-center mb-8">
          <img
            src="./orbit-logo.png"
            alt="Orbit Logo"
            className="w-20 h-20 rounded-2xl shadow-2xl shadow-indigo-500/30 mb-4 border border-slate-800"
          />
          <span className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-cyan-400">
            Enterprise Telemetry Suite
          </span>
          <h1 className="text-3xl font-black text-white tracking-tight mt-1">Orbit Command</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live Field Route Tracking &amp; GPS-Tagged Photo Dashboard
          </p>
        </div>

        <div className="bg-[#0B1224]/95 backdrop-blur-xl border border-slate-800 rounded-3xl p-7 shadow-2xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Email or User ID
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@orbit.app"
                  required
                  className="w-full pl-10 pr-4 py-3 bg-[#060B16] border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full pl-10 pr-4 py-3 bg-[#060B16] border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs rounded-xl p-3">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-indigo-600/25"
            >
              {loading ? (
                <span>Connecting to Orbit Cloud...</span>
              ) : (
                <>
                  <span>Sign In to Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setShowServerConfig((v) => !v)}
              className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-cyan-400 transition"
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                Backend: {getApiBaseUrl()}
              </span>
              <span className="underline">Change</span>
            </button>

            {showServerConfig && (
              <div className="mt-3">
                <div className="relative">
                  <Server className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
                  <input
                    type="url"
                    value={serverInput}
                    onChange={(e) => setServerInput(e.target.value)}
                    placeholder="https://orbit-backend-j2rw.onrender.com/api"
                    className="w-full pl-9 pr-3 py-2 bg-[#060B16] border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

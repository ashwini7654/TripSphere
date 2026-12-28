'use client';

import { useState } from 'react';
import { Building2, Compass, Headset, Shield, X } from 'lucide-react';
import { useAuth } from './AuthContext';

export function AuthModal() {
  const { isModalOpen, modalTab, openAuthModal, closeAuthModal, login, register, quickDemoLogin } =
    useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [registerRole, setRegisterRole] = useState<'TRAVELER' | 'PROPERTY_MANAGER'>('TRAVELER');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isModalOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (modalTab === 'login') {
        await login(email, password);
      } else {
        await register({
          fullName,
          email,
          password,
          phone: phone || undefined,
          role: registerRole,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close modal"
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-5 flex gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setError(null);
              openAuthModal('login');
            }}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
              modalTab === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              openAuthModal('register');
            }}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
              modalTab === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {modalTab === 'register' && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  I am joining as
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRegisterRole('TRAVELER')}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                      registerRole === 'TRAVELER'
                        ? 'border-sky-600 bg-sky-50 text-sky-900'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <Compass className="mb-1 h-4 w-4 text-sky-600" />
                    <span className="text-xs font-bold">Traveler</span>
                    <span className="text-[11px] text-slate-500">Search &amp; book hotels</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegisterRole('PROPERTY_MANAGER')}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                      registerRole === 'PROPERTY_MANAGER'
                        ? 'border-amber-600 bg-amber-50 text-amber-900'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <Building2 className="mb-1 h-4 w-4 text-amber-600" />
                    <span className="text-xs font-bold">Property Manager</span>
                    <span className="text-[11px] text-slate-500">Add hotels &amp; rooms</span>
                  </button>
                </div>
              </div>

              <input
                required
                placeholder="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-sky-500"
              />
            </>
          )}

          <input
            required
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-sky-500"
          />

          <input
            required
            type="password"
            minLength={8}
            placeholder="Password (min 8 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-sky-500"
          />

          {modalTab === 'register' && (
            <input
              placeholder="Phone (optional)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-sky-500"
            />
          )}

          {error && <p className="rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-700 disabled:opacity-60"
          >
            {loading
              ? 'Please wait...'
              : modalTab === 'login'
                ? 'Sign In'
                : `Create ${registerRole === 'PROPERTY_MANAGER' ? 'Property Manager' : 'Traveler'} Account`}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Instant Sandbox Role Sign-In
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => quickDemoLogin('TRAVELER')}
              className="flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
            >
              <Compass className="h-3.5 w-3.5" /> Traveler
            </button>
            <button
              type="button"
              onClick={() => quickDemoLogin('PROPERTY_MANAGER')}
              className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <Building2 className="h-3.5 w-3.5" /> Hotel Staff
            </button>
            <button
              type="button"
              onClick={() => quickDemoLogin('SUPPORT_AGENT')}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Headset className="h-3.5 w-3.5" /> Support Agent
            </button>
            <button
              type="button"
              onClick={() => quickDemoLogin('ADMIN')}
              className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Shield className="h-3.5 w-3.5" /> Platform Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

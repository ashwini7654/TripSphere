'use client';

import { useEffect, useState } from 'react';
import { Headset, Search, Unlock } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';

interface SupportReservation {
  id: string;
  bookingCode: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  totalAmountCents: number;
  currency: string;
  property: { name: string; city: string };
  roomType: { name: string };
}

interface HoldItem {
  id: string;
  status: string;
  units: number;
  expiresAt: string;
  user: { fullName: string; email: string };
  roomType: { name: string; property: { name: string; city: string } };
}

export default function SupportDeskPage() {
  const { user, token, openAuthModal } = useAuth();
  const [reservations, setReservations] = useState<SupportReservation[]>([]);
  const [holds, setHolds] = useState<HoldItem[]>([]);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAuthorized = Boolean(
    token && (user?.role === 'SUPPORT_AGENT' || user?.role === 'ADMIN')
  );

  async function loadSupportData() {
    if (!isAuthorized || !token) return;
    setError(null);
    try {
      const [resvRes, holdsRes] = await Promise.all([
        apiFetch<SupportReservation[]>('/reservations', { token }),
        apiFetch<HoldItem[]>('/holds', { token }),
      ]);
      setReservations(resvRes.data);
      setHolds(holdsRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load support desk data');
    }
  }

  useEffect(() => {
    loadSupportData();
  }, [token, user?.role]);

  async function handleSupportCancel(id: string, bookingCode: string) {
    if (!token) return;
    setMessage(null);
    await apiFetch(`/reservations/${id}/cancel`, {
      method: 'POST',
      token,
      body: JSON.stringify({ reason: 'Cancelled by Booking Support Agent' }),
    });
    setMessage(`Processed support cancellation & refund check for ${bookingCode}`);
    await loadSupportData();
  }

  async function handleReleaseHold(holdId: string) {
    if (!token) return;
    setMessage(null);
    await apiFetch(`/holds/${holdId}/release`, {
      method: 'POST',
      token,
    });
    setMessage(`Released inventory hold ${holdId}`);
    await loadSupportData();
  }

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Headset className="mx-auto h-10 w-10 text-emerald-700" />
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">Booking Support Desk</h1>
        <p className="mt-1 text-sm text-slate-500">
          Sign in with a Support Agent or Administrator account to assist travelers and manage holds.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Sign In
        </button>
      </div>
    );
  }

  const filtered = reservations.filter(
    (r) =>
      r.bookingCode.toLowerCase().includes(query.toLowerCase()) ||
      r.property.name.toLowerCase().includes(query.toLowerCase()) ||
      r.status.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <Headset className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Booking Support Desk</h1>
            <p className="text-sm text-slate-500">
              Booking Support Agent workspace — assist travelers with cancellations, refunds, and stuck holds.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            placeholder="Filter by booking code, hotel, status..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-64 text-sm outline-none"
          />
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">{error}</div>
      )}

      {/* All Reservations */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Booking Code</th>
              <th className="px-4 py-3">Property &amp; Room</th>
              <th className="px-4 py-3">Dates</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3 text-right">Agent Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-mono text-xs font-bold text-sky-700">{r.bookingCode}</td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{r.property.name}</p>
                  <p className="text-xs text-slate-500">
                    {r.roomType.name} · {r.property.city}
                  </p>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {r.checkInDate.slice(0, 10)} → {r.checkOutDate.slice(0, 10)}
                </td>
                <td className="px-4 py-3 text-xs font-semibold">{r.status}</td>
                <td className="px-4 py-3 font-semibold">
                  ${(r.totalAmountCents / 100).toFixed(2)} {r.currency}
                </td>
                <td className="px-4 py-3 text-right">
                  {(r.status === 'CONFIRMED' || r.status === 'PENDING_PAYMENT') && (
                    <button
                      type="button"
                      onClick={() => handleSupportCancel(r.id, r.bookingCode)}
                      className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Cancel &amp; Refund
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Inventory Holds */}
      <div>
        <h2 className="mb-3 text-lg font-bold text-slate-900">Recent Inventory Holds ({holds.length})</h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Property &amp; Room</th>
                <th className="px-4 py-3">Traveler</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Expires At</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {holds.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{h.roomType.property.name}</p>
                    <p className="text-xs text-slate-500">
                      {h.roomType.name} ({h.units} unit)
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {h.user.fullName} ({h.user.email})
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">{h.status}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(h.expiresAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {h.status === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => handleReleaseHold(h.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                      >
                        <Unlock className="h-3.5 w-3.5" /> Release Hold
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

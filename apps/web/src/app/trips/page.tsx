'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, MapPin, Ticket } from 'lucide-react';
import { apiFetch, getHotelImage } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';

interface ReservationItem {
  id: string;
  bookingCode: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  totalAmountCents: number;
  currency: string;
  property: { name: string; city: string; country: string };
  roomType: { name: string };
}

export default function TripsPage() {
  const { token, openAuthModal } = useAuth();
  const [trips, setTrips] = useState<ReservationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadTrips() {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ReservationItem[]>('/reservations', { token });
      setTrips(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load trips');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTrips();
  }, [token]);

  async function handleCancel(id: string) {
    if (!token) return;
    await apiFetch(`/reservations/${id}/cancel`, {
      method: 'POST',
      token,
      body: JSON.stringify({ reason: 'Cancelled from traveler itinerary' }),
    });
    await loadTrips();
  }

  if (!token) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Ticket className="mx-auto h-10 w-10 text-teal-700" />
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">Sign in to view your trips</h1>
        <p className="mt-1 text-sm text-slate-500">
          Access your upcoming reservations, check-in details, and cancellation options.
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

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">My Trips &amp; Itineraries</h1>
          <p className="text-sm text-slate-500">Manage upcoming hotel stays, confirmations, and refunds.</p>
        </div>
        <Link
          href="/"
          className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
        >
          + Book Another Stay
        </Link>
      </div>

      {error && <p className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      ) : trips.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Ticket className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-base font-semibold text-slate-800">No reservations yet</p>
          <p className="mt-1 text-sm text-slate-500">Explore stays and book your first trip in one click.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {trips.map((trip) => (
            <div
              key={trip.id}
              className="flex flex-col justify-between gap-4 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-4">
                <img
                  src={getHotelImage(trip.property.city)}
                  alt={trip.property.name}
                  className="h-20 w-28 shrink-0 rounded-xl object-cover"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-sky-50 px-2 py-0.5 font-mono text-xs font-bold text-sky-700">
                      {trip.bookingCode}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        trip.status === 'CONFIRMED'
                          ? 'bg-emerald-50 text-emerald-700'
                          : trip.status === 'REFUNDED' || trip.status === 'CANCELLED'
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {trip.status}
                    </span>
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">{trip.property.name}</h2>
                  <p className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {trip.property.city}, {trip.property.country}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" /> {trip.checkInDate.slice(0, 10)} →{' '}
                      {trip.checkOutDate.slice(0, 10)}
                    </span>
                    <span>· {trip.roomType.name}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <div className="text-right">
                  <p className="text-[11px] font-medium uppercase text-slate-400">Total</p>
                  <p className="text-lg font-extrabold text-slate-900">
                    ${(trip.totalAmountCents / 100).toFixed(2)}{' '}
                    <span className="text-xs font-normal text-slate-500">{trip.currency}</span>
                  </p>
                </div>
                {(trip.status === 'CONFIRMED' || trip.status === 'PENDING_PAYMENT') && (
                  <button
                    type="button"
                    onClick={() => handleCancel(trip.id)}
                    className="rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                  >
                    Cancel Booking
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

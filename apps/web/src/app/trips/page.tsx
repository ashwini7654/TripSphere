'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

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
  const [trips, setTrips] = useState<ReservationItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function loadTrips() {
    const token = localStorage.getItem('tripsphere_token') || '';
    if (!token) {
      setError('Sign in on the Search Stays page to view your trips.');
      return;
    }
    try {
      const res = await apiFetch<ReservationItem[]>('/reservations', { token });
      setTrips(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load trips');
    }
  }

  useEffect(() => {
    loadTrips();
  }, []);

  async function handleCancel(id: string) {
    const token = localStorage.getItem('tripsphere_token') || '';
    await apiFetch(`/reservations/${id}/cancel`, {
      method: 'POST',
      token,
      body: JSON.stringify({ reason: 'Cancelled from traveler itinerary' }),
    });
    await loadTrips();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">My Trips & Itineraries</h1>
      {error && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{error}</p>}
      <div className="space-y-3">
        {trips.map((trip) => (
          <div
            key={trip.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-700">
                {trip.bookingCode} · {trip.status}
              </p>
              <h2 className="text-lg font-bold text-slate-900">{trip.property.name}</h2>
              <p className="text-sm text-slate-600">
                {trip.roomType.name} · {trip.checkInDate.slice(0, 10)} → {trip.checkOutDate.slice(0, 10)}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-base font-bold text-slate-900">
                ${(trip.totalAmountCents / 100).toFixed(2)} {trip.currency}
              </span>
              {(trip.status === 'CONFIRMED' || trip.status === 'PENDING_PAYMENT') && (
                <button
                  type="button"
                  onClick={() => handleCancel(trip.id)}
                  className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  Cancel Booking
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

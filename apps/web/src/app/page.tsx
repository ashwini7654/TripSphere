'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';

interface RoomType {
  id: string;
  name: string;
  description: string;
  maxGuests: number;
  basePriceCents: number;
  currency: string;
  totalUnits: number;
}

interface Property {
  id: string;
  name: string;
  city: string;
  country: string;
  description: string;
  starRating: number;
  cancellationPolicy: string;
  amenities: string[];
  roomTypes: RoomType[];
}

export default function HomePage() {
  const [city, setCity] = useState('');
  const [guests, setGuests] = useState(2);
  const [checkIn, setCheckIn] = useState('2026-06-10');
  const [checkOut, setCheckOut] = useState('2026-06-13');
  const [token, setToken] = useState<string>('');
  const [email, setEmail] = useState('traveler@tripsphere.local');
  const [password, setPassword] = useState('TripSphere!2026');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['properties', city, guests],
    queryFn: () =>
      apiFetch<Property[]>(
        `/properties?city=${encodeURIComponent(city)}&guests=${guests}&checkIn=${checkIn}&checkOut=${checkOut}`
      ),
  });

  async function handleLogin() {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ accessToken: string; user: { fullName: string } }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(res.data.accessToken);
      localStorage.setItem('tripsphere_token', res.data.accessToken);
      setStatusMsg(`Signed in as ${res.data.user.fullName}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Login failed');
    }
  }

  async function handleBookRoom(roomTypeId: string) {
    setErrorMsg(null);
    setStatusMsg(null);
    const activeToken = token || localStorage.getItem('tripsphere_token') || '';
    if (!activeToken) {
      setErrorMsg('Please sign in first to hold & reserve a room.');
      return;
    }

    try {
      const holdRes = await apiFetch<{ id: string }>('/holds', {
        method: 'POST',
        token: activeToken,
        body: JSON.stringify({
          roomTypeId,
          checkInDate: checkIn,
          checkOutDate: checkOut,
          units: 1,
          idempotencyKey: `hold_${roomTypeId}_${Date.now()}`,
        }),
      });

      const resvRes = await apiFetch<{ id: string; bookingCode: string; totalAmountCents: number }>(
        '/reservations',
        {
          method: 'POST',
          token: activeToken,
          body: JSON.stringify({
            holdId: holdRes.data.id,
            guestsCount: guests,
            idempotencyKey: `resv_${holdRes.data.id}`,
            guests: [{ fullName: 'Primary Traveler', email }],
          }),
        }
      );

      const paidRes = await apiFetch<{ bookingCode: string; status: string }>(
        `/reservations/${resvRes.data.id}/pay`,
        {
          method: 'POST',
          token: activeToken,
          body: JSON.stringify({ simulateOutcome: 'SUCCEEDED' }),
        }
      );

      setStatusMsg(
        `Confirmed! Booking code: ${paidRes.data.bookingCode} (${paidRes.data.status}). View in My Trips.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Booking failed');
    }
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Find your next stay</h1>
        <p className="mt-1 text-sm text-slate-600">
          Real-time inventory holds, transparent pricing, and instant sandbox checkout.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-5">
          <input
            aria-label="Destination city"
            placeholder="Destination (e.g. Goa, Kyoto)"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            aria-label="Check-in date"
            type="date"
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            aria-label="Check-out date"
            type="date"
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            aria-label="Guests"
            type="number"
            min={1}
            max={10}
            value={guests}
            onChange={(e) => setGuests(Number(e.target.value))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800"
          >
            Search
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-sm">
          <input
            aria-label="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded border border-slate-300 px-2.5 py-1.5"
          />
          <input
            aria-label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded border border-slate-300 px-2.5 py-1.5"
          />
          <button
            type="button"
            onClick={handleLogin}
            className="rounded bg-slate-800 px-3 py-1.5 font-medium text-white hover:bg-slate-900"
          >
            Sign In (Sandbox)
          </button>
        </div>

        {statusMsg && (
          <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{statusMsg}</div>
        )}
        {errorMsg && (
          <div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{errorMsg}</div>
        )}
      </section>

      <section className="space-y-4">
        {isLoading && <p className="text-sm text-slate-500">Loading available properties...</p>}
        {!isLoading && (!data?.data || data.data.length === 0) && (
          <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            No properties matched your search criteria.
          </p>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {data?.data.map((prop) => (
            <article key={prop.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{prop.name}</h2>
                  <p className="text-sm text-slate-500">
                    {prop.city}, {prop.country}
                  </p>
                </div>
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                  ★ {prop.starRating.toFixed(1)}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-600">{prop.description}</p>
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                {prop.roomTypes.map((room) => (
                  <div key={room.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{room.name}</p>
                      <p className="text-xs text-slate-500">
                        Up to {room.maxGuests} guests · ${(room.basePriceCents / 100).toFixed(2)}/night
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBookRoom(room.id)}
                      className="rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                    >
                      Hold & Book
                    </button>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

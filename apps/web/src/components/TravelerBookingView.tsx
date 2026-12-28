'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { addDaysIso, apiFetch, getHotelImage } from '@/lib/api';
import { useAuth } from './AuthContext';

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
  slug: string;
  city: string;
  country: string;
  address: string;
  description: string;
  starRating: number;
  imageUrl?: string | null;
  cancellationPolicy: string;
  amenities: string[];
  roomTypes: RoomType[];
}

interface PriceQuote {
  nights: number;
  roomSubtotalCents: number;
  occupancySurchargeCents: number;
  discountAmountCents: number;
  taxAmountCents: number;
  totalAmountCents: number;
  currency: string;
}

const QUICK_DESTINATIONS = ['All Stays', 'Goa', 'Kyoto', 'Zermatt', 'Paris', 'Bali', 'Dubai', 'Santorini'];

export function TravelerBookingView() {
  const { user, token, openAuthModal } = useAuth();

  const [city, setCity] = useState('');
  const [guests, setGuests] = useState(2);
  const [checkIn, setCheckIn] = useState(() => addDaysIso(1));
  const [checkOut, setCheckOut] = useState(() => addDaysIso(4));
  const [maxPriceDollars, setMaxPriceDollars] = useState<number>(700);
  const [minStars, setMinStars] = useState<number>(0);
  const [selectedAmenity, setSelectedAmenity] = useState<string | null>(null);

  // Checkout Modal State
  const [selectedRoom, setSelectedRoom] = useState<{ property: Property; room: RoomType } | null>(null);
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number>(900);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [cardLast4, setCardLast4] = useState('4242');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<{
    bookingCode: string;
    status: string;
    propertyName: string;
    roomName: string;
    totalAmountCents: number;
    currency: string;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setGuestName(user.fullName);
      setGuestEmail(user.email);
    }
  }, [user]);

  useEffect(() => {
    if (!selectedRoom) return;
    setHoldSecondsLeft(900);
    const id = setInterval(() => {
      setHoldSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [selectedRoom]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['properties', city, guests],
    queryFn: () =>
      apiFetch<Property[]>(
        `/properties?city=${encodeURIComponent(city)}&guests=${guests}&checkIn=${checkIn}&checkOut=${checkOut}`
      ),
  });

  const filteredProperties = useMemo(() => {
    const list = data?.data ?? [];
    return list
      .filter((p) => p.starRating >= minStars)
      .filter((p) =>
        selectedAmenity
          ? p.amenities.some((a) => a.toLowerCase() === selectedAmenity.toLowerCase())
          : true
      )
      .map((p) => ({
        ...p,
        roomTypes: p.roomTypes.filter((r) => r.basePriceCents <= maxPriceDollars * 100),
      }))
      .filter((p) => p.roomTypes.length > 0);
  }, [data?.data, minStars, selectedAmenity, maxPriceDollars]);

  const nights = useMemo(() => {
    const s = new Date(`${checkIn}T00:00:00Z`).getTime();
    const e = new Date(`${checkOut}T00:00:00Z`).getTime();
    return Math.max(1, Math.round((e - s) / 86400000));
  }, [checkIn, checkOut]);

  async function openCheckout(property: Property, room: RoomType) {
    setSelectedRoom({ property, room });
    setCheckoutError(null);
    setQuote(null);
    try {
      const res = await apiFetch<PriceQuote>('/properties/quote', {
        method: 'POST',
        body: JSON.stringify({
          roomTypeId: room.id,
          checkInDate: checkIn,
          checkOutDate: checkOut,
          units: 1,
          guestsCount: Math.min(guests, room.maxGuests),
        }),
      });
      setQuote(res.data);
    } catch {
      // ignore; fallback display uses basePriceCents
    }
  }

  async function handleCompleteCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRoom) return;
    if (!token) {
      openAuthModal('login');
      return;
    }

    setCheckoutLoading(true);
    setCheckoutError(null);
    try {
      const holdRes = await apiFetch<{ id: string }>('/holds', {
        method: 'POST',
        token,
        body: JSON.stringify({
          roomTypeId: selectedRoom.room.id,
          checkInDate: checkIn,
          checkOutDate: checkOut,
          units: 1,
          idempotencyKey: `hold_${selectedRoom.room.id}_${Date.now()}`,
        }),
      });

      const resvRes = await apiFetch<{
        id: string;
        bookingCode: string;
        totalAmountCents: number;
        currency: string;
      }>('/reservations', {
        method: 'POST',
        token,
        body: JSON.stringify({
          holdId: holdRes.data.id,
          guestsCount: Math.min(guests, selectedRoom.room.maxGuests),
          idempotencyKey: `resv_${holdRes.data.id}`,
          guests: [
            {
              fullName: guestName || user?.fullName || 'Guest Traveler',
              email: guestEmail || user?.email || 'guest@tripsphere.local',
            },
          ],
        }),
      });

      const paidRes = await apiFetch<{
        bookingCode: string;
        status: string;
        totalAmountCents: number;
        currency: string;
      }>(`/reservations/${resvRes.data.id}/pay`, {
        method: 'POST',
        token,
        body: JSON.stringify({ simulateOutcome: 'SUCCEEDED' }),
      });

      setConfirmedBooking({
        bookingCode: paidRes.data.bookingCode,
        status: paidRes.data.status,
        propertyName: selectedRoom.property.name,
        roomName: selectedRoom.room.name,
        totalAmountCents: paidRes.data.totalAmountCents,
        currency: paidRes.data.currency,
      });
      setSelectedRoom(null);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setCheckoutLoading(false);
    }
  }

  return (
    <div>
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 pb-20 pt-12 text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-teal-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-amber-500/10 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-medium text-teal-200 backdrop-blur">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>
                  {user
                    ? `Welcome back, ${user.fullName} · Curated stays with instant confirmation`
                    : 'Verified Availability · Best Rate Guarantee · Instant Confirmation'}
                </span>
              </div>

              <h1 className="mt-4 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-5xl">
                Find your next extraordinary stay
              </h1>
              <p className="mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
                Explore handpicked resorts, boutique ryokans, and alpine lodges with real-time room
                availability and transparent pricing.
              </p>
            </div>

            {!user && (
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-sm backdrop-blur-md">
                <p className="font-semibold text-white">List your property or manage trips</p>
                <p className="mt-0.5 text-xs text-slate-300">
                  Join TripSphere as a Traveler or Property Manager in seconds.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => openAuthModal('register')}
                    className="rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-500"
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="rounded-xl border border-white/25 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    Sign In
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Floating Search & Filter Bar */}
      <section className="relative z-10 mx-auto -mt-12 max-w-7xl px-4 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/5 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Destination
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-sky-500 focus-within:bg-white">
                <MapPin className="h-4 w-4 text-sky-600" />
                <input
                  aria-label="Destination city"
                  placeholder="Goa, Kyoto, Zermatt, Paris, Bali, Dubai..."
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Check-in
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                <Calendar className="h-4 w-4 text-sky-600" />
                <input
                  aria-label="Check-in date"
                  type="date"
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="w-full bg-transparent text-sm text-slate-900 outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Check-out
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                <Calendar className="h-4 w-4 text-sky-600" />
                <input
                  aria-label="Check-out date"
                  type="date"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full bg-transparent text-sm text-slate-900 outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-2 flex flex-col justify-end">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Guests
              </label>
              <div className="flex items-center gap-2">
                <div className="flex w-20 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5">
                  <Users className="h-4 w-4 shrink-0 text-sky-600" />
                  <input
                    aria-label="Guests"
                    type="number"
                    min={1}
                    max={10}
                    value={guests}
                    onChange={(e) => setGuests(Number(e.target.value))}
                    className="w-full bg-transparent text-sm text-slate-900 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-700"
                >
                  <Search className="h-4 w-4" />
                  <span>Search</span>
                </button>
              </div>
            </div>
          </div>

          {/* Destination & Advanced Filters */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_DESTINATIONS.map((dest) => {
                const active = (dest === 'All Stays' && city === '') || city.toLowerCase() === dest.toLowerCase();
                return (
                  <button
                    key={dest}
                    type="button"
                    onClick={() => setCity(dest === 'All Stays' ? '' : dest)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {dest}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5 text-slate-600">
                <SlidersHorizontal className="h-3.5 w-3.5 text-sky-600" />
                <span>Max ${maxPriceDollars}/nt</span>
                <input
                  type="range"
                  min={150}
                  max={700}
                  step={25}
                  value={maxPriceDollars}
                  onChange={(e) => setMaxPriceDollars(Number(e.target.value))}
                  className="w-24 accent-sky-600"
                />
              </div>

              <select
                aria-label="Minimum rating"
                value={minStars}
                onChange={(e) => setMinStars(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700"
              >
                <option value={0}>Any Rating</option>
                <option value={4.7}>4.7+ Stars</option>
                <option value={4.8}>4.8+ Stars</option>
                <option value={4.9}>4.9+ Stars</option>
              </select>

              {['pool', 'spa', 'breakfast', 'beachfront'].map((amenity) => {
                const active = selectedAmenity === amenity;
                return (
                  <button
                    key={amenity}
                    type="button"
                    onClick={() => setSelectedAmenity(active ? null : amenity)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium capitalize transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {amenity}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Confirmation Banner */}
      <section className="mx-auto mt-6 max-w-7xl px-4 sm:px-6">
        {confirmedBooking && (
          <div
            className={`mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 shadow-sm ${
              confirmedBooking.status === 'CONFIRMED'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="text-sm font-bold">
                  Reservation {confirmedBooking.status} · Code{' '}
                  <span className="rounded bg-white/80 px-2 py-0.5 font-mono">
                    {confirmedBooking.bookingCode}
                  </span>
                </p>
                <p className="text-xs">
                  {confirmedBooking.propertyName} — {confirmedBooking.roomName} ·{' '}
                  ${(confirmedBooking.totalAmountCents / 100).toFixed(2)} {confirmedBooking.currency}
                </p>
              </div>
            </div>
            <Link
              href="/trips"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              View in My Trips →
            </Link>
          </div>
        )}
      </section>

      {/* Hotel Cards Grid */}
      <section className="mx-auto mt-4 max-w-7xl px-4 sm:px-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">
            {city ? `Stays in ${city}` : 'Featured Hotels & Resorts'}
          </h2>
          <span className="text-xs font-medium text-slate-500">
            {filteredProperties.length} {filteredProperties.length === 1 ? 'hotel' : 'hotels'} · {nights}{' '}
            {nights === 1 ? 'night' : 'nights'}
          </span>
        </div>

        {isLoading && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-[460px] animate-pulse rounded-2xl bg-slate-200/70" />
            ))}
          </div>
        )}

        {!isLoading && filteredProperties.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <p className="text-base font-semibold text-slate-800">No hotels matched your filters</p>
            <p className="mt-1 text-sm text-slate-500">Try increasing max price or clearing destination filters.</p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
          {filteredProperties.map((prop) => {
            const minPrice = Math.min(...prop.roomTypes.map((r) => r.basePriceCents));
            const imageUrl = getHotelImage(prop.city, prop.slug, prop.imageUrl);

            return (
              <article
                key={prop.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                  <img
                    src={imageUrl}
                    alt={`${prop.name} in ${prop.city}`}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/65 via-transparent to-transparent" />

                  <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-900 shadow-sm">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    <span>{prop.starRating.toFixed(1)}</span>
                  </div>

                  <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                    <ShieldCheck className="h-3 w-3 text-emerald-400" />
                    <span>{prop.cancellationPolicy}</span>
                  </div>

                  <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between text-white">
                    <div>
                      <p className="flex items-center gap-1 text-xs font-medium text-slate-200">
                        <MapPin className="h-3.5 w-3.5 text-sky-300" />
                        {prop.city}, {prop.country}
                      </p>
                      <h3 className="text-lg font-bold leading-snug text-white">{prop.name}</h3>
                    </div>
                    <div className="rounded-xl bg-white/95 px-2.5 py-1 text-right text-slate-900 shadow">
                      <p className="text-[10px] font-medium uppercase text-slate-500">From</p>
                      <p className="text-sm font-extrabold text-sky-700">
                        ${(minPrice / 100).toFixed(0)}
                        <span className="text-[11px] font-normal text-slate-500">/nt</span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <p className="line-clamp-2 text-sm text-slate-600">{prop.description}</p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {prop.amenities.slice(0, 5).map((amenity) => (
                      <span
                        key={amenity}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-700"
                      >
                        {amenity === 'wifi' && <Wifi className="h-3 w-3 text-sky-600" />}
                        {amenity.replace('-', ' ')}
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Room Selection
                      </p>
                      <Link
                        href={`/properties/${prop.id}`}
                        className="text-xs font-semibold text-sky-600 hover:underline"
                      >
                        Property Details →
                      </Link>
                    </div>
                    {prop.roomTypes.map((room) => (
                      <div
                        key={room.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3 transition hover:border-sky-200 hover:bg-sky-50/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{room.name}</p>
                          <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3 w-3" /> {room.maxGuests} guests
                            </span>
                            <span>·</span>
                            <span className="font-semibold text-slate-800">
                              ${(room.basePriceCents / 100).toFixed(0)}/night
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openCheckout(prop, room)}
                          className="shrink-0 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-700"
                        >
                          Select &amp; Book
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Room Selection & Checkout Modal */}
      {selectedRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setSelectedRoom(null)}
              aria-label="Close checkout"
              className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
              <Clock className="h-4 w-4" />
              <span>
                15-Minute Inventory Hold Window:{' '}
                <strong className="font-mono">
                  {String(Math.floor(holdSecondsLeft / 60)).padStart(2, '0')}:
                  {String(holdSecondsLeft % 60).padStart(2, '0')}
                </strong>
              </span>
            </div>

            <h2 className="mt-2 text-xl font-extrabold text-slate-900">{selectedRoom.property.name}</h2>
            <p className="text-sm text-slate-600">
              {selectedRoom.room.name} · {checkIn} → {checkOut} ({nights} nights)
            </p>

            {/* Live Pricing Breakdown */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              {quote ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-slate-600">
                    <span>Room subtotal ({quote.nights} nights)</span>
                    <span>${(quote.roomSubtotalCents / 100).toFixed(2)}</span>
                  </div>
                  {quote.occupancySurchargeCents > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Occupancy surcharge</span>
                      <span>${(quote.occupancySurchargeCents / 100).toFixed(2)}</span>
                    </div>
                  )}
                  {quote.discountAmountCents > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span>-${(quote.discountAmountCents / 100).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Taxes &amp; fees (12%)</span>
                    <span>${(quote.taxAmountCents / 100).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
                    <span>Total ({quote.currency})</span>
                    <span>${(quote.totalAmountCents / 100).toFixed(2)}</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Calculating itemized pricing...</p>
              )}
            </div>

            <form onSubmit={handleCompleteCheckout} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="Primary Guest Name"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  type="email"
                  placeholder="Guest Email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <CreditCard className="h-3.5 w-3.5 text-teal-700" /> Payment Card Details
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    required
                    maxLength={19}
                    defaultValue={`•••• •••• •••• ${cardLast4}`}
                    onChange={(e) => setCardLast4(e.target.value.slice(-4) || '4242')}
                    placeholder="Card Number"
                    className="col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    defaultValue="08/29"
                    placeholder="MM/YY"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {checkoutError && (
                <p className="rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700">{checkoutError}</p>
              )}

              {!token ? (
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Sign In / Create Account to Complete Booking
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={checkoutLoading}
                  className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
                >
                  {checkoutLoading
                    ? 'Confirming Reservation...'
                    : quote
                      ? `Confirm & Pay $${(quote.totalAmountCents / 100).toFixed(2)}`
                      : 'Confirm Reservation'}
                </button>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

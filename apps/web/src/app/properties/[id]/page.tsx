'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Calendar, Clock, MapPin, ShieldCheck, Star, Users, Wifi } from 'lucide-react';
import { addDaysIso, apiFetch, getHotelImage } from '@/lib/api';

interface RatePlan {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  priceMultiplier: number;
  minNights: number;
}

interface RoomType {
  id: string;
  name: string;
  description: string;
  maxGuests: number;
  basePriceCents: number;
  currency: string;
  totalUnits: number;
  amenities: string[];
  ratePlans: RatePlan[];
}

interface PropertyDetail {
  id: string;
  name: string;
  slug: string;
  city: string;
  country: string;
  address: string;
  latitude: number;
  longitude: number;
  description: string;
  starRating: number;
  imageUrl?: string | null;
  cancellationPolicy: string;
  checkInTime: string;
  checkOutTime: string;
  amenities: string[];
  roomTypes: RoomType[];
}

interface RoomAvailability {
  roomTypeId: string;
  availableUnits: number;
  isAvailable: boolean;
}

export default function PropertyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [availability, setAvailability] = useState<Record<string, RoomAvailability>>({});
  const [checkIn, setCheckIn] = useState(() => addDaysIso(1));
  const [checkOut, setCheckOut] = useState(() => addDaysIso(4));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [propRes, availRes] = await Promise.all([
          apiFetch<PropertyDetail>(`/properties/${id}`),
          apiFetch<RoomAvailability[]>(
            `/properties/${id}/availability?checkIn=${checkIn}&checkOut=${checkOut}&units=1`
          ),
        ]);
        if (!active) return;
        setProperty(propRes.data);
        const map: Record<string, RoomAvailability> = {};
        for (const row of availRes.data) {
          map[row.roomTypeId] = row;
        }
        setAvailability(map);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load property');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, checkIn, checkOut]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="h-80 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center">
        <p className="text-base font-semibold text-rose-700">{error ?? 'Property not found'}</p>
        <Link href="/" className="mt-4 inline-block text-sm font-semibold text-sky-600 hover:underline">
          ← Back to Explore Hotels
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-sky-700"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Explore Hotels
      </Link>

      {/* Property Hero */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="relative h-72 w-full sm:h-96">
          <img
            src={getHotelImage(property.city, property.slug, property.imageUrl)}
            alt={property.name}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-transparent to-transparent" />
          <div className="absolute bottom-6 left-6 right-6 flex flex-wrap items-end justify-between gap-4 text-white">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-slate-900">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {property.starRating.toFixed(1)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/70 px-2.5 py-0.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  {property.cancellationPolicy} Cancellation
                </span>
              </div>
              <h1 className="mt-2 text-2xl font-extrabold sm:text-4xl">{property.name}</h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-200">
                <MapPin className="h-4 w-4 text-sky-300" />
                {property.address} · {property.city}, {property.country} ({property.latitude.toFixed(2)},{' '}
                {property.longitude.toFixed(2)})
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">About this property</h2>
            <p className="text-sm leading-relaxed text-slate-600">{property.description}</p>
            <div className="flex flex-wrap gap-2">
              {property.amenities.map((a) => (
                <span
                  key={a}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium capitalize text-slate-700"
                >
                  {a === 'wifi' && <Wifi className="h-3.5 w-3.5 text-sky-600" />}
                  {a.replace('-', ' ')}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm space-y-3">
            <h3 className="font-bold text-slate-900">Check Availability</h3>
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-500">Check-in</label>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <Calendar className="h-4 w-4 text-sky-600" />
                <input
                  type="date"
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="w-full text-xs outline-none"
                />
              </div>
              <label className="block text-xs font-semibold text-slate-500">Check-out</label>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <Calendar className="h-4 w-4 text-sky-600" />
                <input
                  type="date"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full text-xs outline-none"
                />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> Check-in {property.checkInTime}
              </span>
              <span>Check-out {property.checkOutTime}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Room Types */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Room Options &amp; Live Inventory</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {property.roomTypes.map((room) => {
            const avail = availability[room.id];
            return (
              <div
                key={room.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-lg font-bold text-slate-900">{room.name}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        avail?.isAvailable
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {avail ? `${avail.availableUnits} left` : `${room.totalUnits} units`}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{room.description}</p>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Users className="h-3.5 w-3.5" /> Up to {room.maxGuests} guests
                  </p>
                  {room.ratePlans.length > 0 && (
                    <div className="mt-3 rounded-xl bg-amber-50/70 p-2.5 text-xs text-amber-900">
                      Seasonal Plan: <strong>{room.ratePlans[0].name}</strong> (
                      {room.ratePlans[0].priceMultiplier}x · min {room.ratePlans[0].minNights} nights)
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div>
                    <span className="text-xl font-extrabold text-sky-700">
                      ${(room.basePriceCents / 100).toFixed(0)}
                    </span>
                    <span className="text-xs text-slate-500"> / night</span>
                  </div>
                  <Link
                    href="/"
                    className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    Book on Search Page
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

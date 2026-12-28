'use client';

import { useEffect, useState } from 'react';
import { Building2, Calendar, CheckCircle2, PlusCircle } from 'lucide-react';
import { apiFetch, getHotelImage } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';

interface RoomType {
  id: string;
  name: string;
  maxGuests: number;
  basePriceCents: number;
  totalUnits: number;
}

interface ManagedProperty {
  id: string;
  name: string;
  slug: string;
  city: string;
  country: string;
  imageUrl?: string | null;
  cancellationPolicy: string;
  roomTypes: RoomType[];
}

interface PropertyReservation {
  id: string;
  bookingCode: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  totalAmountCents: number;
  currency: string;
  property: { name: string };
  roomType: { name: string };
  user: { fullName: string; email: string };
}

export default function ManagerPortalPage() {
  const { user, token, openAuthModal } = useAuth();
  const [properties, setProperties] = useState<ManagedProperty[]>([]);
  const [reservations, setReservations] = useState<PropertyReservation[]>([]);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [initialRoomName, setInitialRoomName] = useState('Deluxe Room');
  const [initialPriceDollars, setInitialPriceDollars] = useState(180);
  const [initialUnits, setInitialUnits] = useState(5);
  const [roomDraft, setRoomDraft] = useState<{
    propertyId: string;
    name: string;
    maxGuests: number;
    basePriceCents: number;
    totalUnits: number;
  } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAuthorized = Boolean(
    token && (user?.role === 'PROPERTY_MANAGER' || user?.role === 'ADMIN')
  );

  async function loadManagerData() {
    if (!isAuthorized || !token) return;
    try {
      const [propsRes, resvRes] = await Promise.all([
        apiFetch<ManagedProperty[]>('/properties/mine', { token }),
        apiFetch<PropertyReservation[]>('/properties/reservations', { token }),
      ]);
      setProperties(propsRes.data);
      setReservations(resvRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load manager data');
    }
  }

  useEffect(() => {
    loadManagerData();
  }, [token, user?.role]);

  async function handleCreateProperty(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ id: string; name: string }>('/properties', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name,
          city,
          country,
          address,
          description,
          imageUrl: imageUrl.trim() || undefined,
          latitude: 0,
          longitude: 0,
          amenities: ['wifi', 'pool', 'breakfast'],
        }),
      });
      if (initialRoomName.trim()) {
        await apiFetch(`/properties/${res.data.id}/room-types`, {
          method: 'POST',
          token,
          body: JSON.stringify({
            name: initialRoomName.trim(),
            description: `${initialRoomName.trim()} at ${res.data.name}`,
            maxGuests: 2,
            basePriceCents: Math.max(1000, Math.round(initialPriceDollars * 100)),
            totalUnits: Math.max(1, initialUnits),
            amenities: ['wifi', 'ac'],
          }),
        });
      }
      setMessage(`Published "${res.data.name}" with room inventory`);
      setName('');
      setCity('');
      setCountry('');
      setAddress('');
      setDescription('');
      setImageUrl('');
      await loadManagerData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create property');
    }
  }

  async function handleAddRoomType(e: React.FormEvent) {
    e.preventDefault();
    if (!roomDraft || !token) return;
    setMessage(null);
    setError(null);
    try {
      await apiFetch(`/properties/${roomDraft.propertyId}/room-types`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          name: roomDraft.name,
          description: `${roomDraft.name} with modern amenities`,
          maxGuests: roomDraft.maxGuests,
          basePriceCents: roomDraft.basePriceCents,
          totalUnits: roomDraft.totalUnits,
          amenities: ['wifi', 'ac'],
        }),
      });
      setMessage(`Added room type "${roomDraft.name}" with 90 days of inventory`);
      setRoomDraft(null);
      await loadManagerData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add room type');
    }
  }

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Building2 className="mx-auto h-10 w-10 text-amber-600" />
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">Property Manager Portal</h1>
        <p className="mt-1 text-sm text-slate-500">
          Sign in or create a Property Manager account to list hotels, add room types, and manage inventory.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => openAuthModal('register')}
            className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Create Property Manager Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
          <Building2 className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Property Manager Portal</h1>
          <p className="text-sm text-slate-500">
            Hotel staff workspace — manage properties, room types, 90-day inventory, and guest bookings.
          </p>
        </div>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">{error}</p>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Managed Properties */}
        <div className="space-y-4 lg:col-span-2">
          <h2 className="text-lg font-bold text-slate-900">My Properties ({properties.length})</h2>
          <div className="space-y-4">
            {properties.map((prop) => (
              <div key={prop.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={getHotelImage(prop.city, prop.slug, prop.imageUrl)}
                      alt={prop.name}
                      className="h-16 w-24 rounded-xl object-cover"
                    />
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{prop.name}</h3>
                      <p className="text-xs text-slate-500">
                        {prop.city}, {prop.country} · Policy: {prop.cancellationPolicy}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setRoomDraft({
                        propertyId: prop.id,
                        name: '',
                        maxGuests: 2,
                        basePriceCents: 19000,
                        totalUnits: 5,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <PlusCircle className="h-3.5 w-3.5" /> Add Room Type
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {prop.roomTypes.map((rt) => (
                    <div key={rt.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                      <p className="font-semibold text-slate-900">{rt.name}</p>
                      <p className="text-slate-500">
                        {rt.totalUnits} units · max {rt.maxGuests} guests · ${(rt.basePriceCents / 100).toFixed(0)}/nt
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {roomDraft && (
            <form
              onSubmit={handleAddRoomType}
              className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-5"
            >
              <h3 className="text-sm font-bold text-slate-900">New Room Type</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  required
                  placeholder="Room name"
                  value={roomDraft.name}
                  onChange={(e) => setRoomDraft({ ...roomDraft, name: e.target.value })}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Units"
                  value={roomDraft.totalUnits}
                  onChange={(e) => setRoomDraft({ ...roomDraft, totalUnits: Number(e.target.value) })}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={1000}
                  step={500}
                  placeholder="Price (cents)"
                  value={roomDraft.basePriceCents}
                  onChange={(e) => setRoomDraft({ ...roomDraft, basePriceCents: Number(e.target.value) })}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Save Room &amp; Seed 90d Inventory
                </button>
                <button
                  type="button"
                  onClick={() => setRoomDraft(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Publish New Property */}
        <div>
          <h2 className="mb-4 text-lg font-bold text-slate-900">Publish New Property</h2>
          <form
            onSubmit={handleCreateProperty}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <input
              required
              placeholder="Property name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <input
              required
              placeholder="Street address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              required
              placeholder="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              rows={3}
            />
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="block text-xs font-semibold text-slate-700">
                Hotel / Property Image (URL or Upload)
              </label>
              <input
                type="text"
                placeholder="Paste image URL (https://...) or upload below"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') setImageUrl(reader.result);
                  };
                  reader.readAsDataURL(file);
                }}
                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-teal-700 hover:file:bg-teal-100"
              />
              {imageUrl && (
                <img
                  src={imageUrl}
                  alt="Property preview"
                  className="mt-2 h-32 w-full rounded-xl object-cover"
                />
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                placeholder="Initial room"
                value={initialRoomName}
                onChange={(e) => setInitialRoomName(e.target.value)}
                className="col-span-3 rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-1"
              />
              <input
                type="number"
                min={20}
                placeholder="$/night"
                value={initialPriceDollars}
                onChange={(e) => setInitialPriceDollars(Number(e.target.value))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={1}
                placeholder="Units"
                value={initialUnits}
                onChange={(e) => setInitialUnits(Number(e.target.value))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Publish Property
            </button>
          </form>
        </div>
      </div>

      {/* Incoming Property Reservations */}
      <div>
        <h2 className="mb-3 text-lg font-bold text-slate-900">
          Property Reservations ({reservations.length})
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Property &amp; Room</th>
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reservations.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono text-xs font-bold text-sky-700">{r.bookingCode}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{r.property.name}</p>
                    <p className="text-xs text-slate-500">{r.roomType.name}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {r.user.fullName} ({r.user.email})
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" /> {r.checkInDate.slice(0, 10)} →{' '}
                      {r.checkOutDate.slice(0, 10)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">{r.status}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    ${(r.totalAmountCents / 100).toFixed(2)}
                  </td>
                </tr>
              ))}
              {reservations.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    No reservations for your properties yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

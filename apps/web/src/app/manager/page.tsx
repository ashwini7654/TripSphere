'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/api';

export default function ManagerPortalPage() {
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  async function handleCreateProperty(e: React.FormEvent) {
    e.preventDefault();
    const token = localStorage.getItem('tripsphere_token') || '';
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
          latitude: 0,
          longitude: 0,
          amenities: ['wifi'],
        }),
      });
      setMessage(`Created property "${res.data.name}" (${res.data.id})`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to create property');
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Property Manager Portal</h1>
      <p className="text-sm text-slate-600">
        Sign in with a Property Manager account to publish properties and manage room inventory.
      </p>
      <form onSubmit={handleCreateProperty} className="space-y-3 rounded-xl border border-slate-200 bg-white p-6">
        <input
          required
          placeholder="Property name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-2 gap-3">
          <input
            required
            placeholder="City"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <input
          required
          placeholder="Street address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        />
        <textarea
          required
          placeholder="Property description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          rows={3}
        />
        <button
          type="submit"
          className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800"
        >
          Publish Property
        </button>
        {message && <p className="text-sm text-slate-700">{message}</p>}
      </form>
    </div>
  );
}

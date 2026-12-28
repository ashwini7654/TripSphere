'use client';

import { useEffect, useState } from 'react';
import { Activity, RefreshCw, Shield } from 'lucide-react';
import { apiFetch, UserRoleType } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';

interface AdminOverview {
  usersCount: number;
  propertiesCount: number;
  activeHoldsCount: number;
  confirmedRevenueCents: number;
  reservationsByStatus: Array<{ status: string; count: number }>;
}

interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRoleType;
  isActive: boolean;
}

interface AuditLogItem {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  createdAt: string;
  actor: { email: string; role: string } | null;
}

export default function AdminConsolePage() {
  const { user, token, openAuthModal } = useAuth();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAuthorized = Boolean(token && user?.role === 'ADMIN');

  async function loadAdminData() {
    if (!isAuthorized || !token) return;
    setError(null);
    try {
      const [ov, us, al] = await Promise.all([
        apiFetch<AdminOverview>('/admin/overview', { token }),
        apiFetch<AdminUser[]>('/admin/users', { token }),
        apiFetch<AuditLogItem[]>('/admin/audit-logs', { token }),
      ]);
      setOverview(ov.data);
      setUsers(us.data);
      setLogs(al.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console');
    }
  }

  useEffect(() => {
    loadAdminData();
  }, [token, user?.role]);

  async function handleToggleActive(target: AdminUser) {
    if (!token) return;
    await apiFetch(`/admin/users/${target.id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ isActive: !target.isActive }),
    });
    setMessage(`Updated ${target.email} active status to ${!target.isActive}`);
    await loadAdminData();
  }

  async function handleSweepHolds() {
    if (!token) return;
    const res = await apiFetch<{ releasedCount: number }>('/admin/sweep-holds', {
      method: 'POST',
      token,
    });
    setMessage(`Hold sweeper completed: ${res.data.releasedCount} expired hold(s) released.`);
    await loadAdminData();
  }

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Shield className="mx-auto h-10 w-10 text-indigo-600" />
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">Platform Administrator Console</h1>
        <p className="mt-1 text-sm text-slate-500">
          Sign in with an Administrator account to access platform telemetry, user management, and audit logs.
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
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Platform Administrator Console</h1>
            <p className="text-sm text-slate-500">
              System-wide telemetry, RBAC user directory, hold sweeper, and immutable audit logs.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSweepHolds}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Sweep Expired Holds
        </button>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">{error}</div>
      )}

      {/* KPIs */}
      {overview && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-400">Total Users</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{overview.usersCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-400">Published Properties</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{overview.propertiesCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-400">Active Holds</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-600">{overview.activeHoldsCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-400">Confirmed Revenue</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-700">
              ${(overview.confirmedRevenueCents / 100).toFixed(2)}
            </p>
          </div>
        </div>
      )}

      {/* Users Table */}
      <div>
        <h2 className="mb-3 text-lg font-bold text-slate-900">Platform Users &amp; Roles</h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{u.fullName}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    {u.isActive ? 'Active' : 'Suspended'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(u)}
                      className="rounded-xl border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {u.isActive ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs */}
      <div>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900">
          <Activity className="h-5 w-5 text-indigo-600" /> Recent Audit Logs
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">{l.action}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {l.entityType} ({l.entityId.slice(0, 8)}…)
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {l.actor ? `${l.actor.email} (${l.actor.role})` : 'System'}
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

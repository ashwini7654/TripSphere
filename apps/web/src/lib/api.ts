export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export type UserRoleType = 'TRAVELER' | 'PROPERTY_MANAGER' | 'SUPPORT_AGENT' | 'ADMIN';

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRoleType;
}

export const ROLE_META: Record<
  UserRoleType,
  { label: string; email: string; badgeClass: string; defaultPath: string }
> = {
  TRAVELER: {
    label: 'Traveler',
    email: 'traveler@tripsphere.local',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    defaultPath: '/',
  },
  PROPERTY_MANAGER: {
    label: 'Property Manager',
    email: 'manager@tripsphere.local',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    defaultPath: '/manager',
  },
  SUPPORT_AGENT: {
    label: 'Support Agent',
    email: 'support@tripsphere.local',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    defaultPath: '/support',
  },
  ADMIN: {
    label: 'Platform Admin',
    email: 'admin@tripsphere.local',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    defaultPath: '/admin',
  },
};

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: { page: number; limit: number; total: number; totalPages: number };
  error?: { code: string; message: string };
  requestId?: string;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<ApiEnvelope<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
  const json = (await res.json()) as ApiEnvelope<T>;
  if (!res.ok || !json.success) {
    throw new Error(json.error?.message ?? `Request failed (${res.status})`);
  }
  return json;
}

export async function getSandboxToken(role: UserRoleType = 'TRAVELER'): Promise<string> {
  const storageKey = `tripsphere_token_${role.toLowerCase()}`;
  const existing = typeof window !== 'undefined' ? localStorage.getItem(storageKey) : null;
  if (existing) return existing;

  const email = ROLE_META[role].email;
  const res = await apiFetch<{ accessToken: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'TripSphere!2026' }),
  });

  if (typeof window !== 'undefined') {
    localStorage.setItem(storageKey, res.data.accessToken);
  }
  return res.data.accessToken;
}

export function getHotelImage(city: string, slug?: string): string {
  const key = `${slug ?? ''} ${city}`.toLowerCase();
  if (key.includes('kyoto') || key.includes('sakura')) return '/images/kyoto-ryokan.svg';
  if (key.includes('zermatt') || key.includes('alpine')) return '/images/zermatt-lodge.svg';
  if (key.includes('paris') || key.includes('lumiere')) return '/images/paris-hotel.svg';
  if (key.includes('bali') || key.includes('ubud')) return '/images/bali-villa.svg';
  if (key.includes('dubai') || key.includes('palm')) return '/images/dubai-palace.svg';
  if (key.includes('santorini') || key.includes('caldera')) return '/images/santorini-cliff.svg';
  return '/images/goa-resort.svg';
}

export function addDaysIso(daysFromToday: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

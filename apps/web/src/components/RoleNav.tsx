'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Briefcase, Building2, Compass, Headset, LogIn, LogOut, Shield, UserPlus } from 'lucide-react';
import { ROLE_META } from '@/lib/api';
import { useAuth } from './AuthContext';

export function RoleNav() {
  const pathname = usePathname();
  const { user, openAuthModal, logout } = useAuth();

  const links = (() => {
    if (!user) {
      return [{ href: '/', label: 'Explore Hotels', icon: Compass }];
    }
    if (user.role === 'PROPERTY_MANAGER') {
      return [
        { href: '/manager', label: 'Staff Portal', icon: Building2 },
        { href: '/', label: 'Explore Hotels', icon: Compass },
      ];
    }
    if (user.role === 'SUPPORT_AGENT') {
      return [
        { href: '/support', label: 'Support Desk', icon: Headset },
        { href: '/', label: 'Explore Hotels', icon: Compass },
      ];
    }
    if (user.role === 'ADMIN') {
      return [
        { href: '/admin', label: 'Admin Console', icon: Shield },
        { href: '/manager', label: 'Staff Portal', icon: Building2 },
        { href: '/support', label: 'Support Desk', icon: Headset },
        { href: '/', label: 'Explore Hotels', icon: Compass },
      ];
    }
    return [
      { href: '/', label: 'Explore Hotels', icon: Compass },
      { href: '/trips', label: 'My Trips', icon: Briefcase },
    ];
  })();

  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-4">
      <nav className="flex flex-wrap items-center gap-1 sm:gap-2 text-sm font-medium">
        {links.map((item) => {
          const Icon = item.icon;
          const isActive = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 transition ${
                isActive
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-sky-50 hover:text-sky-700'
              }`}
            >
              <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-sky-600'}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {!user ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogIn className="h-3.5 w-3.5" /> Sign In
          </button>
          <button
            type="button"
            onClick={() => openAuthModal('register')}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <UserPlus className="h-3.5 w-3.5" /> Create Account
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${ROLE_META[user.role].badgeClass}`}
          >
            {user.fullName} · {ROLE_META[user.role].label}
          </span>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

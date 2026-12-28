import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
import { Providers } from './providers';
import { AuthProvider } from '@/components/AuthContext';
import { AuthModal } from '@/components/AuthModal';
import { TripSphereLogo } from '@/components/TripSphereLogo';
import { RoleNav } from '@/components/RoleNav';

export const metadata: Metadata = {
  title: 'TripSphere — Travel Search, Hotel Inventory & Reservations',
  description:
    'Discover curated hotels, compare room options, hold real-time inventory, and manage your itineraries.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <Providers>
          <AuthProvider>
            <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
                <Link href="/" className="transition-opacity hover:opacity-90">
                  <TripSphereLogo />
                </Link>
                <RoleNav />
              </div>
            </header>

            <main>{children}</main>
            <AuthModal />

            <footer className="mt-16 border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500">
              <div className="mx-auto max-w-7xl px-4">
                <span className="font-semibold text-slate-700">TripSphere</span> · Travelers · Property
                Managers · Booking Support Agents · Platform Administrators
              </div>
            </footer>
          </AuthProvider>
        </Providers>
      </body>
    </html>
  );
}

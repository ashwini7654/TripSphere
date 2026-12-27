import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'TripSphere — Travel Search & Hotel Reservations',
  description: 'Search destinations, compare rooms, hold inventory, and manage itineraries.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <Providers>
          <header className="border-b border-slate-200 bg-white">
            <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
              <Link href="/" className="text-xl font-bold tracking-tight text-sky-700">
                TripSphere
              </Link>
              <nav className="flex items-center gap-6 text-sm font-medium text-slate-700">
                <Link href="/" className="hover:text-sky-700">
                  Search Stays
                </Link>
                <Link href="/trips" className="hover:text-sky-700">
                  My Trips
                </Link>
                <Link href="/manager" className="hover:text-sky-700">
                  Property Portal
                </Link>
              </nav>
            </div>
          </header>
          <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        </Providers>
      </body>
    </html>
  );
}

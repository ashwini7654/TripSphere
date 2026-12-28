'use client';

import { useAuth } from '@/components/AuthContext';
import { TravelerBookingView } from '@/components/TravelerBookingView';
import ManagerPortalPage from './manager/page';
import SupportDeskPage from './support/page';
import AdminConsolePage from './admin/page';

export default function HomePage() {
  const { user } = useAuth();

  if (user?.role === 'PROPERTY_MANAGER') {
    return <ManagerPortalPage />;
  }
  if (user?.role === 'SUPPORT_AGENT') {
    return <SupportDeskPage />;
  }
  if (user?.role === 'ADMIN') {
    return <AdminConsolePage />;
  }

  // Public (not logged in) & Traveler both see Hotel Search, Filters, Room Selection & Checkout
  return <TravelerBookingView />;
}

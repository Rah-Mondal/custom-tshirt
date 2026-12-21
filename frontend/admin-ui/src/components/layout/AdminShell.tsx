'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { apiGet } from '@/lib/api';
import { OrderCounts } from '@/lib/types';
import { formatMoney } from '@/lib/format';
import { Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { useNotificationStore } from '@/store/notifications';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

/**
 * Guards every admin route, boots the socket connection and keeps the
 * "new orders" badge in the sidebar up to date.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, initialising } = useAuthStore();
  const hydrate = useAuthStore((state) => state.hydrate);

  const fetchNotifications = useNotificationStore((state) => state.fetch);
  const connect = useNotificationStore((state) => state.connect);
  const disconnect = useNotificationStore((state) => state.disconnect);
  const lastIncoming = useNotificationStore((state) => state.lastIncoming);
  const clearIncoming = useNotificationStore((state) => state.clearIncoming);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [counts, setCounts] = useState<OrderCounts | null>(null);

  const isLoginPage = pathname === '/login';

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!initialising && !user && !isLoginPage) router.replace('/login');
    if (!initialising && user && isLoginPage) router.replace('/');
  }, [initialising, user, isLoginPage, router]);

  useEffect(() => {
    if (!user) return;
    fetchNotifications();
    connect();
    return () => disconnect();
  }, [user, fetchNotifications, connect, disconnect]);

  const refreshCounts = () => {
    apiGet<OrderCounts>('/api/admin/orders/counts').then(setCounts).catch(() => undefined);
  };

  useEffect(() => {
    if (!user) return;
    refreshCounts();
  }, [user, pathname]);

  // A brand new order: toast it, and bump the sidebar badge immediately.
  useEffect(() => {
    if (!lastIncoming) return;
    toast.success(
      `New order ${lastIncoming.orderNumber} from ${lastIncoming.customerName} · ${formatMoney(
        lastIncoming.grandTotal,
      )}`,
      { duration: 7000, icon: '🛎️' },
    );
    refreshCounts();
    clearIncoming();
  }, [lastIncoming, clearIncoming]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  if (isLoginPage) return <>{children}</>;

  if (initialising || !user) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <Spinner /> Loading the admin panel…
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} orderBadge={counts?.new} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setSidebarOpen(true)} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

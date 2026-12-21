'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { Bell, CheckCheck, LogOut, Menu, Wifi, WifiOff } from 'lucide-react';
import { timeAgo } from '@/lib/format';
import { useAuthStore } from '@/store/auth';
import { useNotificationStore } from '@/store/notifications';

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const { items, unreadCount, connected } = useNotificationStore();
  const markAllRead = useNotificationStore((state) => state.markAllRead);
  const markRead = useNotificationStore((state) => state.markRead);

  const [bellOpen, setBellOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  // Close the popovers when the click lands anywhere else.
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (bellRef.current && !bellRef.current.contains(event.target as Node)) setBellOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  async function onLogout() {
    await logout();
    router.push('/login');
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-paper-line bg-paper/95 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onMenu}
        className="rounded-lg p-2 text-ink-muted hover:bg-paper-sunk lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <div className="ml-auto flex items-center gap-2">
        <span
          className={clsx(
            'hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold sm:inline-flex',
            connected ? 'bg-emerald-50 text-emerald-700' : 'bg-paper-sunk text-ink-faint',
          )}
          title={connected ? 'Live updates are on' : 'Reconnecting to live updates…'}
        >
          {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
          {connected ? 'Live' : 'Offline'}
        </span>

        {/* ------------------------------ bell ------------------------------ */}
        <div ref={bellRef} className="relative">
          <button
            type="button"
            onClick={() => setBellOpen((open) => !open)}
            className="relative rounded-lg p-2.5 text-ink-muted transition hover:bg-paper-sunk hover:text-ink"
            aria-label={`Notifications, ${unreadCount} unread`}
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-paper-line bg-paper shadow-lift sm:w-96">
              <div className="flex items-center justify-between border-b border-paper-line px-4 py-3">
                <p className="text-sm font-semibold">Notifications</p>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllRead()}
                    className="flex items-center gap-1 text-xs font-semibold text-accent-600 hover:underline"
                  >
                    <CheckCheck className="h-3 w-3" /> Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-96 overflow-y-auto scroll-slim">
                {items.length === 0 ? (
                  <p className="px-4 py-10 text-center text-sm text-ink-muted">
                    Nothing yet. New orders show up here instantly.
                  </p>
                ) : (
                  <ul className="divide-y divide-paper-line">
                    {items.map((item) => {
                      const body = (
                        <>
                          <div className="flex items-start gap-2">
                            {!item.isRead && (
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-600" />
                            )}
                            <div className={clsx('min-w-0 flex-1', item.isRead && 'pl-3.5')}>
                              <p className="text-sm font-medium">{item.title}</p>
                              {item.message && (
                                <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{item.message}</p>
                              )}
                              <p className="mt-1 text-[11px] text-ink-faint">{timeAgo(item.createdAt)}</p>
                            </div>
                          </div>
                        </>
                      );

                      return (
                        <li key={item.id}>
                          {item.orderId ? (
                            <Link
                              href={`/orders/${item.orderId}`}
                              onClick={() => {
                                if (!item.isRead) markRead([item.id]);
                                setBellOpen(false);
                              }}
                              className={clsx(
                                'block px-4 py-3 transition hover:bg-paper-soft',
                                !item.isRead && 'bg-accent-50/40',
                              )}
                            >
                              {body}
                            </Link>
                          ) : (
                            <div className={clsx('px-4 py-3', !item.isRead && 'bg-accent-50/40')}>{body}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <Link
                href="/orders?bucket=new"
                onClick={() => setBellOpen(false)}
                className="block border-t border-paper-line px-4 py-3 text-center text-sm font-semibold text-accent-600 hover:bg-paper-soft"
              >
                Go to new orders
              </Link>
            </div>
          )}
        </div>

        {/* ----------------------------- account ---------------------------- */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setAccountOpen((open) => !open)}
            className="flex items-center gap-2 rounded-lg p-1 pr-2 transition hover:bg-paper-sunk"
          >
            <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-xs font-bold text-white">
              {(user?.name ?? 'A').slice(0, 1).toUpperCase()}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block text-sm font-medium leading-tight">{user?.name}</span>
              <span className="block text-[11px] capitalize leading-tight text-ink-muted">{user?.role}</span>
            </span>
          </button>

          {accountOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setAccountOpen(false)} />
              <div className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-xl border border-paper-line bg-paper shadow-lift">
                <div className="border-b border-paper-line px-4 py-3">
                  <p className="truncate text-sm font-semibold">{user?.name}</p>
                  <p className="truncate text-xs text-ink-muted">{user?.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

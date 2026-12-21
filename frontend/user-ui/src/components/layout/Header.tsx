'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import clsx from 'clsx';
import { LogOut, Menu, Package, Search, ShoppingBag, Sparkles, User as UserIcon, X } from 'lucide-react';
import { STORE_NAME } from '@/lib/format';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';

const NAV = [
  { href: '/shop', label: 'Shop tees' },
  { href: '/designs', label: 'Design library' },
  { href: '/customize', label: 'Start designing' },
  { href: '/track', label: 'Track order' },
];

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const cart = useCartStore((state) => state.cart);
  const resetCart = useCartStore((state) => state.reset);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);

  // Any navigation closes whatever was open.
  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  const itemCount = cart?.itemCount ?? 0;

  function onSearch(event: FormEvent) {
    event.preventDefault();
    const query = term.trim();
    if (query.length < 2) return;
    router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  async function onLogout() {
    await logout();
    resetCart();
    router.push('/');
  }

  return (
    <header className="sticky top-0 z-40 border-b border-paper-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          className="-ml-1 rounded-lg p-2 text-ink-muted hover:bg-paper-sunk lg:hidden"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>

        <Link href="/" className="flex shrink-0 items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-sm font-black text-white">
            {STORE_NAME.slice(0, 1)}
          </span>
          <span className="font-display text-xl font-bold tracking-tight">{STORE_NAME}</span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={clsx(
                'rounded-full px-3.5 py-2 text-sm font-medium transition',
                pathname === item.href || pathname.startsWith(`${item.href}/`)
                  ? 'bg-paper-sunk text-ink'
                  : 'text-ink-muted hover:bg-paper-sunk hover:text-ink',
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <form onSubmit={onSearch} className="ml-auto hidden max-w-xs flex-1 md:block">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Search tees and designs"
              className="input !rounded-full !py-2 pl-9 text-sm"
              aria-label="Search"
            />
          </div>
        </form>

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <Link
            href="/cart"
            className="relative rounded-full p-2.5 text-ink-muted transition hover:bg-paper-sunk hover:text-ink"
            aria-label={`Cart, ${itemCount} items`}
          >
            <ShoppingBag className="h-5 w-5" />
            {itemCount > 0 && (
              <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">
                {itemCount > 99 ? '99+' : itemCount}
              </span>
            )}
          </Link>

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((open) => !open)}
                className="flex items-center gap-2 rounded-full p-1 pr-2 transition hover:bg-paper-sunk"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-xs font-bold text-white">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden text-sm font-medium sm:block">{user.name.split(' ')[0]}</span>
              </button>

              {accountOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setAccountOpen(false)} />
                  <div className="absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-xl border border-paper-line bg-paper shadow-lift">
                    <div className="border-b border-paper-line px-4 py-3">
                      <p className="truncate text-sm font-semibold">{user.name}</p>
                      <p className="truncate text-xs text-ink-muted">{user.email}</p>
                    </div>
                    <Link href="/account" className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-paper-sunk">
                      <UserIcon className="h-4 w-4 text-ink-muted" /> My account
                    </Link>
                    <Link href="/orders" className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-paper-sunk">
                      <Package className="h-4 w-4 text-ink-muted" /> My orders
                    </Link>
                    <Link
                      href="/account/designs"
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-paper-sunk"
                    >
                      <Sparkles className="h-4 w-4 text-ink-muted" /> Saved designs
                    </Link>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="flex w-full items-center gap-2.5 border-t border-paper-line px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <Link href="/login" className="btn-outline btn-sm ml-1 hidden sm:inline-flex">
              Sign in
            </Link>
          )}
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-paper-line bg-paper px-4 pb-4 pt-2 lg:hidden">
          <form onSubmit={onSearch} className="mb-3 md:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <input
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Search tees and designs"
                className="input !rounded-full pl-9"
              />
            </div>
          </form>
          <nav className="flex flex-col">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-paper-sunk hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
            {!user && (
              <Link href="/login" className="btn-primary mt-3">
                Sign in
              </Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}

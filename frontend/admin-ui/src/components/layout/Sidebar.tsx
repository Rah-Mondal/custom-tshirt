'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import {
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  Package,
  Palette,
  Settings,
  Shapes,
  ShoppingCart,
  Shirt,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { STORE_URL } from '@/lib/api';
import { STORE_NAME } from '@/lib/format';

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

const GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Overview',
    items: [{ href: '/', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Sales',
    items: [
      { href: '/orders', label: 'Orders', icon: ShoppingCart },
      { href: '/customers', label: 'Customers', icon: Users },
      { href: '/coupons', label: 'Coupons', icon: Tag },
    ],
  },
  {
    title: 'Catalog',
    items: [
      { href: '/products', label: 'T-shirts', icon: Shirt },
      { href: '/templates', label: 'Ready-made designs', icon: Palette },
      { href: '/designs', label: 'Design library', icon: ImageIcon },
      { href: '/categories', label: 'Categories', icon: Shapes },
    ],
  },
  {
    title: 'Store',
    items: [{ href: '/settings', label: 'Settings', icon: Settings }],
  },
];

export function Sidebar({
  open,
  onClose,
  orderBadge,
}: {
  open: boolean;
  onClose: () => void;
  orderBadge?: number;
}) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-ink/30 lg:hidden" onClick={onClose} />}

      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-paper-line bg-paper transition-transform lg:static lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-paper-line px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-sm font-black text-white">
              {STORE_NAME.slice(0, 1)}
            </span>
            <span>
              <span className="block text-sm font-bold leading-tight">{STORE_NAME}</span>
              <span className="block text-[11px] leading-tight text-ink-muted">Admin panel</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-faint hover:bg-paper-sunk lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 scroll-slim">
          {GROUPS.map((group) => (
            <div key={group.title} className="mb-5">
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-ink-faint">
                {group.title}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const badge = item.href === '/orders' ? orderBadge : undefined;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onClose}
                        className={clsx(
                          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
                          isActive(item.href)
                            ? 'bg-ink text-white'
                            : 'text-ink-muted hover:bg-paper-sunk hover:text-ink',
                        )}
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                        <span className="flex-1">{item.label}</span>
                        {badge ? (
                          <span
                            className={clsx(
                              'grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[10px] font-bold',
                              isActive(item.href) ? 'bg-white text-ink' : 'bg-accent-600 text-white',
                            )}
                          >
                            {badge > 99 ? '99+' : badge}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-paper-line p-3">
          <a
            href={STORE_URL}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-ink-muted transition hover:bg-paper-sunk hover:text-ink"
          >
            <Package className="h-4 w-4" />
            <span className="flex-1">View storefront</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </aside>
    </>
  );
}

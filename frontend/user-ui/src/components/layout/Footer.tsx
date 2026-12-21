import Link from 'next/link';
import { Mail, Phone } from 'lucide-react';
import { STORE_NAME, STORE_TAGLINE, SUPPORT_EMAIL, SUPPORT_PHONE } from '@/lib/format';

const COLUMNS = [
  {
    title: 'Shop',
    links: [
      { href: '/shop', label: 'All t-shirts' },
      { href: '/shop?gender=men', label: 'Men' },
      { href: '/shop?gender=women', label: 'Women' },
      { href: '/shop?gender=kids', label: 'Kids' },
      { href: '/shop?sort=popular', label: 'Bestsellers' },
    ],
  },
  {
    title: 'Create',
    links: [
      { href: '/customize', label: 'Design your own' },
      { href: '/designs', label: 'Design library' },
      { href: '/account/designs', label: 'Saved designs' },
    ],
  },
  {
    title: 'Help',
    links: [
      { href: '/track', label: 'Track your order' },
      { href: '/orders', label: 'My orders' },
      { href: '/account', label: 'My account' },
    ],
  },
];

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-20 border-t border-paper-line bg-paper">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-sm font-black text-white">
                {STORE_NAME.slice(0, 1)}
              </span>
              <span className="font-display text-xl font-bold">{STORE_NAME}</span>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-muted">
              {STORE_TAGLINE}. Pick a tee, drop in artwork you love or upload your own, place it exactly
              how you want it — we print it and ship it to your door.
            </p>
            <div className="mt-5 space-y-2 text-sm text-ink-muted">
              <a href={`mailto:${SUPPORT_EMAIL}`} className="flex items-center gap-2 hover:text-ink">
                <Mail className="h-4 w-4" /> {SUPPORT_EMAIL}
              </a>
              {SUPPORT_PHONE && (
                <a href={`tel:${SUPPORT_PHONE}`} className="flex items-center gap-2 hover:text-ink">
                  <Phone className="h-4 w-4" /> {SUPPORT_PHONE}
                </a>
              )}
            </div>
          </div>

          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">{column.title}</h3>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.href + link.label}>
                    <Link href={link.href} className="text-sm text-ink-muted transition hover:text-ink">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-paper-line pt-6 text-xs text-ink-faint sm:flex-row">
          <p>
            © {year} {STORE_NAME}. All rights reserved.
          </p>
          <p>Secure payments by Razorpay · Free shipping on bigger orders</p>
        </div>
      </div>
    </footer>
  );
}

import Link from 'next/link';
import { Palette, Search } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <p className="font-display text-7xl font-bold text-paper-line">404</p>
      <h1 className="mt-4 font-display text-3xl font-bold tracking-tight">This page took a different turn</h1>
      <p className="mt-3 text-sm text-ink-muted">
        The link may be old, or the design you were looking for is no longer published.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/shop" className="btn-outline">
          <Search className="h-4 w-4" /> Browse t-shirts
        </Link>
        <Link href="/customize" className="btn-accent">
          <Palette className="h-4 w-4" /> Design your own
        </Link>
      </div>
    </div>
  );
}

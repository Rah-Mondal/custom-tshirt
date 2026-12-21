'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { Crown, Palette, Search } from 'lucide-react';
import { apiList, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { Design, DesignCategory } from '@/lib/types';
import { EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui';

function DesignLibrary() {
  const [term, setTerm] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<DesignCategory[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiList<DesignCategory>('/api/designs/categories')
      .then((result) => setCategories(result.items))
      .catch(() => setCategories([]));
  }, []);

  const load = useCallback(
    async (nextPage: number, replace: boolean) => {
      setLoading(true);
      setError(null);
      try {
        const result = await apiList<Design>('/api/designs', {
          query: {
            page: nextPage,
            limit: 36,
            search: term || undefined,
            category: category || undefined,
            sort: term ? 'popular' : 'newest',
          },
        });
        setDesigns((prev) => (replace ? result.items : [...prev, ...result.items]));
        setHasMore(result.meta.hasNext);
        setTotal(result.meta.total);
      } catch (err) {
        setError(errorMessage(err, 'Could not load the design library'));
      } finally {
        setLoading(false);
      }
    },
    [term, category],
  );

  useEffect(() => {
    setPage(1);
    const timer = setTimeout(() => load(1, true), 250);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title="Design library"
        subtitle="Every piece of artwork you can drop onto a tee. Pick one and the editor opens with it ready to place."
        action={
          <Link href="/customize" className="btn-accent">
            <Palette className="h-4 w-4" /> Open the editor
          </Link>
        }
      />

      <div className="mt-7 space-y-4">
        <div className="relative max-w-lg">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search: flower, sky, home, rocket, cat…"
            className="input !rounded-full pl-10"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategory('')}
            className={clsx(
              'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
              category === '' ? 'bg-ink text-white' : 'bg-paper-sunk text-ink-muted hover:text-ink',
            )}
          >
            All
          </button>
          {categories.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.slug)}
              className={clsx(
                'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                category === item.slug ? 'bg-ink text-white' : 'bg-paper-sunk text-ink-muted hover:text-ink',
              )}
            >
              {item.name}
              <span className="ml-1.5 opacity-60">{item.designCount}</span>
            </button>
          ))}
        </div>

        <p className="text-sm text-ink-muted">{loading ? 'Searching…' : `${total} designs`}</p>
      </div>

      <div className="mt-8">
        {loading && designs.length === 0 ? (
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 18 }).map((_, index) => (
              <div key={index} className="skeleton aspect-square rounded-2xl" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => load(1, true)} />
        ) : designs.length === 0 ? (
          <EmptyState
            title="Nothing matched"
            description={`No artwork for "${term}". Try another word, or upload your own image inside the editor.`}
            action={
              <Link href="/customize" className="btn-accent">
                Upload your own
              </Link>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
              {designs.map((design) => (
                <Link
                  key={design.id}
                  href={`/customize?design=${design.id}`}
                  title={`Use "${design.name}"`}
                  className="group relative flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl border border-paper-line bg-paper p-4 transition hover:border-brand-400 hover:shadow-card"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={design.imageUrl}
                    alt={design.name}
                    className="h-16 w-16 object-contain transition group-hover:scale-110"
                    loading="lazy"
                  />
                  <span className="line-clamp-1 text-center text-[11px] font-medium text-ink-muted">
                    {design.name}
                  </span>
                  {design.isPremium && (
                    <span
                      className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-amber-400 text-amber-900"
                      title={`Premium · +${formatMoney(design.price)}`}
                    >
                      <Crown className="h-3 w-3" />
                    </span>
                  )}
                </Link>
              ))}
            </div>

            {hasMore && (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={() => {
                    const next = page + 1;
                    setPage(next);
                    load(next, false);
                  }}
                  disabled={loading}
                  className="btn-outline"
                >
                  {loading ? <Spinner /> : null} Load more designs
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function DesignsPage() {
  return (
    <Suspense fallback={<div className="grid min-h-[50vh] place-items-center"><Spinner /></div>}>
      <DesignLibrary />
    </Suspense>
  );
}

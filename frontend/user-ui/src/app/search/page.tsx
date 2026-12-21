'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiGet, errorMessage } from '@/lib/api';
import { Design, Product, Template } from '@/lib/types';
import { ProductCard } from '@/components/catalog/ProductCard';
import { TemplateCard } from '@/components/catalog/TemplateCard';
import { EmptyState, ErrorState, PageHeader, SectionHeading, Spinner } from '@/components/ui';

interface SearchResults {
  products: Product[];
  templates: Template[];
  designs: Design[];
}

function SearchResultsView() {
  const params = useSearchParams();
  const query = params.get('q') ?? '';

  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults({ products: [], templates: [], designs: [] });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    apiGet<SearchResults>('/api/search', { query: { q: query }, anonymous: true })
      .then(setResults)
      .catch((err) => setError(errorMessage(err, 'Search failed')))
      .finally(() => setLoading(false));
  }, [query]);

  const total =
    (results?.products.length ?? 0) + (results?.templates.length ?? 0) + (results?.designs.length ?? 0);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title={query ? `Results for “${query}”` : 'Search'}
        subtitle={loading ? 'Searching…' : `${total} match${total === 1 ? '' : 'es'} across tees, designs and artwork.`}
      />

      {loading ? (
        <div className="mt-10 grid place-items-center">
          <Spinner className="h-6 w-6 text-ink-muted" />
        </div>
      ) : error ? (
        <div className="mt-10">
          <ErrorState message={error} />
        </div>
      ) : total === 0 ? (
        <div className="mt-10">
          <EmptyState
            title="Nothing found"
            description={`We could not find anything for "${query}". Try a shorter or more general word.`}
            action={
              <Link href="/shop" className="btn-outline">
                Browse everything
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-10 space-y-14">
          {results!.templates.length > 0 && (
            <section>
              <SectionHeading title="Ready-made designs" href={`/shop?search=${encodeURIComponent(query)}`} />
              <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
                {results!.templates.map((template) => (
                  <TemplateCard key={template.id} template={template} />
                ))}
              </div>
            </section>
          )}

          {results!.products.length > 0 && (
            <section>
              <SectionHeading
                title="Blank t-shirts"
                href={`/shop?tab=blanks&search=${encodeURIComponent(query)}`}
              />
              <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
                {results!.products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          )}

          {results!.designs.length > 0 && (
            <section>
              <SectionHeading
                title="Artwork you can print"
                subtitle="Click any of these to open the editor with it already placed."
                href={`/designs?search=${encodeURIComponent(query)}`}
                linkLabel="See all artwork"
              />
              <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
                {results!.designs.map((design) => (
                  <Link
                    key={design.id}
                    href={`/customize?design=${design.id}`}
                    className="group flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl border border-paper-line bg-paper p-4 transition hover:border-brand-400 hover:shadow-card"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={design.imageUrl}
                      alt={design.name}
                      className="h-16 w-16 object-contain transition group-hover:scale-110"
                    />
                    <span className="line-clamp-1 text-center text-[11px] font-medium text-ink-muted">
                      {design.name}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="grid min-h-[50vh] place-items-center"><Spinner /></div>}>
      <SearchResultsView />
    </Suspense>
  );
}

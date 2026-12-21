'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SlidersHorizontal, X } from 'lucide-react';
import { apiList, errorMessage } from '@/lib/api';
import { Category, Product, Template } from '@/lib/types';
import { ProductCard } from '@/components/catalog/ProductCard';
import { TemplateCard } from '@/components/catalog/TemplateCard';
import { EmptyState, ErrorState, GridSkeleton, PageHeader } from '@/components/ui';

type Tab = 'designs' | 'blanks';

const SORTS_TEMPLATE = [
  { value: 'curated', label: 'Curated' },
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];

const SORTS_PRODUCT = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Most popular' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'name', label: 'Name A–Z' },
];

const GENDERS = [
  { value: '', label: 'Everyone' },
  { value: 'men', label: 'Men' },
  { value: 'women', label: 'Women' },
  { value: 'unisex', label: 'Unisex' },
  { value: 'kids', label: 'Kids' },
];

export function ShopBrowser() {
  const router = useRouter();
  const params = useSearchParams();

  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) || 'designs');
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [category, setCategory] = useState(params.get('category') ?? '');
  const [gender, setGender] = useState(params.get('gender') ?? '');
  const [maxPrice, setMaxPrice] = useState(params.get('maxPrice') ?? '');
  const [sort, setSort] = useState(params.get('sort') ?? 'curated');
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiList<Category>('/api/categories')
      .then((result) => setCategories(result.items))
      .catch(() => setCategories([]));
  }, []);

  // Switching tabs changes which sort values are legal.
  useEffect(() => {
    const allowed = (tab === 'designs' ? SORTS_TEMPLATE : SORTS_PRODUCT).map((s) => s.value);
    if (!allowed.includes(sort)) setSort(tab === 'designs' ? 'curated' : 'newest');
  }, [tab, sort]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'designs') {
        const result = await apiList<Template>('/api/templates', {
          query: { page, limit: 16, search: search || undefined, sort },
        });
        setTemplates(result.items);
        setTotalPages(result.meta.totalPages);
        setTotal(result.meta.total);
      } else {
        const result = await apiList<Product>('/api/products', {
          query: {
            page,
            limit: 16,
            search: search || undefined,
            category: category || undefined,
            gender: gender || undefined,
            maxPrice: maxPrice || undefined,
            sort,
          },
        });
        setProducts(result.items);
        setTotalPages(result.meta.totalPages);
        setTotal(result.meta.total);
      }
    } catch (err) {
      setError(errorMessage(err, 'Could not load the catalog'));
    } finally {
      setLoading(false);
    }
  }, [tab, page, search, category, gender, maxPrice, sort]);

  // Debounced so typing in the search box does not fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  // Keep the URL shareable.
  useEffect(() => {
    const next = new URLSearchParams();
    if (tab !== 'designs') next.set('tab', tab);
    if (search) next.set('search', search);
    if (category) next.set('category', category);
    if (gender) next.set('gender', gender);
    if (maxPrice) next.set('maxPrice', maxPrice);
    if (sort) next.set('sort', sort);
    const query = next.toString();
    router.replace(query ? `/shop?${query}` : '/shop', { scroll: false });
  }, [tab, search, category, gender, maxPrice, sort, router]);

  useEffect(() => {
    setPage(1);
  }, [tab, search, category, gender, maxPrice, sort]);

  const sorts = tab === 'designs' ? SORTS_TEMPLATE : SORTS_PRODUCT;
  const activeFilters = useMemo(
    () => [category, gender, maxPrice].filter(Boolean).length,
    [category, gender, maxPrice],
  );

  function clearFilters() {
    setCategory('');
    setGender('');
    setMaxPrice('');
    setSearch('');
  }

  return (
    <>
      <PageHeader
        title={tab === 'designs' ? 'Ready-made designs' : 'Blank t-shirts'}
        subtitle={
          tab === 'designs'
            ? 'Buy one as it is, or open it in the editor and change the artwork, colour and placement.'
            : 'Start with a blank and bring your own artwork. Every tee here is printable front and back.'
        }
      />

      <div className="mt-6 flex flex-wrap items-center gap-3 border-b border-paper-line pb-5">
        <div className="flex rounded-full bg-paper-sunk p-1">
          {(['designs', 'blanks'] as Tab[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                tab === value ? 'bg-paper text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {value === 'designs' ? 'Ready-made' : 'Blank tees'}
            </button>
          ))}
        </div>

        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={tab === 'designs' ? 'Search designs…' : 'Search tees…'}
          className="input !w-auto min-w-[14rem] flex-1 !rounded-full !py-2"
        />

        <select value={sort} onChange={(event) => setSort(event.target.value)} className="input !w-auto !rounded-full !py-2">
          {sorts.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        {tab === 'blanks' && (
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            className="btn-outline btn-sm !rounded-full"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
            {activeFilters > 0 && (
              <span className="grid h-4 w-4 place-items-center rounded-full bg-ink text-[10px] text-white">
                {activeFilters}
              </span>
            )}
          </button>
        )}

        <span className="ml-auto text-sm text-ink-muted">
          {loading ? 'Loading…' : `${total} result${total === 1 ? '' : 's'}`}
        </span>
      </div>

      {tab === 'blanks' && filtersOpen && (
        <div className="mt-5 grid gap-4 rounded-2xl border border-paper-line bg-paper p-5 sm:grid-cols-3">
          <div>
            <label className="label">Category</label>
            <select value={category} onChange={(event) => setCategory(event.target.value)} className="input">
              <option value="">All categories</option>
              {categories.map((item) => (
                <option key={item.id} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Fit for</label>
            <select value={gender} onChange={(event) => setGender(event.target.value)} className="input">
              {GENDERS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Max price</label>
            <input
              type="number"
              min={0}
              value={maxPrice}
              onChange={(event) => setMaxPrice(event.target.value)}
              placeholder="e.g. 999"
              className="input"
            />
          </div>
          {activeFilters > 0 && (
            <button type="button" onClick={clearFilters} className="btn-ghost btn-sm justify-self-start">
              <X className="h-3.5 w-3.5" /> Clear filters
            </button>
          )}
        </div>
      )}

      <div className="mt-8">
        {loading ? (
          <GridSkeleton count={8} />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : tab === 'designs' ? (
          templates.length ? (
            <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
              {templates.map((template) => (
                <TemplateCard key={template.id} template={template} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No designs match that"
              description="Try a different word, or start from a blank tee and build your own."
              action={
                <button type="button" onClick={clearFilters} className="btn-outline">
                  Clear search
                </button>
              }
            />
          )
        ) : products.length ? (
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No t-shirts match those filters"
            description="Loosen a filter or two and try again."
            action={
              <button type="button" onClick={clearFilters} className="btn-outline">
                Clear filters
              </button>
            }
          />
        )}
      </div>

      {totalPages > 1 && !loading && (
        <div className="mt-10 flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="btn-outline btn-sm"
          >
            Previous
          </button>
          <span className="px-3 text-sm text-ink-muted">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((value) => value + 1)}
            className="btn-outline btn-sm"
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}

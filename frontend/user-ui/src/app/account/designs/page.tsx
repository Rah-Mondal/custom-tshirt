'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Palette } from 'lucide-react';
import { apiGet, errorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Customization } from '@/lib/types';
import { EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';

/**
 * Every canvas the shopper has saved. Opening one re-loads it in the editor
 * with all layers intact, so a design can be reused or tweaked later.
 */
export default function SavedDesignsPage() {
  const router = useRouter();
  const { user, initialising } = useAuthStore();

  const [designs, setDesigns] = useState<Customization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialising && !user) router.replace('/login?next=/account/designs');
  }, [initialising, user, router]);

  useEffect(() => {
    if (!user) return;
    apiGet<Customization[]>('/api/customizations/mine')
      .then(setDesigns)
      .catch((err) => setError(errorMessage(err, 'Could not load your designs')))
      .finally(() => setLoading(false));
  }, [user]);

  if (initialising || loading) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner className="h-6 w-6 text-ink-muted" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title="Saved designs"
        subtitle="Everything you have created. Open one to edit it or order it again."
        action={
          <Link href="/customize" className="btn-accent">
            <Palette className="h-4 w-4" /> New design
          </Link>
        }
      />

      <div className="mt-8">
        {error ? (
          <ErrorState message={error} />
        ) : designs.length === 0 ? (
          <EmptyState
            icon={<Palette className="h-6 w-6" />}
            title="No saved designs yet"
            description="Anything you build in the editor is kept here so you can come back to it."
            action={
              <Link href="/customize" className="btn-accent">
                Start designing
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {designs.map((design) => (
              <Link
                key={design.uuid}
                href={`/customize?customization=${design.uuid}`}
                className="card group p-4 transition hover:shadow-lift"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                    <Palette className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="line-clamp-1 text-sm font-semibold group-hover:text-brand-600">
                      {design.name || 'Untitled design'}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {design.layers.length} layer{design.layers.length === 1 ? '' : 's'} ·{' '}
                      {formatDate(design.createdAt)}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-xs font-semibold text-brand-600">Open in the editor →</p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

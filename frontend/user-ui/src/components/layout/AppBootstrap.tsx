'use client';

import { useEffect } from 'react';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';

/**
 * Runs once on mount: restores the session from localStorage and loads the
 * cart (guest or account). Rendering nothing keeps it out of the layout flow.
 */
export function AppBootstrap() {
  const hydrate = useAuthStore((state) => state.hydrate);
  const fetchCart = useCartStore((state) => state.fetch);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await hydrate();
      if (!cancelled) await fetchCart({ silent: true });
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrate, fetchCart]);

  return null;
}

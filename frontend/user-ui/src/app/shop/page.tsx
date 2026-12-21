import { Suspense } from 'react';
import { ShopBrowser } from './ShopBrowser';
import { GridSkeleton } from '@/components/ui';

export const metadata = { title: 'Shop t-shirts' };

export default function ShopPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Suspense fallback={<GridSkeleton />}>
        <ShopBrowser />
      </Suspense>
    </div>
  );
}

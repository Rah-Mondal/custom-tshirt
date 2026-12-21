import { Suspense } from 'react';
import { Customizer } from './Customizer';
import { Spinner } from '@/components/ui';

export const metadata = {
  title: 'Design your t-shirt',
  description: 'Pick a tee, drop in artwork, place it exactly how you want and order it.',
};

export default function CustomizePage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-[60vh] place-items-center">
          <div className="flex items-center gap-2 text-sm text-ink-muted">
            <Spinner /> Loading the editor…
          </div>
        </div>
      }
    >
      <Customizer />
    </Suspense>
  );
}

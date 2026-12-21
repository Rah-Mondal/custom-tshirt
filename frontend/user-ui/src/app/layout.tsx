import type { Metadata } from 'next';
import { Toaster } from 'react-hot-toast';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { AppBootstrap } from '@/components/layout/AppBootstrap';
import { STORE_NAME, STORE_TAGLINE } from '@/lib/format';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: `${STORE_NAME} — ${STORE_TAGLINE}`,
    template: `%s · ${STORE_NAME}`,
  },
  description:
    'Design your own t-shirt: pick a tee, drop in artwork from our library or upload your own, place it exactly how you like, and we print and ship it.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <AppBootstrap />
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
        <Toaster
          position="bottom-center"
          toastOptions={{
            duration: 3500,
            style: {
              background: '#111827',
              color: '#fff',
              borderRadius: '9999px',
              padding: '10px 18px',
              fontSize: '14px',
            },
            success: { iconTheme: { primary: '#F97316', secondary: '#fff' } },
          }}
        />
      </body>
    </html>
  );
}

import type { Metadata } from 'next';
import { Toaster } from 'react-hot-toast';
import { AdminShell } from '@/components/layout/AdminShell';
import { STORE_NAME } from '@/lib/format';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: `${STORE_NAME} Admin`,
    template: `%s · ${STORE_NAME} Admin`,
  },
  description: 'Manage t-shirts, designs, orders, invoices and delivery tracking.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AdminShell>{children}</AdminShell>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3500,
            style: {
              background: '#0F172A',
              color: '#fff',
              borderRadius: '10px',
              padding: '10px 16px',
              fontSize: '14px',
            },
            success: { iconTheme: { primary: '#6366F1', secondary: '#fff' } },
          }}
        />
      </body>
    </html>
  );
}

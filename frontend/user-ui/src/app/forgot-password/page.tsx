'use client';

import Link from 'next/link';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { MailCheck } from 'lucide-react';
import { apiPost, errorMessage } from '@/lib/api';
import { Spinner } from '@/components/ui';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  /** In development the API returns the link so you can test without SMTP. */
  const [devLink, setDevLink] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await apiPost<{ resetUrl?: string } | null>(
        '/api/auth/forgot-password',
        { email },
        { anonymous: true },
      );
      setDevLink(result?.resetUrl ?? null);
      setSent(true);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="card p-7">
        {sent ? (
          <div className="text-center">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-600">
              <MailCheck className="h-6 w-6" />
            </div>
            <h1 className="font-display text-2xl font-bold">Check your inbox</h1>
            <p className="mt-2 text-sm text-ink-muted">
              If an account exists for <strong className="text-ink">{email}</strong>, a reset link is on its
              way. It expires in one hour.
            </p>

            {devLink && (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left">
                <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
                  Development mode
                </p>
                <p className="mt-1 text-xs text-amber-900">No mail server configured, so here is the link:</p>
                <Link href={devLink} className="mt-2 block break-all text-xs font-medium text-amber-900 underline">
                  {devLink}
                </Link>
              </div>
            )}

            <Link href="/login" className="btn-outline mt-6 w-full">
              Back to sign in
            </Link>
          </div>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold">Forgot your password?</h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              Enter the email you signed up with and we will send you a link to set a new one.
            </p>

            <form onSubmit={onSubmit} className="mt-7 space-y-4">
              <div>
                <label className="label">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  className="input"
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy ? <Spinner /> : null} Send reset link
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-ink-muted">
              Remembered it?{' '}
              <Link href="/login" className="font-semibold text-ink underline-offset-4 hover:underline">
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

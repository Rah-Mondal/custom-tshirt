'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { Check } from 'lucide-react';
import { apiPost, errorMessage } from '@/lib/api';
import { Spinner } from '@/components/ui';

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const checks = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'Contains a letter', ok: /[a-zA-Z]/.test(password) },
    { label: 'Contains a number', ok: /\d/.test(password) },
    { label: 'Both entries match', ok: password.length > 0 && password === confirm },
  ];

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (checks.some((check) => !check.ok)) {
      toast.error('Please satisfy all the rules below');
      return;
    }
    setBusy(true);
    try {
      await apiPost('/api/auth/reset-password', { token, password }, { anonymous: true });
      toast.success('Password updated — you can sign in now');
      router.push('/login');
    } catch (error) {
      toast.error(errorMessage(error, 'That reset link is invalid or has expired'));
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
        <div className="card p-7 text-center">
          <h1 className="font-display text-2xl font-bold">Link not valid</h1>
          <p className="mt-2 text-sm text-ink-muted">
            This page needs a reset token. Request a fresh link and try again.
          </p>
          <Link href="/forgot-password" className="btn-primary mt-6 w-full">
            Request a new link
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="card p-7">
        <h1 className="font-display text-2xl font-bold">Set a new password</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Choose something you have not used here before.
        </p>

        <form onSubmit={onSubmit} className="mt-7 space-y-4">
          <div>
            <label className="label">New password</label>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="input"
              autoComplete="new-password"
            />
          </div>
          <div>
            <label className="label">Confirm password</label>
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className="input"
              autoComplete="new-password"
            />
          </div>

          <ul className="space-y-1">
            {checks.map((check) => (
              <li
                key={check.label}
                className={`flex items-center gap-1.5 text-xs ${
                  check.ok ? 'text-emerald-600' : 'text-ink-faint'
                }`}
              >
                <Check className="h-3 w-3" /> {check.label}
              </li>
            ))}
          </ul>

          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? <Spinner /> : null} Update password
          </button>
        </form>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="grid min-h-[60vh] place-items-center"><Spinner /></div>}>
      <ResetForm />
    </Suspense>
  );
}

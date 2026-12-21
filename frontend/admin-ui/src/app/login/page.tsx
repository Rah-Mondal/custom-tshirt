'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { STORE_NAME } from '@/lib/format';
import { Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';

export default function AdminLoginPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const busy = useAuthStore((state) => state.busy);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const user = await login(email, password);
      toast.success(`Signed in as ${user.role}`);
      router.replace('/');
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not sign you in';
      setError(message);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-paper-soft px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-base font-black text-white">
            {STORE_NAME.slice(0, 1)}
          </span>
          <div>
            <p className="text-lg font-bold leading-tight">{STORE_NAME}</p>
            <p className="text-xs leading-tight text-ink-muted">Admin panel</p>
          </div>
        </div>

        <div className="card p-7">
          <h1 className="text-xl font-bold">Sign in to continue</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Staff accounts only. Customer logins will be rejected.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label className="label">Email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  autoComplete="email"
                  className="input pl-9"
                  placeholder="admin@teeverse.test"
                />
              </div>
            </div>

            <div>
              <label className="label">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  autoComplete="current-password"
                  className="input px-9"
                  placeholder="Your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-faint hover:text-ink"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? <Spinner /> : <ShieldCheck className="h-4 w-4" />} Sign in
            </button>
          </form>
        </div>

        <p className="mt-5 text-center text-xs text-ink-faint">
          First run? Import <code className="font-mono">backend/database/schema.sql</code> then sign in with{' '}
          <code className="font-mono">admin@teeverse.test</code> / <code className="font-mono">Admin@12345</code>
        </p>
      </div>
    </div>
  );
}

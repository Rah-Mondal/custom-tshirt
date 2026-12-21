'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { STORE_NAME } from '@/lib/format';
import { Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const login = useAuthStore((state) => state.login);
  const busy = useAuthStore((state) => state.busy);
  const fetchCart = useCartStore((state) => state.fetch);

  const next = params.get('next') || '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    try {
      const user = await login(email, password);
      await fetchCart({ silent: true });
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      router.push(next);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fieldErrors);
        toast.error(error.message);
      } else {
        toast.error('Could not sign you in');
      }
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="card p-7">
        <h1 className="font-display text-2xl font-bold">Welcome back</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Sign in to check out, track orders and find your saved designs.
        </p>

        <form onSubmit={onSubmit} className="mt-7 space-y-4">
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
                placeholder="you@example.com"
              />
            </div>
            {errors.email && <p className="field-error">{errors.email}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="label mb-0">Password</label>
              <Link href="/forgot-password" className="text-xs font-medium text-brand-600 hover:underline">
                Forgot?
              </Link>
            </div>
            <div className="relative mt-1.5">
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
            {errors.password && <p className="field-error">{errors.password}</p>}
          </div>

          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? <Spinner /> : null} Sign in
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-muted">
          New to {STORE_NAME}?{' '}
          <Link
            href={`/signup${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`}
            className="font-semibold text-ink underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>

      <p className="mt-6 text-center text-xs text-ink-faint">
        Anything you designed before signing in moves into your account automatically.
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="grid min-h-[60vh] place-items-center"><Spinner /></div>}>
      <LoginForm />
    </Suspense>
  );
}

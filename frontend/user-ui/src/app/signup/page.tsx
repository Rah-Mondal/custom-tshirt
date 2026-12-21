'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { Check, Eye, EyeOff } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { AddressInput } from '@/lib/types';
import { STORE_NAME } from '@/lib/format';
import { AddressFields, EMPTY_ADDRESS } from '@/components/forms/AddressFields';
import { Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';

function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const register = useAuthStore((state) => state.register);
  const busy = useAuthStore((state) => state.busy);
  const fetchCart = useCartStore((state) => state.fetch);

  const next = params.get('next') || '/';
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [address, setAddress] = useState<AddressInput>({ ...EMPTY_ADDRESS });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const passwordChecks = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'Contains a letter', ok: /[a-zA-Z]/.test(password) },
    { label: 'Contains a number', ok: /\d/.test(password) },
  ];

  function goToAddress(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextErrors.name = 'Please enter your full name';
    if (!/^\S+@\S+\.\S+$/.test(email)) nextErrors.email = 'Enter a valid email address';
    if (!/^[+]?[\d\s-]{8,20}$/.test(phone)) nextErrors.phone = 'Enter a valid phone number';
    if (passwordChecks.some((check) => !check.ok)) nextErrors.password = 'Password does not meet the rules';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    // Pre-fill the delivery name and phone from the account details.
    setAddress((prev) => ({ ...prev, fullName: prev.fullName || name, phone: prev.phone || phone }));
    setStep(2);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    try {
      const user = await register({ name, email, phone, password, address });
      await fetchCart({ silent: true });
      toast.success(`Welcome aboard, ${user.name.split(' ')[0]}!`);
      router.push(next);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fieldErrors);
        toast.error(error.message);
        // Account-level problems live on step one.
        if (['name', 'email', 'phone', 'password'].some((field) => error.fieldErrors[field])) {
          setStep(1);
        }
      } else {
        toast.error('Could not create your account');
      }
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="mb-7 flex items-center gap-3">
        {([1, 2] as const).map((value) => (
          <div key={value} className="flex flex-1 items-center gap-3">
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                step >= value ? 'bg-ink text-white' : 'bg-paper-sunk text-ink-faint'
              }`}
            >
              {step > value ? <Check className="h-4 w-4" /> : value}
            </span>
            <span className={`text-sm font-medium ${step >= value ? 'text-ink' : 'text-ink-faint'}`}>
              {value === 1 ? 'Your details' : 'Delivery address'}
            </span>
            {value === 1 && <span className="h-px flex-1 bg-paper-line" />}
          </div>
        ))}
      </div>

      <div className="card p-7">
        {step === 1 ? (
          <>
            <h1 className="font-display text-2xl font-bold">Create your account</h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              It takes a minute, and your designs come with you.
            </p>

            <form onSubmit={goToAddress} className="mt-7 space-y-4">
              <div>
                <label className="label">Full name *</label>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="input"
                  autoComplete="name"
                  placeholder="Your name"
                />
                {errors.name && <p className="field-error">{errors.name}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Email *</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="input"
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                  {errors.email && <p className="field-error">{errors.email}</p>}
                </div>
                <div>
                  <label className="label">Phone *</label>
                  <input
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    className="input"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="10-digit mobile"
                  />
                  {errors.phone && <p className="field-error">{errors.phone}</p>}
                </div>
              </div>

              <div>
                <label className="label">Password *</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="input pr-10"
                    autoComplete="new-password"
                    placeholder="Choose a password"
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
                <ul className="mt-2.5 space-y-1">
                  {passwordChecks.map((check) => (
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
                {errors.password && <p className="field-error">{errors.password}</p>}
              </div>

              <button type="submit" className="btn-primary w-full">
                Continue to address →
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold">Where should we deliver?</h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              This becomes your default address — you can add more or change it any time.
            </p>

            <form onSubmit={onSubmit} className="mt-7">
              <AddressFields
                value={address}
                onChange={setAddress}
                errors={errors}
                errorPrefix="address."
              />

              <div className="mt-7 flex gap-3">
                <button type="button" onClick={() => setStep(1)} className="btn-outline">
                  ← Back
                </button>
                <button type="submit" disabled={busy} className="btn-primary flex-1">
                  {busy ? <Spinner /> : null} Create account
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      <p className="mt-6 text-center text-sm text-ink-muted">
        Already have a {STORE_NAME} account?{' '}
        <Link
          href={`/login${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`}
          className="font-semibold text-ink underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="grid min-h-[60vh] place-items-center"><Spinner /></div>}>
      <SignupForm />
    </Suspense>
  );
}

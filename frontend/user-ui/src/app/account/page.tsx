'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { MapPin, Package, Palette, Pencil, Plus, Trash2, User } from 'lucide-react';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost, apiPut, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { Address, AddressInput } from '@/lib/types';
import { AddressFields, EMPTY_ADDRESS } from '@/components/forms/AddressFields';
import { PageHeader, Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';

interface Summary {
  orderCount: number;
  totalSpent: number;
  activeOrders: number;
  savedDesigns: number;
  addressCount: number;
}

export default function AccountPage() {
  const router = useRouter();
  const { user, addresses, initialising } = useAuthStore();
  const refreshProfile = useAuthStore((state) => state.refreshProfile);
  const updateProfile = useAuthStore((state) => state.updateProfile);

  const [summary, setSummary] = useState<Summary | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [editingId, setEditingId] = useState<number | 'new' | null>(null);
  const [draft, setDraft] = useState<AddressInput>({ ...EMPTY_ADDRESS });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savingAddress, setSavingAddress] = useState(false);

  useEffect(() => {
    if (!initialising && !user) router.replace('/login?next=/account');
  }, [initialising, user, router]);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone ?? '');
    apiGet<Summary>('/api/account/summary').then(setSummary).catch(() => setSummary(null));
  }, [user]);

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile({ name, phone });
      toast.success('Profile updated');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSavingProfile(false);
    }
  }

  function startEdit(address: Address) {
    setEditingId(address.id);
    setErrors({});
    setDraft({
      label: address.label,
      fullName: address.full_name,
      phone: address.phone,
      alternatePhone: address.alternate_phone ?? '',
      line1: address.line1,
      line2: address.line2 ?? '',
      landmark: address.landmark ?? '',
      city: address.city,
      state: address.state,
      pincode: address.pincode,
      country: address.country,
      isDefault: Boolean(address.is_default),
    });
  }

  function startNew() {
    setEditingId('new');
    setErrors({});
    setDraft({
      ...EMPTY_ADDRESS,
      fullName: user?.name ?? '',
      phone: user?.phone ?? '',
      isDefault: addresses.length === 0,
    });
  }

  async function saveAddress(event: React.FormEvent) {
    event.preventDefault();
    setSavingAddress(true);
    setErrors({});
    try {
      if (editingId === 'new') await apiPost('/api/addresses', draft);
      else await apiPut(`/api/addresses/${editingId}`, draft);
      await refreshProfile();
      setEditingId(null);
      toast.success('Address saved');
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      toast.error(errorMessage(error, 'Please check the address fields'));
    } finally {
      setSavingAddress(false);
    }
  }

  async function makeDefault(id: number) {
    try {
      await apiPatch(`/api/addresses/${id}/default`);
      await refreshProfile();
      toast.success('Default address updated');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function removeAddress(id: number) {
    if (!window.confirm('Remove this address?')) return;
    try {
      await apiDelete(`/api/addresses/${id}`);
      await refreshProfile();
      toast.success('Address removed');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  if (initialising || !user) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner className="h-6 w-6 text-ink-muted" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader title="My account" subtitle={user.email} />

      {summary && (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { label: 'Orders', value: summary.orderCount, href: '/orders', icon: Package },
            { label: 'In progress', value: summary.activeOrders, href: '/orders', icon: Package },
            {
              label: 'Saved designs',
              value: summary.savedDesigns,
              href: '/account/designs',
              icon: Palette,
            },
            { label: 'Total spent', value: formatMoney(summary.totalSpent), href: '/orders', icon: User },
          ].map((stat) => (
            <Link key={stat.label} href={stat.href} className="card p-4 transition hover:shadow-lift">
              <stat.icon className="h-4 w-4 text-ink-faint" />
              <p className="mt-3 text-xl font-bold">{stat.value}</p>
              <p className="text-xs text-ink-muted">{stat.label}</p>
            </Link>
          ))}
        </div>
      )}

      {/* ------------------------------ profile ------------------------------ */}
      <section className="card mt-8 p-6">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <User className="h-4 w-4 text-ink-muted" /> Your details
        </h2>
        <form onSubmit={saveProfile} className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Full name</label>
            <input value={name} onChange={(event) => setName(event.target.value)} className="input" />
          </div>
          <div>
            <label className="label">Phone</label>
            <input value={phone} onChange={(event) => setPhone(event.target.value)} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Email</label>
            <input value={user.email} disabled className="input bg-paper-sunk text-ink-muted" />
            <p className="mt-1 text-xs text-ink-faint">
              Email cannot be changed here — contact support if you need to.
            </p>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" disabled={savingProfile} className="btn-primary">
              {savingProfile ? <Spinner /> : null} Save changes
            </button>
          </div>
        </form>
      </section>

      {/* ----------------------------- addresses ----------------------------- */}
      <section className="card mt-6 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <MapPin className="h-4 w-4 text-ink-muted" /> Saved addresses
          </h2>
          {editingId === null && (
            <button type="button" onClick={startNew} className="btn-outline btn-sm">
              <Plus className="h-3.5 w-3.5" /> Add address
            </button>
          )}
        </div>

        {editingId !== null ? (
          <form onSubmit={saveAddress} className="mt-5">
            <AddressFields value={draft} onChange={setDraft} errors={errors} />
            <label className="mt-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.isDefault}
                onChange={(event) => setDraft({ ...draft, isDefault: event.target.checked })}
                className="h-4 w-4 accent-ink"
              />
              Make this my default delivery address
            </label>
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={() => setEditingId(null)} className="btn-outline">
                Cancel
              </button>
              <button type="submit" disabled={savingAddress} className="btn-primary">
                {savingAddress ? <Spinner /> : null} Save address
              </button>
            </div>
          </form>
        ) : addresses.length === 0 ? (
          <p className="mt-5 text-sm text-ink-muted">
            No addresses yet. Add one so checkout is a single click next time.
          </p>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {addresses.map((address) => (
              <div key={address.id} className="rounded-xl border border-paper-line p-4 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {address.full_name}
                    <span className="chip !py-0.5 text-[10px]">{address.label}</span>
                  </p>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(address)}
                      className="rounded-lg p-1.5 text-ink-faint hover:bg-paper-sunk hover:text-ink"
                      aria-label="Edit address"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeAddress(address.id)}
                      className="rounded-lg p-1.5 text-ink-faint hover:bg-red-50 hover:text-red-600"
                      aria-label="Remove address"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-ink-muted">
                  {[address.line1, address.line2, address.landmark].filter(Boolean).join(', ')}
                </p>
                <p className="text-ink-muted">
                  {address.city}, {address.state} — {address.pincode}
                </p>
                <p className="mt-1 text-ink-muted">{address.phone}</p>

                {address.is_default ? (
                  <span className="mt-3 inline-block text-[11px] font-bold uppercase tracking-wide text-emerald-600">
                    Default
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => makeDefault(address.id)}
                    className="mt-3 text-[11px] font-semibold text-brand-600 hover:underline"
                  >
                    Make default
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

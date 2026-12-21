'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { apiDelete, apiGet, apiPost, apiPut, errorMessage } from '@/lib/api';
import { formatDate, formatDateInput, formatMoney } from '@/lib/format';
import { Coupon } from '@/lib/types';
import {
  Badge,
  EmptyState,
  Modal,
  PageHeader,
  Spinner,
  TableSkeleton,
  Toggle,
} from '@/components/ui';

interface Draft {
  id?: number;
  code: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: string;
  minOrderValue: string;
  maxDiscount: string;
  usageLimit: string;
  perUserLimit: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
}

const EMPTY: Draft = {
  code: '',
  description: '',
  discountType: 'percent',
  discountValue: '10',
  minOrderValue: '0',
  maxDiscount: '',
  usageLimit: '',
  perUserLimit: '1',
  startsAt: '',
  expiresAt: '',
  isActive: true,
};

export default function CouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCoupons(await apiGet<Coupon[]>('/api/admin/coupons'));
    } catch (err) {
      toast.error(errorMessage(err, 'Could not load coupons'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function save() {
    if (!draft) return;
    if (draft.code.trim().length < 3) {
      toast.error('Codes need at least 3 characters');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        code: draft.code.trim().toUpperCase(),
        description: draft.description,
        discountType: draft.discountType,
        discountValue: Number(draft.discountValue || 0),
        minOrderValue: Number(draft.minOrderValue || 0),
        maxDiscount: draft.maxDiscount ? Number(draft.maxDiscount) : null,
        usageLimit: draft.usageLimit ? Number(draft.usageLimit) : null,
        perUserLimit: Number(draft.perUserLimit || 1),
        startsAt: draft.startsAt || '',
        expiresAt: draft.expiresAt || '',
        isActive: draft.isActive,
      };

      if (draft.id) await apiPut(`/api/admin/coupons/${draft.id}`, payload);
      else await apiPost('/api/admin/coupons', payload);

      toast.success(draft.id ? 'Coupon updated' : 'Coupon created');
      setDraft(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save this coupon'));
    } finally {
      setSaving(false);
    }
  }

  async function remove(coupon: Coupon) {
    if (!window.confirm(`Delete coupon ${coupon.code}?`)) return;
    try {
      await apiDelete(`/api/admin/coupons/${coupon.id}`);
      toast.success('Coupon removed');
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  function isExpired(coupon: Coupon) {
    return Boolean(coupon.expires_at && new Date(coupon.expires_at) < new Date());
  }

  return (
    <>
      <PageHeader
        title="Coupons"
        subtitle="Discount codes shoppers can apply in the cart."
        action={
          <button type="button" onClick={() => setDraft({ ...EMPTY })} className="btn-primary btn-sm">
            <Plus className="h-3.5 w-3.5" /> New coupon
          </button>
        }
      />

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : coupons.length === 0 ? (
        <EmptyState
          icon={<Tag className="h-5 w-5" />}
          title="No coupons yet"
          description="Create a welcome code to nudge first-time shoppers."
          action={
            <button type="button" onClick={() => setDraft({ ...EMPTY })} className="btn-primary">
              <Plus className="h-4 w-4" /> Create a coupon
            </button>
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Discount</th>
                <th>Conditions</th>
                <th>Used</th>
                <th>Valid until</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((coupon) => (
                <tr key={coupon.id}>
                  <td>
                    <p className="font-mono text-sm font-bold">{coupon.code}</p>
                    {coupon.description && (
                      <p className="text-[11px] text-ink-faint">{coupon.description}</p>
                    )}
                  </td>
                  <td className="text-sm font-semibold">
                    {coupon.discount_type === 'percent'
                      ? `${coupon.discount_value}%`
                      : formatMoney(coupon.discount_value)}
                    {coupon.max_discount != null && (
                      <span className="block text-[11px] font-normal text-ink-faint">
                        max {formatMoney(coupon.max_discount)}
                      </span>
                    )}
                  </td>
                  <td className="text-xs text-ink-muted">
                    Min order {formatMoney(coupon.min_order_value)}
                    <br />
                    {coupon.per_user_limit} per customer
                  </td>
                  <td className="text-sm">
                    {coupon.used_count}
                    {coupon.usage_limit != null && (
                      <span className="text-ink-faint"> / {coupon.usage_limit}</span>
                    )}
                  </td>
                  <td className="text-xs text-ink-muted">
                    {coupon.expires_at ? formatDate(coupon.expires_at) : 'No expiry'}
                  </td>
                  <td>
                    <Badge
                      tone={!coupon.is_active ? 'neutral' : isExpired(coupon) ? 'danger' : 'success'}
                      dot
                    >
                      {!coupon.is_active ? 'Disabled' : isExpired(coupon) ? 'Expired' : 'Live'}
                    </Badge>
                  </td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            id: coupon.id,
                            code: coupon.code,
                            description: coupon.description ?? '',
                            discountType: coupon.discount_type,
                            discountValue: String(coupon.discount_value),
                            minOrderValue: String(coupon.min_order_value),
                            maxDiscount: coupon.max_discount != null ? String(coupon.max_discount) : '',
                            usageLimit: coupon.usage_limit != null ? String(coupon.usage_limit) : '',
                            perUserLimit: String(coupon.per_user_limit),
                            startsAt: formatDateInput(coupon.starts_at),
                            expiresAt: formatDateInput(coupon.expires_at),
                            isActive: Boolean(coupon.is_active),
                          })
                        }
                        className="rounded-lg p-1.5 text-ink-muted hover:bg-paper-sunk hover:text-ink"
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(coupon)}
                        className="rounded-lg p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit coupon' : 'New coupon'}
        footer={
          <>
            <button type="button" onClick={() => setDraft(null)} className="btn-outline">
              Cancel
            </button>
            <button type="button" onClick={save} disabled={saving} className="btn-primary">
              {saving ? <Spinner /> : null} Save coupon
            </button>
          </>
        }
      >
        {draft && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Code *</label>
                <input
                  value={draft.code}
                  onChange={(event) => setDraft({ ...draft, code: event.target.value.toUpperCase() })}
                  className="input font-mono uppercase"
                  placeholder="WELCOME10"
                />
              </div>
              <div>
                <label className="label">Type</label>
                <select
                  value={draft.discountType}
                  onChange={(event) =>
                    setDraft({ ...draft, discountType: event.target.value as 'percent' | 'fixed' })
                  }
                  className="input"
                >
                  <option value="percent">Percentage off</option>
                  <option value="fixed">Fixed amount off</option>
                </select>
              </div>
            </div>

            <div>
              <label className="label">Description</label>
              <input
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                className="input"
                placeholder="10% off your first order"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="label">
                  {draft.discountType === 'percent' ? 'Percent off' : 'Amount off'}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.discountValue}
                  onChange={(event) => setDraft({ ...draft, discountValue: event.target.value })}
                  className="input"
                />
              </div>
              <div>
                <label className="label">Min order</label>
                <input
                  type="number"
                  min={0}
                  value={draft.minOrderValue}
                  onChange={(event) => setDraft({ ...draft, minOrderValue: event.target.value })}
                  className="input"
                />
              </div>
              <div>
                <label className="label">Max discount</label>
                <input
                  type="number"
                  min={0}
                  value={draft.maxDiscount}
                  onChange={(event) => setDraft({ ...draft, maxDiscount: event.target.value })}
                  className="input"
                  placeholder="No cap"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Total uses</label>
                <input
                  type="number"
                  min={0}
                  value={draft.usageLimit}
                  onChange={(event) => setDraft({ ...draft, usageLimit: event.target.value })}
                  className="input"
                  placeholder="Unlimited"
                />
              </div>
              <div>
                <label className="label">Uses per customer</label>
                <input
                  type="number"
                  min={0}
                  value={draft.perUserLimit}
                  onChange={(event) => setDraft({ ...draft, perUserLimit: event.target.value })}
                  className="input"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Starts</label>
                <input
                  type="date"
                  value={draft.startsAt}
                  onChange={(event) => setDraft({ ...draft, startsAt: event.target.value })}
                  className="input"
                />
              </div>
              <div>
                <label className="label">Expires</label>
                <input
                  type="date"
                  value={draft.expiresAt}
                  onChange={(event) => setDraft({ ...draft, expiresAt: event.target.value })}
                  className="input"
                />
              </div>
            </div>

            <Toggle
              checked={draft.isActive}
              onChange={(next) => setDraft({ ...draft, isActive: next })}
              label="Active"
              description="Customers can apply this code at checkout"
            />
          </div>
        )}
      </Modal>
    </>
  );
}

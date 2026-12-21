'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Info, Plus, Save, Users } from 'lucide-react';
import { apiGet, apiPost, apiPut, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Modal, PageHeader, Spinner } from '@/components/ui';
import { useAuthStore } from '@/store/auth';

interface StaffMember {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: 'admin' | 'staff';
  is_active: number;
  last_login_at: string | null;
}

/** Keys the storefront reads; anything else typed in is kept but unused. */
const FIELDS: Array<{ key: string; label: string; hint?: string; type?: string }> = [
  { key: 'store_name', label: 'Store name' },
  { key: 'store_tagline', label: 'Tagline' },
  { key: 'support_email', label: 'Support email', type: 'email' },
  { key: 'support_phone', label: 'Support phone' },
  {
    key: 'shipping_flat_rate',
    label: 'Flat shipping fee',
    hint: 'Charged when the order is below the free-shipping threshold',
    type: 'number',
  },
  {
    key: 'free_shipping_above',
    label: 'Free shipping above',
    hint: 'Orders at or over this value ship free',
    type: 'number',
  },
  { key: 'tax_percent', label: 'GST %', type: 'number' },
  { key: 'return_window_days', label: 'Return window (days)', type: 'number' },
];

export default function SettingsPage() {
  const currentUser = useAuthStore((state) => state.user);
  const isSuperAdmin = currentUser?.role === 'admin';

  const [settings, setSettings] = useState<Record<string, string>>({});
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'staff' as 'staff' | 'admin',
  });
  const [inviting, setInviting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const values = await apiGet<Record<string, string>>('/api/admin/settings');
      setSettings(values);
      if (isSuperAdmin) {
        const team = await apiGet<StaffMember[]>('/api/admin/staff').catch(() => []);
        setStaff(team);
      }
    } catch (err) {
      toast.error(errorMessage(err, 'Could not load settings'));
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  async function save() {
    setSaving(true);
    try {
      await apiPut('/api/admin/settings', settings);
      toast.success('Settings saved');
    } catch (err) {
      toast.error(errorMessage(err, 'Only an admin can change store settings'));
    } finally {
      setSaving(false);
    }
  }

  async function addStaff() {
    if (invite.password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    setInviting(true);
    try {
      await apiPost('/api/admin/staff', invite);
      toast.success('Team member added');
      setInviteOpen(false);
      setInvite({ name: '', email: '', phone: '', password: '', role: 'staff' });
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not add this team member'));
    } finally {
      setInviting(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner className="h-6 w-6 text-ink-muted" />
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Store details shown to customers, plus who can get into this panel."
        action={
          <button type="button" onClick={save} disabled={saving || !isSuperAdmin} className="btn-primary btn-sm">
            {saving ? <Spinner className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />} Save settings
          </button>
        }
      />

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
        <p className="text-sm text-sky-900">
          Shipping, tax and payment behaviour are driven by <code className="font-mono">backend/.env</code> —
          the values here are what the storefront <em>displays</em>. Change both together so they agree.
        </p>
      </div>

      <section className="card p-5">
        <h2 className="mb-4 text-base font-semibold">Store details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((field) => (
            <div key={field.key}>
              <label className="label">{field.label}</label>
              <input
                type={field.type ?? 'text'}
                value={settings[field.key] ?? ''}
                onChange={(event) => setSettings({ ...settings, [field.key]: event.target.value })}
                disabled={!isSuperAdmin}
                className="input disabled:bg-paper-sunk"
              />
              {field.hint && <p className="mt-1 text-[11px] text-ink-faint">{field.hint}</p>}
            </div>
          ))}
        </div>

        {!isSuperAdmin && (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
            You are signed in as staff — only an admin can change store settings.
          </p>
        )}
      </section>

      {isSuperAdmin && (
        <section className="card mt-6 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Users className="h-4 w-4 text-ink-muted" /> Team
            </h2>
            <button type="button" onClick={() => setInviteOpen(true)} className="btn-outline btn-sm">
              <Plus className="h-3.5 w-3.5" /> Add team member
            </button>
          </div>

          <div className="table-wrap !border-0 !shadow-none">
            <table className="table !min-w-0">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Last sign-in</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((member) => (
                  <tr key={member.id}>
                    <td className="text-sm font-medium">
                      {member.name}
                      {member.id === currentUser?.id && (
                        <span className="ml-2 text-[11px] text-ink-faint">(you)</span>
                      )}
                    </td>
                    <td className="text-sm text-ink-muted">{member.email}</td>
                    <td className="text-sm capitalize">{member.role}</td>
                    <td className="text-xs text-ink-muted">
                      {member.last_login_at ? formatDateTime(member.last_login_at) : 'Never'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Add a team member"
        description="They sign in at this same admin URL with the password you set."
        footer={
          <>
            <button type="button" onClick={() => setInviteOpen(false)} className="btn-outline">
              Cancel
            </button>
            <button type="button" onClick={addStaff} disabled={inviting} className="btn-primary">
              {inviting ? <Spinner /> : null} Add member
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label">Name *</label>
            <input
              value={invite.name}
              onChange={(event) => setInvite({ ...invite, name: event.target.value })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Email *</label>
            <input
              type="email"
              value={invite.email}
              onChange={(event) => setInvite({ ...invite, email: event.target.value })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Phone</label>
            <input
              value={invite.phone}
              onChange={(event) => setInvite({ ...invite, phone: event.target.value })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Temporary password *</label>
            <input
              value={invite.password}
              onChange={(event) => setInvite({ ...invite, password: event.target.value })}
              className="input font-mono"
              placeholder="At least 8 characters"
            />
          </div>
          <div>
            <label className="label">Role</label>
            <select
              value={invite.role}
              onChange={(event) => setInvite({ ...invite, role: event.target.value as 'staff' | 'admin' })}
              className="input"
            >
              <option value="staff">Staff — orders and catalog</option>
              <option value="admin">Admin — everything, including settings</option>
            </select>
          </div>
        </div>
      </Modal>
    </>
  );
}

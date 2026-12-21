'use client';

import { AddressInput } from '@/lib/types';

export const EMPTY_ADDRESS: AddressInput = {
  label: 'Home',
  fullName: '',
  phone: '',
  alternatePhone: '',
  line1: '',
  line2: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  country: 'India',
  isDefault: true,
};

const LABELS = ['Home', 'Work', 'Other'];

interface AddressFieldsProps {
  value: AddressInput;
  onChange: (next: AddressInput) => void;
  errors?: Record<string, string>;
  /** Prefix used by the API's field paths, e.g. `address.` during sign-up. */
  errorPrefix?: string;
}

/** Shared between sign-up, the account page and checkout. */
export function AddressFields({ value, onChange, errors = {}, errorPrefix = '' }: AddressFieldsProps) {
  function set<K extends keyof AddressInput>(key: K, next: AddressInput[K]) {
    onChange({ ...value, [key]: next });
  }

  const error = (field: string) => errors[`${errorPrefix}${field}`];

  return (
    <div className="space-y-4">
      <div>
        <label className="label">Save as</label>
        <div className="flex gap-2">
          {LABELS.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => set('label', label)}
              className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                value.label === label ? 'border-ink bg-ink text-white' : 'border-paper-line hover:border-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Full name *</label>
          <input
            value={value.fullName}
            onChange={(event) => set('fullName', event.target.value)}
            className="input"
            placeholder="Who should we deliver to?"
            autoComplete="name"
          />
          {error('fullName') && <p className="field-error">{error('fullName')}</p>}
        </div>
        <div>
          <label className="label">Phone *</label>
          <input
            value={value.phone}
            onChange={(event) => set('phone', event.target.value)}
            className="input"
            placeholder="10-digit mobile number"
            inputMode="tel"
            autoComplete="tel"
          />
          {error('phone') && <p className="field-error">{error('phone')}</p>}
        </div>
      </div>

      <div>
        <label className="label">Address line 1 *</label>
        <input
          value={value.line1}
          onChange={(event) => set('line1', event.target.value)}
          className="input"
          placeholder="House / flat number, building, street"
          autoComplete="address-line1"
        />
        {error('line1') && <p className="field-error">{error('line1')}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Address line 2</label>
          <input
            value={value.line2 ?? ''}
            onChange={(event) => set('line2', event.target.value)}
            className="input"
            placeholder="Area, colony (optional)"
            autoComplete="address-line2"
          />
        </div>
        <div>
          <label className="label">Landmark</label>
          <input
            value={value.landmark ?? ''}
            onChange={(event) => set('landmark', event.target.value)}
            className="input"
            placeholder="Near… (optional)"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label">City *</label>
          <input
            value={value.city}
            onChange={(event) => set('city', event.target.value)}
            className="input"
            autoComplete="address-level2"
          />
          {error('city') && <p className="field-error">{error('city')}</p>}
        </div>
        <div>
          <label className="label">State *</label>
          <input
            value={value.state}
            onChange={(event) => set('state', event.target.value)}
            className="input"
            autoComplete="address-level1"
          />
          {error('state') && <p className="field-error">{error('state')}</p>}
        </div>
        <div>
          <label className="label">PIN code *</label>
          <input
            value={value.pincode}
            onChange={(event) => set('pincode', event.target.value.replace(/\D/g, '').slice(0, 6))}
            className="input"
            inputMode="numeric"
            autoComplete="postal-code"
          />
          {error('pincode') && <p className="field-error">{error('pincode')}</p>}
        </div>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Plus, Type } from 'lucide-react';
import { DesignLayer } from '@/lib/types';

const FONTS = [
  { label: 'Impact', value: 'Impact, "Arial Black", sans-serif' },
  { label: 'Sans', value: 'ui-sans-serif, system-ui, sans-serif' },
  { label: 'Serif', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Mono', value: 'ui-monospace, "Courier New", monospace' },
  { label: 'Script', value: '"Brush Script MT", "Segoe Script", cursive' },
];

const SWATCHES = [
  '#111827', '#FFFFFF', '#EF4444', '#F97316', '#F59E0B', '#10B981',
  '#0EA5E9', '#6366F1', '#A855F7', '#EC4899', '#78350F', '#6B7280',
];

interface TextPanelProps {
  /** The currently selected layer, when it happens to be a text layer. */
  selected: DesignLayer | null;
  onAdd: (text: string, style: Partial<DesignLayer>) => void;
  onChange: (patch: Partial<DesignLayer>) => void;
}

export function TextPanel({ selected, onAdd, onChange }: TextPanelProps) {
  const [draft, setDraft] = useState('');
  const editing = selected?.type === 'text' ? selected : null;

  const value = editing?.text ?? draft;
  const fontFamily = editing?.fontFamily ?? FONTS[0].value;
  const color = editing?.color ?? '#111827';
  const align = editing?.align ?? 'center';
  const isBold = (editing?.fontWeight ?? '700') === '700';
  const isItalic = editing?.fontStyle === 'italic';

  function update(patch: Partial<DesignLayer>) {
    if (editing) onChange(patch);
  }

  function handleAdd() {
    const text = draft.trim();
    if (!text) return;
    onAdd(text, { fontFamily, color, align: align as DesignLayer['align'] });
    setDraft('');
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4 scroll-slim">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
        <Type className="h-4 w-4 text-ink-muted" />
        {editing ? 'Edit text' : 'Add text'}
      </div>

      <label className="label">Your words</label>
      <textarea
        value={value}
        onChange={(event) =>
          editing ? update({ text: event.target.value }) : setDraft(event.target.value)
        }
        rows={3}
        maxLength={120}
        placeholder="Type something…"
        className="input resize-none"
      />
      <p className="mt-1 text-right text-[11px] text-ink-faint">{value.length}/120</p>

      <label className="label mt-4">Font</label>
      <div className="grid grid-cols-2 gap-2">
        {FONTS.map((font) => (
          <button
            key={font.value}
            type="button"
            onClick={() => update({ fontFamily: font.value })}
            disabled={!editing}
            style={{ fontFamily: font.value }}
            className={clsx(
              'rounded-xl border px-3 py-2.5 text-sm transition disabled:opacity-50',
              fontFamily === font.value ? 'border-ink bg-paper-sunk' : 'border-paper-line hover:border-ink',
            )}
          >
            {font.label}
          </button>
        ))}
      </div>

      <label className="label mt-4">Colour</label>
      <div className="flex flex-wrap gap-2">
        {SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            onClick={() => update({ color: swatch })}
            disabled={!editing}
            aria-label={swatch}
            className={clsx(
              'h-7 w-7 rounded-full border transition disabled:opacity-50',
              color.toLowerCase() === swatch.toLowerCase()
                ? 'border-ink ring-2 ring-ink ring-offset-2'
                : 'border-paper-line hover:border-ink-faint',
            )}
            style={{ backgroundColor: swatch }}
          />
        ))}
        <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-paper-line">
          <input
            type="color"
            value={color}
            disabled={!editing}
            onChange={(event) => update({ color: event.target.value })}
            className="absolute -left-2 -top-2 h-12 w-12 cursor-pointer border-0 p-0"
          />
        </label>
      </div>

      <label className="label mt-4">Style</label>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!editing}
          onClick={() => update({ fontWeight: isBold ? '400' : '700' })}
          className={clsx(
            'grid h-9 w-9 place-items-center rounded-lg border transition disabled:opacity-50',
            isBold ? 'border-ink bg-ink text-white' : 'border-paper-line hover:border-ink',
          )}
          aria-label="Bold"
        >
          <Bold className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={!editing}
          onClick={() => update({ fontStyle: isItalic ? 'normal' : 'italic' })}
          className={clsx(
            'grid h-9 w-9 place-items-center rounded-lg border transition disabled:opacity-50',
            isItalic ? 'border-ink bg-ink text-white' : 'border-paper-line hover:border-ink',
          )}
          aria-label="Italic"
        >
          <Italic className="h-4 w-4" />
        </button>

        <div className="ml-2 flex gap-1 rounded-lg border border-paper-line p-1">
          {([
            ['left', AlignLeft],
            ['center', AlignCenter],
            ['right', AlignRight],
          ] as const).map(([value, Icon]) => (
            <button
              key={value}
              type="button"
              disabled={!editing}
              onClick={() => update({ align: value })}
              className={clsx(
                'grid h-7 w-7 place-items-center rounded transition disabled:opacity-50',
                align === value ? 'bg-ink text-white' : 'text-ink-muted hover:bg-paper-sunk',
              )}
              aria-label={`Align ${value}`}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>
      </div>

      {editing && (
        <>
          <label className="label mt-4">
            Size <span className="font-normal normal-case text-ink-faint">({editing.fontSize ?? 12}%)</span>
          </label>
          <input
            type="range"
            min={3}
            max={40}
            step={0.5}
            value={editing.fontSize ?? 12}
            onChange={(event) => update({ fontSize: Number(event.target.value) })}
            className="w-full accent-brand-500"
          />

          <label className="label mt-3">
            Letter spacing{' '}
            <span className="font-normal normal-case text-ink-faint">({editing.letterSpacing ?? 0})</span>
          </label>
          <input
            type="range"
            min={-10}
            max={40}
            step={1}
            value={editing.letterSpacing ?? 0}
            onChange={(event) => update({ letterSpacing: Number(event.target.value) })}
            className="w-full accent-brand-500"
          />
        </>
      )}

      {!editing && (
        <button type="button" onClick={handleAdd} disabled={!draft.trim()} className="btn-primary mt-6">
          <Plus className="h-4 w-4" /> Add to shirt
        </button>
      )}

      {editing && (
        <p className="mt-6 rounded-xl bg-paper-sunk px-3 py-2.5 text-xs text-ink-muted">
          Drag the text on the shirt to move it, use the corner dots to resize, and the top handle to
          rotate.
        </p>
      )}
    </div>
  );
}

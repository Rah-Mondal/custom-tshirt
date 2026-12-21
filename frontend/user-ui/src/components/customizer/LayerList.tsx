'use client';

import clsx from 'clsx';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  FlipHorizontal,
  FlipVertical,
  Image as ImageIcon,
  Layers,
  Trash2,
  Type,
} from 'lucide-react';
import { DesignLayer } from '@/lib/types';
import { EmptyState } from '@/components/ui';

interface LayerListProps {
  layers: DesignLayer[];
  side: 'front' | 'back';
  selectedId: string | null;
  onSelect: (id: string) => void;
  onChange: (id: string, patch: Partial<DesignLayer>) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onReorder: (id: string, direction: 'up' | 'down') => void;
}

export function LayerList({
  layers,
  side,
  selectedId,
  onSelect,
  onChange,
  onDelete,
  onDuplicate,
  onReorder,
}: LayerListProps) {
  // Topmost layer first, which matches how people think about a stack.
  const sideLayers = layers
    .filter((layer) => layer.side === side)
    .slice()
    .sort((a, b) => b.zIndex - a.zIndex);

  const selected = sideLayers.find((layer) => layer.id === selectedId) ?? null;

  if (!sideLayers.length) {
    return (
      <div className="p-4">
        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title={`Nothing on the ${side} yet`}
          description="Pick a design or add some text, and it will show up here."
        />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4 scroll-slim">
      <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-faint">
        {side} layers ({sideLayers.length})
      </h4>

      <ul className="space-y-2">
        {sideLayers.map((layer, index) => (
          <li key={layer.id}>
            <button
              type="button"
              onClick={() => onSelect(layer.id)}
              className={clsx(
                'flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition',
                selectedId === layer.id
                  ? 'border-brand-500 bg-brand-50'
                  : 'border-paper-line hover:border-ink-faint',
              )}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-paper-sunk">
                {layer.type === 'image' && layer.src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={layer.src} alt="" className="h-full w-full object-contain p-1" />
                ) : layer.type === 'text' ? (
                  <Type className="h-4 w-4 text-ink-muted" />
                ) : (
                  <ImageIcon className="h-4 w-4 text-ink-muted" />
                )}
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {layer.type === 'text' ? layer.text || 'Text' : 'Artwork'}
                </span>
                <span className="block text-[11px] text-ink-faint">
                  {Math.round(layer.width)}% wide · {Math.round(layer.rotation)}°
                </span>
              </span>

              <span className="flex shrink-0 gap-0.5">
                <span
                  role="button"
                  tabIndex={0}
                  title="Bring forward"
                  onClick={(event) => {
                    event.stopPropagation();
                    onReorder(layer.id, 'up');
                  }}
                  onKeyDown={(event) => event.key === 'Enter' && onReorder(layer.id, 'up')}
                  className={clsx(
                    'grid h-7 w-7 place-items-center rounded-md text-ink-muted hover:bg-paper-sunk',
                    index === 0 && 'pointer-events-none opacity-30',
                  )}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </span>
                <span
                  role="button"
                  tabIndex={0}
                  title="Send backward"
                  onClick={(event) => {
                    event.stopPropagation();
                    onReorder(layer.id, 'down');
                  }}
                  onKeyDown={(event) => event.key === 'Enter' && onReorder(layer.id, 'down')}
                  className={clsx(
                    'grid h-7 w-7 place-items-center rounded-md text-ink-muted hover:bg-paper-sunk',
                    index === sideLayers.length - 1 && 'pointer-events-none opacity-30',
                  )}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {selected && (
        <div className="mt-5 space-y-4 rounded-xl border border-paper-line bg-paper-soft p-4">
          <h5 className="text-xs font-bold uppercase tracking-wider text-ink-faint">Selected layer</h5>

          <div>
            <label className="label">
              Opacity <span className="font-normal normal-case">({Math.round(selected.opacity * 100)}%)</span>
            </label>
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round(selected.opacity * 100)}
              onChange={(event) => onChange(selected.id, { opacity: Number(event.target.value) / 100 })}
              className="w-full accent-brand-500"
            />
          </div>

          <div>
            <label className="label">
              Rotation <span className="font-normal normal-case">({Math.round(selected.rotation)}°)</span>
            </label>
            <input
              type="range"
              min={-180}
              max={180}
              value={Math.round(selected.rotation)}
              onChange={(event) => onChange(selected.id, { rotation: Number(event.target.value) })}
              className="w-full accent-brand-500"
            />
          </div>

          <div>
            <label className="label">
              Size <span className="font-normal normal-case">({Math.round(selected.width)}%)</span>
            </label>
            <input
              type="range"
              min={5}
              max={120}
              value={Math.round(selected.width)}
              onChange={(event) => {
                const width = Number(event.target.value);
                const ratio = selected.height / selected.width || 1;
                onChange(selected.id, { width, height: width * ratio });
              }}
              className="w-full accent-brand-500"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onChange(selected.id, { flipX: !selected.flipX })}
              className={clsx('btn-outline btn-sm', selected.flipX && '!border-ink !bg-ink !text-white')}
            >
              <FlipHorizontal className="h-3.5 w-3.5" /> Flip
            </button>
            <button
              type="button"
              onClick={() => onChange(selected.id, { flipY: !selected.flipY })}
              className={clsx('btn-outline btn-sm', selected.flipY && '!border-ink !bg-ink !text-white')}
            >
              <FlipVertical className="h-3.5 w-3.5" /> Flip
            </button>
            <button type="button" onClick={() => onDuplicate(selected.id)} className="btn-outline btn-sm">
              <Copy className="h-3.5 w-3.5" /> Duplicate
            </button>
            <button
              type="button"
              onClick={() => onDelete(selected.id)}
              className="btn-sm btn inline-flex border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>

          <div className="flex gap-2 border-t border-paper-line pt-3">
            <button
              type="button"
              onClick={() => onChange(selected.id, { x: 50 })}
              className="btn-ghost btn-sm flex-1"
            >
              Centre horizontally
            </button>
            <button
              type="button"
              onClick={() => onChange(selected.id, { y: 50 })}
              className="btn-ghost btn-sm flex-1"
            >
              Centre vertically
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

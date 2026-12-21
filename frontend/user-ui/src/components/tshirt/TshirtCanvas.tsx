'use client';

import { CSSProperties, ReactNode, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { DesignLayer, PrintArea } from '@/lib/types';
import { TshirtShape } from './TshirtShape';

export interface TshirtCanvasProps {
  colorHex: string;
  side: 'front' | 'back';
  printArea: PrintArea;
  layers: DesignLayer[];
  /** A photographed blank, when the admin uploaded one for this colourway. */
  mockupUrl?: string | null;
  /** Dashed guide showing the printable window (customiser only). */
  showPrintArea?: boolean;
  className?: string;
  /** Worn on a model: drop the floor shadow under the tee. */
  hideGround?: boolean;
  /** Absolutely positioned extras rendered on top of the print area. */
  overlay?: ReactNode;
  /** Receives the measured pixel box of the print area whenever it changes. */
  onPrintAreaResize?: (rect: { width: number; height: number }) => void;
  printAreaRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Renders a t-shirt with its artwork layers.
 *
 * Every layer stores geometry as a percentage of the print area, so one saved
 * design renders identically on a 120px cart thumbnail and on a full-screen
 * editor — and the backend can hand the same numbers to the print team.
 */
export function TshirtCanvas({
  colorHex,
  side,
  printArea,
  layers,
  mockupUrl,
  showPrintArea = false,
  className,
  hideGround,
  overlay,
  onPrintAreaResize,
  printAreaRef,
}: TshirtCanvasProps) {
  const internalRef = useRef<HTMLDivElement>(null);
  const areaRef = printAreaRef ?? internalRef;
  const [areaSize, setAreaSize] = useState({ width: 0, height: 0 });

  // Text sizes are percentages too, so they need the measured pixel width.
  useLayoutEffect(() => {
    const node = areaRef.current;
    if (!node) return;

    const measure = () => {
      const rect = node.getBoundingClientRect();
      const next = { width: rect.width, height: rect.height };
      setAreaSize((prev) => (prev.width === next.width && prev.height === next.height ? prev : next));
      onPrintAreaResize?.(next);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [areaRef, onPrintAreaResize]);

  const visible = layers
    .filter((layer) => layer.side === side)
    .slice()
    .sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div className={clsx('relative aspect-[5/6] w-full select-none overflow-hidden', className)}>
      {mockupUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mockupUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-contain"
          draggable={false}
        />
      ) : (
        <TshirtShape colorHex={colorHex} side={side} hideGround={hideGround} className="absolute inset-0 h-full w-full" />
      )}

      <div
        ref={areaRef}
        className={clsx(
          'absolute',
          showPrintArea && 'rounded-sm outline-dashed outline-1 outline-offset-2 outline-ink/25',
        )}
        style={{
          left: `${printArea.x}%`,
          top: `${printArea.y}%`,
          width: `${printArea.width}%`,
          height: `${printArea.height}%`,
        }}
      >
        {visible.map((layer) => (
          <LayerView key={layer.id} layer={layer} areaSize={areaSize} />
        ))}
        {/* Fabric light/shade over the print so artwork looks printed, not pasted */}
        {visible.length > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              mixBlendMode: 'multiply',
              background:
                'linear-gradient(90deg, rgba(0,0,0,.14) 0%, rgba(255,255,255,0) 22%, rgba(255,255,255,0) 72%, rgba(0,0,0,.18) 100%), linear-gradient(180deg, rgba(255,255,255,0) 60%, rgba(0,0,0,.08) 100%)',
            }}
          />
        )}
        {overlay}
      </div>
    </div>
  );
}

function LayerView({ layer, areaSize }: { layer: DesignLayer; areaSize: { width: number; height: number } }) {
  const style: CSSProperties = {
    position: 'absolute',
    left: `${layer.x}%`,
    top: `${layer.y}%`,
    width: `${layer.width}%`,
    height: `${layer.height}%`,
    transform: `translate(-50%, -50%) rotate(${layer.rotation}deg) scale(${layer.flipX ? -1 : 1}, ${
      layer.flipY ? -1 : 1
    })`,
    opacity: layer.opacity,
    pointerEvents: 'none',
  };

  if (layer.type === 'text') {
    // fontSize is a percentage of the print area width.
    const fontSizePx = ((layer.fontSize ?? 12) / 100) * (areaSize.width || 0);
    return (
      <div style={style}>
        <div
          className="flex h-full w-full items-center justify-center overflow-visible whitespace-pre-wrap break-words leading-tight"
          style={{
            fontFamily: layer.fontFamily || 'Impact, "Arial Black", sans-serif',
            fontSize: fontSizePx ? `${fontSizePx}px` : undefined,
            fontWeight: layer.fontWeight || '700',
            fontStyle: layer.fontStyle || 'normal',
            color: layer.color || '#111827',
            textAlign: layer.align || 'center',
            letterSpacing: layer.letterSpacing ? `${layer.letterSpacing / 100}em` : undefined,
          }}
        >
          {layer.text}
        </div>
      </div>
    );
  }

  if (!layer.src) return null;
  return (
    <div style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={layer.src}
        alt=""
        className="h-full w-full object-contain"
        draggable={false}
        crossOrigin="anonymous"
      />
    </div>
  );
}

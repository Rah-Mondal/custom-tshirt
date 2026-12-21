'use client';

import { CSSProperties, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { DesignLayer, PrintArea } from '@/lib/types';
import { contrastText } from '@/lib/format';

/**
 * Renders a t-shirt and its artwork layers — the admin-side twin of the
 * storefront renderer, so what staff see on an order is exactly what the
 * shopper designed. Geometry is a percentage of the print area.
 */
export function TshirtCanvas({
  colorHex,
  side,
  printArea,
  layers,
  mockupUrl,
  showPrintArea = false,
  className,
}: {
  colorHex: string;
  side: 'front' | 'back';
  printArea: PrintArea;
  layers: DesignLayer[];
  mockupUrl?: string | null;
  showPrintArea?: boolean;
  className?: string;
}) {
  const areaRef = useRef<HTMLDivElement>(null);
  const [areaWidth, setAreaWidth] = useState(0);

  useLayoutEffect(() => {
    const node = areaRef.current;
    if (!node) return;
    const measure = () => setAreaWidth(node.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const visible = layers
    .filter((layer) => layer.side === side)
    .slice()
    .sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div className={clsx('relative aspect-[5/6] w-full select-none overflow-hidden', className)}>
      {mockupUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mockupUrl} alt="" className="absolute inset-0 h-full w-full object-contain" />
      ) : (
        <TeeShape colorHex={colorHex} side={side} />
      )}

      <div
        ref={areaRef}
        className={clsx('absolute', showPrintArea && 'outline-dashed outline-1 outline-offset-2 outline-ink/25')}
        style={{
          left: `${printArea.x}%`,
          top: `${printArea.y}%`,
          width: `${printArea.width}%`,
          height: `${printArea.height}%`,
        }}
      >
        {visible.map((layer) => (
          <LayerView key={layer.id} layer={layer} areaWidth={areaWidth} />
        ))}
      </div>
    </div>
  );
}

function LayerView({ layer, areaWidth }: { layer: DesignLayer; areaWidth: number }) {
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
  };

  if (layer.type === 'text') {
    const fontSizePx = ((layer.fontSize ?? 12) / 100) * (areaWidth || 0);
    return (
      <div style={style}>
        <div
          className="flex h-full w-full items-center justify-center whitespace-pre-wrap break-words leading-tight"
          style={{
            fontFamily: layer.fontFamily || 'Impact, "Arial Black", sans-serif',
            fontSize: fontSizePx ? `${fontSizePx}px` : undefined,
            fontWeight: layer.fontWeight || '700',
            fontStyle: layer.fontStyle || 'normal',
            color: layer.color || '#0F172A',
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
      <img src={layer.src} alt="" className="h-full w-full object-contain" />
    </div>
  );
}

function TeeShape({ colorHex, side }: { colorHex: string; side: 'front' | 'back' }) {
  const isLight = contrastText(colorHex) === '#0F172A';
  const shade = isLight ? '#000000' : '#FFFFFF';
  const outline = isLight ? 'rgba(15,23,42,.22)' : 'rgba(255,255,255,.22)';

  const neck =
    side === 'front'
      ? 'C236,52 220,68 200,68 C180,68 164,52 160,28'
      : 'C238,44 220,52 200,52 C180,52 162,44 160,28';

  const body = `M160,28 C160,28 142,24 128,30 L40,74 C34,77 32,84 35,90 L62,150
    C65,157 73,160 80,157 L112,140 L112,436 C112,445 119,452 128,452 L272,452
    C281,452 288,445 288,436 L288,140 L320,157 C327,160 335,157 338,150 L365,90
    C368,84 366,77 360,74 L272,30 C258,24 240,28 240,28 ${neck} Z`;

  return (
    <svg viewBox="0 0 400 480" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <path d={body} fill={colorHex} stroke={outline} strokeWidth="2" strokeLinejoin="round" />
      <path
        d={
          side === 'front'
            ? 'M158,30 C166,56 180,72 200,72 C220,72 234,56 242,30'
            : 'M158,30 C164,48 180,58 200,58 C220,58 236,48 242,30'
        }
        fill="none"
        stroke={outline}
        strokeWidth="5"
        strokeLinecap="round"
      />
      <g fill={shade} opacity={isLight ? 0.06 : 0.09}>
        <path d="M132,452 C140,408 136,360 128,318 L112,330 L112,436 C112,445 119,452 128,452 Z" />
        <path d="M268,452 C260,408 264,360 272,318 L288,330 L288,436 C288,445 281,452 272,452 Z" />
      </g>
    </svg>
  );
}

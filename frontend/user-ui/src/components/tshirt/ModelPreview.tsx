'use client';

import clsx from 'clsx';
import { Shirt, User } from 'lucide-react';
import { DesignLayer, PrintArea } from '@/lib/types';
import { TshirtCanvas } from './TshirtCanvas';

export type PreviewMode = 'flat' | 'model';

interface ModelPreviewProps {
  colorHex: string;
  side: 'front' | 'back';
  printArea: PrintArea;
  layers: DesignLayer[];
  className?: string;
}

/**
 * Shows the finished design worn by a man.
 *
 * The figure is drawn in a 400x720 box. The tee occupies the 400x480 box that
 * starts 80 units down, which is exactly the coordinate space TshirtShape and
 * every saved print area already use — so artwork lands on the chest/back
 * precisely where it will be printed, with no extra maths.
 */
export function ModelPreview({ colorHex, side, printArea, layers, className }: ModelPreviewProps) {
  const front = side === 'front';

  return (
    <div className={clsx('relative mx-auto aspect-[5/9] w-full select-none overflow-hidden', className)}>
      <svg
        viewBox="0 0 400 720"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <radialGradient id="mp-bg" cx="50%" cy="38%" r="75%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#e7e5e4" />
          </radialGradient>
          <radialGradient id="mp-floor" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#000" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="mp-skin" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#c98f66" />
            <stop offset="45%" stopColor="#e2ae86" />
            <stop offset="100%" stopColor="#c58a60" />
          </linearGradient>
          <linearGradient id="mp-jeans" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#26344f" />
            <stop offset="50%" stopColor="#34476b" />
            <stop offset="100%" stopColor="#26344f" />
          </linearGradient>
          <linearGradient id="mp-hair" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3a2c22" />
            <stop offset="100%" stopColor="#1f1712" />
          </linearGradient>
          <filter id="mp-soft" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>

        {/* Studio backdrop */}
        <rect width="400" height="720" fill="url(#mp-bg)" />
        <ellipse cx="200" cy="708" rx="150" ry="12" fill="url(#mp-floor)" />

        {/* Trousers */}
        <path
          d="M116,515 L284,515 C288,580 290,640 292,700 L208,700 C206,650 203,610 200,584 C197,610 194,650 192,700 L108,700 C110,640 112,580 116,515 Z"
          fill="url(#mp-jeans)"
        />
        <path d="M200,584 L200,700" stroke="#1b2740" strokeOpacity=".55" strokeWidth="1.4" />
        <path
          d="M130,530 C128,600 124,650 122,696 M270,530 C272,600 276,650 278,696"
          stroke="#fff"
          strokeOpacity=".07"
          strokeWidth="6"
          fill="none"
          strokeLinecap="round"
        />
        {/* Shoes */}
        <path d="M104,698 L194,698 C196,708 194,714 184,714 L112,714 C102,714 100,704 104,698 Z" fill="#f4f4f5" />
        <path d="M206,698 L296,698 C300,704 298,714 288,714 L216,714 C206,714 204,708 206,698 Z" fill="#f4f4f5" />
        <path d="M100,708 L196,708 M204,708 L300,708" stroke="#d4d4d8" strokeWidth="3" />

        {/* Arms (the sleeves are drawn on top of the shoulders by the tee) */}
        {[false, true].map((mirrored) => (
          <g key={String(mirrored)} transform={mirrored ? 'translate(400 0) scale(-1 1)' : undefined}>
            <path
              d="M50,196 L98,204 C96,262 92,322 88,372 C86,398 84,420 82,438 C80,452 60,456 54,442 C50,420 50,360 50,196 Z"
              fill="url(#mp-skin)"
            />
            <path
              d="M86,262 C84,310 80,350 78,392"
              stroke="#000"
              strokeOpacity=".08"
              strokeWidth="6"
              fill="none"
              filter="url(#mp-soft)"
            />
            {/* hand */}
            <path
              d="M54,424 C50,446 52,464 60,470 C70,474 80,468 82,450 C84,440 84,432 82,424 Z"
              fill="#d89c74"
            />
          </g>
        ))}

        {/* Neck */}
        <path
          d={front ? 'M178,86 L222,86 L224,150 C212,166 188,166 176,150 Z' : 'M178,86 L222,86 L224,134 C212,142 188,142 176,134 Z'}
          fill="url(#mp-skin)"
        />
        <ellipse cx="200" cy="112" rx="20" ry="14" fill="#000" opacity=".1" filter="url(#mp-soft)" />

        {/* Ears */}
        <ellipse cx="164" cy="58" rx="6" ry="11" fill="#cf9770" />
        <ellipse cx="236" cy="58" rx="6" ry="11" fill="#cf9770" />

        {/* Head */}
        <ellipse cx="200" cy="56" rx="35" ry="43" fill="url(#mp-skin)" />

        {front ? (
          <>
            {/* Hair */}
            <path
              d="M164,50 C160,14 190,6 206,8 C230,8 244,26 236,52 C232,40 226,32 214,28 C196,34 176,34 164,50 Z"
              fill="url(#mp-hair)"
            />
            {/* Face */}
            <path d="M178,45 Q186,41 194,45" stroke="#2a1d14" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <path d="M206,45 Q214,41 222,45" stroke="#2a1d14" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <ellipse cx="186" cy="55" rx="3.2" ry="2.6" fill="#1f1712" />
            <ellipse cx="214" cy="55" rx="3.2" ry="2.6" fill="#1f1712" />
            <path d="M200,56 C198,66 196,70 200,73 C203,72 204,70 202,64" stroke="#000" strokeOpacity=".18" strokeWidth="2" fill="none" strokeLinecap="round" />
            <path d="M190,82 Q200,89 210,82" stroke="#7a3d2e" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            {/* Light stubble on the jaw */}
            <path d="M172,70 C176,96 224,96 228,70 C220,86 180,86 172,70 Z" fill="#3a2c22" opacity=".16" />
          </>
        ) : (
          <>
            {/* Back of the head is all hair */}
            <path
              d="M164,50 C158,12 190,4 206,6 C240,8 246,34 236,56 C236,70 228,82 214,86 C204,88 196,88 186,86 C172,82 164,68 164,50 Z"
              fill="url(#mp-hair)"
            />
            <path d="M190,24 C200,20 212,22 220,30" stroke="#fff" strokeOpacity=".1" strokeWidth="3" fill="none" strokeLinecap="round" />
          </>
        )}
      </svg>

      {/* The tee, in the same 400x480 space as the flat view */}
      <div className="absolute left-0 right-0" style={{ top: `${(80 / 720) * 100}%` }}>
        <TshirtCanvas
          colorHex={colorHex}
          side={side}
          printArea={printArea}
          layers={layers}
          mockupUrl={null}
          hideGround
        />
      </div>
    </div>
  );
}

/** Small segmented control for switching between the flat tee and the model. */
export function PreviewModeToggle({
  value,
  onChange,
}: {
  value: PreviewMode;
  onChange: (mode: PreviewMode) => void;
}) {
  const items: Array<{ id: PreviewMode; label: string; icon: typeof Shirt }> = [
    { id: 'flat', label: 'Flat', icon: Shirt },
    { id: 'model', label: 'On model', icon: User },
  ];
  return (
    <div className="flex rounded-full bg-paper-sunk p-1">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onChange(item.id)}
          className={clsx(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition',
            value === item.id ? 'bg-paper text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
          )}
        >
          <item.icon className="h-3.5 w-3.5" />
          {item.label}
        </button>
      ))}
    </div>
  );
}

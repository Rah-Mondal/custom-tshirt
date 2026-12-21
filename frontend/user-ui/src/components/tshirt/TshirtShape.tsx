import { useId } from 'react';
import { contrastText } from '@/lib/format';

interface TshirtShapeProps {
  colorHex: string;
  side: 'front' | 'back';
  className?: string;
  /** Hide the floor shadow (used when the tee is worn on a model). */
  hideGround?: boolean;
}

/**
 * A blank tee drawn as inline SVG and tinted with the colourway's hex.
 * Used whenever a product colour has no photographed mockup uploaded, which
 * means the catalog works out of the box with zero image assets.
 *
 * The viewBox (400x480) and the body bounds are unchanged, so every saved
 * print area keeps lining up exactly as before.
 */
export function TshirtShape({ colorHex, side, className, hideGround }: TshirtShapeProps) {
  const uid = useId().replace(/:/g, '');
  const isLight = contrastText(colorHex) === '#111827';
  // Seams / stitching are a darker or lighter cousin of the fabric colour.
  const seam = isLight ? 'rgba(0,0,0,.20)' : 'rgba(255,255,255,.22)';
  const stitch = isLight ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.3)';
  const shadowK = isLight ? 1 : 1.35; // dark fabrics need stronger shadows to read
  const lightK = isLight ? 0.9 : 0.55;

  const isFront = side === 'front';

  // Outer silhouette: sloped shoulders, angled sleeves, gently nipped waist, curved hem.
  const neckOuter = isFront
    ? 'C236,54 220,70 200,70 C180,70 164,54 160,28'
    : 'C238,46 220,53 200,53 C180,53 162,46 160,28';

  const body = `M160,28 C150,26 138,28 127,33 L44,76 C35,80 32,89 36,96 L60,148
    C64,156 72,159 80,155 L112,137 C109,200 113,262 113,330 C113,380 110,418 112,438
    C112,448 119,454 129,454 C170,458 230,458 271,454 C281,454 288,448 288,438
    C290,418 287,380 287,330 C287,262 291,200 288,137 L320,155
    C328,159 336,156 340,148 L364,96 C368,89 365,80 356,76 L273,33
    C262,28 250,26 240,28 ${neckOuter} Z`;

  const collarRib = isFront
    ? 'M157,29 C165,58 181,75 200,75 C219,75 235,58 243,29'
    : 'M157,29 C163,50 180,60 200,60 C220,60 237,50 243,29';
  const collarInner = isFront
    ? 'M161,30 C168,54 183,70 200,70 C217,70 232,54 239,30'
    : 'M161,30 C166,47 182,55 200,55 C218,55 234,47 239,30';

  return (
    <svg
      viewBox="0 0 400 480"
      className={className}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <clipPath id={`${uid}-clip`}>
          <path d={body} />
        </clipPath>

        {/* Soft ground shadow under the tee */}
        <radialGradient id={`${uid}-ground`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#000" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </radialGradient>

        {/* Shoulders catch light, hem falls into shadow */}
        <linearGradient id={`${uid}-vert`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity={0.16 * lightK} />
          <stop offset="35%" stopColor="#fff" stopOpacity="0" />
          <stop offset="70%" stopColor="#000" stopOpacity={0.03 * shadowK} />
          <stop offset="100%" stopColor="#000" stopOpacity={0.14 * shadowK} />
        </linearGradient>

        {/* Cylinder shading: edges turn away from the light */}
        <linearGradient id={`${uid}-horiz`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#000" stopOpacity={0.18 * shadowK} />
          <stop offset="18%" stopColor="#000" stopOpacity="0" />
          <stop offset="40%" stopColor="#fff" stopOpacity={0.07 * lightK} />
          <stop offset="62%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity={0.24 * shadowK} />
        </linearGradient>

        <filter id={`${uid}-blur`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id={`${uid}-blur-sm`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>

        {/* Fine woven-cotton grain */}
        <filter id={`${uid}-grain`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" />
          <feColorMatrix
            in="n"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.9 -0.35"
          />
        </filter>
      </defs>

      {/* Ground shadow */}
      {!hideGround && <ellipse cx="200" cy="462" rx="110" ry="9" fill={`url(#${uid}-ground)`} />}

      {/* Fabric */}
      <path d={body} fill={colorHex} />

      <g clipPath={`url(#${uid}-clip)`}>
        <rect width="400" height="480" fill={`url(#${uid}-vert)`} />
        <rect width="400" height="480" fill={`url(#${uid}-horiz)`} />

        {/* Armpit / underarm shadows */}
        <g filter={`url(#${uid}-blur)`} fill="#000" opacity={0.2 * shadowK}>
          <ellipse cx="108" cy="146" rx="14" ry="26" />
          <ellipse cx="292" cy="146" rx="14" ry="26" />
        </g>

        {/* Sleeves sit slightly in shadow compared with the torso */}
        <g filter={`url(#${uid}-blur-sm)`} fill="#000" opacity={0.08 * shadowK}>
          <path d="M44,76 L112,137 L80,155 C72,159 64,156 60,148 L36,96 C32,89 35,80 44,76 Z" />
          <path d="M356,76 L288,137 L320,155 C328,159 336,156 340,148 L364,96 C368,89 365,80 356,76 Z" />
        </g>

        {/* Natural drape folds */}
        <g filter={`url(#${uid}-blur)`}>
          <path d="M150,205 C168,250 160,300 172,352 L182,352 C172,300 180,250 162,205 Z" fill="#000" opacity={0.07 * shadowK} />
          <path d="M236,215 C226,262 240,312 230,372 L244,372 C254,312 240,262 250,215 Z" fill="#000" opacity={0.08 * shadowK} />
          <path d="M190,250 C200,300 196,350 204,410 L214,410 C208,350 214,300 204,250 Z" fill="#fff" opacity={0.07 * lightK} />
          <path d="M126,300 C140,340 134,390 142,440 L152,440 C146,390 152,340 138,300 Z" fill="#fff" opacity={0.06 * lightK} />
        </g>

        {/* Gather lines under the chest / near the sleeves */}
        <g fill="none" strokeLinecap="round" stroke="#000" strokeOpacity={0.09 * shadowK} strokeWidth="1.6">
          <path d="M114,156 C130,168 142,170 156,184" />
          <path d="M120,170 C132,182 142,186 150,200" />
          <path d="M286,156 C270,168 258,170 244,184" />
          <path d="M280,170 C268,182 258,186 250,200" />
        </g>

        {/* Hem band: slightly darker turned-under fabric */}
        <path
          d="M112,432 C150,444 250,444 288,432 L290,460 L110,460 Z"
          fill="#000"
          opacity={0.07 * shadowK}
        />

        {/* Cotton grain */}
        <rect width="400" height="480" filter={`url(#${uid}-grain)`} opacity={isLight ? 0.1 : 0.14} />
      </g>

      {/* Construction seams */}
      <g fill="none" stroke={seam} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={body} strokeWidth="1.8" />
        {/* Armhole seams */}
        <path d="M127,33 C119,70 115,106 112,137" />
        <path d="M273,33 C281,70 285,106 288,137" />
      </g>

      {/* Stitching: sleeve hems, body hem and armholes */}
      <g fill="none" stroke={stitch} strokeWidth="1" strokeDasharray="3.5 3" strokeLinecap="round">
        <path d="M40,88 L66,146" transform="translate(5 -2)" />
        <path d="M360,88 L334,146" transform="translate(-5 -2)" />
        <path d="M114,428 C152,440 248,440 286,428" />
        <path d="M130,38 C123,72 119,104 116,134" />
        <path d="M270,38 C277,72 281,104 284,134" />
      </g>

      {/* Back-neck tape / inside of the collar (visible on the front view) */}
      {isFront && (
        <path
          d="M162,29 C170,22 230,22 238,29 C232,38 218,44 200,44 C182,44 168,38 162,29 Z"
          fill="#000"
          opacity={isLight ? 0.18 : 0.38}
        />
      )}
      {!isFront && (
        <path
          d="M160,28 C175,36 225,36 240,28 C232,22 168,22 160,28 Z"
          fill="#000"
          opacity={isLight ? 0.1 : 0.25}
        />
      )}

      {/* Ribbed collar band */}
      <path
        d={collarRib}
        fill="none"
        stroke={colorHex}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d={collarRib}
        fill="none"
        stroke={isLight ? '#000' : '#fff'}
        strokeOpacity={isLight ? 0.1 : 0.1}
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray="1.6 2.2"
      />
      <path d={collarRib} fill="none" stroke={seam} strokeWidth="1.2" strokeLinecap="round" />
      <path d={collarInner} fill="none" stroke={stitch} strokeWidth="1" strokeDasharray="3 2.6" strokeLinecap="round" />

      {/* Back view: neck label */}
      {!isFront && (
        <rect x="190" y="64" width="20" height="9" rx="1.5" fill={isLight ? '#fff' : '#e5e7eb'} opacity="0.8" />
      )}
    </svg>
  );
}

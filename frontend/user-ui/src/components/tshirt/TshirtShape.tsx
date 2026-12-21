import { contrastText } from '@/lib/format';

interface TshirtShapeProps {
  colorHex: string;
  side: 'front' | 'back';
  className?: string;
}

/**
 * A blank tee drawn as inline SVG and tinted with the colourway's hex.
 * Used whenever a product colour has no photographed mockup uploaded, which
 * means the catalog works out of the box with zero image assets.
 */
export function TshirtShape({ colorHex, side, className }: TshirtShapeProps) {
  // Darker tees need lighter fold shading to stay visible, and vice versa.
  const isLight = contrastText(colorHex) === '#111827';
  const shade = isLight ? '#000000' : '#FFFFFF';
  const shadeOpacity = isLight ? 0.07 : 0.1;
  const outline = isLight ? 'rgba(17,24,39,.22)' : 'rgba(255,255,255,.22)';

  // The back has a shallower neckline than the front.
  const neck =
    side === 'front'
      ? 'C236,52 220,68 200,68 C180,68 164,52 160,28'
      : 'C238,44 220,52 200,52 C180,52 162,44 160,28';

  const body = `M160,28 C160,28 142,24 128,30 L40,74 C34,77 32,84 35,90 L62,150
    C65,157 73,160 80,157 L112,140 L112,436 C112,445 119,452 128,452 L272,452
    C281,452 288,445 288,436 L288,140 L320,157 C327,160 335,157 338,150 L365,90
    C368,84 366,77 360,74 L272,30 C258,24 240,28 240,28 ${neck} Z`;

  return (
    <svg
      viewBox="0 0 400 480"
      className={className}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id={`tee-sheen-${side}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={shade} stopOpacity={shadeOpacity * 1.4} />
          <stop offset="22%" stopColor={shade} stopOpacity="0" />
          <stop offset="78%" stopColor={shade} stopOpacity="0" />
          <stop offset="100%" stopColor={shade} stopOpacity={shadeOpacity * 1.4} />
        </linearGradient>
      </defs>

      <path d={body} fill={colorHex} stroke={outline} strokeWidth="2" strokeLinejoin="round" />
      <path d={body} fill={`url(#tee-sheen-${side})`} />

      {/* Collar rib */}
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

      {/* Sleeve seams */}
      <path d="M112,140 C104,128 100,112 100,96" fill="none" stroke={outline} strokeWidth="2" />
      <path d="M288,140 C296,128 300,112 300,96" fill="none" stroke={outline} strokeWidth="2" />

      {/* Soft folds near the hem so flat colours still read as fabric */}
      <g fill={shade} opacity={shadeOpacity}>
        <path d="M132,452 C140,408 136,360 128,318 L112,330 L112,436 C112,445 119,452 128,452 Z" />
        <path d="M268,452 C260,408 264,360 272,318 L288,330 L288,436 C288,445 281,452 272,452 Z" />
      </g>
      <path
        d="M112,436 C150,448 250,448 288,436"
        fill="none"
        stroke={outline}
        strokeWidth="2"
        opacity=".7"
      />
    </svg>
  );
}

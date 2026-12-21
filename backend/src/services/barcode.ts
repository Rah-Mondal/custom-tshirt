/**
 * Minimal Code 39 encoder.
 *
 * Code 39 is self-checking, needs no check digit and every common handheld
 * scanner reads it — ideal for the order number printed on a shipping label.
 * Each character is nine elements (bar, space, bar, …) where `w` is a wide
 * element and `n` a narrow one; exactly three of the nine are wide.
 */
const PATTERNS: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '.': 'wwnnnnwnn',
  ' ': 'nwwnnnwnn',
  $: 'nwnwnwnnn',
  '/': 'nwnwnnnwn',
  '+': 'nwnnnwnwn',
  '%': 'nnnwnwnwn',
  '*': 'nwnnwnwnn', // start / stop sentinel
};

export interface BarcodeBar {
  x: number;
  width: number;
}

/** Characters Code 39 cannot represent are dropped rather than mis-encoded. */
export function sanitiseForBarcode(value: string): string {
  return value
    .toUpperCase()
    .split('')
    .filter((char) => char !== '*' && PATTERNS[char] !== undefined)
    .join('');
}

/**
 * Returns the black bars to draw, laid out to exactly fill `totalWidth`.
 * The caller draws each as a filled rectangle of the chosen height.
 */
export function code39Bars(value: string, totalWidth: number): BarcodeBar[] {
  const text = `*${sanitiseForBarcode(value)}*`;
  const WIDE_RATIO = 2.5;
  const INTER_CHARACTER_GAP = 1; // one narrow space between characters

  // Work out how many narrow units the whole symbol takes, then scale to fit.
  let units = 0;
  for (const char of text) {
    for (const element of PATTERNS[char]) units += element === 'w' ? WIDE_RATIO : 1;
    units += INTER_CHARACTER_GAP;
  }
  units -= INTER_CHARACTER_GAP; // no gap after the final character

  const narrow = totalWidth / units;
  const bars: BarcodeBar[] = [];
  let cursor = 0;

  text.split('').forEach((char, charIndex) => {
    PATTERNS[char].split('').forEach((element, elementIndex) => {
      const width = (element === 'w' ? WIDE_RATIO : 1) * narrow;
      // Even indexes are bars, odd indexes are spaces.
      if (elementIndex % 2 === 0) bars.push({ x: cursor, width });
      cursor += width;
    });
    if (charIndex < text.length - 1) cursor += INTER_CHARACTER_GAP * narrow;
  });

  return bars;
}

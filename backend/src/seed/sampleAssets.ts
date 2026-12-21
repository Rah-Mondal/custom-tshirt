import fs from 'fs';
import path from 'path';
import { env } from '../config/env';

/**
 * The seed designs shipped with the project. They are plain SVG so the repo
 * stays light and every design scales cleanly on the print canvas.
 * File names must match the `image_url` values in database/schema.sql.
 */
const SVGS: Record<string, string> = {
  'sample-flower.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <g transform="translate(100 100)">
    <g fill="#E8445A">
      <ellipse rx="26" ry="52" cy="-34"/>
      <ellipse rx="26" ry="52" cy="-34" transform="rotate(72)"/>
      <ellipse rx="26" ry="52" cy="-34" transform="rotate(144)"/>
      <ellipse rx="26" ry="52" cy="-34" transform="rotate(216)"/>
      <ellipse rx="26" ry="52" cy="-34" transform="rotate(288)"/>
    </g>
    <g fill="#F4A3AE" opacity=".75">
      <ellipse rx="13" ry="30" cy="-20"/>
      <ellipse rx="13" ry="30" cy="-20" transform="rotate(72)"/>
      <ellipse rx="13" ry="30" cy="-20" transform="rotate(144)"/>
      <ellipse rx="13" ry="30" cy="-20" transform="rotate(216)"/>
      <ellipse rx="13" ry="30" cy="-20" transform="rotate(288)"/>
    </g>
    <circle r="16" fill="#FFC93C"/>
    <circle r="8" fill="#F08A24"/>
  </g>
</svg>`,

  'sample-leaf.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <path d="M100 18C58 40 32 82 34 132c0 0 26 34 66 50 40-16 66-50 66-50 2-50-24-92-66-114z" fill="#2E7D4F"/>
  <path d="M100 26v150" stroke="#1B5E3A" stroke-width="5" stroke-linecap="round"/>
  <g stroke="#1B5E3A" stroke-width="4" stroke-linecap="round" fill="none">
    <path d="M100 58 62 76M100 58l38 18M100 92 54 112M100 92l46 20M100 126l-38 18M100 126l38 18"/>
  </g>
  <g fill="#FFFFFF" opacity=".25">
    <ellipse cx="74" cy="78" rx="12" ry="22" transform="rotate(-28 74 78)"/>
    <ellipse cx="128" cy="112" rx="11" ry="20" transform="rotate(24 128 112)"/>
  </g>
</svg>`,

  'sample-mountain.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <circle cx="142" cy="62" r="24" fill="#FFB85C"/>
  <path d="M8 162 72 58l36 56 22-30 62 78z" fill="#30475E"/>
  <path d="M72 58l20 32-20 30-18-26z" fill="#4A6B8A"/>
  <path d="m56 92 16-24 14 22-15 12z" fill="#F2F5F7"/>
  <path d="m118 112 12-16 16 20-14 12z" fill="#F2F5F7"/>
  <rect x="8" y="158" width="184" height="10" rx="5" fill="#1F2E3D"/>
</svg>`,

  'sample-sky.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#5FB7F5"/><stop offset="1" stop-color="#BDE4FF"/>
  </linearGradient></defs>
  <circle cx="100" cy="100" r="92" fill="url(#sky)"/>
  <circle cx="148" cy="56" r="20" fill="#FFE27A"/>
  <g fill="#FFFFFF">
    <g><ellipse cx="68" cy="96" rx="30" ry="19"/><ellipse cx="92" cy="90" rx="22" ry="22"/><ellipse cx="46" cy="100" rx="18" ry="14"/></g>
    <g opacity=".85"><ellipse cx="128" cy="138" rx="26" ry="16"/><ellipse cx="148" cy="134" rx="19" ry="19"/><ellipse cx="110" cy="142" rx="15" ry="12"/></g>
  </g>
</svg>`,

  'sample-home.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <path d="M100 26 18 94h22v76h120V94h22z" fill="#F4E7D3"/>
  <path d="M100 26 18 94h164z" fill="#C0533F"/>
  <rect x="86" y="120" width="28" height="50" rx="3" fill="#7A4B2A"/>
  <circle cx="107" cy="146" r="3" fill="#FFD36E"/>
  <g fill="#8FC7E8" stroke="#F4E7D3" stroke-width="4">
    <rect x="48" y="112" width="30" height="28" rx="2"/>
    <rect x="122" y="112" width="30" height="28" rx="2"/>
  </g>
  <rect x="128" y="36" width="18" height="40" rx="3" fill="#C0533F"/>
  <rect x="18" y="168" width="164" height="8" rx="4" fill="#6B8E4E"/>
</svg>`,

  'sample-moon.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <path d="M132 18a84 84 0 1 0 44 128A70 70 0 0 1 132 18z" fill="#FFD56B"/>
  <g fill="#F0B733" opacity=".55">
    <circle cx="96" cy="78" r="10"/><circle cx="74" cy="122" r="7"/><circle cx="116" cy="134" r="5"/>
  </g>
  <g fill="#FFFFFF">
    <path d="m168 58 4 11 11 4-11 4-4 11-4-11-11-4 11-4z"/>
    <path d="m40 34 3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/>
    <circle cx="178" cy="112" r="4"/><circle cx="26" cy="86" r="3"/>
  </g>
</svg>`,

  'sample-rocket.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <path d="M100 12c24 22 36 54 36 88v26H64v-26c0-34 12-66 36-88z" fill="#ECEFF4"/>
  <path d="M100 12c12 11 21 25 27 41H73c6-16 15-30 27-41z" fill="#E04F5F"/>
  <circle cx="100" cy="86" r="17" fill="#4FA8E0" stroke="#2C6B96" stroke-width="5"/>
  <path d="M64 104 34 152l30-10zM136 104l30 48-30-10z" fill="#E04F5F"/>
  <path d="M84 126h32v22l-16 14-16-14z" fill="#C8CFD8"/>
  <path d="M100 196c-10-14-14-26-14-34h28c0 8-4 20-14 34z" fill="#FFB020"/>
  <path d="M100 182c-5-7-7-13-7-17h14c0 4-2 10-7 17z" fill="#FF6B35"/>
</svg>`,

  'sample-waves.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <g fill="none" stroke-width="9" stroke-linecap="round">
    <path d="M12 60q22-26 44 0t44 0 44 0 44 0" stroke="#1C6E8C"/>
    <path d="M12 86q22-26 44 0t44 0 44 0 44 0" stroke="#2A9D8F"/>
    <path d="M12 112q22-26 44 0t44 0 44 0 44 0" stroke="#4FB3C9"/>
    <path d="M12 138q22-26 44 0t44 0 44 0 44 0" stroke="#89D2DC"/>
  </g>
</svg>`,

  'sample-prism.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <path d="M100 20 20 160h160z" fill="#2B2D42" opacity=".9"/>
  <path d="M100 20v140H20z" fill="#3F4461"/>
  <g opacity=".92">
    <path d="M104 92h88l-10 12h-88z" fill="#E63946"/>
    <path d="M110 108h88l-10 12h-88z" fill="#F4A261"/>
    <path d="M116 124h88l-10 12h-88z" fill="#E9C46A"/>
    <path d="M122 140h88l-10 12h-88z" fill="#2A9D8F"/>
  </g>
  <path d="M8 96h86l-8 10H8z" fill="#FFFFFF" opacity=".85"/>
</svg>`,

  'sample-cat.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <ellipse cx="100" cy="134" rx="66" ry="40" fill="#5C5470"/>
  <path d="M166 134c18 0 24 16 14 26-8 8-20 2-20-10" fill="none" stroke="#5C5470" stroke-width="12" stroke-linecap="round"/>
  <circle cx="64" cy="106" r="34" fill="#5C5470"/>
  <path d="M40 84 36 56l26 16zM88 84l4-28-26 16z" fill="#5C5470"/>
  <path d="M43 79 41 65l12 8zM85 79l2-14-12 8z" fill="#E5989B"/>
  <g stroke="#2B2733" stroke-width="4" stroke-linecap="round" fill="none">
    <path d="M50 104q6 6 12 0M70 104q6 6 12 0"/>
  </g>
  <path d="M64 114l-5 5h10z" fill="#E5989B"/>
  <g stroke="#2B2733" stroke-width="2.5" stroke-linecap="round">
    <path d="M58 120 34 116M58 124 36 128M70 120l24-4M70 124l22 4"/>
  </g>
  <g fill="#8E85A6" opacity=".6">
    <ellipse cx="112" cy="124" rx="16" ry="9"/><ellipse cx="140" cy="136" rx="13" ry="7"/>
  </g>
</svg>`,

  'sample-paw.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <g fill="#3D405B">
    <ellipse cx="100" cy="136" rx="44" ry="36"/>
    <ellipse cx="54" cy="86" rx="18" ry="24" transform="rotate(-18 54 86)"/>
    <ellipse cx="84" cy="56" rx="17" ry="23"/>
    <ellipse cx="120" cy="56" rx="17" ry="23"/>
    <ellipse cx="148" cy="86" rx="18" ry="24" transform="rotate(18 148 86)"/>
  </g>
</svg>`,

  'sample-staywild.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" width="400" height="200">
  <text x="200" y="92" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="74" font-style="italic" fill="#1B1B1B">Stay</text>
  <text x="200" y="162" text-anchor="middle" font-family="Impact, 'Arial Black', sans-serif" font-size="68" letter-spacing="14" fill="#1B1B1B">WILD</text>
  <rect x="96" y="108" width="208" height="5" rx="2.5" fill="#1B1B1B"/>
</svg>`,

  'sample-goodvibes.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" width="400" height="200">
  <circle cx="200" cy="100" r="88" fill="none" stroke="#F2994A" stroke-width="7"/>
  <text x="200" y="88" text-anchor="middle" font-family="'Trebuchet MS', sans-serif" font-size="46" font-weight="bold" fill="#2D3142">GOOD</text>
  <text x="200" y="134" text-anchor="middle" font-family="'Trebuchet MS', sans-serif" font-size="34" letter-spacing="7" fill="#F2994A">VIBES ONLY</text>
</svg>`,

  'sample-basketball.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <circle cx="100" cy="100" r="78" fill="#E07A2B"/>
  <g fill="none" stroke="#2B1B10" stroke-width="5">
    <circle cx="100" cy="100" r="78"/>
    <path d="M100 22v156M22 100h156"/>
    <path d="M44 44q56 56 0 112M156 44q-56 56 0 112"/>
  </g>
</svg>`,

  'sample-lantern.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <path d="M100 8v22" stroke="#8B5E3C" stroke-width="5" stroke-linecap="round"/>
  <rect x="70" y="28" width="60" height="12" rx="4" fill="#C9A227"/>
  <path d="M74 40h52c14 26 14 62 0 88H74c-14-26-14-62 0-88z" fill="#D7263D"/>
  <g stroke="#F6C453" stroke-width="4" fill="none">
    <path d="M100 40v88M84 42q-10 42 0 84M116 42q10 42 0 84"/>
  </g>
  <rect x="70" y="128" width="60" height="12" rx="4" fill="#C9A227"/>
  <g stroke="#D7263D" stroke-width="4" stroke-linecap="round">
    <path d="M84 140v28M100 140v36M116 140v28"/>
  </g>
  <g fill="#F6C453">
    <circle cx="40" cy="60" r="5"/><circle cx="160" cy="76" r="4"/><circle cx="52" cy="150" r="4"/><circle cx="152" cy="146" r="5"/>
  </g>
</svg>`,
};

/** Writes any missing sample SVG into `uploads/designs`. Safe to run repeatedly. */
export function writeSampleDesignAssets(): { written: string[]; skipped: string[] } {
  const dir = path.resolve(process.cwd(), env.uploadDir, 'designs');
  fs.mkdirSync(dir, { recursive: true });

  const written: string[] = [];
  const skipped: string[] = [];
  for (const [filename, svg] of Object.entries(SVGS)) {
    const target = path.join(dir, filename);
    if (fs.existsSync(target)) {
      skipped.push(filename);
      continue;
    }
    fs.writeFileSync(target, svg, 'utf8');
    written.push(filename);
  }
  return { written, skipped };
}

export const SAMPLE_DESIGN_FILES = Object.keys(SVGS);

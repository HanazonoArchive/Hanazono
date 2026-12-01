/**
 * Pulls the site's colour scheme out of the GitHub profile picture.
 * Runs before `dev` and `build` (see package.json). Writes src/data/palette.json.
 * If the download fails (offline), the last palette.json is kept.
 *
 *   node scripts/palette.mjs                 # uses profile.json → links.github avatar
 *   node scripts/palette.mjs --file pic.png  # use a local image instead
 */
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'src/data/palette.json');
const profile = JSON.parse(await readFile(resolve(ROOT, 'src/data/profile.json'), 'utf8'));

async function getImage() {
  const i = process.argv.indexOf('--file');
  if (i > 0) return readFile(process.argv[i + 1]);
  const user = new URL(profile.links.github).pathname.split('/').filter(Boolean)[0];
  const res = await fetch(`https://github.com/${user}.png?size=256`, { redirect: 'follow' });
  if (!res.ok) throw new Error(`avatar download failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const toHsl = ([r, g, b]) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};
const fromHsl = (h, s, l) => {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
};

try {
  const img = await getImage();
  const { data, info } = await sharp(img).resize(64, 64, { fit: 'cover' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // bucket pixels by hue/sat/light
  const buckets = new Map();
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i + 3] < 128) continue;
    const [h, s, l] = toHsl([data[i], data[i + 1], data[i + 2]]);
    const key = s < 0.15 ? `n${Math.round(l * 8)}` : `${Math.round(h / 15)}-${Math.round(s * 3)}-${Math.round(l * 5)}`;
    const b = buckets.get(key) ?? { n: 0, h: 0, s: 0, l: 0 };
    b.n++; b.h += h; b.s += s; b.l += l;
    buckets.set(key, b);
  }
  const cols = [...buckets.values()].map((b) => ({ n: b.n, h: b.h / b.n, s: b.s / b.n, l: b.l / b.n }));
  const total = cols.reduce((a, c) => a + c.n, 0);
  // accent: most "vivid and present" colour
  const vivid = cols.filter((c) => c.s > 0.3 && c.l > 0.25 && c.l < 0.85)
    .sort((a, b) => b.s * Math.sqrt(b.n) - a.s * Math.sqrt(a.n));
  const acc = vivid[0] ?? { h: 45, s: 0.85, l: 0.55 };
  // second accent: a different hue if there is one, else a lighter shade of the first
  const acc2 = vivid.find((c) => Math.min(Math.abs(c.h - acc.h), 360 - Math.abs(c.h - acc.h)) > 40) ?? { h: acc.h, s: acc.s * 0.6, l: 0.8 };
  // tint for the dark background: the dominant hue overall
  const dom = [...cols].sort((a, b) => b.n - a.n)[0];
  const palette = {
    source: process.argv.includes('--file') ? 'local file' : profile.links.github,
    accent: fromHsl(acc.h, Math.min(0.9, Math.max(0.55, acc.s)), Math.min(0.68, Math.max(0.55, acc.l))),
    accent2: fromHsl(acc2.h, Math.min(0.8, Math.max(0.35, acc2.s)), Math.min(0.8, Math.max(0.62, acc2.l))),
    bg: fromHsl(dom.s > 0.12 ? dom.h : acc.h, 0.14, 0.055),
    bg2: fromHsl(dom.s > 0.12 ? dom.h : acc.h, 0.12, 0.09),
    pixels: total,
    generatedAt: new Date().toISOString(),
  };
  await writeFile(OUT, JSON.stringify(palette, null, 2) + '\n');
  console.log('[palette]', palette.accent, palette.accent2, palette.bg);
} catch (err) {
  console.warn('[palette] kept the previous palette:', err.message);
}

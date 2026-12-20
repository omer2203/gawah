// Draws the mark: a thumbprint, the way a deed is signed, with a river cut through its ridges.
import fs from 'node:fs/promises';
import sharp from 'sharp';

const W = 200, H = 250, cx = 97, cy = 112, RINGS = 15;
const river = (y) => 100 + 30 * Math.sin((y - 30) / 33) + 7 * Math.sin(y / 15 + 1) - (y - 125) * 0.14;
const riverHalf = (y) => 6.6 + 6.5 * (y / H);
const inFinger = (x, y) => {
  const dy = y - 124, ry = dy < 0 ? 118 : 121, rx = 88 - (dy > 0 ? 0 : 4);
  return ((x - 100) / rx) ** 2 + (Math.abs(dy) / ry) ** 2.15 < 0.985;
};
const rings = [];
for (let n = 1; n <= RINGS; n++) {
  const segs = []; let seg = [];
  for (let k = 0; k <= 420; k++) {
    const a = (k / 420) * Math.PI * 2 + 0.6;
    const c = Math.cos(a), s = Math.sin(a);
    const wob = 1 + 0.03 * Math.sin(a * 2 + 0.8) + 0.016 * Math.sin(a * 3 - n * 0.6);
    const r = (n - 0.35) * 10.2 * wob;
    const x = cx + c * r * 0.86 + (s > 0 ? s * n * 0.7 : 0), y = cy + s * r * (s > 0 ? 1.16 : 1.0);
    const gap = Math.abs(x - river(y)) < riverHalf(y);
    const nick = Math.sin(n * 12.9898 + Math.floor(k / 14) * 78.233) > 0.985;
    if (inFinger(x, y) && !gap && !nick) seg.push([x, y]);
    else { if (seg.length > 5) segs.push(seg); seg = []; }
  }
  if (seg.length > 5) segs.push(seg);
  if (segs.length) rings.push(segs.map((s) => 'M' + s.filter((_, i) => i % 3 === 0 || i === s.length - 1).map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')).join(''));
}
const svg = (color, extra = '', pad = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}">${extra}<g fill="none" stroke="${color}" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round">${rings.map((d) => `<path d="${d}"/>`).join('')}</g></svg>`;
await fs.writeFile('src/ui/thumb.js', `// Made by scripts/logo.mjs. One path per ridge, from the core outwards.\nexport const RIDGES = ${JSON.stringify(rings)};\n`);
await fs.writeFile('public/logo.svg', svg('#3A22B8'));
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320"><rect width="320" height="320" rx="72" fill="#3A22B8"/><g transform="translate(64 40) scale(0.96)" fill="none" stroke="#EEF3E4" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${rings.map((d) => `<path d="${d}"/>`).join('')}</g></svg>`;
await fs.writeFile('public/icon.svg', icon);
for (const s of [180, 192, 512]) await sharp(Buffer.from(icon), { density: 300 }).resize(s).png().toFile(`public/icon-${s}.png`);

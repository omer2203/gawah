// Reads water out of raw satellite bands, pixel by pixel.
import { GRID, M_PER_PX } from './geo.js';
import { BAND_MIN, BAND_MAX } from './archive.js';

export const DRY = 0;
export const WET = 1;
export const UNKNOWN = 2; // cloud, or outside the photo

// 8-bit value -> surface reflectance, using the official Landsat Collection 2 scale.
const toReflectance = (v) => (BAND_MIN + (v / 255) * (BAND_MAX - BAND_MIN)) * 0.0000275 - 0.2;
const REFL = Float32Array.from({ length: 256 }, (_, v) => toReflectance(v));

/** One pixel. The green vs short-wave infrared test is Xu's MNDWI (2006). */
export function classifyPixel(swir, nir, green) {
  if (green > 0.26 && nir > 0.28) return UNKNOWN; // cloud or snow
  const g = Math.max(green, 0.001);
  const s = Math.max(swir, 0.001);
  const mndwi = (g - s) / (g + s);
  // Clear deep water is almost black in infrared. Nothing on flat ground is this dark.
  if (nir < 0.035 && swir < 0.03) return WET;
  return mndwi > 0.08 && nir < 0.2 && swir < 0.11 && green > 0.035 ? WET : DRY;
}

/** rgba: GRID x GRID image where R = swir, G = nir, B = green. slope (optional) removes mountain shadows. */
export function classify(rgba, slope) {
  const out = new Uint8Array(GRID * GRID);
  for (let i = 0; i < out.length; i++) {
    const k = i * 4;
    if (rgba[k + 3] < 128) out[i] = UNKNOWN;
    else {
      out[i] = classifyPixel(REFL[rgba[k]], REFL[rgba[k + 1]], REFL[rgba[k + 2]]);
      if (out[i] === WET && slope && slope[i] > 0.14) out[i] = DRY;
    }
  }
  return despeckle(out);
}

/** Connected patches of water, as a size per pixel. */
export function patchSizes(mask) {
  const size = new Uint32Array(mask.length);
  const seen = new Uint8Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== WET || seen[start]) continue;
    const patch = [start];
    seen[start] = 1;
    for (let h = 0; h < patch.length; h++) {
      const i = patch[h];
      const x = i % GRID;
      for (const j of [x > 0 ? i - 1 : -1, x < GRID - 1 ? i + 1 : -1, i - GRID, i + GRID]) {
        if (j >= 0 && j < mask.length && mask[j] === WET && !seen[j]) {
          seen[j] = 1;
          patch.push(j);
        }
      }
    }
    for (const i of patch) size[i] = patch.length;
  }
  return size;
}

function despeckle(mask) {
  const size = patchSizes(mask);
  for (let i = 0; i < mask.length; i++) if (mask[i] === WET && size[i] < 5) mask[i] = DRY;
  return mask;
}

// Exact squared distance along one line (Felzenszwalb and Huttenlocher, 2012).
function edt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s;
    do {
      const r = v[k];
      s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r);
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  for (let q = 0, j = 0; q < n; q++) {
    while (z[j + 1] < q) j++;
    d[q] = (q - v[j]) ** 2 + f[v[j]];
  }
}

const FAR = 1e8;
/** Distance in pixels from every pixel to the nearest pixel where inside() is true. */
export function distanceTo(inside) {
  const n = GRID;
  const g = new Float64Array(n * n);
  for (let i = 0; i < g.length; i++) g[i] = inside(i) ? 0 : FAR;
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) f[y] = g[y * n + x];
    edt1d(f, n, d, v, z);
    for (let y = 0; y < n; y++) g[y * n + x] = d[y];
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) f[x] = g[y * n + x];
    edt1d(f, n, d, v, z);
    for (let x = 0; x < n; x++) g[y * n + x] = Math.sqrt(d[x]);
  }
  return g;
}

/**
 * Signed distance to the shoreline, squeezed into a byte (above 128 = water).
 * Blending two of these makes a river slide from one course to the next instead of fading.
 */
export function shoreline(mask) {
  const toWet = distanceTo((i) => mask[i] === WET);
  const toDry = distanceTo((i) => mask[i] !== WET);
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < out.length; i++) {
    const signed = mask[i] === WET ? toDry[i] - 0.5 : 0.5 - toWet[i];
    out[i] = Math.max(0, Math.min(255, Math.round(128 + signed * 5)));
  }
  return out;
}

const PLOT_RADIUS_M = 45;
const NAMED_WATER_PX = 18; // about one hectare: ignore puddles when naming the nearest water

export const CENTRE = { x: GRID / 2 - 0.5, y: GRID / 2 - 0.5 };

/** The facts one photo gives about a plot. The plot is in the middle unless told otherwise. */
export function measure(mask, { x: cx, y: cy } = CENTRE, size = patchSizes(mask)) {
  const r = PLOT_RADIUS_M / M_PER_PX;
  let wet = 0, known = 0, total = 0, wide = 0, wideKnown = 0;
  for (let y = Math.max(0, Math.floor(cy - 5)); y <= Math.min(GRID - 1, cy + 6); y++) {
    for (let x = Math.max(0, Math.floor(cx - 5)); x <= Math.min(GRID - 1, cx + 6); x++) {
      const m = mask[y * GRID + x];
      if (Math.hypot(x - cx, y - cy) <= r) {
        total++;
        if (m !== UNKNOWN) known++;
        if (m === WET) wet++;
      }
    }
  }
  for (const m of mask) {
    if (m !== UNKNOWN) wideKnown++;
    if (m === WET) wide++;
  }
  let best = Infinity;
  for (let i = 0; i < mask.length; i++) {
    if (size[i] >= NAMED_WATER_PX) best = Math.min(best, Math.hypot((i % GRID) - cx, Math.floor(i / GRID) - cy));
  }
  const readable = known / total >= 0.6 && wideKnown / mask.length > 0.55;
  return {
    readable,
    plotWet: readable && wet / known >= 0.5,
    waterShare: wideKnown ? wide / wideKnown : 0,
    nearestM: best === Infinity ? null : Math.round(best * M_PER_PX),
  };
}

/**
 * How much of an outlined area has been under water.
 * corners: [{x, y}] on the photo grid. "Ever" needs two photos, because one can be noise.
 */
export function measureArea(corners, frames) {
  const inside = [];
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      let odd = false;
      for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
        const a = corners[i], b = corners[j];
        if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
      }
      if (odd) inside.push(y * GRID + x);
    }
  if (!inside.length) return null;
  const times = new Uint16Array(inside.length);
  let worst = null;
  for (const f of frames) {
    let wet = 0, known = 0;
    inside.forEach((i, k) => {
      if (f.mask[i] !== UNKNOWN) known++;
      if (f.mask[i] === WET) { wet++; times[k]++; }
    });
    const share = known > inside.length * 0.6 ? wet / known : 0;
    if (!worst || share > worst.share) worst = { share, date: f.date };
  }
  let twice = 0;
  for (const t of times) if (t >= 2) twice++;
  let area = 0;
  corners.forEach((a, i) => { const b = corners[(i + 1) % corners.length]; area += a.x * b.y - b.x * a.y; });
  return { ever: twice / inside.length, worst, squareMetres: (Math.abs(area) / 2) * M_PER_PX ** 2 };
}

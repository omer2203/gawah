// Ground height from the open Terrain Tiles on AWS.
import { boxAround, GRID, SPAN_M, lonToTile, latToTile } from './geo.js';

const Z = 12;
export const HEIGHTS = 129;
const tileUrl = (x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`;

/** decode(url) must give {data: rgba, width}. Returns HEIGHTS x HEIGHTS metres, north row first. */
export async function readHeights(lat, lon, decode) {
  const [w, s, e, n] = boxAround(lat, lon);
  const x0 = lonToTile(w, Z), x1 = lonToTile(e, Z), y0 = latToTile(n, Z), y1 = latToTile(s, Z);
  const tiles = new Map();
  const jobs = [];
  for (let y = Math.floor(y0); y <= Math.floor(y1); y++)
    for (let x = Math.floor(x0); x <= Math.floor(x1); x++) jobs.push(decode(tileUrl(x, y)).then((t) => tiles.set(`${x}/${y}`, t)));
  await Promise.all(jobs);
  const at = (px, py) => {
    const tx = Math.floor(px / 256), ty = Math.floor(py / 256);
    const t = tiles.get(`${tx}/${ty}`);
    if (!t) return null;
    const k = ((py - ty * 256) * 256 + (px - tx * 256)) * 4;
    return t.data[k] * 256 + t.data[k + 1] + t.data[k + 2] / 256 - 32768;
  };
  const raw = new Float32Array(HEIGHTS * HEIGHTS);
  for (let j = 0; j < HEIGHTS; j++)
    for (let i = 0; i < HEIGHTS; i++) {
      const fx = (x0 + ((x1 - x0) * i) / (HEIGHTS - 1)) * 256, fy = (y0 + ((y1 - y0) * j) / (HEIGHTS - 1)) * 256;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const a = at(ix, iy) ?? 0, b = at(ix + 1, iy) ?? a, c = at(ix, iy + 1) ?? a, d = at(ix + 1, iy + 1) ?? a;
      const u = fx - ix, v = fy - iy;
      raw[j * HEIGHTS + i] = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
    }
  return smooth(smooth(raw));
}

function smooth(h) {
  const n = HEIGHTS, out = new Float32Array(h.length);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let sum = 0, k = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
          sum += h[Y * n + X];
          k++;
        }
      out[y * n + x] = sum / k;
    }
  return out;
}

/** Steepness on the photo grid, used to tell mountain shadow from water. */
export function slopeGrid(h) {
  const n = HEIGHTS, cell = SPAN_M / (n - 1), out = new Float32Array(GRID * GRID);
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      const i = Math.min(n - 2, Math.max(1, Math.round((x / (GRID - 1)) * (n - 1))));
      const j = Math.min(n - 2, Math.max(1, Math.round((y / (GRID - 1)) * (n - 1))));
      const dx = (h[j * n + i + 1] - h[j * n + i - 1]) / (2 * cell), dy = (h[(j + 1) * n + i] - h[(j - 1) * n + i]) / (2 * cell);
      out[y * GRID + x] = Math.hypot(dx, dy);
    }
  return out;
}

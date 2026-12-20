// Runs the whole reading in the browser: photos -> water -> measurements.
import { findPhotos, planSlots, bandsUrl, photoUrl } from './archive.js';
import { classify, measure, patchSizes, shoreline, WET } from './water.js';
import { readHeights, slopeGrid, HEIGHTS } from './land.js';
import { askAtlas } from './atlas.js';
import { GRID } from './geo.js';

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

export function loadImage(src, signal, tries = 2) {
  return new Promise((ok, no) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => fail(new Error('timeout')), 30000);
    const stop = () => fail(signal.reason);
    const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', stop); };
    const fail = (e) => {
      done();
      img.onload = img.onerror = null;
      img.src = '';
      if (signal?.aborted || tries <= 1) no(e);
      else wait(700).then(() => loadImage(src, signal, tries - 1)).then(ok, no);
    };
    if (signal?.aborted) return no(signal.reason);
    signal?.addEventListener('abort', stop);
    img.onload = () => { done(); ok(img); };
    img.onerror = () => fail(new Error(`could not load ${src.slice(0, 80)}`));
    img.src = src;
  });
}

async function pixels(src, signal) {
  const img = await loadImage(src, signal);
  const c = makeCanvas(img.naturalWidth, img.naturalHeight);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  return { data: x.getImageData(0, 0, c.width, c.height).data, width: c.width };
}
function makeCanvas(w, h) {
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
}

async function pool(items, size, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}

/** Asks the atlas about one more spot. */
export const atlasAt = (lat, lon, signal) => askAtlas(lat, lon, (u) => pixels(u, signal));

const byDate = (a, b) => (a.date < b.date ? -1 : 1);
const makeFrame = (id, date, mask, src) => {
  const patches = patchSizes(mask);
  return { id, date, mask, patches, shore: shoreline(mask), src, image: null, ...measure(mask, undefined, patches) };
};

/** Moves the question to another spot on the same block. Nothing is downloaded again. */
export function moveTo(frames, spot) {
  for (const f of frames) Object.assign(f, measure(f.mask, spot, f.patches));
}

/** How often each spot was water, from 0 to 255. */
export function memoryOf(frames) {
  const count = new Uint16Array(GRID * GRID);
  for (const f of frames) for (let i = 0; i < count.length; i++) if (f.mask[i] === WET) count[i]++;
  // One sighting out of many is often noise, so the hatching needs two.
  return Uint8Array.from(count, (c) => (c < 2 ? 0 : Math.min(255, Math.round((c / frames.length) * 255) + 20)));
}

export async function readPlot({ lat, lon }, { onProgress, onFrame, signal }) {
  const heightsJob = readHeights(lat, lon, (u) => pixels(u, signal)).catch(() => new Float32Array(HEIGHTS * HEIGHTS));
  const atlasJob = askAtlas(lat, lon, (u) => pixels(u, signal));
  const [photos, heights] = await Promise.all([findPhotos(lat, lon, signal), heightsJob]);
  const slope = slopeGrid(heights);
  const slots = planSlots(photos);
  // Newest first, then oldest first: the two ends of the story arrive early.
  const order = slots.length ? [slots.at(-1), ...slots.slice(0, -1)] : [];
  const frames = [];
  let done = 0, failures = 0;
  onProgress(0, slots.length);
  await pool(order, 8, async (slot) => {
    for (const p of slot) {
      try {
        const { data } = await pixels(bandsUrl(p.id, lat, lon), signal);
        const frame = makeFrame(p.id, p.date, classify(data, slope), photoUrl(p.id, lat, lon));
        if (!frame.readable) continue;
        frames.push(frame);
        onFrame?.(frame, heights);
        break;
      } catch (e) {
        if (signal.aborted) throw e;
        failures++;
      }
    }
    onProgress(++done, slots.length);
  });
  signal.throwIfAborted();
  if (frames.length < 6) throw Object.assign(new Error('not enough photos'), { code: failures > slots.length / 2 ? 'failed' : 'few' });
  return { heights, atlas: await atlasJob, frames: frames.sort(byDate) };
}

export async function readSaved(slug, { signal }) {
  const dir = `${import.meta.env.BASE_URL}places/${slug}`;
  const res = await fetch(`${dir}/place.json`, { signal });
  if (!res.ok) throw new Error('saved place missing');
  const place = await res.json();
  const frames = new Array(place.frames.length);
  await pool(place.frames, 10, async ({ id, date }, k) => {
    const { data } = await pixels(`${dir}/${date}.png`, signal);
    const mask = new Uint8Array(GRID * GRID);
    for (let i = 0; i < mask.length; i++) mask[i] = Math.round(data[i * 4] / 100);
    frames[k] = makeFrame(id, date, mask, `${dir}/${date}.webp`);
  });
  return { heights: Float32Array.from(place.heights), atlas: place.atlas, frames };
}

/** Fetches the colour photos, the ones that matter most first. */
export async function loadPhotos(frames, signal, onLoad) {
  const ends = [frames.at(-1), frames[0]];
  const order = [...new Set([...ends, ...frames.filter((f) => f.plotWet), ...frames])];
  await pool(order, 6, async (f) => {
    try { f.image = await loadImage(f.src, signal); onLoad?.(f); } catch { /* the nearest photo stands in */ }
  });
}

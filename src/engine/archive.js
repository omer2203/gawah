// Finds and picks Landsat photos from Microsoft's Planetary Computer.
// The archive is public: no key, no login, and it allows calls from a browser.
import { boxAround, GRID } from './geo.js';

const STAC = 'https://planetarycomputer.microsoft.com/api/stac/v1/search';
const DATA = 'https://planetarycomputer.microsoft.com/api/data/v1/item/bbox';

// Years with major floods in Pakistan get two photos instead of one.
const FLOOD_YEARS = new Set([1988, 1992, 2010, 2011, 2014, 2022, 2025]);

async function searchSpan(lat, lon, from, to, signal) {
  const res = await fetch(STAC, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      collections: ['landsat-c2-l2'],
      intersects: { type: 'Point', coordinates: [lon, lat] },
      datetime: `${from}-01-01/${to}-12-31`,
      limit: 600,
      query: { 'eo:cloud_cover': { lt: 45 } },
      fields: {
        include: ['id', 'bbox', 'properties.datetime', 'properties.eo:cloud_cover'],
        exclude: ['assets', 'links', 'geometry'],
      },
    }),
  });
  if (!res.ok) throw new Error(`archive search failed: ${res.status}`);
  return (await res.json()).features ?? [];
}

const dayOfYear = (d) => (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5;

/** Lower is better. Prefers clear skies just after the monsoon peak, when old riverbeds refill. */
export function scorePhoto(p) {
  const broken = p.id.startsWith('LE07') && p.date > '2003-05-31'; // Landsat 7 lost its scan-line corrector
  const season = Math.abs(dayOfYear(new Date(p.date)) - 252) * 0.16;
  return p.cloud + season + (broken ? 28 : 0) + p.offCentre * 25;
}

/** Groups photos into slots (one or two per year), each with fallbacks if the first is cloudy over the plot. */
export function planSlots(photos) {
  const years = new Map();
  for (const p of photos) {
    const y = +p.date.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y).push(p);
  }
  const slots = [];
  for (const [year, list] of [...years].sort((a, b) => a[0] - b[0])) {
    list.sort((a, b) => scorePhoto(a) - scorePhoto(b));
    const first = list[0];
    slots.push(list.slice(0, 3));
    if (FLOOD_YEARS.has(year)) {
      const gap = (p) => Math.abs(new Date(p.date) - new Date(first.date)) / 864e5;
      const second = list.filter((p) => gap(p) >= 14 && !slots.at(-1).includes(p));
      if (second.length) slots.push(second.slice(0, 2));
    }
  }
  // Always finish on the newest clear photo, so "today" means today.
  const newest = photos.filter((p) => p.cloud < 10 && !p.id.startsWith('LE07')).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (newest.length && !slots.some((s) => s[0].id === newest[0].id)) slots.push(newest.slice(0, 2));
  return slots;
}

export async function findPhotos(lat, lon, signal) {
  const now = new Date().getUTCFullYear();
  const spans = [[1984, 1992], [1993, 1999], [2000, 2005], [2006, 2012], [2013, 2017], [2018, 2022], [2023, now]];
  const settled = await Promise.allSettled(spans.map(([a, b]) => searchSpan(lat, lon, a, b, signal)));
  signal?.throwIfAborted();
  if (settled.every((s) => s.status === 'rejected')) throw settled[0].reason;
  const photos = settled.flatMap((s) => (s.status === 'fulfilled' ? s.value : [])).map((f) => {
    const [w, s, e, n] = f.bbox;
    return {
      id: f.id,
      date: f.properties.datetime.slice(0, 10),
      cloud: f.properties['eo:cloud_cover'] ?? 50,
      offCentre: Math.max(Math.abs((lon - w) / (e - w) - 0.5), Math.abs((lat - s) / (n - s) - 0.5)) * 2,
    };
  });
  return photos.filter((p) => p.offCentre < 0.93);
}

const crop = (lat, lon, size) => `${DATA}/${boxAround(lat, lon).map((v) => v.toFixed(6)).join(',')}/${size}x${size}.png?collection=landsat-c2-l2`;

/** What an eye would see. */
export const photoUrl = (id, lat, lon, size = 512) => `${crop(lat, lon, size)}&item=${id}&assets=red&assets=green&assets=blue&rescale=7000,18000`;

/** Short-wave infrared, near infrared and green packed as one image. Water swallows infrared, so it stands out. */
export const BAND_MIN = 7000;
export const BAND_MAX = 24000;
export const bandsUrl = (id, lat, lon) => `${crop(lat, lon, GRID)}&item=${id}&assets=swir16&assets=nir08&assets=green&rescale=${BAND_MIN},${BAND_MAX}`;

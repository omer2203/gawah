// Saves the showcase places as static files, so the first screen opens instantly
// and still works if the satellite archive is down. Same engine as the live app.
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { findPhotos, planSlots, bandsUrl, photoUrl } from '../src/engine/archive.js';
import { classify, measure } from '../src/engine/water.js';
import { readHeights, slopeGrid } from '../src/engine/land.js';
import { askAtlas } from '../src/engine/atlas.js';
import { GRID } from '../src/engine/geo.js';
import { PLACES } from '../src/engine/places.js';
import { decode, grab, pool } from './node-io.mjs';

const only = process.argv.slice(2);
for (const place of PLACES.filter((p) => !only.length || only.includes(p.slug))) {
  const { slug, lat, lon } = place;
  const dir = `public/places/${slug}`;
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const heights = await readHeights(lat, lon, decode);
  const slope = slopeGrid(heights);
  const slots = planSlots(await findPhotos(lat, lon));
  const frames = (await pool(slots, 6, async (slot) => {
    for (const p of slot) {
      try {
        const mask = classify((await decode(bandsUrl(p.id, lat, lon))).data, slope);
        if (!measure(mask).readable) continue;
        await sharp(await grab(photoUrl(p.id, lat, lon))).flatten({ background: '#8a8577' }).webp({ quality: 72 }).toFile(`${dir}/${p.date}.webp`);
        await sharp(Buffer.from(mask.map((m) => m * 100)), { raw: { width: GRID, height: GRID, channels: 1 } }).png({ compressionLevel: 9, palette: true }).toFile(`${dir}/${p.date}.png`);
        return { id: p.id, date: p.date };
      } catch (e) { console.warn(slug, p.date, e.message); }
    }
  })).filter(Boolean).sort((a, b) => (a.date < b.date ? -1 : 1));
  const atlas = await askAtlas(lat, lon, decode);
  await fs.writeFile(`${dir}/place.json`, JSON.stringify({ lat, lon, atlas, frames, heights: Array.from(heights, (h) => Math.round(h * 10) / 10) }));
  console.log(slug, frames.length, 'photos');
}

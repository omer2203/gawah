// Reads plots from the command line: node scripts/survey.mjs "Name,lat,lon" ...
import { findPhotos, planSlots, bandsUrl } from '../src/engine/archive.js';
import { classify, measure } from '../src/engine/water.js';
import { readHeights, slopeGrid } from '../src/engine/land.js';
import { askAtlas } from '../src/engine/atlas.js';
import { decode, pool } from './node-io.mjs';

for (const arg of process.argv.slice(2)) {
  const [name, la, lo] = arg.split(','); const lat = +la, lon = +lo; const t = Date.now();
  const photos = await findPhotos(lat, lon); const slots = planSlots(photos); const t1 = Date.now() - t;
  const slope = slopeGrid(await readHeights(lat, lon, decode));
  const frames = (await pool(slots, 8, async (s) => { for (const p of s) { try { const m = measure(classify((await decode(bandsUrl(p.id, lat, lon))).data, slope)); if (m.readable) return { ...p, ...m }; } catch (e) {} } })).filter(Boolean);
  const wet = frames.filter((f) => f.plotWet); const near = frames.filter((f) => f.nearestM != null).sort((a, b) => a.nearestM - b.nearestM)[0];
  console.log(`\n${name} | ${photos.length} found, search ${t1}ms, all ${Date.now() - t}ms | read ${frames.length}/${slots.length} (${frames[0]?.date}..${frames.at(-1)?.date}) | WET ${wet.length}: ${wet.map((f) => f.date).join(' ')} | nearest ${near?.nearestM}m ${near?.date} | atlas ${await askAtlas(lat, lon, decode)} | share ${frames.map((f) => Math.round(f.waterShare * 100)).join(',')}`);
}

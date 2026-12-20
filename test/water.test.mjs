import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPixel, classify, measure, shoreline, WET, DRY, UNKNOWN } from '../src/engine/water.js';
import { GRID } from '../src/engine/geo.js';
import { planSlots } from '../src/engine/archive.js';

// Reflectances (swir, nir, green) read from real Landsat photos of Pakistan.
test('knows water, land and cloud apart', () => {
  assert.equal(classifyPixel(0.011, 0.004, 0.029), WET, 'clear sea off Karachi');
  assert.equal(classifyPixel(0.004, -0.002, 0.011), WET, 'very dark sea');
  assert.equal(classifyPixel(0.05, 0.12, 0.13), WET, 'muddy flood water');
  assert.equal(classifyPixel(0.286, 0.275, 0.178), DRY, 'bare ground');
  assert.equal(classifyPixel(0.15, 0.35, 0.07), DRY, 'crops');
  assert.equal(classifyPixel(0.3, 0.5, 0.5), UNKNOWN, 'cloud');
});

const maskWith = (wet) => Uint8Array.from({ length: GRID * GRID }, (_, i) => (wet(i % GRID, Math.floor(i / GRID)) ? WET : DRY));

test('a river through the middle means the plot was wet', () => {
  const m = measure(maskWith((x) => x > 118 && x < 138));
  assert.equal(m.plotWet, true);
  assert.equal(m.nearestM < 30, true);
});

test('measures the distance to the nearest real body of water', () => {
  const m = measure(maskWith((x) => x >= 168)); // about 40 pixels east of centre
  assert.equal(m.plotWet, false);
  assert.ok(Math.abs(m.nearestM - 40.5 * (6000 / GRID)) < 2);
});

test('a photo hidden by cloud is never used as evidence', () => {
  assert.equal(measure(new Uint8Array(GRID * GRID).fill(UNKNOWN)).readable, false);
});

test('a few stray pixels are not water', () => {
  const rgba = new Uint8ClampedArray(GRID * GRID * 4).fill(255);
  for (let i = 0; i < rgba.length; i += 4) { rgba[i] = 200; rgba[i + 1] = 180; rgba[i + 2] = 120; }
  for (const i of [500, 501]) { rgba[i * 4] = 10; rgba[i * 4 + 1] = 10; rgba[i * 4 + 2] = 40; }
  assert.equal(classify(rgba).includes(WET), false);
});

test('shoreline is positive in water and negative on land', () => {
  const s = shoreline(maskWith((x) => x > 128));
  assert.ok(s[200] > 128 && s[40] < 128);
});

test('picks a clear monsoon photo over a cloudy or winter one', () => {
  const p = (id, date, cloud) => ({ id, date, cloud, offCentre: 0.1 });
  const [slot] = planSlots([p('LT05_a', '1995-01-10', 0), p('LT05_b', '1995-09-10', 2), p('LT05_c', '1995-09-12', 40)]);
  assert.equal(slot[0].id, 'LT05_b');
});

test('answers for a spot away from the centre', () => {
  const mask = maskWith((x) => x < 60);
  assert.equal(measure(mask).plotWet, false);
  assert.equal(measure(mask, { x: 30, y: 200 }).plotWet, true);
  assert.equal(measure(mask, { x: 0, y: 255 }).plotWet, true, 'a corner of the block still works');
});

test('measures how much of an outlined scheme was under water', async () => {
  const { measureArea } = await import('../src/engine/water.js');
  const half = maskWith((x) => x < 100), none = maskWith(() => false);
  const box = [{ x: 50, y: 50 }, { x: 150, y: 50 }, { x: 150, y: 150 }, { x: 50, y: 150 }];
  const r = measureArea(box, [{ mask: half, date: '2010-09-01' }, { mask: half, date: '2022-09-01' }, { mask: none, date: '2024-09-01' }]);
  assert.ok(Math.abs(r.ever - 0.5) < 0.02);
  assert.equal(r.worst.date, '2010-09-01');
  assert.ok(Math.abs(r.squareMetres - (100 * 6000 / GRID) ** 2) < 1);
  assert.equal(measureArea(box, [{ mask: half, date: '2010-09-01' }, { mask: none, date: '2011-09-01' }]).ever, 0, 'one photo is not enough');
});

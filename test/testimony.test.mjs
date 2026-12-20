import test from 'node:test';
import assert from 'node:assert/strict';
import { weigh, testify, verdict } from '../src/engine/testimony.js';

const f = (date, plotWet, nearestM = 900, waterShare = 0.1) => ({ date, plotWet, nearestM: plotWet ? 10 : nearestM, waterShare });
const say = (w, lang = 'en') => testify(w, lang).map((l) => l.map((p) => p.text ?? p).join('')).join(' ');
const dry = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => f(`${from + i}-09-10`, false));

test('tells the story of a river that came back', () => {
  const w = weigh([f('1995-10-08', true), f('1996-10-10', true), ...dry(1997, 2024), f('2025-09-16', true), f('2026-11-30', false)], true);
  assert.equal(w.kind, 'wet');
  const s = say(w);
  assert.match(s, /In October 1995, I was under water/);
  assert.match(s, /up to October 1996/);
  assert.match(s, /for 28 years\. In September 2025, it came back/);
});

test('never calls dry land wet', () => {
  const w = weigh(dry(1990, 2026), false);
  assert.equal(w.kind, 'dry');
  assert.equal(verdict(w, 'en'), 'No water seen on this land.');
});

test('one sighting is reported as one sighting', () => {
  const w = weigh([...dry(1990, 2009), f('2010-09-01', true), ...dry(2011, 2026)], false);
  assert.equal(w.kind, 'once');
  assert.match(say(w), /One photo, from September 2010/);
});

test('works with no water anywhere, in both languages', () => {
  const w = weigh(dry(1990, 2026).map((x) => ({ ...x, nearestM: null, waterShare: 0 })), false);
  for (const lang of ['en', 'ur']) assert.ok(!/null|undefined|NaN/.test(say(w, lang) + verdict(w, lang)));
});

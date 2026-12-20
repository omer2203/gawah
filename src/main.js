import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource/yrsa/500.css';
import '@fontsource/yrsa/700.css';
import '@fontsource/noto-nastaliq-urdu/arabic-400.css';
import '@fontsource/noto-nastaliq-urdu/arabic-700.css';
import './style.css';
import { PLACES } from './engine/places.js';
import { readPlot, readSaved, loadPhotos, memoryOf, moveTo, atlasAt } from './engine/reader.js';
import { weigh, testify, verdict, tone } from './engine/testimony.js';
import { findPlaces, readCoordinates, isShortLink } from './engine/search.js';
import { STR } from './ui/strings.js';
import { thumbprint } from './ui/thumbprint.js';
import { Player } from './ui/player.js';
import { Tools } from './ui/tools.js';
import { speak, hush, voiceFor } from './ui/voice.js';
import { recent, remember } from './ui/recent.js';
import { clipType } from './ui/clip.js';
import { gridToPlace } from './engine/geo.js';

const $ = (s) => document.querySelector(s);
const h = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter((k) => k != null));
  return el;
};

const remembered = (() => { try { return localStorage.getItem('gawah-lang'); } catch { return null; } })();
const state = { lang: remembered === 'ur' ? 'ur' : 'en', view: 'home', plot: null, reading: null, progress: [0, 0], error: null };
let job = new AbortController();
const t = () => STR[state.lang];
const placeName = (p) => p[state.lang] ?? p.name ?? p.en ?? `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`;

$('.brand-mark').append(thumbprint());
const player = new Player();
const tools = new Tools(player, { onSpot: askSpot, onReset: () => askSpot({ u: 0.5, v: 0.5 }) });

/* ---------- panels ---------- */

function homePanel() {
  const s = t();
  const input = h('input', { type: 'search', name: 'q', placeholder: s.search, autocomplete: 'off', enterKeyHint: 'search' });
  input.setAttribute('aria-label', s.search);
  const results = h('div', { className: 'results' });
  results.setAttribute('aria-live', 'polite');
  const form = h('form', { className: 'ask' }, input, h('button', { className: 'primary', textContent: s.go }));
  const say = (text) => results.replaceChildren(h('p', { className: 'note', textContent: text }));
  let searching;
  const run = async () => {
    const q = input.value.trim();
    searching?.abort();
    const at = readCoordinates(q);
    if (at) return pick(at, 17);
    if (isShortLink(q)) return say(s.shortLink);
    if (q.length < 3) return results.replaceChildren();
    searching = new AbortController();
    const { signal } = searching;
    try {
      const found = await findPlaces(q, signal);
      if (signal.aborted) return;
      if (!found.length) return say(s.none);
      results.replaceChildren(...found.map((p) => h('button', { type: 'button', className: 'row', onclick: () => pick(p, 15) }, h('b', { textContent: p.name }), h('span', { textContent: p.where }))));
    } catch {
      if (!signal.aborted) say(s.none);
    }
  };
  let timer;
  input.oninput = () => {
    clearTimeout(timer);
    if (!/^https?:|^-?\d/.test(input.value)) timer = setTimeout(run, 350);
  };
  form.onsubmit = (e) => { e.preventDefault(); clearTimeout(timer); run(); };

  const locate = h('button', { type: 'button', className: 'link', textContent: s.locate });
  locate.onclick = () => {
    if (!navigator.geolocation) return say(s.noLocation);
    locate.disabled = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { locate.disabled = false; pick({ lat: coords.latitude, lon: coords.longitude }, 17); },
      () => { locate.disabled = false; say(s.noLocation); },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };
  const map = h('button', { type: 'button', className: 'link', textContent: s.map, onclick: () => pick({ lat: 31.49, lon: 74.26 }, 11) });

  return [
    h('h1', { textContent: s.title }),
    h('p', { className: 'lead', textContent: s.sub }),
    form,
    results,
    h('div', { className: 'ways' }, locate, map),
    ...yours(),
    h('div', { className: 'spoken' }, h('h2', { textContent: s.asked }), h('div', { className: 'places' }, ...PLACES.map((p) => h('a', { className: 'link', href: `#/${p.slug}`, textContent: placeName(p) })))),
  ];
}

function yours() {
  const s = t(), list = recent();
  if (!list.length) return [];
  return [h('div', { className: 'spoken' }, h('h2', { textContent: s.yours }), h('div', { className: 'places' }, ...list.map((e) =>
    h('p', {}, h('a', { className: 'link', href: e.hash, textContent: e.name }), ' ', h('span', { className: `mini ${tone(e.kind)}`, textContent: s.tallyShort(e.wet, e.total) })))))];
}

function readingPanel() {
  const s = t();
  const [a, b] = state.progress;
  const mark = thumbprint();
  mark.setInk(b ? a / b : 0);
  return [
    h('p', { className: 'where', textContent: placeName(state.plot) }),
    h('div', { className: 'press' }, mark),
    h('h1', { className: 'small', textContent: s.reading }),
    h('p', { className: 'lead', id: 'progress', textContent: s.readingSub(a, b) }),
    h('a', { className: 'again', href: '#/', textContent: s.back }),
  ];
}

function errorPanel() {
  const s = t();
  return [
    h('p', { className: 'where', textContent: placeName(state.plot) }),
    h('h1', { className: 'small', textContent: s[state.error] }),
    h('div', { className: 'acts' }, h('button', { type: 'button', className: 'primary', textContent: s.retry, onclick: route }), h('a', { className: 'link', href: '#/', textContent: s.back })),
  ];
}

const cite = (part) => h('button', {
  type: 'button', className: 'cite', textContent: part.text,
  onclick() {
    player.goTo(part.date);
    if (innerWidth <= 900) $('.stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
});

function resultPanel() {
  const s = t(), { lang } = state, { weighed: w } = state.reading;
  const level = tone(w.kind);
  const said = testify(w, lang);
  const lines = said.map((parts) => h('p', {}, ...parts.map((p, i) => {
    if (typeof p !== 'string') return h('span', { className: 'keep' }, cite(p), /^[,.]/.test(parts[i + 1] ?? '') ? parts[i + 1][0] : '');
    return i && /^[,.]/.test(p) ? p.slice(1) : p; // punctuation stays on the line of its date
  })));
  const mark = thumbprint();
  const copy = h('button', { type: 'button', className: 'link', textContent: s.copy });
  copy.onclick = async () => {
    await navigator.clipboard.writeText(location.href).catch(() => {});
    copy.textContent = s.copied;
    setTimeout(() => (copy.textContent = s.copy), 1800);
  };
  const share = h('button', { type: 'button', className: 'primary', textContent: s.share });
  share.onclick = async () => {
    share.disabled = true;
    try {
      const { shareStatement } = await import('./ui/statement.js');
      await shareStatement({ reading: state.reading, name: placeName(state.plot), plot: state.plot, lang, url: location.href });
    } finally { share.disabled = false; }
  };
  const hear = h('button', { type: 'button', className: 'hear', textContent: s.hear, hidden: !voiceFor(lang) });
  hear.onclick = () => {
    if (hear.classList.contains('on')) return hush();
    speak(said.map((parts) => parts.map((p) => p.text ?? p).join('')), lang, {
      onLine(i) {
        lines.forEach((l, k) => l.classList.toggle('quiet', k !== i));
        const shown = said[i].filter((p) => p.date).at(-1);
        if (shown) player.goTo(shown.date);
      },
      onEnd() {
        lines.forEach((l) => l.classList.remove('quiet'));
        hear.classList.remove('on');
        hear.textContent = s.hear;
      },
    });
    hear.classList.add('on');
    hear.textContent = s.quiet;
  };
  const video = h('button', { type: 'button', className: 'link', textContent: s.video, hidden: !clipType() || !player.slab });
  let film;
  video.onclick = async () => {
    const { shareFile } = await import('./ui/share.js');
    if (film) return shareFile(film, `${placeName(state.plot)}: ${verdict(w, lang)} ${location.href}`);
    hush();
    const note = $('#filming');
    note.hidden = false;
    video.disabled = true;
    const { makeClip } = await import('./ui/clip.js');
    try {
      film = await makeClip({ player, reading: state.reading, name: placeName(state.plot), lang, signal: job.signal, onProgress: (p) => { note.textContent = s.filming(Math.round(p * 100)); } });
      video.textContent = s.saveVideo;
    } catch (e) {
      if (!job.signal.aborted) console.warn(e);
      video.textContent = s.videoFailed;
    }
    note.hidden = true;
    video.disabled = false;
    player.refresh();
  };
  const message = `${placeName(state.plot)}: ${verdict(w, lang)} ${location.href}`;
  return [
    h('p', { className: 'where', textContent: placeName(state.plot) }),
    h('h1', { className: `verdict ${level}`, textContent: verdict(w, lang) }),
    h('p', { className: `tally ${level}` }, h('b', { textContent: w.wet.length }), h('span', { textContent: s.count(w.wet.length, w.total) })),
    h('blockquote', { className: 'says' }, ...lines, hear, mark),
    h('div', { className: 'advice' }, h('h2', { textContent: s.adviceTitle }), h('p', { textContent: s.advice[level] })),
    h('div', { className: 'acts' }, share, h('a', { className: 'link', target: '_blank', rel: 'noopener', href: `https://wa.me/?text=${encodeURIComponent(message)}`, textContent: s.whatsapp }), video, copy),
    h('a', { className: 'again', href: '#/', textContent: s.back }),
    h('details', {}, h('summary', { textContent: s.limitsTitle }), h('p', { textContent: s.limits }), h('p', { textContent: s.sources })),
  ];
}

const PANELS = { home: homePanel, reading: readingPanel, result: resultPanel, error: errorPanel };

function paint() {
  const s = t();
  hush();
  document.documentElement.lang = state.lang;
  document.body.dataset.view = state.view;
  document.documentElement.dir = state.lang === 'ur' ? 'rtl' : 'ltr';
  $('#lang').textContent = state.lang === 'ur' ? 'English' : 'اردو';
  $('#lang').lang = state.lang === 'ur' ? 'en' : 'ur';
  $('.k1').textContent = s.key1;
  $('.k2').textContent = s.key2;
  if (PANELS[state.view]) $('#panel').replaceChildren(...PANELS[state.view]());
  player.setLanguage(state.lang, s);
  tools.set({ on: state.view === 'result', s, lang: state.lang, reading: state.reading, moved: !!state.reading?.spot });
  player.setCaption(state.view === 'home' ? `${s.showing}: ${placeName(state.plot)}` : '');
}

/* ---------- flow ---------- */

/** Someone tapped the block: put the same question to that spot, using the photos already here. */
async function askSpot({ u, v }) {
  const { reading } = state, home = reading.home;
  const back = u === 0.5 && v === 0.5;
  const spot = back ? undefined : { x: u * 256 - 0.5, y: (1 - v) * 256 - 0.5 };
  moveTo(reading.frames, spot);
  reading.spot = spot;
  player.slab.movePin(u, v);
  if (back) {
    state.plot = home.plot;
    reading.atlas = home.atlas;
  } else {
    const name = (lang) => home.plot[lang] ?? home.plot.name ?? (lang === 'en' ? home.plot.en : undefined);
    const near = (lang) => (name(lang) ? STR[lang].near(name(lang)) : undefined);
    state.plot = { ...gridToPlace(spot, home.plot.lat, home.plot.lon), en: near('en'), ur: near('ur') };
    reading.atlas = null;
  }
  history.replaceState(null, '', back ? home.hash : `#/${state.plot.lat.toFixed(5)},${state.plot.lon.toFixed(5)}${state.plot.en ? `/${encodeURIComponent(state.plot.en)}` : ''}`);
  reading.weighed = weigh(reading.frames, reading.atlas);
  player.remark();
  paint();
  if (back) return;
  const asked = state.plot, atlas = await atlasAt(asked.lat, asked.lon, job.signal);
  if (!atlas || state.plot !== asked) return;
  reading.atlas = atlas;
  reading.weighed = weigh(reading.frames, atlas);
  paint();
}

async function pick(at, zoom) {
  const { openPicker } = await import('./ui/picker.js');
  const chosen = await openPicker({ ...at, zoom, t: t() });
  if (!chosen) return;
  const name = at.name ? `/${encodeURIComponent(at.name)}` : '';
  const next = `#/${chosen.lat.toFixed(5)},${chosen.lon.toFixed(5)}${name}`;
  if (location.hash === next) route();
  else location.hash = next;
}

function present(reading) {
  reading.weighed = weigh(reading.frames, reading.atlas);
  reading.memory = memoryOf(reading.frames);
  reading.home = { plot: state.plot, atlas: reading.atlas, hash: location.hash };
  state.reading = reading;
  player.loop = !parseHash();
  player.load(reading);
  loadPhotos(reading.frames, job.signal, () => player.refresh());
}

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const saved = PLACES.find((p) => p.slug === raw);
  if (saved) return saved;
  const m = raw.match(/^(-?\d+\.?\d*),(-?\d+\.?\d*)(?:\/(.*))?$/);
  if (!m || Math.abs(m[1]) > 80 || Math.abs(m[2]) > 180) return null;
  let name;
  try { name = m[3] ? decodeURIComponent(m[3]).slice(0, 60) : undefined; } catch { /* a broken link still opens */ }
  return { lat: +m[1], lon: +m[2], name };
}

async function route() {
  job.abort(new DOMException('moved on', 'AbortError'));
  job = new AbortController();
  const { signal } = job;
  const asked = parseHash();
  state.plot = asked ?? PLACES[0];
  state.error = null;
  state.progress = [0, 0];
  state.view = asked ? (asked.slug ? 'opening' : 'reading') : 'home';
  scrollTo(0, 0);
  paint();
  try {
    if (state.plot.slug) {
      const reading = await readSaved(state.plot.slug, { signal });
      if (signal.aborted) return;
      present(reading);
      if (asked) {
        state.view = 'result';
        paint();
      }
      return;
    }
    player.clear();
    let shown = false;
    const reading = await readPlot(state.plot, {
      signal,
      onProgress(a, b) {
        state.progress = [a, b];
        const el = $('#progress');
        if (!el) return;
        el.textContent = t().readingSub(a, b);
        $('.press .thumb').setInk(b ? a / b : 0);
      },
      async onFrame(frame, heights) {
        if (shown) return;
        shown = true; // the first photo to arrive goes straight onto the block
        await loadPhotos([frame], signal);
        if (!signal.aborted && state.view === 'reading') player.preview(frame, heights);
      },
    });
    if (signal.aborted) return;
    present(reading);
    const w = reading.weighed;
    remember({ hash: location.hash, name: placeName(state.plot), kind: w.kind, wet: w.wet.length, total: w.total });
    state.view = 'result';
    paint();
  } catch (e) {
    if (signal.aborted) return;
    console.warn(e);
    state.view = 'error';
    state.error = e.code === 'few' ? 'few' : 'failed';
    paint();
  }
}

$('#lang').onclick = () => {
  state.lang = state.lang === 'ur' ? 'en' : 'ur';
  try { localStorage.setItem('gawah-lang', state.lang); } catch { /* private mode */ }
  paint();
};
addEventListener('hashchange', route);
addEventListener('voices', () => { const b = $('.hear'); if (b) b.hidden = !voiceFor(state.lang); });
route();

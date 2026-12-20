// Plays the years: the block of land, the year, and the bars underneath.
import { Slab } from '../scene/slab.js';
import { monthYear } from '../engine/testimony.js';

const $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/></svg>';

export class Player {
  constructor() {
    this.frames = [];
    this.p = 0; // where we are, 3.5 = halfway between photos 3 and 4
    this.target = 0;
    this.playing = false;
    this.hold = 0;
    try {
      this.slab = new Slab($('#slab'), { still });
    } catch (e) {
      console.warn('no 3D', e);
      document.body.classList.add('no-gl');
      $('#flat').hidden = false;
    }
    $('#play').onclick = () => (this.playing ? this.pause() : this.play());
    const scrub = $('#scrub');
    scrub.oninput = () => { this.pause(); this.target = +scrub.value; };
    scrub.onchange = () => { this.target = Math.round(this.target); };
    scrub.onkeydown = (e) => {
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      this.pause();
      this.target = Math.max(0, Math.min(this.frames.length - 1, Math.round(this.target) + step));
    };
    addEventListener('resize', () => this.place());
    this.place();
    let before = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      this.step(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  place() {
    const wide = innerWidth > 900, rtl = document.documentElement.dir === 'rtl';
    const panel = wide ? $('#panel').offsetWidth : 0;
    const short = innerHeight < 860;
    const home = document.body.dataset.view === 'home';
    const bottom = wide ? (short ? 205 : 262) : home ? 168 : 178;
    this.slab?.setInsets({ left: rtl ? 0 : panel, right: rtl ? panel : 0, top: wide ? 50 : 52, bottom });
  }

  clear() {
    this.frames = [];
    this.playing = false;
    this.slab?.clearFrames();
    $('#deck').hidden = true;
    $('#pin').hidden = true;
  }

  preview(frame, heights) {
    this.slab?.setLand(heights);
    this.slab?.setFrames([frame], null);
    this.slab?.show(0);
    $('#flat').src = frame.src;
  }

  load({ frames, heights, memory }) {
    this.frames = frames;
    this.slab?.setLand(heights);
    this.slab?.setFrames(frames, memory);
    $('#deck').hidden = false;
    $('#pin').hidden = false;
    $('#scrub').max = frames.length - 1;
    const top = Math.max(...frames.map((f) => f.waterShare), 0.04);
    const bars = frames.map((f) => {
      const b = document.createElement('i');
      b.style.setProperty('--h', Math.sqrt(f.waterShare / top).toFixed(3));
      if (f.plotWet) b.className = 'wet';
      return b;
    });
    const ends = ['bars-from', 'bars-to'].map((c, i) => Object.assign(document.createElement('span'), { className: c, textContent: frames.at(i ? -1 : 0).date.slice(0, 4) }));
    $('.bars-in').replaceChildren(...bars, ...ends);
    this.bars = bars;
    this.shown = this.lastP = -1;
    this.p = this.target = still ? frames.length - 1 : 0;
    this.hold = 1.2;
    if (still) this.pause();
    else this.play();
  }

  refresh() { this.dirty = true; }

  /** The question moved to another spot: same photos, new answers. */
  remark() {
    this.frames.forEach((f, i) => this.bars[i].classList.toggle('wet', f.plotWet));
    this.shown = -1;
  }

  play() {
    if (this.target >= this.frames.length - 1) { this.target = 0; this.hold = 0.8; }
    this.playing = true;
    this.paintButton();
  }

  /** The home screen starts over after resting on the latest photo. */
  rewind() {
    this.target = 0;
    this.hold = 1;
  }

  pause() {
    this.playing = false;
    this.paintButton();
  }

  goTo(date) {
    this.pause();
    this.target = this.frames.findIndex((f) => f.date === date);
  }

  setLanguage(lang, s) {
    this.lang = lang;
    this.s = s;
    this.shown = -1;
    $('#scrub').setAttribute('aria-label', s.timeline);
    this.paintButton();
    this.place();
  }

  setCaption(text) { $('.when-where').textContent = text; }

  paintButton() {
    const b = $('#play');
    b.innerHTML = this.playing ? PAUSE : PLAY;
    b.setAttribute('aria-label', this.s?.[this.playing ? 'pause' : 'play'] ?? '');
  }

  step(dt) {
    if (this.director) return this.director(dt); // a video is being made
    if (this.frames.length) this.advance(dt);
    if (!this.slab) return;
    this.slab.render();
    if (this.frames.length) {
      const [x, y] = this.slab.pinOnScreen();
      $('#pin').style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      this.onFrame?.();
    }
  }

  advance(dt) {
    const n = this.frames.length;
    if (this.playing) {
      if (Math.abs(this.p - this.target) < 0.0005) {
        if (this.hold > 0) this.hold -= dt;
        else if (this.target >= n - 1) {
          if (this.loop) this.rewind();
          else this.pause();
        }
        else this.target = Math.round(this.target) + 1;
      }
    }
    const gap = this.target - this.p;
    if (gap) {
      const far = Math.abs(gap) > 1.01;
      const speed = this.playing && !far ? 2.9 : Math.max(3, Math.abs(gap) * 3.2);
      const move = Math.min(Math.abs(gap), speed * dt);
      this.p = still || Math.abs(gap) < 0.0005 ? this.target : this.p + Math.sign(gap) * move;
      if (this.p === this.target && this.playing && !far) {
        // Rest on each photo, and longer when the plot itself goes under.
        const f = this.frames[this.p], prev = this.frames[this.p - 1];
        this.hold = this.p === n - 1 && this.loop ? 5 : f.plotWet ? (prev?.plotWet ? 0.7 : 1.6) : 0.14;
      }
    }
    if (this.dirty || this.lastP !== this.p) {
      this.slab?.show(this.p);
      this.lastP = this.p;
      this.dirty = false;
      if (this.playing || document.activeElement !== $('#scrub')) $('#scrub').value = this.p;
    }
    const k = Math.round(this.p);
    if (k !== this.shown && this.s) this.label(k);
  }

  label(k) {
    this.bars[this.shown]?.classList.remove('on');
    this.bars.forEach((b, i) => b.classList.toggle('on', i === k));
    this.shown = k;
    const f = this.frames[k];
    const status = f.plotWet ? this.s.wet : f.readable ? this.s.dry : this.s.hidden;
    $('#when strong').textContent = f.date.slice(0, 4);
    $('.when-month').textContent = monthYear(f.date, this.lang).replace(/\s*\d{4}$/, '');
    $('#pin b').textContent = this.s.plot;
    $('#pin span').textContent = status;
    $('#pin').classList.toggle('wet', f.plotWet);
    $('#scrub').setAttribute('aria-valuetext', `${monthYear(f.date, this.lang)}, ${status}`);
    if (!this.slab) $('#flat').src = f.src;
  }
}

// What you can do with the block itself: tap a spot, show all water, outline a scheme.
import { GRID } from '../engine/geo.js';
import { measureArea } from '../engine/water.js';
import { monthYear } from '../engine/testimony.js';

const $ = (s) => document.querySelector(s);
const KANAL = 505.857; // square metres
const toGrid = ({ u, v }) => ({ x: u * GRID - 0.5, y: (1 - v) * GRID - 0.5 });

export class Tools {
  constructor(player, { onSpot, onReset }) {
    this.player = player;
    this.onReset = onReset;
    this.corners = [];
    this.on = false;
    this.drawing = false;
    const slab = player.slab;
    if (!slab) return;
    $('#ever').onclick = () => { slab.showEver = !slab.showEver; this.say(); };
    $('#outline').onclick = () => (this.drawing ? this.finish() : this.begin());
    let down = null;
    const canvas = $('#slab');
    canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: e.timeStamp }; });
    canvas.addEventListener('pointerup', (e) => {
      const tap = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && e.timeStamp - down.t < 500;
      down = null;
      if (!tap || !this.on) return;
      const box = canvas.getBoundingClientRect();
      const spot = slab.pick(e.clientX - box.left, e.clientY - box.top);
      if (!spot) return;
      if (this.drawing) { this.corners.push(spot); this.say(); } else onSpot(spot, toGrid(spot));
    });
    player.onFrame = () => this.draw();
  }

  /** Called whenever the page is painted. */
  set({ on, s, lang, reading, moved }) {
    if (reading !== this.reading) this.clear();
    Object.assign(this, { on: on && !!this.player.slab, s, lang, reading, moved });
    $('#tools').hidden = !this.on;
    $('#slab').classList.toggle('ask-spot', this.on);
    this.say();
  }

  clear() {
    this.corners = [];
    this.drawing = false;
    this.area = null;
    if (this.player.slab) this.player.slab.showEver = false;
  }

  begin() {
    this.corners = [];
    this.area = null;
    this.drawing = true;
    if (this.player.slab) this.player.slab.controls.autoRotate = false;
    this.say();
  }

  finish() {
    this.drawing = false;
    if (this.corners.length < 3) this.corners = [];
    else {
      this.area = measureArea(this.corners.map(toGrid), this.reading.frames);
      if (this.area) this.player.slab.showEver = true;
    }
    this.say();
  }

  say() {
    const box = $('#finding');
    $('#pin').classList.toggle('mute', !!this.player.slab?.showEver); // "Dry" is about one photo, not all of them
    box.hidden = !this.on;
    if (!this.on) return;
    const { s, lang, area } = this, n = this.corners.length;
    $('#ever').textContent = s.ever;
    $('#ever').setAttribute('aria-pressed', String(!!this.player.slab.showEver));
    $('#outline').textContent = this.drawing ? (n < 3 ? s.cancel : s.measure) : s.outline;
    $('#outline').setAttribute('aria-pressed', String(this.drawing));
    const button = (text, onclick) => Object.assign(document.createElement('button'), { type: 'button', className: 'cite', textContent: text, onclick });
    if (this.drawing) box.replaceChildren(s.corner(n));
    else if (area) {
      const bits = [s.area(Math.round(area.squareMetres / KANAL).toLocaleString('en'), Math.round(area.ever * 100)), ' '];
      if (area.worst.share >= 0.02) bits.push(s.worst, button(monthYear(area.worst.date, lang), () => { this.player.slab.showEver = false; this.player.goTo(area.worst.date); this.say(); }), s.worstShare(Math.round(area.worst.share * 100)), ' ');
      bits.push(button(s.clear, () => { this.clear(); this.say(); }));
      box.replaceChildren(...bits);
    } else if (this.player.slab.showEver) {
      const mem = this.reading.memory;
      let touched = 0;
      for (const m of mem) if (m) touched++;
      box.replaceChildren(s.everSays(Math.round((touched / mem.length) * 100), this.reading.frames[0].date.slice(0, 4)));
    } else if (this.moved) box.replaceChildren(s.movedHint, ' ', button(s.first, this.onReset));
    else box.replaceChildren(s.tapHint);
  }

  draw() {
    const svg = $('#lines');
    const n = this.on ? this.corners.length : 0;
    svg.toggleAttribute('hidden', !n);
    if (!n) return;
    const pts = this.corners.map(({ u, v }) => this.player.slab.project(u, v, 0.004).map((k) => k.toFixed(1)));
    svg.firstElementChild.setAttribute('d', `M${pts.map((p) => p.join(' ')).join('L')}${this.drawing ? '' : 'Z'}`);
    svg.lastElementChild.setAttribute('d', pts.map(([x, y]) => `M${x} ${y}h0`).join(''));
  }
}

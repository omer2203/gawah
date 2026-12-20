// Films the block from the oldest photo to the newest as a tall video for WhatsApp.
import { verdict, tone, monthYear } from '../engine/testimony.js';
import { RIDGES } from './thumb.js';

const W = 720, H = 1280, VIEW = 740, TOP = 170;
const COLOR = { bad: '#b8261c', mid: '#8a5200', good: '#1c6444' };
const TYPES = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
export const clipType = () => (globalThis.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? TYPES.find((m) => MediaRecorder.isTypeSupported(m)) : null);

export async function makeClip({ player, reading, name, lang, onProgress, signal }) {
  const { slab } = player, { frames, weighed } = reading, ur = lang === 'ur';
  const nastaliq = "'Noto Nastaliq Urdu'", ui = ur ? nastaliq : "'Anek Latin Variable'", voice = ur ? nastaliq : 'Yrsa';
  await Promise.all(['700 40px Yrsa', "800 40px 'Anek Latin Variable'"].map((f) => document.fonts.load(f)).concat(document.fonts.load(`700 40px ${nastaliq}`, 'گواہ'), document.fonts.load(`400 40px ${nastaliq}`, 'گواہ')));
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = canvas.getContext('2d');
  const ridges = new Path2D(RIDGES.join(''));

  // Plan: glide between photos, and rest where the plot goes under.
  const stops = [];
  let clock = 0.9;
  frames.forEach((f, i) => {
    const rest = f.plotWet ? (frames[i - 1]?.plotWet ? 0.3 : 1.0) : 0.07;
    stops.push({ i, from: clock, to: clock + rest });
    clock += rest + 0.17;
  });
  const end = clock + 0.3, total = end + 3.4;
  const at = (t) => {
    if (t <= stops[0].from) return 0;
    for (const [k, s] of stops.entries()) {
      if (t <= s.to) return s.i;
      const n = stops[k + 1];
      if (n && t < n.from) return s.i + (t - s.to) / (n.from - s.to);
    }
    return frames.length - 1;
  };

  const start = ur ? W - 48 : 48;
  const text = (str, px, y, font, color, align = 'start') => { x.font = font; x.fillStyle = color; x.textAlign = align; x.fillText(str, px, y); };
  const top = Math.max(...frames.map((f) => f.waterShare), 0.04);
  const draw = (t) => {
    const p = at(t), f = frames[Math.round(p)];
    slab.show(p);
    slab.render();
    x.fillStyle = '#e2ead8';
    x.fillRect(0, 0, W, H);
    x.drawImage(slab.canvas, 0, TOP, W, VIEW);
    const fade = x.createLinearGradient(0, TOP + VIEW - 90, 0, TOP + VIEW);
    fade.addColorStop(0, '#e2ead800');
    fade.addColorStop(1, '#e2ead8');
    x.fillStyle = fade;
    x.fillRect(0, TOP + VIEW - 90, W, 91);
    x.save();
    x.translate(ur ? W - 48 - 46 : 48, 44);
    x.scale(0.23, 0.23);
    Object.assign(x, { strokeStyle: '#3a22b8', lineWidth: 7, lineCap: 'round' });
    x.stroke(ridges);
    x.restore();
    x.direction = ur ? 'rtl' : 'ltr';
    text(ur ? 'گواہ' : 'Gawah', ur ? start - 62 : start + 62, ur ? 86 : 90, ur ? `700 34px ${nastaliq}` : '700 50px Yrsa', '#3a22b8');
    text(name, start, ur ? 160 : 150, `${ur ? 400 : 600} ${ur ? 24 : 29}px ${ui}`, '#544f74');
    const [a, b] = slab.pinOnScreen();
    x.beginPath();
    x.arc(a, b + TOP, 11, 0, 7);
    Object.assign(x, { fillStyle: '#cc2b21', strokeStyle: '#fff', lineWidth: 4 });
    x.fill();
    x.stroke();
    if (f.plotWet) {
      const tag = ur ? 'پانی کے نیچے' : 'Under water';
      x.font = `700 ${ur ? 23 : 28}px ${ui}`;
      const w = x.measureText(tag).width + 28;
      x.fillStyle = '#cc2b21';
      x.fillRect(a + 20, b + TOP - 26, w, 50);
      text(tag, a + 20 + w / 2, b + TOP + (ur ? 8 : 10), x.font, '#fff', 'center');
    }
    const closing = Math.min(1, Math.max(0, (t - end) / 0.5));
    x.globalAlpha = 1 - closing;
    text(f.date.slice(0, 4), start, 1068, "800 160px 'Anek Latin Variable'", '#1d1742');
    const yw = x.measureText(f.date.slice(0, 4)).width + 18;
    text(monthYear(f.date, lang).replace(/\s*\d{4}$/, ''), ur ? start - yw : start + yw, 1066, `${ur ? 400 : 500} ${ur ? 28 : 34}px ${ui}`, '#544f74');
    x.globalAlpha = closing;
    if (closing) {
      const size = ur ? 44 : 74, words = verdict(weighed, lang).split(' ');
      x.font = `700 ${size}px ${voice}`;
      const lines = [''];
      for (const w of words) { const n = `${lines.at(-1)} ${w}`.trim(); x.measureText(n).width > W - 96 ? lines.push(w) : (lines[lines.length - 1] = n); }
      lines.forEach((l, i) => text(l, start, (ur ? 990 : 1000) + i * size * (ur ? 1.7 : 0.92), x.font, COLOR[tone(weighed.kind)]));
    }
    x.globalAlpha = 1;
    x.direction = 'ltr';
    const bw = (W - 96) / frames.length;
    frames.forEach((g, i) => {
      const h = 4 + Math.sqrt(g.waterShare / top) * 50;
      x.fillStyle = i <= p ? (g.plotWet ? '#cc2b21' : '#5c4ec4') : '#c3cbb9';
      x.fillRect(48 + i * bw, 1180 - h, bw - 2, h);
    });
    text(`${location.host}${location.pathname}`.replace(/\/$/, ''), W / 2, 1238, "600 27px 'Anek Latin Variable'", '#3a22b8', 'center');
  };

  const type = clipType();
  const finish = slab.startFilming(W, VIEW);
  try {
    draw(0);
    const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 4_000_000 });
    const parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const saved = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = (e) => no(e.error ?? new Error('recording failed')); });
    rec.start(500);
    let t = 0;
    await new Promise((ok, no) => {
      player.director = (dt) => {
        if (signal.aborted) return no(signal.reason);
        t += dt;
        draw(Math.min(t, total));
        onProgress(Math.min(1, t / total));
        if (t >= total) ok();
      };
    }).finally(() => { player.director = null; rec.stop(); });
    await saved;
    const kind = type.split(';')[0];
    return new File(parts, `gawah.${kind.split('/')[1]}`, { type: kind });
  } finally {
    player.director = null;
    finish();
  }
}

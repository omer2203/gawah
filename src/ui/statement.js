// Draws the statement as a picture that can be sent on WhatsApp or printed with the deed.
import { testify, verdict, tone, monthYear } from '../engine/testimony.js';
import { GRID } from '../engine/geo.js';
import { RIDGES } from './thumb.js';
import { STR } from './strings.js';

const W = 1080, TALL = 1700, M = 72;
const COLOR = { bad: '#b8261c', mid: '#8a5200', good: '#1c6444' };

function wrap(x, text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (x.measureText(next).width > width && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

export async function drawStatement({ reading, name, plot, lang, url }) {
  const ur = lang === 'ur', s = STR[lang], w = reading.weighed;
  const nastaliq = "'Noto Nastaliq Urdu'";
  const voice = ur ? nastaliq : 'Yrsa', ui = ur ? nastaliq : "'Anek Latin Variable'";
  await Promise.all([
    document.fonts.load('700 40px Yrsa'), document.fonts.load('500 40px Yrsa'),
    document.fonts.load("700 40px 'Anek Latin Variable'"),
    document.fonts.load(`700 40px ${nastaliq}`, 'گواہ'), document.fonts.load(`400 40px ${nastaliq}`, 'گواہ'),
  ]);
  const c = Object.assign(document.createElement('canvas'), { width: W, height: TALL });
  const x = c.getContext('2d');
  x.fillStyle = '#e2ead8';
  x.fillRect(0, 0, W, TALL);
  x.direction = ur ? 'rtl' : 'ltr';
  x.textAlign = 'start';
  const start = ur ? W - M : M;
  const write = (str, y, weight, size, family, color, lead = 1.15, width = W - 2 * M) => {
    x.font = `${weight} ${size}px ${family}`;
    if (weight === 700) { // even out the lines of a headline
      const lines = wrap(x, str, width).length;
      while (lines > 1 && wrap(x, str, width - 20).length === lines) width -= 20;
    }
    x.fillStyle = color;
    for (const line of wrap(x, str, width)) {
      x.fillText(line, start, y);
      y += size * lead * (ur ? 1.75 : 1);
    }
    return y;
  };

  let y = write(s.sealed, ur ? 120 : 112, 700, ur ? 30 : 34, ui, '#3a22b8');
  y = write(name, y + 3, ur ? 400 : 500, ur ? 26 : 32, ui, '#544f74');
  y = write(verdict(w, lang), y + (ur ? 34 : 46), 700, ur ? 48 : 88, voice, COLOR[tone(w.kind)], ur ? 1.1 : 0.88);

  // The photo that matters most, next to the latest one.
  const ready = reading.frames.filter((f) => f.image);
  const telling = [w.flood && !w.wet.length ? w.flood : null, w.gap?.to === w.last ? w.wet[0] : w.wet.at(-1) === w.last ? w.wet[0] : w.wet.at(-1), w.near !== w.last ? w.near : null, ready[0]].find((f) => f?.image);
  const pair = [telling, ready.findLast((f) => f !== telling)].filter(Boolean);
  const size = Math.floor((W - 2 * M - 24) / 2);
  y += ur ? -20 : -34;
  pair.forEach((f, i) => {
    const px = M + i * (size + 24);
    const side = f.image.naturalWidth / 2;
    x.drawImage(f.image, side / 2, side / 2, side, side, px, y, size, size);
    // Paint the water the app found, so the claim can be checked by eye.
    const half = GRID / 4, cells = GRID / 2, at = (n) => Math.round((n / cells) * size);
    x.fillStyle = 'rgba(58, 34, 184, 0.62)';
    for (let j = 0; j < cells; j++)
      for (let k = 0; k < cells; k++)
        if (f.mask[(j + half) * GRID + k + half] === 1) x.fillRect(px + at(k), y + at(j), at(k + 1) - at(k), at(j + 1) - at(j));
    for (const [color, width] of [['#fff', 9], ['#cc2b21', 5]]) {
      x.beginPath();
      x.arc(px + size / 2, y + size / 2, 19, 0, 7);
      x.strokeStyle = color;
      x.lineWidth = width;
      x.stroke();
    }
    const label = monthYear(f.date, lang);
    x.font = `700 ${ur ? 24 : 30}px ${ui}`;
    const lw = x.measureText(label).width + 32;
    x.fillStyle = '#f1f5ea';
    x.fillRect(ur ? px + size - lw : px, y + size - 54, lw, 54);
    x.fillStyle = '#1d1742';
    x.fillText(label, ur ? px + size - 16 : px + 16, y + size - (ur ? 20 : 17));
  });
  y += size + (ur ? 66 : 62);

  for (const parts of testify(w, lang)) {
    const line = parts.map((p) => (typeof p === 'string' ? p : p.text)).join('');
    y = write(line, y, ur ? 400 : 500, ur ? 27 : 41, voice, '#1d1742', 1, W - 2 * M - 190) + (ur ? 0 : 10);
  }

  // The page ends where the testimony ends.
  const H = Math.min(TALL, Math.max(1290, Math.ceil(y) + 170));
  x.strokeStyle = '#3a22b8';
  x.lineWidth = 3;
  x.strokeRect(28, 28, W - 56, H - 56);
  x.lineWidth = 1;
  x.strokeRect(37, 37, W - 74, H - 74);

  x.save();
  x.translate(ur ? M + 30 : W - M - 170, H - 400);
  x.rotate(0.14);
  x.scale(0.8, 0.8);
  x.strokeStyle = '#3a22b8';
  x.lineWidth = 5.6;
  x.lineCap = x.lineJoin = 'round';
  for (const d of RIDGES) x.stroke(new Path2D(d));
  x.restore();

  x.direction = 'ltr';
  x.textAlign = 'left';
  x.fillStyle = '#3a22b8';
  x.font = '700 60px Yrsa';
  x.fillText('Gawah', M, H - 80);
  const brand = x.measureText('Gawah').width;
  x.font = `700 32px ${nastaliq}`;
  x.fillText('گواہ', M + brand + 18, H - 92);
  x.textAlign = 'right';
  x.fillStyle = '#544f74';
  x.font = "500 25px 'Anek Latin Variable'";
  x.fillText(`${plot.lat.toFixed(5)}, ${plot.lon.toFixed(5)}`, W - M, H - 114);
  const { host, pathname } = new URL(url);
  x.fillText(host + pathname.replace(/\/$/, ''), W - M, H - 80);
  const page = Object.assign(document.createElement('canvas'), { width: W, height: H });
  page.getContext('2d').drawImage(c, 0, 0);
  return page;
}

export async function shareStatement(args) {
  const canvas = await drawStatement(args);
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.92));
  const file = new File([blob], 'gawah-statement.jpg', { type: 'image/jpeg' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${args.name}: ${verdict(args.reading.weighed, args.lang)} ${args.url}` });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

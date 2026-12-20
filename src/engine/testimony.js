// Turns the measurements into what the land says. Every sentence comes from a number,
// and every date can be opened as a photo. Nothing here is written by AI at run time.
const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ur: ['جنوری', 'فروری', 'مارچ', 'اپریل', 'مئی', 'جون', 'جولائی', 'اگست', 'ستمبر', 'اکتوبر', 'نومبر', 'دسمبر'],
};
export const monthYear = (date, lang) => `${MONTHS[lang][+date.slice(5, 7) - 1]} ${date.slice(0, 4)}`;
const metres = (m, lang) => (m >= 1000 ? `${(m / 1000).toFixed(1)} ${lang === 'ur' ? 'کلومیٹر' : 'km'}` : `${Math.max(10, Math.round(m / 10) * 10)} ${lang === 'ur' ? 'میٹر' : 'm'}`);
const yearsBetween = (a, b) => Math.floor((new Date(b) - new Date(a)) / 31557600000);

/** frames: [{date, plotWet, nearestM, waterShare}] in date order. */
export function weigh(all, atlas) {
  const frames = all.filter((f) => f.readable !== false); // a spot hidden by cloud says nothing
  const wet = frames.filter((f) => f.plotWet);
  const last = frames.at(-1);
  let gap = null;
  for (let i = 1; i < wet.length; i++) {
    const years = yearsBetween(wet[i - 1].date, wet[i].date);
    if (years >= 5 && years > (gap?.years ?? 0)) gap = { years, from: wet[i - 1], to: wet[i] };
  }
  const near = frames.filter((f) => f.nearestM != null).reduce((a, b) => (!a || b.nearestM < a.nearestM ? b : a), null);
  const peak = frames.reduce((a, b) => (b.waterShare > a.waterShare ? b : a), frames[0]);
  const median = frames.map((f) => f.waterShare).sort((a, b) => a - b)[Math.floor(frames.length / 2)];
  const flood = peak && peak.waterShare > 0.25 && peak.waterShare > median * 2.5 ? peak : null;
  let kind = 'dry';
  if (wet.length / frames.length > 0.6) kind = 'water';
  else if (wet.length >= 2 || (wet.length === 1 && atlas)) kind = 'wet';
  else if (wet.length === 1) kind = 'once';
  else if (atlas) kind = 'atlas';
  else if (near && near.nearestM <= 500) kind = 'near';
  return { kind, wet, total: frames.length, first: frames[0], last, gap, near, flood, atlas };
}

/** Returns lines of parts: plain strings, or {date} which the page turns into a link to that photo. */
export function testify(w, lang) {
  const d = (f) => ({ date: f.date, text: monthYear(f.date, lang) });
  const en = lang === 'en';
  const L = [];
  const add = (...parts) => L.push(parts);
  const n = w.wet.length;

  if (w.kind === 'water') {
    en ? add('I am water. ', `${n} of ${w.total} photos show it, the latest from `, d(w.wet.at(-1)), '.') : add('میں پانی ہوں۔ ', `${w.total} میں سے ${n} تصویریں یہی دکھاتی ہیں، تازہ ترین `, d(w.wet.at(-1)), ' کی ہے۔');
  } else if (w.kind === 'wet') {
    en ? add('In ', d(w.wet[0]), ', I was under water.') : add(d(w.wet[0]), ' میں، میں پانی کے نیچے تھی۔');
    if (w.gap) {
      if (w.gap.from !== w.wet[0]) en ? add('It happened again, up to ', d(w.gap.from), '.') : add('ایسا پھر ہوا، ', d(w.gap.from), ' تک۔');
      en
        ? add(`Then no photo caught water on me for ${w.gap.years} years. In `, d(w.gap.to), ', it came back.')
        : add(`پھر ${w.gap.years} سال کسی تصویر میں مجھ پر پانی نہیں دکھا۔ `, d(w.gap.to), ' میں پانی لوٹ آیا۔');
    }
    if (w.wet.at(-1) === w.last) en ? add('My latest photo, from ', d(w.last), ', still shows water.') : add('میری تازہ ترین تصویر، ', d(w.last), ' کی، اب بھی پانی دکھاتی ہے۔');
    else if (!w.gap || w.gap.to !== w.wet.at(-1)) en ? add('The last time was ', d(w.wet.at(-1)), '.') : add('آخری بار ', d(w.wet.at(-1)), ' میں ایسا ہوا۔');
  } else if (w.kind === 'once') {
    en ? add('One photo, from ', d(w.wet[0]), ', shows water on me. The others do not.') : add('صرف ایک تصویر، ', d(w.wet[0]), ' کی، مجھ پر پانی دکھاتی ہے۔ باقی نہیں دکھاتیں۔');
  } else if (w.kind === 'atlas') {
    en ? add(`None of these ${w.total} photos show water on me. But a European Union water atlas, which checked far more photos, did find some between 1984 and 2021.`) : add(`ان ${w.total} تصویروں میں مجھ پر پانی نہیں۔ لیکن یورپی یونین کے پانی کے نقشے نے، جس نے کہیں زیادہ تصویریں دیکھیں، 1984 سے 2021 کے درمیان یہاں پانی پایا۔`);
  } else {
    en ? add(`I have been photographed ${w.total} times since ${w.first.date.slice(0, 4)}. No photo shows water on me.`) : add(`${w.first.date.slice(0, 4)} سے اب تک میری ${w.total} تصویریں دیکھی گئیں۔ کسی میں مجھ پر پانی نہیں۔`);
  }

  if (!n && w.near && w.near.nearestM <= 2500) en ? add(`The closest it came was ${metres(w.near.nearestM, lang)} away, in `, d(w.near), '.') : add(`پانی سب سے قریب ${metres(w.near.nearestM, lang)} تک آیا، `, d(w.near), ' میں۔');
  if (!n && !w.near) en ? add('I have no river, lake or sea within 3 km.') : add('میرے 3 کلومیٹر کے اندر کوئی دریا، جھیل یا سمندر نظر نہیں آتا۔');
  if (w.flood && w.kind !== 'water') {
    const pc = Math.round(w.flood.waterShare * 100);
    en ? add('In ', d(w.flood), `, water covered ${pc}% of the land around me.`) : add(d(w.flood), ` میں میرے اردگرد کی ${pc}% زمین پانی میں تھی۔`);
  }
  if ((w.kind === 'wet' || w.kind === 'once') && !w.wet.includes(w.last) && w.last.nearestM != null)
    en ? add('In ', d(w.last), `, the nearest open water was ${metres(w.last.nearestM, lang)} away.`) : add(d(w.last), ` میں قریب ترین کھلا پانی ${metres(w.last.nearestM, lang)} دور تھا۔`);
  if (w.kind === 'wet' && w.atlas) en ? add('A European Union water atlas recorded water here too.') : add('یورپی یونین کے پانی کے نقشے میں بھی یہاں پانی درج ہے۔');
  return L;
}

export function verdict(w, lang) {
  const m = w.near && metres(w.near.nearestM, lang);
  return {
    en: { water: 'This is water.', wet: 'This land has been under water.', once: 'Water was seen here once.', atlas: 'Water has been recorded here.', near: `Water has come within ${m}.`, dry: 'No water seen on this land.' },
    ur: { water: 'یہ جگہ پانی ہے۔', wet: 'یہ زمین پانی کے نیچے رہ چکی ہے۔', once: 'یہاں ایک بار پانی دیکھا گیا۔', atlas: 'یہاں پانی ریکارڈ ہوا ہے۔', near: `پانی ${m} تک آ چکا ہے۔`, dry: 'اس زمین پر پانی نظر نہیں آیا۔' },
  }[lang][w.kind];
}

export const tone = (kind) => ({ water: 'bad', wet: 'bad', once: 'mid', atlas: 'mid', near: 'mid', dry: 'good' })[kind];

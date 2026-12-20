// Lets the land speak. Uses the voices already on the phone or laptop, so nothing is sent anywhere.
const synth = globalThis.speechSynthesis;
let voices = synth?.getVoices() ?? [];
synth?.addEventListener?.('voiceschanged', () => { voices = synth.getVoices(); dispatchEvent(new Event('voices')); });

const WANTED = { en: ['en-PK', 'en-IN', 'en-GB', 'en'], ur: ['ur-PK', 'ur'] };
export function voiceFor(lang) {
  for (const tag of WANTED[lang]) {
    const v = voices.find((x) => x.lang.replace('_', '-').startsWith(tag));
    if (v) return v;
  }
  return null;
}

/** Quiet moving water under the voice: filtered noise that swells slowly. */
function river() {
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Ctx) return () => {};
  const ac = new Ctx();
  const noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
  const d = noise.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03; d[i] = last * 3; }
  const src = Object.assign(ac.createBufferSource(), { buffer: noise, loop: true });
  const filter = Object.assign(ac.createBiquadFilter(), { type: 'lowpass' });
  filter.frequency.value = 650;
  const swell = ac.createOscillator(), depth = ac.createGain(), out = ac.createGain();
  swell.frequency.value = 0.17;
  depth.gain.value = 260;
  swell.connect(depth).connect(filter.frequency);
  out.gain.setValueAtTime(0, ac.currentTime);
  out.gain.linearRampToValueAtTime(0.16, ac.currentTime + 1.5);
  src.connect(filter).connect(out).connect(ac.destination);
  src.start();
  swell.start();
  return () => {
    out.gain.cancelScheduledValues(ac.currentTime);
    out.gain.setTargetAtTime(0, ac.currentTime, 0.35);
    setTimeout(() => ac.close(), 1800);
  };
}

let stopNow = () => {};
export const hush = () => stopNow();

/** Reads the lines one by one. onLine(i) fires as each starts, onEnd when finished or stopped. */
export function speak(lines, lang, { onLine, onEnd }) {
  hush();
  let alive = true;
  const quiet = river();
  stopNow = () => {
    if (!alive) return;
    alive = false;
    stopNow = () => {};
    synth.cancel();
    quiet();
    onEnd();
  };
  const voice = voiceFor(lang);
  const next = (i) => {
    if (!alive) return;
    if (i >= lines.length) return stopNow();
    onLine(i);
    const u = Object.assign(new SpeechSynthesisUtterance(lines[i]), { voice, lang: voice.lang, rate: 0.86, pitch: 0.75 });
    u.onend = () => setTimeout(() => next(i + 1), 650);
    u.onerror = () => stopNow();
    stopNow.keep = u; // some browsers drop the event if the utterance is garbage-collected
    synth.speak(u);
  };
  setTimeout(() => next(0), 500);
}

// Plots this person asked about, kept only on this device.
const KEY = 'gawah-plots';
export function recent() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { return []; }
}
export function remember(entry) {
  try { localStorage.setItem(KEY, JSON.stringify([entry, ...recent().filter((e) => e.hash !== entry.hash)].slice(0, 5))); } catch { /* private mode */ }
}

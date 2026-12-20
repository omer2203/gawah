import { RIDGES } from './thumb.js';

const NS = 'http://www.w3.org/2000/svg';
/** The mark as live SVG. setInk(0..1) presses it onto the page ridge by ridge, from the core out. */
export function thumbprint() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 250');
  svg.setAttribute('class', 'thumb');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of RIDGES) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  svg.setInk = (v) => [...svg.children].forEach((p, i) => { p.style.opacity = Math.max(0.13, Math.min(1, v * RIDGES.length - i)); });
  return svg;
}

import sharp from 'sharp';
export async function grab(url, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(45000) });
      if (!r.ok) throw new Error(`${r.status} ${url.slice(0, 90)}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i >= tries - 1) throw e;
      await new Promise((ok) => setTimeout(ok, 800 * (i + 1)));
    }
  }
}
export async function decode(url) {
  const { data, info } = await sharp(await grab(url)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width };
}
export async function pool(items, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

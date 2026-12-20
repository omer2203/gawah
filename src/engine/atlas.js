// A second, independent opinion: the EU Joint Research Centre's Global Surface Water atlas,
// which checked every clear Landsat photo from 1984 to 2021.
import { lonToTile, latToTile } from './geo.js';

const Z = 13;
/** true if the atlas ever recorded water on the plot, false if not, null if it could not be read. */
export async function askAtlas(lat, lon, decode) {
  const fx = lonToTile(lon, Z), fy = latToTile(lat, Z);
  const x = Math.floor(fx), y = Math.floor(fy);
  try {
    const t = await decode(`https://storage.googleapis.com/global-surface-water/tiles2021/occurrence/${Z}/${x}/${y}.png`);
    const px = Math.min(255, Math.floor((fx - x) * 256)), py = Math.min(255, Math.floor((fy - y) * 256));
    let hits = 0, n = 0;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const X = px + dx, Y = py + dy;
        if (X < 0 || Y < 0 || X > 255 || Y > 255) continue;
        n++;
        if (t.data[(Y * 256 + X) * 4 + 3] > 0) hits++;
      }
    return hits / n >= 0.4;
  } catch {
    return null;
  }
}

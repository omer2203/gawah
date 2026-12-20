// Every plot is read as a square of land, 6 km on a side, with the plot in the middle.
export const SPAN_M = 6000;
export const GRID = 256;
export const M_PER_PX = SPAN_M / GRID;

const M_PER_DEG_LAT = 110574;

export function boxAround(lat, lon) {
  const dLat = SPAN_M / 2 / M_PER_DEG_LAT;
  const dLon = SPAN_M / 2 / (111320 * Math.cos((lat * Math.PI) / 180));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

/** Photo grid position -> place on Earth, inside the block around (lat, lon). */
export function gridToPlace({ x, y }, lat, lon) {
  const [w, s, e, n] = boxAround(lat, lon);
  return { lat: n - ((y + 0.5) / GRID) * (n - s), lon: w + ((x + 0.5) / GRID) * (e - w) };
}

export const lonToTile = (lon, z) => ((lon + 180) / 360) * 2 ** z;
export const latToTile = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};

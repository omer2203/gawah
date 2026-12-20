// Turns what people actually paste (a name, coordinates, a Google Maps link) into places.
export function readCoordinates(text) {
  const t = decodeURIComponent(text.replace(/%(?![0-9a-f]{2})/gi, ''));
  const hit = t.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/) ?? t.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/) ?? t.match(/[?&](?:q|query|ll)=(-?\d{1,2}\.\d+),\+?\s*(-?\d{1,3}\.\d+)/) ?? t.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*°?\s*N?\s*[,،\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*E?\s*$/i);
  if (!hit) return null;
  const lat = +hit[1], lon = +hit[2];
  return Math.abs(lat) <= 80 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

export const isShortLink = (t) => /(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(t);

export async function findPlaces(text, signal) {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&limit=8&lat=30.8&lon=72.0&zoom=6&location_bias_scale=0.1`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('search failed');
  const seen = new Set();
  return (await res.json()).features
    .map(({ properties: p, geometry: g }) => {
      const where = [...new Set([p.district, p.city, p.county, p.state, p.country].filter((v) => v && v !== p.name))].slice(0, 3).join(', ');
      return { name: p.name ?? p.street ?? where, where, lat: g.coordinates[1], lon: g.coordinates[0], home: p.countrycode === 'PK' };
    })
    .filter((p) => p.name && !seen.has(p.name + p.where) && seen.add(p.name + p.where))
    .sort((a, b) => b.home - a.home)
    .slice(0, 6);
}

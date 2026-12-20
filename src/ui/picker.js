// Full-screen satellite map for putting the thumbprint on the exact plot.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { thumbprint } from './thumbprint.js';

let lib;
export async function openPicker({ lat, lon, zoom, t }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'picker';
  dialog.innerHTML = `<div class="picker-map"></div><div class="picker-aim" aria-hidden="true"></div>
    <p class="picker-hint"></p><button class="picker-close ghost" type="button"></button><button class="picker-go primary" type="button"></button>`;
  dialog.querySelector('.picker-aim').append(thumbprint());
  dialog.querySelector('.picker-hint').textContent = t.aim;
  dialog.querySelector('.picker-close').textContent = t.close;
  dialog.querySelector('.picker-go').textContent = t.ask;
  document.body.append(dialog);
  dialog.showModal();
  dialog.querySelector('.picker-go').focus();
  let map;
  const result = new Promise((ok) => {
    let chosen = null;
    dialog.querySelector('.picker-go').onclick = () => { const c = map?.getCenter() ?? { lat, lng: lon }; chosen = { lat: c.lat, lon: c.lng }; dialog.close(); };
    dialog.querySelector('.picker-close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { map?.remove(); dialog.remove(); ok(chosen); }, { once: true });
  });
  lib ??= Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]).then(([m]) => { m.setWorkerUrl(workerUrl); return m; });
  const gl = await lib;
  if (!dialog.isConnected) return result;
  const esri = (name) => `https://services.arcgisonline.com/ArcGIS/rest/services/${name}/MapServer/tile/{z}/{y}/{x}`;
  map = new gl.Map({
    container: dialog.querySelector('.picker-map'),
    center: [lon, lat], zoom, maxZoom: 18, minZoom: 3, pitchWithRotate: false, dragRotate: false,
    attributionControl: { compact: true },
    style: {
      version: 8,
      sources: {
        photo: { type: 'raster', tiles: [esri('World_Imagery')], tileSize: 256, maxzoom: 18, attribution: 'Imagery: Esri, Maxar, Earthstar Geographics' },
        roads: { type: 'raster', tiles: [esri('Reference/World_Transportation')], tileSize: 256, maxzoom: 18 },
        names: { type: 'raster', tiles: [esri('Reference/World_Boundaries_and_Places')], tileSize: 256, maxzoom: 18 },
      },
      layers: [{ id: 'photo', type: 'raster', source: 'photo' }, { id: 'roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.6 } }, { id: 'names', type: 'raster', source: 'names' }],
    },
  });
  map.touchZoomRotate.disableRotation();
  return result;
}

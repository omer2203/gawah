// The block of land: a 6 km square cut out of the ground, with real photos on top
// and the water moving between them.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GRID, SPAN_M } from '../engine/geo.js';
import { HEIGHTS } from '../engine/land.js';

const BASE = 0.34; // thickness of the block; it is 2 units wide
const SEG = 160;

const common = /* glsl */ `
  uniform sampler2D uHeight, uShoreA, uShoreB;
  uniform float uT, uRelief, uReady;
  float shore(vec2 uv) { return mix(texture2D(uShoreA, uv).r, texture2D(uShoreB, uv).r, uT); }
  float wetness(vec2 uv) { return smoothstep(0.488, 0.515, shore(uv)) * uReady; }
  float ground(vec2 uv) { return texture2D(uHeight, uv).r * uRelief; }
`;

const vert = /* glsl */ `
  ${common}
  attribute float aDown;
  varying vec2 vUv; varying float vDown; varying float vY; varying vec3 vPos;
  void main() {
    vUv = uv; vDown = aDown;
    float y = ground(uv) - wetness(uv) * 0.02;
    y = mix(y, ${(-BASE).toFixed(3)}, aDown);
    vY = y;
    vec3 p = vec3(position.x, y, position.z);
    vPos = (modelMatrix * vec4(p, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const frag = /* glsl */ `
  precision highp float;
  ${common}
  uniform sampler2D uPhotoA, uPhotoB, uMemory;
  uniform float uTime, uPin, uMemoryOn, uEver;
  uniform vec2 uPlot;
  varying vec2 vUv; varying float vDown; varying float vY; varying vec3 vPos;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  const vec3 INK = vec3(0.16, 0.09, 0.52);
  const vec3 INK_LIT = vec3(0.36, 0.27, 0.93);

  vec3 water(vec2 uv, float s) {
    float depth = smoothstep(0.5, 0.95, s);
    vec2 q = uv * 70.0;
    float n = noise(q + vec2(uTime * 0.35, uTime * 0.22)) + 0.5 * noise(q * 2.3 - vec2(uTime * 0.5, uTime * 0.12));
    vec3 c = mix(INK_LIT, INK, depth * 0.75 + 0.1);
    c += vec3(0.22, 0.22, 0.28) * smoothstep(1.02, 1.3, n);
    vec3 view = normalize(cameraPosition - vPos);
    c = mix(c, vec3(0.78, 0.78, 1.0), 0.38 * pow(1.0 - max(view.y, 0.0), 3.0));
    return c;
  }

  void main() {
    if (vDown > 0.0001 || !gl_FrontFacing && vDown > 0.0) {
      float top = ground(vUv);
      float d = top - vY;
      float wob = noise(vec2((vUv.x + vUv.y) * 22.0, 3.0)) * 0.03 + noise(vec2((vUv.x - vUv.y) * 60.0, 9.0)) * 0.008;
      float k = d + wob;
      vec3 c = vec3(0.50, 0.41, 0.29);
      c = mix(c, vec3(0.67, 0.56, 0.41), smoothstep(0.045, 0.05, k));
      c = mix(c, vec3(0.56, 0.45, 0.33), smoothstep(0.12, 0.125, k));
      c = mix(c, vec3(0.72, 0.64, 0.50), smoothstep(0.17, 0.175, k));
      c = mix(c, vec3(0.43, 0.36, 0.31), smoothstep(0.27, 0.275, k));
      c *= 0.93 + 0.12 * noise(vec2((vUv.x + vUv.y) * 300.0, vY * 300.0));
      float w = wetness(vUv);
      c = mix(c, INK_LIT * 0.8, w * (1.0 - smoothstep(0.05, 0.062, d + wob * 0.4)));
      bool side = vUv.x < 0.0001 || vUv.x > 0.9999;
      c *= side ? 0.82 : 1.0;
      gl_FragColor = vec4(c, 1.0);
      return;
    }
    vec3 photo = mix(texture2D(uPhotoA, vUv).rgb, texture2D(uPhotoB, vUv).rgb, smoothstep(0.15, 0.85, uT));
    photo = pow(photo, vec3(0.78)) * 1.12;
    float lum = dot(photo, vec3(0.3, 0.59, 0.11));
    photo = mix(vec3(lum), photo, 1.08);
    float e = 1.0 / 128.0;
    vec3 n = normalize(vec3(ground(vUv - vec2(e, 0.0)) - ground(vUv + vec2(e, 0.0)), 4.0 * e, ground(vUv + vec2(0.0, e)) - ground(vUv - vec2(0.0, e))));
    photo *= 0.62 + 0.5 * max(dot(n, normalize(vec3(-0.5, 0.8, -0.4))), 0.0);

    // Hatching: ground that was water in some other photo.
    float mem = texture2D(uMemory, vUv).r;
    float hatch = smoothstep(0.6, 0.78, abs(fract((vUv.x + vUv.y) * 70.0) - 0.5) * 2.0);
    float m = smoothstep(0.01, 0.12, mem) * uMemoryOn;
    // "Show all water": the darker the ink, the more often water was here.
    float ever = smoothstep(0.02, 0.07, mem) * uEver;
    vec3 c = mix(photo, INK_LIT, m * (0.03 + 0.24 * hatch));

    float s = shore(vUv);
    float w = wetness(vUv);
    c = mix(c, water(vUv, s), w * 0.93);
    vec3 everInk = mix(vec3(0.56, 0.50, 0.98), INK, smoothstep(0.08, 0.6, mem));
    c = mix(c, everInk, ever * 0.86 * (1.0 - w * 0.4));
    c = mix(c, vec3(0.93, 0.93, 1.0), (1.0 - uEver) * (smoothstep(0.478, 0.49, s) - smoothstep(0.492, 0.506, s)) * 0.7 * uReady);

    // The plot.
    float r = length(vUv - uPlot);
    float aa = fwidth(r);
    vec3 red = vec3(0.80, 0.17, 0.13);
    float ring = 1.0 - smoothstep(0.0016, 0.0016 + aa, abs(r - 0.013));
    float pulse = fract(uTime * 0.45);
    float wave = (1.0 - smoothstep(0.0012, 0.0012 + aa, abs(r - 0.013 - pulse * 0.045))) * (1.0 - pulse);
    c = mix(c, vec3(1.0), (1.0 - smoothstep(0.0034, 0.0034 + aa, abs(r - 0.013))) * uPin * 0.85);
    c = mix(c, red, max(ring, wave * 0.8) * uPin);
    gl_FragColor = vec4(c, 1.0);
  }
`;

function blockGeometry() {
  const pos = [], uv = [], down = [], idx = [];
  const add = (u, v, d) => { pos.push(u * 2 - 1, 0, 1 - v * 2); uv.push(u, v); down.push(d); return pos.length / 3 - 1; };
  const n = SEG + 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) add(i / SEG, j / SEG, 0);
  for (let j = 0; j < SEG; j++)
    for (let i = 0; i < SEG; i++) {
      const a = j * n + i;
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  const sides = [(t) => [t, 0], (t) => [1, t], (t) => [1 - t, 1], (t) => [0, 1 - t]];
  for (const at of sides) {
    let prev = null;
    for (let i = 0; i <= SEG; i++) {
      const [u, v] = at(i / SEG);
      const now = [add(u, v, 0.0002), add(u, v, 1)];
      if (prev) idx.push(prev[0], prev[1], now[0], prev[1], now[1], now[0]);
      prev = now;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aDown', new THREE.Float32BufferAttribute(down, 1));
  g.setIndex(idx);
  return g;
}

function byteTexture(bytes) {
  // Photo rows run north to south; textures run south to north.
  const flipped = new Uint8Array(bytes.length);
  for (let y = 0; y < GRID; y++) flipped.set(bytes.subarray(y * GRID, (y + 1) * GRID), (GRID - 1 - y) * GRID);
  const t = new THREE.DataTexture(flipped, GRID, GRID, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class Slab {
  constructor(canvas, { still = false } = {}) {
    this.canvas = canvas;
    this.still = still;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.renderer.setClearColor(0, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.camera.position.set(-1.7, 2.75, 2.9);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, enablePan: false, minDistance: 1.3, maxDistance: 11, minPolarAngle: 0.1, maxPolarAngle: 1.42, rotateSpeed: 0.6, autoRotateSpeed: 0.35, autoRotate: !still });
    this.controls.addEventListener('start', () => { this.controls.autoRotate = false; });
    canvas.addEventListener('wheel', () => { this.zoomed = true; }, { passive: true });

    const blank = byteTexture(new Uint8Array(GRID * GRID));
    const earth = new THREE.DataTexture(new Uint8Array([168, 158, 134, 255]), 1, 1);
    earth.needsUpdate = true;
    this.blank = { shore: blank, photo: earth };
    const flat = new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RedFormat, THREE.HalfFloatType);
    flat.needsUpdate = true;
    this.u = {
      uHeight: { value: flat }, uShoreA: { value: blank }, uShoreB: { value: blank }, uPhotoA: { value: earth }, uPhotoB: { value: earth }, uMemory: { value: blank },
      uT: { value: 0 }, uRelief: { value: 0 }, uReady: { value: 0 }, uTime: { value: 0 }, uPin: { value: 1 }, uMemoryOn: { value: 0 }, uEver: { value: 0 }, uPlot: { value: new THREE.Vector2(0.5, 0.5) },
    };
    this.block = new THREE.Mesh(blockGeometry(), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide }));
    this.block.frustumCulled = false;
    this.scene.add(this.block);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 5),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        vertexShader: 'varying vec2 v; void main(){ v = uv * 5.0 - 2.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 v; void main(){ vec2 d = max(abs(v - vec2(0.1, -0.1)) - 0.9, 0.0); float a = 1.0 - smoothstep(0.0, 1.1, length(d)); gl_FragColor = vec4(0.12, 0.10, 0.22, a * a * 0.42); }',
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -BASE - 0.06;
    this.scene.add(shadow);

    this.pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 8), new THREE.MeshBasicMaterial({ color: 0xcc2b21 }));
    this.scene.add(this.pole);
    this.poleHeight = 0.34;
    this.insets = { left: 0, right: 0, top: 0, bottom: 0 };
    this.pinPoint = new THREE.Vector3();
    this.clock = new THREE.Timer();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
  }

  /** Draws at a fixed size for a video. Returns a function that puts everything back. */
  startFilming(w, h) {
    const before = { insets: this.insets, zoomed: this.zoomed, position: this.camera.position.clone(), spin: this.controls.autoRotate, ever: this.showEver };
    this.filming = [w, h];
    this.zoomed = false;
    this.showEver = false;
    this.controls.autoRotate = true;
    this.insets = { left: 0, right: 0, top: 0, bottom: 0 };
    this.resize();
    return () => {
      this.filming = null;
      this.insets = before.insets;
      this.resize();
      this.camera.position.copy(before.position);
      this.zoomed = before.zoomed;
      this.showEver = before.ever;
      this.controls.autoRotate = before.spin;
    };
  }

  resize() {
    const { clientWidth, clientHeight } = this.canvas.parentElement;
    const [w, h] = this.filming ?? [clientWidth, clientHeight];
    if (!w || !h) return;
    this.renderer.setPixelRatio(this.filming ? 1 : Math.min(devicePixelRatio, 2) * (this.quality ?? 1));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.size = [w, h];
    this.applyInsets();
  }

  /** Keeps the block inside the free part of the view. Values are pixels taken by other things on each side. */
  setInsets(insets) {
    this.insets = insets;
    this.applyInsets();
  }

  applyInsets() {
    if (!this.size) return;
    const [w, h] = this.size, { left, right, top, bottom } = this.insets;
    const freeW = w - left - right, freeH = h - top - bottom;
    this.camera.setViewOffset(w, h, (w - (left + (w - right))) / 2, (h - (top + (h - bottom))) / 2, w, h);
    // At this distance the block, turned corner-on, covers 0.76 of the height and 1.04 heights across.
    const fit = Math.max((0.76 * h) / freeH, (1.04 * h) / freeW);
    if (!this.zoomed) this.camera.position.setLength(Math.min(11, 5.35 * fit));
  }

  setLand(heights) {
    let min = Infinity, max = -Infinity;
    for (const h of heights) { min = Math.min(min, h); max = Math.max(max, h); }
    const relief = Math.max(max - min, 1);
    const data = new Uint16Array(HEIGHTS * HEIGHTS);
    for (let y = 0; y < HEIGHTS; y++)
      for (let x = 0; x < HEIGHTS; x++) data[(HEIGHTS - 1 - y) * HEIGHTS + x] = THREE.DataUtils.toHalfFloat((heights[y * HEIGHTS + x] - min) / relief);
    const t = new THREE.DataTexture(data, HEIGHTS, HEIGHTS, THREE.RedFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.u.uHeight.value = t;
    const trueScale = (relief / SPAN_M) * 2;
    this.u.uRelief.value = trueScale * Math.min(4.5, Math.max(0.9, 0.16 / trueScale));
    this.heights = heights;
    this.lowest = min;
    this.relief = relief;
    this.movePin(0.5, 0.5);
  }

  groundAt(u, v) {
    if (!this.heights) return 0;
    const n = HEIGHTS - 1, i = Math.round(u * n), j = Math.round((1 - v) * n);
    return ((this.heights[j * HEIGHTS + i] - this.lowest) / this.relief) * this.u.uRelief.value;
  }

  /** u runs west to east, v runs south to north, both from 0 to 1. */
  movePin(u, v) {
    this.u.uPlot.value.set(u, v);
    this.pole.position.set(u * 2 - 1, 0, 1 - v * 2);
    this.pinGround = this.groundAt(u, v);
  }

  /** Which piece of land is under this point of the screen? Walks along the line of sight until it hits ground. */
  pick(px, py) {
    const ray = (this.ray ??= new THREE.Raycaster());
    ray.setFromCamera(new THREE.Vector2((px / this.size[0]) * 2 - 1, 1 - (py / this.size[1]) * 2), this.camera);
    const { origin: o, direction: d } = ray.ray;
    if (d.y >= 0) return null;
    const topY = this.u.uRelief.value + 0.01;
    for (let t = (topY - o.y) / d.y; o.y + d.y * t > -0.05; t += 0.004) {
      const u = (o.x + d.x * t + 1) / 2, v = (1 - (o.z + d.z * t)) / 2;
      if (u < 0 || v < 0 || u > 1 || v > 1) continue;
      if (o.y + d.y * t <= this.groundAt(u, v)) return { u, v };
    }
    return null;
  }

  /** A spot of land to a point on the screen. */
  project(u, v, up = 0) {
    const p = this.pinPoint.set(u * 2 - 1, this.groundAt(u, v) + up, 1 - v * 2).project(this.camera);
    return [((p.x + 1) / 2) * this.size[0], ((1 - p.y) / 2) * this.size[1]];
  }

  /** frames: [{shore: Uint8Array, image: HTMLImageElement|null}] in date order. */
  setFrames(frames, memory) {
    this.clearFrames();
    this.frames = frames;
    this.tex = frames.map(() => ({}));
    if (memory) this.u.uMemory.value = byteTexture(memory);
    this.u.uMemoryOn.value = memory ? 1 : 0;
    this.u.uReady.value = 1;
  }

  clearFrames() {
    for (const t of this.tex ?? []) { t.shore?.dispose(); t.photo?.dispose(); }
    this.tex = [];
    this.frames = [];
    this.u.uPhotoA.value = this.u.uPhotoB.value = this.blank.photo;
    this.u.uShoreA.value = this.u.uShoreB.value = this.blank.shore;
    this.u.uReady.value = 0;
    this.u.uMemoryOn.value = 0;
  }

  shoreAt(i) { return (this.tex[i].shore ??= byteTexture(this.frames[i].shore)); }

  photoAt(i) {
    // If this photo is still on its way, borrow the nearest one that has arrived.
    for (let d = 0; d < this.frames.length; d++)
      for (const k of [i - d, i + d]) {
        const img = this.frames[k]?.image;
        if (!img) continue;
        if (!this.tex[k].photo) {
          const t = new THREE.Texture(img);
          t.generateMipmaps = true;
          t.minFilter = THREE.LinearMipmapLinearFilter;
          t.anisotropy = 8;
          t.needsUpdate = true;
          this.tex[k].photo = t;
        }
        return this.tex[k].photo;
      }
    return this.blank.photo;
  }

  /** Shows a moment between two photos: 3.5 is halfway from photo 3 to photo 4. */
  show(p) {
    if (!this.frames?.length) return;
    const a = Math.min(this.frames.length - 1, Math.floor(p)), b = Math.min(this.frames.length - 1, a + 1);
    const t = p - a;
    const ease = t * t * (3 - 2 * t);
    Object.assign(this.u.uShoreA, { value: this.shoreAt(a) });
    Object.assign(this.u.uShoreB, { value: this.shoreAt(b) });
    Object.assign(this.u.uPhotoA, { value: this.photoAt(a) });
    Object.assign(this.u.uPhotoB, { value: this.photoAt(b) });
    this.u.uT.value = ease;
  }

  /** Draws fewer pixels on phones that cannot keep up. */
  watchSpeed() {
    const dt = this.clock.getDelta();
    if (dt > 0.2 || document.hidden || this.filming) return; // a background tab, not a slow phone
    this.slow = (this.slow ?? 0.016) * 0.97 + dt * 0.03;
    if (this.slow > 0.034 && (this.quality ?? 1) > 0.5) {
      this.quality = (this.quality ?? 1) - 0.25;
      this.slow = 0.016;
      this.resize();
    }
  }

  render() {
    this.clock.update();
    this.watchSpeed();
    this.u.uTime.value = this.still ? 0 : this.clock.getElapsed();
    this.controls.update();
    const ever = this.showEver ? 1 : 0, e = this.u.uEver;
    e.value += (ever - e.value) * (this.still ? 1 : 0.09);
    const g = this.pinGround ?? 0;
    this.pole.scale.y = this.poleHeight;
    this.pole.position.y = g + this.poleHeight / 2;
    this.renderer.render(this.scene, this.camera);
  }

  /** Where the top of the pin is on screen, in CSS pixels. */
  pinOnScreen() {
    const { x, y } = this.u.uPlot.value;
    return this.project(x, y, this.poleHeight);
  }
}

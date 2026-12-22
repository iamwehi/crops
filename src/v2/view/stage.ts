/**
 * The stage: a painted plate under an orthographic camera, with people, props and the parts
 * of the plate that stand in front of them, lit on top of the paint. One world unit is one
 * plate pixel; plate y runs down, world y runs up.
 *
 * Passes: colour (plate, props, figures, occluders) → light (ambient + lamps, half size) →
 * a full-screen pass that multiplies them and grades the result → glows and weather, added.
 */
import * as THREE from 'three';
import { figureAt, figureUrl, loadPlate, propUrl, type PlateData } from '../content/plates';
import { standNear } from '../game/layout';
import type { LocId } from '../content/stage';
import { WalkGrid, type Pt } from '../game/path';
import { DEFAULT_RIG, Figure, type Rig } from './figure';

export interface StagePerson {
  who: string;
  anchor: string;
  slot?: number;
  /** Which drawing to show, if not the one named after them. */
  look?: string;
  /** Can be talked to. */
  active: boolean;
  label: string;
}
export interface StageSpot {
  id: string;
  label: string;
  /** 'spot' is part of the plate, 'overlay' is drawn from world state. */
  kind: 'spot' | 'overlay';
}
export type Hover = { kind: 'person'; id: string; label: string } | { kind: 'spot' | 'overlay'; id: string; label: string } | { kind: 'ground' } | null;

export interface StageCallbacks {
  talk(who: string): void;
  look(id: string): void;
  hover(h: Hover, x: number, y: number): void;
}

interface Grade {
  h: number;
  ambient: [number, number, number];
  sat: number;
  contrast: number;
  lamps: number;
  fog: number;
  fogColor: [number, number, number];
  rim: [number, number, number];
  rimDir: [number, number];
  tint: [number, number, number];
}

/** Time-of-day keyframes; values are interpolated by hour. One neutral plate serves all of them. */
const GRADES: Grade[] = [
  { h: 0, ambient: [0.33, 0.37, 0.56], sat: 0.84, contrast: 1.06, lamps: 1, fog: 0.16, fogColor: [0.2, 0.26, 0.45], rim: [0.3, 0.4, 0.75], rimDir: [0.7, 0.7], tint: [0.62, 0.68, 0.95] },
  { h: 4.5, ambient: [0.34, 0.38, 0.57], sat: 0.84, contrast: 1.06, lamps: 1, fog: 0.22, fogColor: [0.22, 0.28, 0.46], rim: [0.3, 0.4, 0.75], rimDir: [0.7, 0.7], tint: [0.62, 0.68, 0.95] },
  { h: 6.5, ambient: [0.78, 0.7, 0.78], sat: 0.9, contrast: 1.0, lamps: 0.35, fog: 0.3, fogColor: [0.85, 0.75, 0.8], rim: [0.9, 0.6, 0.45], rimDir: [0.9, 0.3], tint: [0.9, 0.84, 0.9] },
  { h: 9, ambient: [1.0, 0.97, 0.9], sat: 1.02, contrast: 1.0, lamps: 0, fog: 0.1, fogColor: [1, 0.96, 0.88], rim: [0.55, 0.5, 0.36], rimDir: [0.8, 0.5], tint: [1, 0.98, 0.94] },
  { h: 12.5, ambient: [0.985, 0.975, 0.945], sat: 1.05, contrast: 1.04, lamps: 0, fog: 0.03, fogColor: [0.97, 0.96, 0.93], rim: [0.4, 0.4, 0.36], rimDir: [0.2, 0.95], tint: [1, 1, 1] },
  { h: 15.5, ambient: [1.0, 0.94, 0.84], sat: 1.05, contrast: 1.02, lamps: 0, fog: 0.05, fogColor: [1, 0.92, 0.8], rim: [0.6, 0.48, 0.3], rimDir: [-0.8, 0.5], tint: [1, 0.97, 0.9] },
  { h: 18.3, ambient: [1.0, 0.7, 0.55], sat: 1.08, contrast: 1.04, lamps: 0.5, fog: 0.16, fogColor: [1, 0.62, 0.45], rim: [1.0, 0.55, 0.25], rimDir: [-0.95, 0.25], tint: [1, 0.82, 0.72] },
  { h: 19.6, ambient: [0.58, 0.47, 0.66], sat: 0.95, contrast: 1.04, lamps: 0.9, fog: 0.16, fogColor: [0.5, 0.4, 0.62], rim: [0.7, 0.45, 0.6], rimDir: [-0.9, 0.3], tint: [0.8, 0.72, 0.92] },
  { h: 21, ambient: [0.36, 0.39, 0.58], sat: 0.86, contrast: 1.06, lamps: 1, fog: 0.14, fogColor: [0.2, 0.26, 0.45], rim: [0.3, 0.4, 0.75], rimDir: [0.7, 0.7], tint: [0.64, 0.7, 0.96] },
  { h: 24, ambient: [0.33, 0.37, 0.56], sat: 0.84, contrast: 1.06, lamps: 1, fog: 0.16, fogColor: [0.2, 0.26, 0.45], rim: [0.3, 0.4, 0.75], rimDir: [0.7, 0.7], tint: [0.62, 0.68, 0.95] },
];

function gradeAt(hour: number): Grade {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < GRADES.length - 2 && (GRADES[i + 1] as Grade).h <= h) i++;
  const a = GRADES[i] as Grade;
  const b = GRADES[i + 1] as Grade;
  const t = Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h)));
  const s = t * t * (3 - 2 * t);
  const mix = (x: number, y: number): number => x + (y - x) * s;
  const mix3 = (x: readonly number[], y: readonly number[]): [number, number, number] => [mix(x[0] as number, y[0] as number), mix(x[1] as number, y[1] as number), mix(x[2] as number, y[2] as number)];
  return { h, ambient: mix3(a.ambient, b.ambient), sat: mix(a.sat, b.sat), contrast: mix(a.contrast, b.contrast), lamps: mix(a.lamps, b.lamps), fog: mix(a.fog, b.fog), fogColor: mix3(a.fogColor, b.fogColor), rim: mix3(a.rim, b.rim), rimDir: [mix(a.rimDir[0], b.rimDir[0]), mix(a.rimDir[1], b.rimDir[1])], tint: mix3(a.tint, b.tint) };
}

const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const WORLD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Flat paint on a plate, with enough tooth that it does not read as a vector shape laid on a painting. */
const PAINT_VERT = /* glsl */ `varying vec2 vPos; void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const PAINT_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vPos;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float n = noise(vPos * 0.9) * 0.5 + noise(vPos * 0.11) * 0.5;
  gl_FragColor = vec4(uColor * (0.93 + 0.12 * n), uAlpha * (0.94 + 0.06 * noise(vPos * 0.35)));
}`;

const POST_FRAG = /* glsl */ `
uniform sampler2D tColor, tLight;
uniform float uSat, uContrast, uFog, uTime, uFade, uVignette;
uniform vec3 uFogColor;
uniform vec2 uScroll;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return 0.5 * noise(p) + 0.3 * noise(p * 2.1 + 7.0) + 0.2 * noise(p * 4.3 + 13.0); }
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  vec3 l = texture2D(tLight, vUv).rgb;
  c *= l;
  float g = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(g), c, uSat);
  c = (c - 0.5) * uContrast + 0.5;
  float f = fbm(vUv * vec2(3.0, 2.0) + uScroll + vec2(uTime * 0.012, uTime * 0.004));
  c = mix(c, uFogColor, uFog * smoothstep(0.25, 0.85, f) * (0.55 + 0.45 * vUv.y));
  float d = length((vUv - 0.5) * vec2(1.15, 1.0));
  c *= 1.0 - uVignette * smoothstep(0.45, 0.95, d);
  c += (hash(vUv * 900.0 + uTime) - 0.5) * 0.012;
  gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
}`;

const LIGHT_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uPower;
varying vec2 vUv;
void main() {
  float d = length((vUv - 0.5) * 2.0);
  float a = pow(max(0.0, 1.0 - d), 1.8) * uPower;
  gl_FragColor = vec4(uColor * a, a);
}`;

const GLOW_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uPower, uTime, uSeed;
varying vec2 vUv;
void main() {
  float d = length((vUv - 0.5) * 2.0);
  float flick = 0.9 + 0.1 * sin(uTime * 7.0 + uSeed * 40.0) * sin(uTime * 3.1 + uSeed * 17.0);
  float a = (pow(max(0.0, 1.0 - d), 3.0) + 0.6 * pow(max(0.0, 1.0 - d * 3.5), 2.0)) * uPower * flick;
  gl_FragColor = vec4(uColor * a, a);
}`;

/** Bars and railings: bright paint is kept, the dark between it is left open. */
const KEY_FRAG = /* glsl */ `
uniform sampler2D uMap; uniform float uKey;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv);
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float a = smoothstep(uKey - 0.06, uKey + 0.06, l);
  if (uKey < 0.0) {
    // Iron: grey and neither lit nor black. Warm stone behind it and the dark between are left open.
    float hi = max(c.r, max(c.g, c.b));
    float sat = (hi - min(c.r, min(c.g, c.b))) / max(hi, 0.001);
    a = smoothstep(0.3, 0.17, sat) * smoothstep(0.13, 0.22, l) * smoothstep(0.66, 0.54, l);
  }
  gl_FragColor = vec4(c.rgb, a);
}`;

const MARK_FRAG = /* glsl */ `
uniform float uTime, uOn;
varying vec2 vUv;
void main() {
  vec2 p = abs(vUv - 0.5) * 2.0;
  float d = p.x + p.y;
  float ring = smoothstep(0.08, 0.0, abs(d - 0.62)) + smoothstep(0.2, 0.0, d) * 0.9;
  float a = ring * (0.35 + 0.25 * sin(uTime * 2.2) + uOn * 0.6);
  gl_FragColor = vec4(vec3(1.0, 0.9, 0.62) * a, a);
}`;

const MOTE_VERT = /* glsl */ `
uniform float uTime, uScale, uRain;
uniform vec2 uCenter, uSpan;
attribute vec3 seed;
varying float vA;
void main() {
  vec2 p;
  if (uRain > 0.5) {
    float t = fract(seed.y + uTime * (0.9 + seed.z * 0.5));
    p = vec2(fract(seed.x + t * 0.1), 1.0 - t);
    vA = 0.55 + 0.35 * seed.z;
  } else {
    p = vec2(fract(seed.x + 0.02 * sin(uTime * 0.3 + seed.z * 6.0) + uTime * 0.004), fract(seed.y + uTime * 0.006 * (0.5 + seed.z)));
    vA = 0.35 + 0.35 * sin(uTime * (0.6 + seed.z) + seed.x * 30.0);
  }
  vec2 w = uCenter + (p - 0.5) * uSpan;
  gl_Position = projectionMatrix * viewMatrix * vec4(w.x, w.y, 0.0, 1.0);
  gl_PointSize = (uRain > 0.5 ? 12.0 + seed.z * 26.0 : 2.0 + seed.z * 3.5) * uScale;
}`;
const MOTE_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uRain, uPower;
varying float vA;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float a = uRain > 0.5 ? smoothstep(0.045, 0.0, abs(q.x + q.y * 0.1)) * smoothstep(0.5, 0.15, abs(q.y)) : smoothstep(0.5, 0.0, length(q));
  gl_FragColor = vec4(uColor * a * vA * uPower, a * vA * uPower);
}`;

export type { Weather } from '../game/world';
import type { Weather } from '../game/world';

/** Zoom on arrival: 1 shows as much of the plate as fits; people read best a little closer. */
const HOME_ZOOM = 1.5;

export class Stage {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  private colorScene = new THREE.Scene();
  private lightScene = new THREE.Scene();
  private glowScene = new THREE.Scene();
  private postScene = new THREE.Scene();
  private postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private rtColor = new THREE.WebGLRenderTarget(4, 4);
  private rtLight = new THREE.WebGLRenderTarget(4, 4);
  private post: THREE.ShaderMaterial;
  private loader = new THREE.TextureLoader();
  private texCache = new Map<string, Promise<THREE.Texture>>();

  private plate: { id: LocId; data: PlateData; tex: THREE.Texture; mesh: THREE.Mesh; grid: WalkGrid } | null = null;
  private plateObjects: THREE.Object3D[] = [];
  private lamps: Array<{ light: THREE.ShaderMaterial; glow: THREE.ShaderMaterial; kind: 'lamp' | 'window' }> = [];
  /** The Ruler carries a lantern after dark, so a black coat does not vanish into a blue street. */
  private lantern: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
  private marks = new Map<string, { mat: THREE.ShaderMaterial; at: Pt; r: number; label: string; kind: 'spot' | 'overlay'; stand: Pt }>();
  private overlayObjects: THREE.Object3D[] = [];
  private figures = new Map<string, Figure>();
  private people = new Map<string, StagePerson>();
  ruler: Figure | null = null;
  private motes: THREE.Points | null = null;
  private moteMat: THREE.ShaderMaterial | null = null;

  private view = { cx: 0, cy: 0, zoom: HOME_ZOOM };
  private want = { cx: 0, cy: 0, zoom: HOME_ZOOM };
  private follow = true;
  /** Screen pixels on the right covered by the dialogue column. */
  inset = 0;
  private insetNow = 0;
  private hour = 9;
  private fade = 1;
  private fadeTo = 0;
  private rulerShown = true;
  private beacon: { name: string; at: Pt; light: THREE.ShaderMaterial; glow: THREE.ShaderMaterial; meshes: THREE.Mesh[] } | null = null;
  private time = 0;
  private hover: Hover = null;
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
  private rigs: Record<string, Partial<Rig>> = {};
  private weather: Weather = 'motes';
  /** Clicks on the world do nothing while this is true (a conversation or a menu is open). */
  locked = false;
  debug = false;
  private debugCanvas: HTMLCanvasElement | null = null;
  private loadToken = 0;
  cb: StageCallbacks;

  constructor(canvas: HTMLCanvasElement, cb: StageCallbacks, rigs: Record<string, Partial<Rig>> = {}) {
    this.canvas = canvas;
    this.cb = cb;
    this.rigs = rigs;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    // Paint is authored in sRGB and shown as it is: no conversions anywhere in the chain.
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.camera.position.z = 10;
    this.post = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      uniforms: {
        tColor: { value: this.rtColor.texture },
        tLight: { value: this.rtLight.texture },
        uSat: { value: 1 },
        uContrast: { value: 1 },
        uFog: { value: 0 },
        uFogColor: { value: new THREE.Color(1, 1, 1) },
        uTime: { value: 0 },
        uFade: { value: 1 },
        uVignette: { value: 0.5 },
        uScroll: { value: new THREE.Vector2() },
      },
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindInput();
  }

  // ------------------------------------------------------------------ assets

  private texture(url: string): Promise<THREE.Texture> {
    let p = this.texCache.get(url);
    if (!p) {
      p = this.loader.loadAsync(url).then((t) => {
        t.colorSpace = THREE.NoColorSpace;
        // Everything is drawn smaller than it was painted (a figure at a third of its size, the
        // plate at half in the overview): without mipmaps the line work shimmers as the camera moves.
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.anisotropy = 4;
        return t;
      });
      this.texCache.set(url, p);
    }
    return p;
  }

  /** A change-state drawing may have a rig of its own; otherwise it moves like the plain one. */
  private rig(id: string, look?: string): Rig {
    return { ...DEFAULT_RIG, ...((look ? this.rigs[look] : undefined) ?? this.rigs[id] ?? {}) };
  }

  private async figure(id: string, height: number, look?: string): Promise<Figure | null> {
    const url = (look ? figureUrl(look) : null) ?? figureUrl(id);
    if (!url) return null;
    const tex = await this.texture(await url);
    return new Figure(id, tex, height, this.rig(id, look && figureUrl(look) ? look : undefined));
  }

  // ------------------------------------------------------------------ location

  get loc(): LocId | null {
    return this.plate?.id ?? null;
  }
  get plateData(): PlateData | null {
    return this.plate?.data ?? null;
  }

  /** Fade out, swap the plate (the old one is released), put the Ruler at `at`, fade in. */
  async setLocation(id: LocId, at: string): Promise<void> {
    const token = ++this.loadToken;
    if (this.plate?.id === id) {
      // Coming back from the whole-plate view (the title screen): close in again.
      if (!this.follow) this.view.zoom = this.want.zoom = HOME_ZOOM;
      this.placeRuler(at);
      return;
    }
    this.fadeTo = 1;
    await new Promise((r) => setTimeout(r, this.plate ? 260 : 0));
    const { data, url } = await loadPlate(id);
    const tex = await this.texture(url);
    if (token !== this.loadToken) return;
    this.clearPlate();
    const [w, h] = data.size;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
    mesh.position.set(w / 2, -h / 2, 0);
    mesh.renderOrder = 0;
    this.colorScene.add(mesh);
    this.plate = { id, data, tex, mesh, grid: new WalkGrid(data) };
    this.texCache.set(url, Promise.resolve(tex));
    this.plateUrl = url;

    for (const o of data.occluders) {
      const shape = new THREE.Shape(o.poly.map(([x, y]) => new THREE.Vector2(x, -y)));
      const geo = new THREE.ShapeGeometry(shape);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = pos.getX(i) / w;
        uv[i * 2 + 1] = 1 + pos.getY(i) / h;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const mat =
        o.key === undefined
          ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false })
          : new THREE.ShaderMaterial({ vertexShader: WORLD_VERT, fragmentShader: KEY_FRAG, transparent: true, depthTest: false, uniforms: { uMap: { value: tex }, uKey: { value: o.key } } });
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 100 + o.base;
      this.colorScene.add(m);
      this.plateObjects.push(m);
    }

    for (const [i, l] of data.lights.entries()) {
      const color = new THREE.Color(l.color ?? (l.kind === 'lamp' ? '#ffcf8a' : '#ffd9a0'));
      const light = new THREE.ShaderMaterial({ vertexShader: WORLD_VERT, fragmentShader: LIGHT_FRAG, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: color }, uPower: { value: 0 } } });
      const lm = new THREE.Mesh(new THREE.PlaneGeometry(l.r * 2, l.r * (l.kind === 'lamp' ? 1.5 : 2)), light);
      lm.position.set(l.at[0], -l.at[1] - (l.kind === 'lamp' ? l.r * 0.35 : 0), 0);
      this.lightScene.add(lm);
      const glow = new THREE.ShaderMaterial({ vertexShader: WORLD_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: color }, uPower: { value: 0 }, uTime: { value: 0 }, uSeed: { value: i * 0.173 } } });
      const size = l.kind === 'lamp' ? 150 : l.r * 0.9;
      const gm = new THREE.Mesh(new THREE.PlaneGeometry(size, size), glow);
      gm.position.set(l.at[0], -l.at[1], 0);
      this.glowScene.add(gm);
      this.plateObjects.push(lm, gm);
      this.lamps.push({ light, glow, kind: l.kind });
    }

    if (!this.ruler) {
      this.ruler = await this.figure('ruler', data.figure);
      if (this.ruler) this.colorScene.add(this.ruler.group);
    } else if (Math.abs(this.ruler.height - data.figure) > 1) {
      this.colorScene.remove(this.ruler.group);
      this.ruler.dispose();
      this.ruler = await this.figure('ruler', data.figure);
      if (this.ruler) this.colorScene.add(this.ruler.group);
    }
    if (this.ruler) {
      this.ruler.group.visible = this.rulerShown;
      this.ruler.depth = (p) => figureAt(data, p) / data.figure;
    }
    this.placeRuler(at);
    this.view.zoom = this.want.zoom = HOME_ZOOM;
    this.snapCamera();
    this.buildWeather();
    this.fadeTo = 0;
  }
  private plateUrl = '';

  private clearPlate(): void {
    this.setBeacon(null);
    for (const o of [...this.plateObjects, ...this.overlayObjects]) {
      o.parent?.remove(o);
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    }
    this.plateObjects = [];
    this.overlayObjects = [];
    this.lamps = [];
    this.marks.clear();
    for (const f of this.figures.values()) {
      this.colorScene.remove(f.group);
      f.dispose();
    }
    this.figures.clear();
    this.people.clear();
    if (this.plate) {
      this.colorScene.remove(this.plate.mesh);
      this.plate.mesh.geometry.dispose();
      (this.plate.mesh.material as THREE.Material).dispose();
      // One plate in memory at a time.
      this.plate.tex.dispose();
      this.texCache.delete(this.plateUrl);
      this.plate = null;
    }
  }

  private anchorPoint(name: string, slot = 0): { at: Pt; stand: Pt } {
    const d = this.plate?.data;
    if (!d) return { at: [0, 0], stand: [0, 0] };
    const a = d.anchors[name] ?? d.anchors.entry ?? { at: [d.size[0] / 2, d.size[1] * 0.8] as Pt };
    const fig = figureAt(d, a.at);
    const at: Pt = [a.at[0] + slot * fig * 0.45, a.at[1] + slot * 6];
    const stand: Pt = a.stand ?? [a.at[0] + fig * 0.55, a.at[1] + fig * 0.3];
    return { at, stand };
  }

  placeRuler(anchor: string): void {
    if (!this.ruler || !this.plate) return;
    const a = this.anchorPoint(anchor);
    // The Ruler arrives where a visitor would stand, unless the anchor is a bare point.
    const p = this.plate.data.anchors[anchor]?.stand ?? a.at;
    this.ruler.stop();
    this.ruler.place(this.plate.grid.nearest(p));
    this.follow = true;
    this.snapCamera();
  }

  /** Who stands here. Figures are loaded once and reused while the plate stays. */
  async setPeople(list: StagePerson[]): Promise<void> {
    const plate = this.plate;
    if (!plate) return;
    const keep = new Set(list.map((p) => p.who));
    for (const [who, f] of this.figures)
      if (!keep.has(who)) {
        this.colorScene.remove(f.group);
        f.dispose();
        this.figures.delete(who);
        this.people.delete(who);
      }
    for (const p of list) {
      const was = this.people.get(p.who);
      this.people.set(p.who, p);
      let f = this.figures.get(p.who);
      if (f && (was?.look ?? p.who) !== (p.look ?? p.who)) {
        // Their state has changed what they wear: draw them again.
        this.colorScene.remove(f.group);
        f.dispose();
        this.figures.delete(p.who);
        f = undefined;
      }
      if (!f) {
        const made = await this.figure(p.who, plate.data.figure * heightOf(p.who), p.look);
        if (!made || this.plate !== plate) continue;
        f = made;
        f.depth = (q) => figureAt(plate.data, q) / plate.data.figure;
        this.figures.set(p.who, f);
        this.colorScene.add(f.group);
      }
      const { at } = this.anchorPoint(p.anchor, p.slot ?? 0);
      f.place(at);
      if (this.ruler) f.face(this.anchorPoint(p.anchor).stand[0] - at[0]);
    }
  }

  /** Hotspots of the plate and props drawn from world state. */
  async setSpots(spots: StageSpot[]): Promise<void> {
    const plate = this.plate;
    if (!plate) return;
    for (const o of this.overlayObjects) {
      o.parent?.remove(o);
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    }
    this.overlayObjects = [];
    this.marks.clear();
    const d = plate.data;
    const mark = (id: string, label: string, kind: 'spot' | 'overlay', at: Pt, r: number, stand?: Pt): void => {
      const mat = new THREE.ShaderMaterial({ vertexShader: WORLD_VERT, fragmentShader: MARK_FRAG, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uOn: { value: 0 } } });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), mat);
      m.position.set(at[0], -at[1], 0);
      this.glowScene.add(m);
      this.overlayObjects.push(m);
      this.marks.set(id, { mat, at, r, label, kind, stand: stand ?? [at[0], at[1] + r] });
    };
    for (const s of spots) {
      if (s.kind === 'spot') {
        const h = d.hotspots[s.id];
        if (h) mark(s.id, s.label, 'spot', h.at, h.r, h.stand);
        continue;
      }
      const placements = d.props[s.id] ?? [];
      let first: Pt | null = null;
      const foot = placements[0]?.at;
      const authored = placements.find((pl) => pl.stand)?.stand;
      if (s.id === 'cracks' && !placements.length) first = this.drawCracks(d);
      for (const pl of placements) {
        first ??= pl.at;
        for (const poly of pl.paint ?? []) {
          const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, -y)));
          const mat = new THREE.ShaderMaterial({ vertexShader: PAINT_VERT, fragmentShader: PAINT_FRAG, transparent: true, depthTest: false, uniforms: { uColor: { value: new THREE.Color(pl.color ?? '#b9b0a0') }, uAlpha: { value: pl.alpha ?? 0.85 } } });
          const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
          m.renderOrder = pl.over === undefined ? 1 : 100 + pl.over + 0.5;
          this.colorScene.add(m);
          this.overlayObjects.push(m);
        }
        const url = pl.prop ? propUrl(pl.prop) : null;
        if (!url) continue;
        const tex = await this.texture(await url);
        if (this.plate !== plate) return;
        const img = tex.image as { width: number; height: number };
        // Cut-outs are drawn for a 250 px figure; a plate painted smaller takes them smaller.
        const sc = pl.patch ? 1 : (pl.scale ?? 1) * (figureAt(d, pl.at) / 250);
        const w = img.width * sc;
        const h = img.height * sc;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
        m.position.set(pl.at[0], -pl.at[1] + h / 2, 0);
        if (pl.flip) m.scale.x = -1;
        m.renderOrder = pl.over !== undefined ? 100 + pl.over + 0.5 : pl.flat || pl.patch ? 1 : 100 + pl.at[1];
        this.colorScene.add(m);
        this.overlayObjects.push(m);
        if (first === pl.at) first = [pl.at[0], pl.at[1] - h * 0.5];
      }
      if (first) mark(s.id, s.label, 'overlay', first, 90, authored ?? (foot ? standNear(d, plate.grid, foot) : undefined));
    }
  }

  /**
   * v1's fragility, shown only after the Ruler's death: hairline cracks in the paving, each
   * running from where one person stood to where the next did. Drawn, not painted, so they
   * are the same on every visit. Returns where the eye should go.
   */
  private drawCracks(d: PlateData): Pt | null {
    const grid = this.plate?.grid;
    if (!grid) return null;
    // Only ground cracks: somebody behind bars or up on a roof is counted from the paving nearest them.
    const pts = Object.entries(d.anchors)
      .filter(([id]) => id !== 'entry')
      .map(([, a]) => grid.nearest(a.at, 14))
      .filter((p) => grid.walkable(p));
    if (pts.length < 2) return null;
    let seed = pts.length * 7919 + Math.round((pts[0] as Pt)[0]);
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const mat = new THREE.MeshBasicMaterial({ color: '#17120f', transparent: true, opacity: 0.62, depthTest: false });
    const done = new Set<string>();
    let first: Pt | null = null;
    pts.forEach((from, i) => {
      // To the nearest other place somebody stood.
      let j = -1;
      let best = Infinity;
      pts.forEach((p, k) => {
        const dist = Math.hypot(p[0] - from[0], p[1] - from[1]);
        if (k !== i && dist > 120 && dist < best && !done.has(`${Math.min(i, k)}-${Math.max(i, k)}`)) {
          best = dist;
          j = k;
        }
      });
      const to = pts[j];
      if (!to || best > 1400) return;
      done.add(`${Math.min(i, j)}-${Math.max(i, j)}`);
      // The crack keeps to the paving, the way a walker would: never across a drop, a wall or a cell's bars.
      const legs = grid.route(from, to);
      const way = legs?.length === 1 ? (legs[0] as { points: Pt[] }).points : null;
      if (!way || way.length < 2) return;
      const line: Pt[] = [];
      let drift = 0;
      for (let k = 0; k < way.length - 1; k++) {
        const a = way[k] as Pt;
        const b = way[k + 1] as Pt;
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const steps = Math.max(1, Math.round(len / 24));
        for (let n = k === 0 ? 0 : 1; n <= steps; n++) {
          const t = n / steps;
          const end = (k === 0 && n === 0) || (k === way.length - 2 && n === steps);
          drift = drift * 0.35 + (rnd() - 0.5) * 26;
          const q: Pt = [a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / len) * drift, a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / len) * drift];
          line.push(end || !grid.walkable(q) ? [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] : q);
        }
      }
      // A hairline runs out from each place towards the other and gives up: a crack in stone is
      // short, and one drawn the whole way reads as a cable laid across the steps.
      let total = 0;
      for (let k = 0; k < line.length - 1; k++) total += Math.hypot((line[k + 1] as Pt)[0] - (line[k] as Pt)[0], (line[k + 1] as Pt)[1] - (line[k] as Pt)[1]);
      const stub = (pts: Pt[]): Pt[] => {
        const reach = Math.min(total * 0.36, 130 + rnd() * 120);
        const out: Pt[] = [pts[0] as Pt];
        let gone = 0;
        for (let k = 1; k < pts.length && gone < reach; k++) {
          gone += Math.hypot((pts[k] as Pt)[0] - (pts[k - 1] as Pt)[0], (pts[k] as Pt)[1] - (pts[k - 1] as Pt)[1]);
          out.push(pts[k] as Pt);
        }
        return out;
      };
      const strips: Pt[][] = [];
      for (const half of [stub(line), stub([...line].reverse())]) {
        if (half.length < 3) continue;
        strips.push(half);
        // A short branch off the middle of it.
        const n = half.length - 1;
        const mid = half[Math.floor(n / 2)] as Pt;
        const p0 = half[Math.max(0, Math.floor(n / 2) - 1)] as Pt;
        const p1 = half[Math.min(n, Math.floor(n / 2) + 1)] as Pt;
        const run = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
        const nx = -(p1[1] - p0[1]) / run;
        const ny = (p1[0] - p0[0]) / run;
        const side = rnd() < 0.5 ? -1 : 1;
        const twig: Pt[] = [mid, [mid[0] + nx * side * 20 + ny * 12, mid[1] + ny * side * 20 - nx * 12], [mid[0] + nx * side * 34 + ny * 34, mid[1] + ny * side * 34 - nx * 34]];
        if (twig.every((q) => grid.walkable(q))) strips.push(twig);
        first ??= half[1] as Pt;
      }
      for (const strip of strips) {
        const pos: number[] = [];
        for (let k = 0; k < strip.length - 1; k++) {
          const a = strip[k] as Pt;
          const b = strip[k + 1] as Pt;
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          // Thickest in the middle of its run, a hair at the ends.
          const w = (t: number): number => 0.3 + 0.9 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
          const wa = w(k / (strip.length - 1));
          const wb = w((k + 1) / (strip.length - 1));
          const px = -(b[1] - a[1]) / len;
          const py = (b[0] - a[0]) / len;
          const q = [a[0] + px * wa, a[1] + py * wa, a[0] - px * wa, a[1] - py * wa, b[0] + px * wb, b[1] + py * wb, b[0] - px * wb, b[1] - py * wb];
          for (const v of [0, 1, 2, 2, 1, 3]) pos.push(q[v * 2] as number, -(q[v * 2 + 1] as number), 0);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        const m = new THREE.Mesh(geo, mat.clone());
        (m.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
        m.renderOrder = 1;
        this.colorScene.add(m);
        this.overlayObjects.push(m);
      }
    });
    mat.dispose();
    return first;
  }

  setHour(hour: number): void {
    this.hour = hour;
  }
  setWeather(w: Weather): void {
    if (w === this.weather) return;
    this.weather = w;
    this.buildWeather();
  }
  fadeOut(): void {
    this.fadeTo = 1;
  }
  fadeIn(): void {
    this.fadeTo = 0;
  }
  /** A cut to black that comes straight back up: time has passed. */
  dip(): void {
    this.fade = 1;
    this.fadeTo = 0;
  }
  /** After the Ruler's death the city is shown without anyone walking it. */
  setRulerShown(on: boolean): void {
    this.rulerShown = on;
    if (this.ruler) this.ruler.group.visible = on;
  }

  private buildWeather(): void {
    if (this.motes) {
      this.glowScene.remove(this.motes);
      this.motes.geometry.dispose();
      this.moteMat?.dispose();
      this.motes = null;
    }
    if (this.weather === 'clear' || !this.plate) return;
    const n = this.weather === 'rain' ? 1400 : 160;
    const seed = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) seed[i] = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    for (let i = 0; i < n * 3; i++) seed[i] = Math.abs(seed[i] as number);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
    this.moteMat = new THREE.ShaderMaterial({
      vertexShader: MOTE_VERT,
      fragmentShader: MOTE_FRAG,
      transparent: true,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uRain: { value: this.weather === 'rain' ? 1 : 0 }, uCenter: { value: new THREE.Vector2() }, uSpan: { value: new THREE.Vector2(1, 1) }, uColor: { value: new THREE.Color(1, 0.95, 0.8) }, uPower: { value: 1 } },
    });
    this.motes = new THREE.Points(geo, this.moteMat);
    this.motes.frustumCulled = false;
    this.glowScene.add(this.motes);
  }

  // ------------------------------------------------------------------ camera

  private scale(): number {
    const d = this.plate?.data;
    if (!d) return 1;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    return Math.max(w / d.size[0], h / d.size[1]) * this.view.zoom;
  }

  private clampView(v: { cx: number; cy: number; zoom: number }, soft: number): void {
    const d = this.plate?.data;
    if (!d) return;
    const s = Math.max(this.canvas.clientWidth / d.size[0], this.canvas.clientHeight / d.size[1]) * v.zoom;
    const halfW = this.canvas.clientWidth / 2 / s;
    const halfH = this.canvas.clientHeight / 2 / s;
    const ox = this.insetNow / 2 / s;
    const minX = halfW - ox - soft;
    const maxX = d.size[0] - halfW + ox * 3 + soft;
    v.cx = minX > maxX ? d.size[0] / 2 : Math.min(maxX, Math.max(minX, v.cx));
    const minY = halfH - soft;
    const maxY = d.size[1] - halfH + soft;
    v.cy = minY > maxY ? d.size[1] / 2 : Math.min(maxY, Math.max(minY, v.cy));
  }

  private snapCamera(): void {
    if (this.ruler) {
      this.want.cx = this.ruler.pos[0];
      this.want.cy = this.ruler.pos[1] - this.ruler.height * 0.45;
    }
    this.clampView(this.want, 0);
    this.view.cx = this.want.cx;
    this.view.cy = this.want.cy;
  }

  /** Look at a person (during a conversation); at the lit window if the scene is behind one; else follow the Ruler. */
  focus(who: string | null): void {
    const f = who ? this.figures.get(who) : null;
    if (f && this.ruler) {
      this.follow = false;
      this.want.cx = (f.pos[0] + this.ruler.pos[0]) / 2;
      this.want.cy = (f.pos[1] + this.ruler.pos[1]) / 2 - f.height * 0.5;
    } else if (this.beacon && this.locked) {
      // Indoors: the window itself. On the doorstep: the window and the Ruler under it.
      const [bx, by] = this.beacon.at;
      const r = this.rulerShown && this.ruler ? this.ruler.pos : null;
      const near = r && Math.hypot(r[0] - bx, r[1] - by) < 700;
      this.follow = false;
      this.want.cx = near ? (bx + r[0]) / 2 : bx;
      this.want.cy = near ? (by + r[1]) / 2 - 60 : by + 40;
    } else this.follow = true;
  }

  /**
   * Light one of the plate's windows or doors: an evening scene is in the room behind it.
   * Null puts it out. It is brighter and steadier than the plate's own night windows, so that
   * it is the thing on the plate the eye goes to.
   */
  setBeacon(name: string | null): void {
    if ((this.beacon?.name ?? null) === name) return;
    if (this.beacon) {
      for (const m of this.beacon.meshes) {
        m.removeFromParent();
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      this.beacon = null;
    }
    const w = name ? this.plate?.data.windows?.[name] : null;
    if (!name || !w) return;
    const color = new THREE.Color(w.color ?? '#ffd08a');
    const r = w.r ?? 220;
    const light = new THREE.ShaderMaterial({ vertexShader: WORLD_VERT, fragmentShader: LIGHT_FRAG, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: color }, uPower: { value: 0 } } });
    const lm = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2.4), light);
    lm.position.set(w.at[0], -w.at[1] - r * 0.25, 0);
    this.lightScene.add(lm);
    const glow = new THREE.ShaderMaterial({ vertexShader: WORLD_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: color }, uPower: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 0.61 } } });
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.95, r * 0.95), glow);
    gm.position.set(w.at[0], -w.at[1], 0);
    this.glowScene.add(gm);
    this.beacon = { name, at: w.at, light, glow, meshes: [lm, gm] };
  }

  toPlate(sx: number, sy: number): Pt {
    const s = this.scale();
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    return [this.view.cx + (sx - (w - this.insetNow) / 2) / s, this.view.cy + (sy - h / 2) / s];
  }
  toScreen(p: Pt): [number, number] {
    const s = this.scale();
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    return [(p[0] - this.view.cx) * s + (w - this.insetNow) / 2, (p[1] - this.view.cy) * s + h / 2];
  }

  private resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.rtColor.setSize(Math.round(w * dpr), Math.round(h * dpr));
    this.rtLight.setSize(Math.round((w * dpr) / 2), Math.round((h * dpr) / 2));
    if (this.debugCanvas) {
      this.debugCanvas.width = w;
      this.debugCanvas.height = h;
    }
  }

  // ------------------------------------------------------------------ input

  private pick(p: Pt): Hover {
    let best: Hover = null;
    let bestY = -Infinity;
    for (const [who, f] of this.figures) {
      const person = this.people.get(who);
      if (person && f.hit(p) && f.pos[1] > bestY) {
        best = { kind: 'person', id: who, label: person.active ? `Talk to ${person.label}` : person.label };
        bestY = f.pos[1];
      }
    }
    if (best) return best;
    for (const [id, m] of this.marks) if (Math.hypot(p[0] - m.at[0], p[1] - m.at[1]) <= m.r) return { kind: m.kind, id, label: m.label };
    return this.plate?.grid.walkable(p) ? { kind: 'ground' } : null;
  }

  private setHover(h: Hover, x: number, y: number): void {
    const key = (v: Hover): string => (v && v.kind !== 'ground' ? `${v.kind}:${v.id}` : (v?.kind ?? ''));
    if (key(h) !== key(this.hover)) {
      for (const [who, f] of this.figures) f.setHover(h?.kind === 'person' && h.id === who);
      for (const [id, m] of this.marks) (m.mat.uniforms.uOn as { value: number }).value = h && h.kind !== 'ground' && h.kind !== 'person' && h.id === id ? 1 : 0;
    }
    this.hover = h;
    this.canvas.style.cursor = h && h.kind !== 'ground' ? 'pointer' : h ? 'crosshair' : 'default';
    this.cb.hover(h, x, y);
  }

  /** Walk the Ruler to a point, then run `then`. Returns false if there is no way. */
  walkTo(p: Pt, then?: () => void): boolean {
    if (!this.ruler || !this.plate) return false;
    const legs = this.plate.grid.route(this.ruler.pos, p);
    if (!legs) return false;
    this.follow = true;
    this.ruler.follow(legs, then);
    return true;
  }

  private act(h: Hover, p: Pt): void {
    if (!this.plate) return;
    if (!h) {
      // A click just off the paving goes to the paving nearest it: nobody aims at an edge.
      const q = this.plate.grid.nearest(p, 22);
      if (this.plate.grid.walkable(q)) this.walkTo(q);
      return;
    }
    if (h.kind === 'ground') {
      this.walkTo(p);
      return;
    }
    if (h.kind === 'person') {
      const person = this.people.get(h.id);
      if (!person) return;
      const { stand, at } = this.anchorPoint(person.anchor);
      const go = (): void => {
        this.ruler?.face(at[0] - (this.ruler?.pos[0] ?? 0));
        if (person.active) this.cb.talk(h.id);
      };
      if (!this.walkTo(stand, go)) go();
      return;
    }
    const m = this.marks.get(h.id);
    if (!m) return;
    const go = (): void => {
      this.ruler?.face(m.at[0] - (this.ruler?.pos[0] ?? 0));
      this.cb.look(h.id);
    };
    if (!this.walkTo(m.stand, go)) go();
  }

  private bindInput(): void {
    const c = this.canvas;
    const local = (e: MouseEvent): [number, number] => {
      const r = c.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    c.addEventListener('mousemove', (e) => {
      const [x, y] = local(e);
      if (this.drag) {
        const s = this.scale();
        if (Math.hypot(x - this.drag.x, y - this.drag.y) > 4) this.drag.moved = true;
        if (this.drag.moved) {
          this.follow = false;
          this.want.cx = this.drag.cx - (x - this.drag.x) / s;
          this.want.cy = this.drag.cy - (y - this.drag.y) / s;
        }
        return;
      }
      if (this.locked) return this.setHover(null, x, y);
      this.setHover(this.pick(this.toPlate(x, y)), e.clientX, e.clientY);
    });
    c.addEventListener('mouseleave', () => this.setHover(null, 0, 0));
    c.addEventListener('mousedown', (e) => {
      const [x, y] = local(e);
      if (e.button === 1 || e.button === 2) this.drag = { x, y, cx: this.want.cx, cy: this.want.cy, moved: false };
    });
    window.addEventListener('mouseup', () => (this.drag = null));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('click', (e) => {
      if (this.locked) return;
      const [x, y] = local(e);
      const p = this.toPlate(x, y);
      if (this.debug) console.log(`plate [${Math.round(p[0])}, ${Math.round(p[1])}]`);
      this.act(this.pick(p), p);
    });
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.locked) return;
        this.want.zoom = Math.min(2.3, Math.max(1, this.want.zoom * Math.exp(-e.deltaY * 0.0012)));
      },
      { passive: false },
    );
  }

  // ------------------------------------------------------------------ frame

  frame(dt: number): void {
    this.time += dt;
    const plate = this.plate;
    this.fade += Math.sign(this.fadeTo - this.fade) * Math.min(Math.abs(this.fadeTo - this.fade), dt * 3.2);
    this.insetNow += (this.inset - this.insetNow) * Math.min(1, dt * 7);

    const g = gradeAt(this.hour);
    if (this.weather === 'rain') {
      // A wet day: the light goes flat and cool, and the colour drains a little, so the rain has something to show against.
      g.ambient = [g.ambient[0] * 0.8, g.ambient[1] * 0.84, g.ambient[2] * 0.92];
      g.sat *= 0.86;
      g.fogColor = [g.fogColor[0] * 0.8, g.fogColor[1] * 0.85, g.fogColor[2] * 0.95];
    }
    const tint = new THREE.Color(...g.tint);
    const rim = new THREE.Color(...g.rim);
    // Shadows on the ground: clear under a sun, faint under lamps, almost gone in the rain.
    const shade = (0.3 - 0.14 * g.lamps) * (this.weather === 'rain' ? 0.45 : 1);
    this.ruler?.update(dt, this.time);
    const sun = this.plate?.data.sun;
    this.ruler?.setLight(tint, rim, g.rimDir, shade, sun);
    for (const f of this.figures.values()) {
      f.update(dt, this.time);
      f.setLight(tint, rim, g.rimDir, shade, sun);
    }

    if (this.follow && this.ruler) {
      this.want.cx = this.ruler.pos[0];
      this.want.cy = this.ruler.pos[1] - this.ruler.height * 0.45;
    }
    this.clampView(this.want, 60);
    const k = Math.min(1, dt * 4.5);
    this.view.zoom += (this.want.zoom - this.view.zoom) * k;
    this.view.cx += (this.want.cx - this.view.cx) * k;
    this.view.cy += (this.want.cy - this.view.cy) * k;
    this.clampView(this.view, 0);

    if (!plate) {
      this.renderer.setRenderTarget(null);
      this.renderer.setClearColor(0x0d0b0a, 1);
      this.renderer.clear();
      return;
    }
    const s = this.scale();
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const cxScreen = (w - this.insetNow) / 2;
    this.camera.left = this.view.cx - cxScreen / s;
    this.camera.right = this.view.cx + (w - cxScreen) / s;
    this.camera.top = -(this.view.cy - h / 2 / s);
    this.camera.bottom = -(this.view.cy + h / 2 / s);
    this.camera.updateProjectionMatrix();

    for (const l of this.lamps) {
      const on = l.kind === 'lamp' ? g.lamps : Math.max(0, g.lamps - 0.25) * 1.2;
      (l.light.uniforms.uPower as { value: number }).value = on * (l.kind === 'lamp' ? 1.25 : 0.7);
      (l.glow.uniforms.uPower as { value: number }).value = on * (l.kind === 'lamp' ? 0.9 : 0.55);
      (l.glow.uniforms.uTime as { value: number }).value = this.time;
    }
    if (this.beacon) {
      // Lit whatever the hour, but it only reads as a light once the street has gone dark.
      const on = 0.35 + 0.65 * g.lamps;
      (this.beacon.light.uniforms.uPower as { value: number }).value = on * 1.5;
      (this.beacon.glow.uniforms.uPower as { value: number }).value = on * 1.15;
      (this.beacon.glow.uniforms.uTime as { value: number }).value = this.time * 0.35;
    }
    for (const m of this.marks.values()) (m.mat.uniforms.uTime as { value: number }).value = this.time;
    if (this.ruler && this.plate) {
      if (!this.lantern) {
        const mat = new THREE.ShaderMaterial({ vertexShader: WORLD_VERT, fragmentShader: LIGHT_FRAG, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color('#ffc98a') }, uPower: { value: 0 } } });
        this.lantern = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        this.lightScene.add(this.lantern);
      }
      const f = figureAt(this.plate.data, this.ruler.pos);
      const p = this.ruler.group.position;
      this.lantern.position.set(p.x, p.y + f * 0.3, 0);
      this.lantern.scale.set(f * 3.6, f * 2.9, 1);
      const flick = 0.94 + 0.06 * Math.sin(this.time * 5.3) * Math.sin(this.time * 2.1);
      (this.lantern.material.uniforms.uPower as { value: number }).value = this.rulerShown ? g.lamps * 0.8 * flick : 0;
    }
    if (this.moteMat) {
      const u = this.moteMat.uniforms as Record<string, { value: unknown }>;
      (u.uTime as { value: number }).value = this.time;
      (u.uScale as { value: number }).value = s * Math.min(window.devicePixelRatio || 1, 1.5) * 1.4;
      (u.uCenter as { value: THREE.Vector2 }).value.set((this.camera.left + this.camera.right) / 2, (this.camera.top + this.camera.bottom) / 2);
      (u.uSpan as { value: THREE.Vector2 }).value.set(this.camera.right - this.camera.left, this.camera.top - this.camera.bottom);
      (u.uPower as { value: number }).value = this.weather === 'rain' ? 1.1 : 0.25 + g.lamps * 0.35;
      (u.uColor as { value: THREE.Color }).value.setRGB(this.weather === 'rain' ? 0.85 : 1, this.weather === 'rain' ? 0.9 : 0.93, this.weather === 'rain' ? 1 : 0.75);
    }

    const r = this.renderer;
    r.setRenderTarget(this.rtColor);
    r.setClearColor(0x0d0b0a, 1);
    r.clear();
    r.render(this.colorScene, this.camera);

    r.setRenderTarget(this.rtLight);
    r.setClearColor(new THREE.Color(...g.ambient), 1);
    r.clear();
    r.render(this.lightScene, this.camera);

    const u = this.post.uniforms as Record<string, { value: unknown }>;
    (u.uSat as { value: number }).value = g.sat;
    (u.uContrast as { value: number }).value = g.contrast;
    (u.uFog as { value: number }).value = g.fog + (this.weather === 'mist' ? 0.35 : this.weather === 'rain' ? 0.15 : 0);
    (u.uFogColor as { value: THREE.Color }).value.setRGB(...g.fogColor);
    (u.uTime as { value: number }).value = this.time;
    (u.uFade as { value: number }).value = this.fade;
    (u.uScroll as { value: THREE.Vector2 }).value.set(this.view.cx / plate.data.size[0], -this.view.cy / plate.data.size[1]);
    r.setRenderTarget(null);
    r.render(this.postScene, this.postCam);
    if (this.fade < 0.98) r.render(this.glowScene, this.camera);

    if (this.debug) this.drawDebug();
  }

  /** For the tools: the whole plate, held still, no fade. */
  overview(): void {
    const d = this.plate?.data;
    if (!d) return;
    this.follow = false;
    this.inset = this.insetNow = 0;
    this.want = { cx: d.size[0] / 2, cy: d.size[1] / 2, zoom: 1 };
    this.view = { ...this.want };
    this.fade = this.fadeTo = 0;
  }

  /** A canvas with the current frame, for the screenshot harness. */
  snapshot(): string {
    this.frame(0);
    return this.canvas.toDataURL('image/jpeg', 0.85);
  }

  // ------------------------------------------------------------------ debug

  private drawDebug(): void {
    const plate = this.plate;
    if (!plate) return;
    if (!this.debugCanvas) {
      this.debugCanvas = document.createElement('canvas');
      this.debugCanvas.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:2';
      this.debugCanvas.width = this.canvas.clientWidth;
      this.debugCanvas.height = this.canvas.clientHeight;
      this.canvas.parentElement?.appendChild(this.debugCanvas);
    }
    const ctx = this.debugCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.debugCanvas.width, this.debugCanvas.height);
    const poly = (pts: Pt[], stroke: string, fill?: string): void => {
      ctx.beginPath();
      pts.forEach((p, i) => {
        const [x, y] = this.toScreen(p);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    };
    const d = plate.data;
    for (const p of d.walk) poly(p, '#3f6', 'rgba(60,255,100,0.12)');
    for (const p of d.holes ?? []) poly(p, '#f44', 'rgba(255,60,60,0.2)');
    for (const o of d.occluders) poly(o.poly, '#fa0', 'rgba(255,160,0,0.18)');
    ctx.font = '12px ui-monospace, monospace';
    const dot = (p: Pt, color: string, label: string): void => {
      const [x, y] = this.toScreen(p);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.fillText(label, x + 8, y + 5);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, x + 7, y + 4);
    };
    for (const [name, a] of Object.entries(d.anchors)) {
      dot(a.at, '#4cf', name);
      if (a.stand) dot(a.stand, '#28a', `${name}·stand`);
    }
    for (const [name, hs] of Object.entries(d.hotspots)) {
      const [x, y] = this.toScreen(hs.at);
      ctx.strokeStyle = '#ff0';
      ctx.beginPath();
      ctx.arc(x, y, hs.r * this.scale(), 0, Math.PI * 2);
      ctx.stroke();
      dot(hs.at, '#ff0', name);
    }
    for (const l of d.lights) dot(l.at, l.kind === 'lamp' ? '#f80' : '#fc6', l.kind);
    for (const l of d.links ?? []) {
      dot(l.a, '#f0f', 'link a');
      dot(l.b, '#f0f', 'link b');
    }
  }
}

/** Relative heights, so a boy is shorter than a sergeant. The crowd cut-outs are drawn a little small, and stand a little larger for it. */
function heightOf(who: string): number {
  const h: Record<string, number> = { teo: 0.93, noor: 0.95, brandt: 1.02, hollis: 0.96, ruth: 0.94, dace: 1.03, wren: 0.97, vale: 1.02, ines: 0.95, pau: 0.99, dunya: 0.9, stallholders: 1.24, shoppers: 1.2, onlookers: 1.2, townsfolk: 1.2, supporters: 1.74, crowdmid: 1.7, crowdback: 1.53, crowdedge: 1.59 };
  return h[who] ?? 1;
}

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Story } from '../engine/story';
import { hideTooltip, showTooltip } from '../ui/tooltip';
import { findAsset, LANDMARKS } from './assets';
import { buildCity, CHARACTER_HEIGHT, inkOutline, lineupX, placeholderLandmark, placeholderPerson, placeholderProp, placeTerraceProps, terraceCameraZ, useTerraceLayout } from './city';
import type { StageView } from './model';
import backdropFrag from './shaders/backdrop.frag.glsl?raw';
import backdropVert from './shaders/backdrop.vert.glsl?raw';
import beamFrag from './shaders/beam.frag.glsl?raw';
import beamVert from './shaders/beam.vert.glsl?raw';
import cardFrag from './shaders/card.frag.glsl?raw';
import cardVert from './shaders/card.vert.glsl?raw';
import common from './shaders/common.glsl?raw';
import fireFrag from './shaders/fire.frag.glsl?raw';
import fireVert from './shaders/fire.vert.glsl?raw';
import figureFrag from './shaders/figure.frag.glsl?raw';
import gradeFrag from './shaders/grade.frag.glsl?raw';
import gradeVert from './shaders/grade.vert.glsl?raw';
import skyFrag from './shaders/sky.frag.glsl?raw';
import skyVert from './shaders/sky.vert.glsl?raw';
import waterFrag from './shaders/water.frag.glsl?raw';
import waterVert from './shaders/water.vert.glsl?raw';

/**
 * The 3D stage: a diorama of the city that follows the run. Lighting follows
 * the time of day (one act per part of the day, night for the walkaway test),
 * the colour grade follows CROPS and control, and catastrophes bring fire,
 * glitches, searchlights or a red river.
 *
 * Every asset slot (see assets.ts) has a procedural placeholder, so the stage
 * works with no assets at all.
 *
 * With a painted backdrop (backdrop/city) the stage becomes a rooftop terrace
 * in front of the painting: the painting is re-lit for the time of day, the 3D
 * is cel-shaded with ink outlines to match it, and only the characters in the
 * arc being decided stand on the terrace (figures/<id>, full-body cutouts).
 */

export interface StageHandle {
  update(view: StageView): void;
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Tunables
// ---------------------------------------------------------------------------

/** How fast the mood eases toward a new state (per second). */
const EASE = 1.4;
const MAX_PIXEL_RATIO = 1.75;
const PROP_BOX = 2.5;
const PEOPLE_COLORS = ['#e0613a', '#3a8fe0', '#7d5ad6', '#d8a520', '#2fa37a', '#4c5866', '#c2477f', '#6f8f2a'];
const RIVER_DEFAULT = new THREE.Color('#2d5a78');
const SPOT_INTENSITY = 260;
const FIRE_SPOTS = 8;
const EMBERS_PER_FIRE = 60;
/** Height of a full-body figure cutout on the stage, in metres. */
const FIGURE_HEIGHT = 1.8;
/** The part of the painting the camera rests on (uv, y up), and how far it may drift. */
const BACKDROP_FOCUS = new THREE.Vector2(0.5, 0.46);
const BACKDROP_ZOOM = 1.06;

interface PaletteKey {
  t: number;
  zenith: string;
  horizon: string;
  sun: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  day: number;
  /** Light multiplied into the painted backdrop (the painting itself is midday). */
  paint: string;
}

/** Time of day: 0 dawn, ~0.3 midday, ~0.76 dusk, 0.92 night. Colours are sRGB hex. */
const PALETTE: PaletteKey[] = [
  { t: 0, zenith: '#26335e', horizon: '#f2a46e', sun: '#ffb27a', sunI: 1.6, hemiSky: '#8fa0cc', hemiGround: '#3b302a', hemiI: 0.6, day: 0.55, paint: '#ffd4b0' },
  { t: 0.3, zenith: '#3b74c4', horizon: '#c3dbef', sun: '#fff4e2', sunI: 3.2, hemiSky: '#c3dbef', hemiGround: '#5a4a3a', hemiI: 0.95, day: 1, paint: '#ffffff' },
  { t: 0.55, zenith: '#4670b6', horizon: '#e6d4b6', sun: '#ffe3bb', sunI: 2.8, hemiSky: '#cfd8e6', hemiGround: '#5a4636', hemiI: 0.85, day: 1, paint: '#fdeedb' },
  { t: 0.76, zenith: '#2b2b5c', horizon: '#f06f3c', sun: '#ff7a3c', sunI: 1.6, hemiSky: '#8a7aa8', hemiGround: '#3a2a26', hemiI: 0.55, day: 0.5, paint: '#f2a27a' },
  { t: 0.92, zenith: '#060a18', horizon: '#26355e', sun: '#a9bfff', sunI: 1.1, hemiSky: '#3d5488', hemiGround: '#17161c', hemiI: 0.9, day: 0, paint: '#6a7cb0' },
  { t: 1, zenith: '#060a18', horizon: '#26355e', sun: '#a9bfff', sunI: 1.1, hemiSky: '#3d5488', hemiGround: '#17161c', hemiI: 0.9, day: 0, paint: '#6a7cb0' },
];

const PALETTE_COLORS = PALETTE.map((k) => ({
  zenith: new THREE.Color(k.zenith),
  horizon: new THREE.Color(k.horizon),
  sun: new THREE.Color(k.sun),
  hemiSky: new THREE.Color(k.hemiSky),
  hemiGround: new THREE.Color(k.hemiGround),
  paint: new THREE.Color(k.paint),
}));

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------------------
// Mood: every animated number eases from `cur` toward `tgt`.
// ---------------------------------------------------------------------------

const MOOD_KEYS = [
  'tod', 'prosperity', 'stability', 'crops', 'control',
  'fire', 'glitch', 'smoke', 'desat', 'search', 'windowsOut',
  'tintR', 'tintG', 'tintB', 'tintAmt', 'riverR', 'riverG', 'riverB', 'riverAmt',
  'cracks', 'camGrid',
] as const;
type Mood = Record<(typeof MOOD_KEYS)[number], number>;

function moodFrom(view: StageView): Mood {
  const fx = view.catastrophe?.fx;
  const k = view.catastrophe?.intensity ?? 0;
  // Base grade: warm when the city is CROPS-aligned, cold when it isn't.
  const warm: [number, number, number] = view.crops >= 0 ? [1, 0.93, 0.82] : [0.82, 0.9, 1];
  const baseAmt = Math.abs(view.crops) * 0.22;
  const fxAmt = fx ? 0.35 + 0.45 * k : 0;
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const tint = fx ? fx.tint.map((v, i) => mix(warm[i] as number, v, Math.min(1, fxAmt * 2))) : warm;
  const river = fx?.river ? fx.river.map((v, i) => mix(RIVER_DEFAULT.toArray()[i] as number, v, 0.4 + 0.6 * k)) : RIVER_DEFAULT.toArray();
  return {
    tod: view.timeOfDay,
    prosperity: view.prosperity,
    stability: view.stability,
    crops: view.crops,
    control: view.control,
    fire: (fx?.fire ?? 0) * k,
    glitch: (fx?.glitch ?? 0) * k,
    smoke: (fx?.smoke ?? 0) * k,
    desat: (fx?.desaturate ?? 0) * k,
    search: Math.max((fx?.searchlights ?? 0) * k, smoothstep(0.45, 0.9, view.control) * 0.6),
    windowsOut: (fx?.windowsOut ?? 0) * k,
    tintR: tint[0] as number,
    tintG: tint[1] as number,
    tintB: tint[2] as number,
    tintAmt: Math.max(baseAmt, fxAmt),
    riverR: river[0] as number,
    riverG: river[1] as number,
    riverB: river[2] as number,
    riverAmt: fx?.river ? 0.5 + 0.5 * k : 0,
    cracks: view.fragility,
    camGrid: view.institutions.some((i) => i.flag === 'camera_grid') ? 1 : 0,
  };
}

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const textureLoader = new THREE.TextureLoader();
const hdrLoader = new HDRLoader();

function loadModel(url: string): Promise<GLTF> {
  return gltfLoader.loadAsync(url);
}

function shadows(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

/** Scale to a height and stand on y = 0, centred on x/z. */
function fitHeight(obj: THREE.Object3D, height: number): THREE.Object3D {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  if (size.y > 0) obj.scale.multiplyScalar(height / size.y);
  return ground(obj);
}

/** Scale so the largest side is `max`, stand on y = 0. */
function fitBox(obj: THREE.Object3D, max: number): THREE.Object3D {
  const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  const m = Math.max(size.x, size.y, size.z);
  if (m > 0) obj.scale.multiplyScalar(max / m);
  return ground(obj);
}

function ground(obj: THREE.Object3D): THREE.Object3D {
  const box = new THREE.Box3().setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3());
  obj.position.x -= c.x;
  obj.position.z -= c.z;
  obj.position.y -= box.min.y;
  const wrap = new THREE.Group();
  wrap.add(obj);
  return wrap;
}

function initialsTexture(name: string, color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = color;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = '600 120px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name.replace(/^(Councillor|Sergeant)\s+/, '').slice(0, 1).toUpperCase(), 128, 136);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft dark ellipse for under a figure's feet (cutouts can't cast real shadows). */
function contactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(20,14,10,0.75)');
    grad.addColorStop(0.55, 'rgba(20,14,10,0.35)');
    grad.addColorStop(1, 'rgba(20,14,10,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

function disposeTree(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
      o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
        if (m instanceof THREE.ShaderMaterial) for (const u of Object.values(m.uniforms)) if (u.value instanceof THREE.Texture) u.value.dispose();
        m.dispose();
      }
    }
  });
}

// ---------------------------------------------------------------------------
// The stage
// ---------------------------------------------------------------------------

interface Person {
  id: string;
  anchor: THREE.Object3D;
  figure: THREE.Group;
  card: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Full-body cutout (figures/<id>), standing in for the 3D figure and the card. */
  sprite: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null;
  contact: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null;
  spot: THREE.SpotLight;
  beam: THREE.Mesh<THREE.ConeGeometry, THREE.ShaderMaterial>;
  /** x: place in the terrace line-up. */
  cur: { rim: number; held: number; fade: number; x: number };
  tgt: { rim: number; held: number; fade: number; x: number };
}

interface Prop {
  holder: THREE.Group;
  cur: number;
  tgt: number;
}

export function mountStage(host: HTMLElement, story: Story): StageHandle | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('[stage] WebGL unavailable, the stage stays hidden.', err);
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  // A painted backdrop is the reference: Neutral keeps its colours, where ACES would mute them.
  const backdropUrl = findAsset('backdrop/city', 'image');
  const terrace = backdropUrl !== undefined;
  renderer.toneMapping = terrace ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = terrace ? 1 : 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.classList.add('stage-canvas');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#c3dbef', 0.006);
  const camera = new THREE.PerspectiveCamera(32, 3, 0.5, 900);

  // Sky ---------------------------------------------------------------------
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: skyVert,
    fragmentShader: `${common}\n${skyFrag}`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uSunColor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uDay: { value: 1 },
      uStorm: { value: 0 },
      uTint: { value: new THREE.Color(1, 1, 1) },
      uTintAmount: { value: 0 },
      uTime: { value: 0 },
    },
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  sky.visible = !terrace;
  scene.add(sky);

  // Lights ------------------------------------------------------------------
  const hemi = new THREE.HemisphereLight('#c3dbef', '#5a4a3a', 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4e2', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 200 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  // Street lamps on the square: warm fill that comes up after dusk.
  const lamp = new THREE.PointLight('#ffc27a', 0, 40, 1.6);
  lamp.position.set(0, 7, 1);
  scene.add(lamp);

  // City --------------------------------------------------------------------
  const { rig, root: cityRoot } = buildCity(story);
  if (terrace) useTerraceLayout(rig, story);
  scene.add(cityRoot);
  const anchor = (id: string): THREE.Object3D => rig.anchors.get(id) ?? cityRoot;

  // Painted backdrop ------------------------------------------------------------
  const backdropMat = new THREE.ShaderMaterial({
    vertexShader: backdropVert,
    fragmentShader: `${common}\n${backdropFrag}`,
    depthTest: false,
    depthWrite: false,
    fog: false,
    uniforms: {
      uMap: { value: null },
      uLoaded: { value: 0 },
      uScale: { value: new THREE.Vector2(1, 1) },
      uCenter: { value: BACKDROP_FOCUS.clone() },
      uLight: { value: new THREE.Color(1, 1, 1) },
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uNight: { value: 0 },
      uWindows: { value: 0 },
      uSmoke: { value: 0 },
      uSmokeColor: { value: new THREE.Color() },
      uFire: { value: 0 },
      uRiver: { value: new THREE.Color() },
      uRiverAmount: { value: 0 },
      uTime: { value: 0 },
    },
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdropMat);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -2;
  backdrop.visible = terrace;
  scene.add(backdrop);
  /** Width / height of the painting, once loaded. */
  let backdropAspect = 16 / 9;

  const waterMat = new THREE.ShaderMaterial({
    vertexShader: waterVert,
    fragmentShader: `${common}\n${waterFrag}`,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: RIVER_DEFAULT.clone() },
      uSky: { value: new THREE.Color() },
      uSunColor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uTime: { value: 0 },
    },
  });
  (rig.river.material as THREE.Material).dispose();
  rig.river.material = waterMat;

  // Landmarks -----------------------------------------------------------------
  const landmarkPlaceholders = new Map<string, THREE.Group>();
  // The painting has its own bank, hall and towers.
  for (const l of terrace ? [] : LANDMARKS) {
    const ph = placeholderLandmark(l.id);
    inkOutline(ph, 0.12);
    anchor(`landmark_${l.id}`).add(ph);
    landmarkPlaceholders.set(l.id, ph);
  }

  // Institution props ---------------------------------------------------------
  const props = new Map<string, Prop>();
  for (const [flag, def] of Object.entries(story.flags)) {
    if (def.kind === 'story') continue;
    const holder = new THREE.Group();
    const ph = placeholderProp(def.kind);
    inkOutline(ph);
    holder.add(ph);
    holder.visible = false;
    holder.scale.setScalar(0.001);
    holder.userData.label = def.label;
    anchor(`prop_${flag}`).add(holder);
    props.set(flag, { holder, cur: 0, tgt: 0 });
  }

  // People ------------------------------------------------------------------
  const beamGeo = new THREE.ConeGeometry(2.3, 9, 32, 1, true);
  const contactTex = contactShadowTexture();
  const people: Person[] = story.characters.map((ch, i) => {
    const color = PEOPLE_COLORS[i % PEOPLE_COLORS.length] as string;
    const a = anchor(`char_${ch.id}`);
    const figure = new THREE.Group();
    const hasFigure = findAsset(`figures/${ch.id}`, 'image') !== undefined;
    if (!hasFigure) {
      const ph = placeholderPerson(color);
      inkOutline(ph, 0.04);
      figure.add(ph);
    }
    figure.userData.characterId = ch.id;
    a.add(figure);

    let sprite: Person['sprite'] = null;
    let contact: Person['contact'] = null;
    if (hasFigure) {
      sprite = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.ShaderMaterial({
          vertexShader: cardVert,
          fragmentShader: figureFrag,
          transparent: true,
          depthWrite: false,
          uniforms: {
            uMap: { value: null },
            uLight: { value: new THREE.Color(1, 1, 1) },
            uRimColor: { value: new THREE.Color() },
            uRimDir: { value: new THREE.Vector2(-0.008, 0.004) },
            uRim: { value: 0 },
            uHeld: { value: 0 },
            uFade: { value: 0 },
          },
        }),
      );
      sprite.visible = false; // until the image loads
      sprite.userData.characterId = ch.id;
      sprite.renderOrder = 3;
      a.add(sprite);
      contact = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 0.42),
        new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0 }),
      );
      contact.rotation.x = -Math.PI / 2;
      contact.position.y = 0.01;
      contact.renderOrder = 1;
      a.add(contact);
    }

    const cardMat = new THREE.ShaderMaterial({
      vertexShader: cardVert,
      fragmentShader: cardFrag,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMap: { value: initialsTexture(ch.name, color) },
        uRimColor: { value: new THREE.Color('#ffd27a') },
        uRim: { value: 0 },
        uHeld: { value: 0 },
        uFade: { value: 1 },
        uTime: { value: 0 },
      },
    });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), cardMat);
    card.position.y = CHARACTER_HEIGHT + 0.85;
    card.userData.characterId = ch.id;
    card.renderOrder = 2;
    a.add(card);

    const spot = new THREE.SpotLight('#ffe6b0', 0, 22, 0.36, 0.65, 1.6);
    spot.position.set(0, 9, 1.5);
    spot.target.position.set(0, 0.8, 0);
    a.add(spot, spot.target);

    const beam = new THREE.Mesh(
      beamGeo,
      new THREE.ShaderMaterial({
        vertexShader: beamVert,
        fragmentShader: beamFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uColor: { value: new THREE.Color('#ffe6b0') }, uIntensity: { value: 0 } },
      }),
    );
    beam.position.set(0, 4.5, 0.75);
    beam.rotation.x = Math.atan2(-1.5, 9) * -1;
    beam.visible = false;
    a.add(beam);

    // On the terrace nobody stands there until their arc comes up.
    const fade = terrace ? 0 : 1;
    return {
      id: ch.id,
      anchor: a,
      figure,
      card,
      sprite,
      contact,
      spot,
      beam,
      cur: { rim: 0, held: 0, fade, x: 0 },
      tgt: { rim: 0, held: 0, fade, x: 0 },
    };
  });

  // Searchlights --------------------------------------------------------------
  const searchMat = new THREE.ShaderMaterial({
    vertexShader: beamVert,
    fragmentShader: beamFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color('#dfe9ff') }, uIntensity: { value: 0 } },
  });
  const searchGeo = new THREE.ConeGeometry(5, 46, 32, 1, true);
  const searchlights = [0, 1].map((i) => {
    const pivot = new THREE.Group();
    const cone = new THREE.Mesh(searchGeo, searchMat);
    cone.position.y = -23; // apex at the pivot
    pivot.add(cone);
    pivot.userData.phase = i * 2.1;
    anchor(`searchlight_${i}`).add(pivot);
    return pivot;
  });

  // Fire ----------------------------------------------------------------------
  const fireMat = new THREE.ShaderMaterial({
    vertexShader: fireVert,
    fragmentShader: fireFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } },
  });
  const fire = new THREE.Points(new THREE.BufferGeometry(), fireMat);
  fire.frustumCulled = false;
  scene.add(fire);
  const fireLights = [0, 1, 2].map(() => {
    const l = new THREE.PointLight('#ff6a2a', 0, 35, 2);
    scene.add(l);
    return l;
  });

  function buildFire(spots: THREE.Vector3[]): void {
    const pos: number[] = [];
    const seed: number[] = [];
    let s = 1;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (const p of spots) {
      for (let i = 0; i < EMBERS_PER_FIRE; i++) {
        pos.push(p.x + (rnd() - 0.5) * 3, p.y + 0.2, p.z + (rnd() - 0.5) * 3);
        seed.push(rnd());
      }
    }
    fire.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    fire.geometry = g;
    spots.slice(0, fireLights.length).forEach((p, i) => fireLights[i]?.position.set(p.x, p.y + 3, p.z));
  }
  // Burn roofs just behind the square, where the camera can see them. From the
  // terrace the town lies below and beyond, so the fires sit below its edge.
  if (terrace) {
    buildFire([
      [-17, -3.2, -30], [-9, -4.4, -28], [-2, -2.2, -33], [5, -3.8, -29],
      [12, -1.6, -34], [18, -4.2, -31], [-13, -1.2, -36], [8, -0.8, -38],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  } else buildFire(
    [...rig.rooftops]
      .filter((p) => p.z < -26 && p.z > -50 && Math.abs(p.x) < 0.5 * (26 - p.z))
      .sort((p, q) => Math.hypot(p.x, p.z + 36) - Math.hypot(q.x, q.z + 36))
      .slice(0, FIRE_SPOTS),
  );

  // Post-processing -----------------------------------------------------------
  // No MSAA on the composer target: three discards the multisampled buffer after
  // resolving it, so the bloom pass would blend onto nothing. FXAA runs instead.
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.55, 0.88);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new FXAAPass());
  const grade = new ShaderPass({
    vertexShader: gradeVert,
    fragmentShader: `${common}\n${gradeFrag}`,
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uSaturation: { value: 1 },
      uContrast: { value: 1 },
      uTint: { value: new THREE.Color(1, 1, 1) },
      uTintAmount: { value: 0 },
      uVignette: { value: 0.35 },
      uGrain: { value: 0.03 },
      uGlitch: { value: 0 },
      uAberration: { value: 0.0015 },
      uCracks: { value: 0 },
    },
  });
  composer.addPass(grade);
  const gu = grade.uniforms as Record<string, THREE.IUniform>;

  // State ---------------------------------------------------------------------
  let view: StageView | null = null;
  let cur: Mood | null = null;
  let tgt: Mood | null = null;
  let time = 0;
  let last = performance.now();
  let disposed = false;
  const mixers: THREE.AnimationMixer[] = [];
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reducedQuery.matches;
  let onScreen = true;

  // Scratch objects.
  const pal = { zenith: new THREE.Color(), horizon: new THREE.Color(), sun: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), paint: new THREE.Color() };
  const figureLight = new THREE.Color();
  const spotWarm = new THREE.Color('#ffe2b4');
  const camWorld = new THREE.Vector3();
  const anchorWorld = new THREE.Vector3();
  const sunDir = new THREE.Vector3();
  const moonDir = new THREE.Vector3(0.35, 0.8, -0.5).normalize();
  const camPos = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  const smokeColor = new THREE.Color('#3a3634');

  function samplePalette(t: number): { sunI: number; hemiI: number; day: number } {
    let i = 0;
    while (i < PALETTE.length - 2 && t > (PALETTE[i + 1] as PaletteKey).t) i++;
    const a = PALETTE[i] as PaletteKey;
    const b = PALETTE[i + 1] as PaletteKey;
    const ca = PALETTE_COLORS[i] as (typeof PALETTE_COLORS)[number];
    const cb = PALETTE_COLORS[i + 1] as (typeof PALETTE_COLORS)[number];
    const k = smoothstep(a.t, b.t, t);
    for (const key of ['zenith', 'horizon', 'sun', 'hemiSky', 'hemiGround', 'paint'] as const) pal[key].copy(ca[key]).lerp(cb[key], k);
    return { sunI: a.sunI + (b.sunI - a.sunI) * k, hemiI: a.hemiI + (b.hemiI - a.hemiI) * k, day: a.day + (b.day - a.day) * k };
  }

  /** Push the current mood into lights, materials and uniforms. */
  function apply(dt: number): void {
    if (!cur || !view) return;
    const m = cur;
    const p = samplePalette(m.tod);
    const night = smoothstep(0.68, 0.9, m.tod) + (1 - smoothstep(0, 0.1, m.tod)) * 0.3;

    // Sun arcs across the sky through the acts; the moon takes over at night.
    const a = Math.PI * (0.06 + 0.88 * Math.min(1, m.tod / 0.8));
    sunDir.set(-Math.cos(a), Math.sin(a) * 0.85 + 0.05, -0.45).normalize();
    sunDir.lerp(moonDir, smoothstep(0.8, 0.88, m.tod)).normalize();

    const storm = Math.min(1, (1 - m.stability) * 0.65 + m.smoke);
    camTarget.copy(anchor('target').getWorldPosition(new THREE.Vector3()));
    sun.position.copy(camTarget).addScaledVector(sunDir, 80);
    sun.target.position.copy(camTarget);
    sun.color.copy(pal.sun);
    sun.intensity = p.sunI * (1 - storm * 0.55);
    hemi.color.copy(pal.hemiSky);
    hemi.groundColor.copy(pal.hemiGround);
    hemi.intensity = p.hemiI * (scene.environment ? 0.45 : 1);
    // The lamp is over the square; on the terrace it is right overhead, so much dimmer.
    lamp.intensity = night * (terrace ? 22 : 160) * (0.4 + 0.6 * m.prosperity) * (1 - m.windowsOut * 0.7);

    const su = skyMat.uniforms;
    (su.uZenith?.value as THREE.Color).copy(pal.zenith);
    (su.uHorizon?.value as THREE.Color).copy(pal.horizon);
    (su.uSunColor?.value as THREE.Color).copy(pal.sun);
    (su.uSunDir?.value as THREE.Vector3).copy(sunDir);
    (su.uTint?.value as THREE.Color).setRGB(m.tintR, m.tintG, m.tintB);
    if (su.uDay) su.uDay.value = p.day;
    if (su.uStorm) su.uStorm.value = storm;
    if (su.uTintAmount) su.uTintAmount.value = m.tintAmt * 0.6;
    if (su.uTime) su.uTime.value = time;

    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(pal.horizon).multiplyScalar(0.85).lerp(smokeColor, m.smoke * 0.6);
    fog.density = 0.0035 + (1 - m.stability) * 0.005 + m.smoke * 0.012;

    const wu = waterMat.uniforms;
    (wu.uColor?.value as THREE.Color).setRGB(m.riverR, m.riverG, m.riverB);
    (wu.uSky?.value as THREE.Color).copy(pal.horizon);
    (wu.uSunColor?.value as THREE.Color).copy(pal.sun);
    (wu.uSunDir?.value as THREE.Vector3).copy(sunDir);
    if (wu.uTime) wu.uTime.value = time;

    // Lit windows: more at night, more in a prosperous city, none in a blackout.
    let windows = (0.12 + night) * (0.2 + 1.3 * m.prosperity) * (1 - m.windowsOut);
    if (m.glitch > 0.05 && Math.random() < m.glitch * 0.25) windows *= 0.15;
    rig.buildings.material.emissiveIntensity = windows;

    // The painting: same light, sky, windows, smoke, fire and river as the 3D city.
    if (terrace) {
      const bu = backdropMat.uniforms;
      (bu.uLight?.value as THREE.Color).copy(pal.paint).multiplyScalar(1 - storm * 0.3);
      (bu.uZenith?.value as THREE.Color).copy(pal.zenith);
      (bu.uHorizon?.value as THREE.Color).copy(pal.horizon);
      (bu.uSmokeColor?.value as THREE.Color).copy(smokeColor).lerp(pal.horizon, 0.25);
      (bu.uRiver?.value as THREE.Color).setRGB(m.riverR, m.riverG, m.riverB);
      if (bu.uNight) bu.uNight.value = night;
      if (bu.uWindows) bu.uWindows.value = Math.min(1, windows * 0.8);
      if (bu.uSmoke) bu.uSmoke.value = Math.min(1, m.smoke + (1 - m.stability) * 0.25);
      if (bu.uFire) bu.uFire.value = m.fire;
      if (bu.uRiverAmount) bu.uRiverAmount.value = m.riverAmt;
      if (bu.uTime) bu.uTime.value = time;
      // Cover-fit the painting, a little zoomed so it can drift slowly.
      const aspect = camera.aspect;
      const sx = aspect > backdropAspect ? 1 : aspect / backdropAspect;
      const sy = aspect > backdropAspect ? backdropAspect / aspect : 1;
      const scale = bu.uScale?.value as THREE.Vector2;
      scale.set(sx / BACKDROP_ZOOM, sy / BACKDROP_ZOOM);
      const drift = reduced ? 0 : 1;
      const cx = BACKDROP_FOCUS.x + Math.sin(time * 0.021) * (1 - scale.x) * 0.35 * drift;
      const cy = BACKDROP_FOCUS.y + Math.sin(time * 0.016 + 1) * (1 - scale.y) * 0.25 * drift;
      (bu.uCenter?.value as THREE.Vector2).set(
        THREE.MathUtils.clamp(cx, scale.x / 2, 1 - scale.x / 2),
        THREE.MathUtils.clamp(cy, scale.y / 2, 1 - scale.y / 2),
      );
    }
    // Figures take the painting's light, with a warm spot on them after dark.
    figureLight.copy(pal.paint).lerp(spotWarm, night * 0.6);

    // Camera grid.
    const poleScale = (rig.cameraPoles.userData.baseScale as number | undefined) ?? 1;
    rig.cameraPoles.visible = m.camGrid > 0.02;
    rig.cameraPoles.scale.set(poleScale, poleScale * Math.max(0.001, m.camGrid), poleScale);
    rig.cameraLights.emissiveIntensity = m.camGrid * (reduced || Math.sin(time * 4) > 0 ? 7 : 0.5);

    // Institutions rise out of the ground when built.
    for (const pr of props.values()) {
      pr.cur += (pr.tgt - pr.cur) * (reduced ? 1 : 1 - Math.exp(-dt * 3));
      pr.holder.visible = pr.cur > 0.01;
      const s = pr.cur;
      const back = 1 + 2.2 * (s - 1) ** 3 + 1.2 * (s - 1) ** 2; // ease-out-back
      pr.holder.scale.setScalar(Math.max(0.001, back));
    }

    // People: spotlight, rim, custody, absence.
    camera.getWorldPosition(camWorld);
    for (const person of people) {
      for (const k of ['rim', 'held', 'fade', 'x'] as const) {
        person.cur[k] += (person.tgt[k] - person.cur[k]) * (reduced ? 1 : 1 - Math.exp(-dt * 3));
      }
      const { rim, held, fade } = person.cur;
      if (terrace) {
        // Step up into place: rise a little and settle as they fade in.
        person.anchor.position.set(person.cur.x, -(1 - fade) * 0.12, 0);
        person.anchor.rotation.set(0, 0, 0);
      }
      if (person.sprite) {
        const fu = person.sprite.material.uniforms;
        if (fu.uFade) fu.uFade.value = fade;
        if (fu.uHeld) fu.uHeld.value = held;
        if (fu.uRim) fu.uRim.value = 0.5 + rim * 0.6;
        (fu.uLight?.value as THREE.Color).copy(figureLight);
        (fu.uRimColor?.value as THREE.Color).copy(pal.sun).multiplyScalar(0.7 + night * 0.5);
        person.sprite.visible = fade > 0.01 && fu.uMap?.value !== null;
        // Turn to face the camera, about the vertical axis only.
        person.anchor.getWorldPosition(anchorWorld);
        person.sprite.rotation.y = Math.atan2(camWorld.x - anchorWorld.x, camWorld.z - anchorWorld.z) - person.anchor.rotation.y;
      }
      if (person.contact) {
        person.contact.material.opacity = fade * (0.85 - night * 0.3);
        person.contact.visible = fade > 0.01;
      }
      // On the terrace the figures are unlit cutouts: a spot would only burn a hole in the floor.
      person.spot.intensity = terrace ? 0 : rim * SPOT_INTENSITY * (0.35 + 0.65 * night);
      person.beam.visible = rim > 0.01;
      const bu = person.beam.material.uniforms;
      if (bu.uIntensity) bu.uIntensity.value = rim * (0.08 + 0.3 * night);
      const cu = person.card.material.uniforms;
      if (cu.uRim) cu.uRim.value = rim;
      if (cu.uHeld) cu.uHeld.value = held;
      if (cu.uFade) cu.uFade.value = fade;
      if (cu.uTime) cu.uTime.value = time;
      person.figure.visible = fade > 0.02;
      person.figure.scale.setScalar(Math.max(0.001, fade));
      // On the terrace a figure speaks for itself; elsewhere the card names them from afar.
      person.card.visible = fade > 0.02 && !(terrace && person.sprite);
      person.card.position.y = CHARACTER_HEIGHT + 0.85 + (reduced ? 0 : Math.sin(time * 1.3 + person.anchor.id) * 0.06) + rim * 0.15;
      person.card.quaternion.copy(camera.quaternion);
      // Cards are children of rotated anchors: undo the anchor's rotation.
      const parentQ = person.anchor.getWorldQuaternion(new THREE.Quaternion()).invert();
      person.card.quaternion.premultiply(parentQ);
    }

    // Searchlights sweep the sky.
    if (searchMat.uniforms.uIntensity) searchMat.uniforms.uIntensity.value = m.search * (0.3 + 0.5 * night);
    for (const s of searchlights) {
      s.visible = m.search > 0.02;
      const ph = s.userData.phase as number;
      s.rotation.set(0.75 + Math.sin(time * 0.31 + ph) * 0.25, time * 0.4 + ph, 0, 'YXZ');
    }

    // Fire.
    if (fireMat.uniforms.uTime) fireMat.uniforms.uTime.value = time;
    if (fireMat.uniforms.uIntensity) fireMat.uniforms.uIntensity.value = m.fire;
    fire.visible = m.fire > 0.01;
    fireLights.forEach((l, i) => {
      const flicker = reduced ? 1 : 0.75 + 0.25 * Math.sin(time * 13 + i * 2) * Math.sin(time * 7.3 + i);
      l.intensity = m.fire * 420 * flicker;
    });

    // Train runs while the city is stable enough.
    rig.train.position.x += dt * 7 * (0.3 + 0.7 * m.stability);
    if (rig.train.position.x > 80) rig.train.position.x = -100;

    // Camera: slow sway, a tremor during fire.
    const base = anchor('camera').getWorldPosition(new THREE.Vector3());
    const sway = reduced ? 0 : Math.sin(time * 0.07) * 0.035;
    camPos.copy(base).sub(camTarget).applyAxisAngle(THREE.Object3D.DEFAULT_UP, sway).add(camTarget);
    if (!reduced && m.fire > 0.05) camPos.add(new THREE.Vector3(Math.sin(time * 31), Math.sin(time * 27), 0).multiplyScalar(m.fire * 0.04));
    camera.position.copy(camPos);
    camera.lookAt(camTarget);

    bloom.strength = 0.35 + night * 0.45 + m.fire * 0.4;
    // The painting's whites sit at 1.0: only lights brighter than that should glow.
    bloom.threshold = terrace ? 1 : 0.88;
    if (gu.uTime) gu.uTime.value = time;
    if (gu.uSaturation) gu.uSaturation.value = 1 + m.crops * 0.18 - m.desat * 0.7 - (1 - m.prosperity) * 0.15;
    if (gu.uContrast) gu.uContrast.value = 1.02 + m.control * 0.1 + m.glitch * 0.1;
    (gu.uTint?.value as THREE.Color).setRGB(m.tintR, m.tintG, m.tintB);
    if (gu.uTintAmount) gu.uTintAmount.value = m.tintAmt;
    if (gu.uVignette) gu.uVignette.value = 0.3 + m.control * 0.35 + (view.finished ? 0.1 : 0);
    if (gu.uGrain) gu.uGrain.value = reduced ? 0 : 0.025 + m.smoke * 0.03;
    if (gu.uGlitch) gu.uGlitch.value = reduced ? m.glitch * 0.3 : m.glitch;
    if (gu.uAberration) gu.uAberration.value = 0.0012 + m.control * 0.0025;
    if (gu.uCracks) gu.uCracks.value = m.cracks;

    for (const mixer of mixers) mixer.update(reduced ? 0 : dt);
  }

  function frame(): void {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;
    if (cur && tgt) {
      const k = reduced ? 1 : 1 - Math.exp(-dt * EASE);
      for (const key of MOOD_KEYS) cur[key] += (tgt[key] - cur[key]) * k;
    }
    apply(dt);
    composer.render(dt);
  }

  /** Animate only while visible and motion is welcome; otherwise draw single frames. */
  function syncLoop(): void {
    const animate = onScreen && !document.hidden && !reduced && !disposed;
    last = performance.now();
    renderer.setAnimationLoop(animate ? frame : null);
    if (!animate && !disposed) requestAnimationFrame(frame);
  }
  const requestRender = () => {
    if (reduced || !onScreen) requestAnimationFrame(frame);
  };

  // Sizing --------------------------------------------------------------------
  function resize(): void {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w, h);
    const aspect = w / h;
    camera.aspect = aspect;
    // Keep ~75° horizontally so the whole square fits on narrow screens.
    const vfov = (2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(37.5)) / aspect) * 180) / Math.PI;
    camera.fov = THREE.MathUtils.clamp(vfov, 24, 58);
    camera.updateProjectionMatrix();
    // On the terrace, keep the figures the same share of the frame's height.
    if (terrace) {
      const camZ = terraceCameraZ(camera.fov);
      anchor('camera').position.z = camZ;
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      placeTerraceProps(rig, story, (z) => (camZ - z) * tanHalf * aspect);
    }
    const pr = renderer.getPixelRatio();
    (gu.uResolution?.value as THREE.Vector2).set(w * pr, h * pr);
    if (fireMat.uniforms.uPixelRatio) fireMat.uniforms.uPixelRatio.value = pr;
    requestRender();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver((entries) => {
    onScreen = entries.some((e) => e.isIntersecting);
    syncLoop();
  });
  io.observe(host);
  const onVisibility = () => syncLoop();
  document.addEventListener('visibilitychange', onVisibility);
  const onReduced = () => {
    reduced = reducedQuery.matches;
    syncLoop();
  };
  reducedQuery.addEventListener('change', onReduced);

  // Hover: who is that? ------------------------------------------------------
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pickables = () => people.flatMap((p) => (p.sprite ? [p.figure, p.card, p.sprite] : [p.figure, p.card]));
  const onMove = (e: PointerEvent) => {
    if (!view) return;
    const r = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(pickables(), true).find((h) => h.object.visible);
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && !o.userData.characterId) o = o.parent;
    const ch = o ? view.characters.find((c) => c.id === o?.userData.characterId) : undefined;
    renderer.domElement.style.cursor = ch ? 'help' : '';
    if (!ch) return hideTooltip();
    showTooltip(e.clientX, e.clientY, ch.name, [
      { label: ch.role },
      { label: ch.status },
      ...(ch.involved ? [{ label: 'In the arc you are deciding' }] : []),
    ]);
  };
  const onLeave = () => hideTooltip();
  renderer.domElement.addEventListener('pointermove', onMove);
  renderer.domElement.addEventListener('pointerleave', onLeave);

  // Assets --------------------------------------------------------------------
  const warn = (slot: string) => (err: unknown) => console.warn(`[stage] could not load ${slot}; keeping the placeholder.`, err);
  const replaceChildren = (holder: THREE.Object3D, next: THREE.Object3D) => {
    for (const c of [...holder.children]) {
      holder.remove(c);
      disposeTree(c);
    }
    holder.add(next);
  };
  const playIdle = (gltf: GLTF, obj: THREE.Object3D) => {
    const clip = gltf.animations[0];
    if (!clip) return;
    const mixer = new THREE.AnimationMixer(obj);
    mixer.clipAction(clip).play();
    mixers.push(mixer);
  };

  for (const person of people) {
    const ch = story.characterById.get(person.id);
    const portrait = findAsset(`characters/${person.id}`, 'image');
    if (portrait) {
      textureLoader
        .loadAsync(portrait)
        .then((tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          const u = person.card.material.uniforms.uMap;
          if (u) {
            (u.value as THREE.Texture | null)?.dispose();
            u.value = tex;
          }
          requestRender();
        })
        .catch(warn(`characters/${person.id} (portrait)`));
    }
    const figureUrl = findAsset(`figures/${person.id}`, 'image');
    const sprite = person.sprite;
    if (figureUrl && sprite) {
      textureLoader
        .loadAsync(figureUrl)
        .then((tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          const img = tex.image as { width: number; height: number };
          const w = FIGURE_HEIGHT * (img.width / Math.max(1, img.height));
          sprite.geometry.dispose();
          sprite.geometry = new THREE.PlaneGeometry(w, FIGURE_HEIGHT);
          sprite.position.y = FIGURE_HEIGHT / 2;
          const u = sprite.material.uniforms;
          if (u.uMap) u.uMap.value = tex;
          // Rim width: about 5 px of the image, whatever its size.
          (u.uRimDir?.value as THREE.Vector2).set(-5 / img.width, 3 / img.height);
          requestRender();
        })
        .catch(warn(`figures/${person.id}`));
    }
    const model = findAsset(`characters/${person.id}`, 'model');
    if (model) {
      loadModel(model)
        .then((gltf) => {
          shadows(gltf.scene);
          replaceChildren(person.figure, fitHeight(gltf.scene, CHARACTER_HEIGHT));
          playIdle(gltf, gltf.scene);
          requestRender();
        })
        .catch(warn(`characters/${ch?.id ?? person.id} (model)`));
    }
  }

  for (const [flag, prop] of props) {
    const url = findAsset(`props/${flag}`, 'model');
    if (!url) continue;
    loadModel(url)
      .then((gltf) => {
        shadows(gltf.scene);
        replaceChildren(prop.holder, fitBox(gltf.scene, PROP_BOX));
        playIdle(gltf, gltf.scene);
        requestRender();
      })
      .catch(warn(`props/${flag}`));
  }

  const loadLandmark = (id: string, url: string) =>
    loadModel(url)
      .then((gltf) => {
        shadows(gltf.scene);
        const ph = landmarkPlaceholders.get(id);
        if (ph) replaceChildren(ph, gltf.scene);
        playIdle(gltf, gltf.scene);
        requestRender();
      })
      .catch(warn(`landmarks/${id}`));
  for (const l of LANDMARKS) {
    const url = findAsset(`landmarks/${l.id}`, 'model');
    if (url) void loadLandmark(l.id, url);
  }

  if (backdropUrl) {
    textureLoader
      .loadAsync(backdropUrl)
      .then((tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.anisotropy = 4;
        const img = tex.image as { width: number; height: number };
        backdropAspect = img.width / Math.max(1, img.height);
        const u = backdropMat.uniforms;
        if (u.uMap) u.uMap.value = tex;
        if (u.uLoaded) u.uLoaded.value = 1;
        requestRender();
      })
      .catch(warn('backdrop/city'));
  }

  const groundUrl = findAsset('textures/ground', 'image');
  if (groundUrl) {
    textureLoader
      .loadAsync(groundUrl)
      .then((tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(28, 28);
        tex.anisotropy = 8;
        rig.ground.material.map = tex;
        rig.ground.material.color.set('#ffffff');
        rig.ground.material.needsUpdate = true;
        requestRender();
      })
      .catch(warn('textures/ground'));
  }

  const cityUrl = findAsset('city/city', 'model');
  if (cityUrl) {
    loadModel(cityUrl)
      .then((gltf) => {
        const city = gltf.scene;
        shadows(city);
        cityRoot.add(city);
        city.updateMatrixWorld(true);
        rig.procedural.visible = false;
        // Landmarks without their own file are assumed to be part of the city model.
        for (const l of LANDMARKS) if (!findAsset(`landmarks/${l.id}`, 'model')) landmarkPlaceholders.get(l.id)?.removeFromParent();
        // Move our anchors to the city's anchor_* empties.
        const fires: THREE.Vector3[] = [];
        city.traverse((o) => {
          if (!o.name.startsWith('anchor_')) return;
          const id = o.name.slice('anchor_'.length);
          if (id.startsWith('fire')) {
            fires.push(o.getWorldPosition(new THREE.Vector3()));
            return;
          }
          const target = rig.anchors.get(id);
          if (!target) return;
          o.matrixWorld.decompose(target.position, target.quaternion, new THREE.Vector3());
        });
        if (fires.length) buildFire(fires);
        // A mesh named "river" gets the water shader (and can turn red).
        const r = city.getObjectByName('river');
        if (r instanceof THREE.Mesh) {
          rig.river.visible = false;
          r.material = waterMat;
        }
        playIdle(gltf, city);
        requestRender();
      })
      .catch(warn('city/city'));
  }

  const envCache = new Map<string, Promise<THREE.Texture>>();
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envUrl: string | undefined;
  function updateEnv(actId: string): void {
    const url = findAsset(`env/${actId}`, 'env') ?? findAsset('env/default', 'env');
    if (url === envUrl) return;
    envUrl = url;
    if (!url) {
      scene.environment = null;
      return;
    }
    if (!envCache.has(url)) {
      envCache.set(
        url,
        hdrLoader.loadAsync(url).then((hdr) => {
          const tex = pmrem.fromEquirectangular(hdr).texture;
          hdr.dispose();
          return tex;
        }),
      );
    }
    envCache
      .get(url)
      ?.then((tex) => {
        if (envUrl !== url || disposed) return;
        scene.environment = tex;
        scene.environmentIntensity = 0.7;
        requestRender();
      })
      .catch(warn(`env/${actId}`));
  }

  resize();
  syncLoop();

  // Dev only: poke at the scene from the console, e.g. __stage.grade.enabled = false.
  if (import.meta.env.DEV) Object.assign(window, { __stage: { scene, camera, renderer, composer, bloom, grade, rig, get mood() { return cur; }, get target() { return tgt; } } });

  return {
    update(next: StageView) {
      if (disposed) return;
      view = next;
      tgt = moodFrom(next);
      if (!cur) cur = { ...tgt };
      if (reduced) cur = { ...tgt };
      const present = new Set(next.institutions.map((i) => i.flag));
      for (const [flag, pr] of props) pr.tgt = present.has(flag) ? 1 : 0;
      // On the terrace only the arc's cast stands there, side by side.
      const lineup = next.characters.filter((c) => c.involved && c.presence !== 'gone');
      for (const person of people) {
        const c = next.characters.find((x) => x.id === person.id);
        person.tgt.rim = c?.involved ? 1 : 0;
        person.tgt.held = c?.presence === 'held' ? 1 : 0;
        if (terrace) {
          const i = lineup.findIndex((x) => x.id === person.id);
          person.tgt.fade = i >= 0 ? 1 : 0;
          if (i >= 0) person.tgt.x = lineupX(i, lineup.length);
          // Someone stepping on comes in at their spot, not sliding across from their last one.
          if (person.cur.fade < 0.05) person.cur.x = person.tgt.x;
        } else {
          person.tgt.fade = c?.presence === 'gone' ? 0 : 1;
        }
      }
      updateEnv(next.actId);
      requestRender();
    },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      reducedQuery.removeEventListener('change', onReduced);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerleave', onLeave);
      for (const p of envCache.values()) void p.then((t) => t.dispose()).catch(() => undefined);
      pmrem.dispose();
      disposeTree(scene);
      beamGeo.dispose();
      contactTex.dispose();
      searchGeo.dispose();
      composer.dispose();
      rt.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

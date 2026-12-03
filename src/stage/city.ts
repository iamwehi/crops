import * as THREE from 'three';
import type { Story } from '../engine/story';
import { mulberry32 } from '../engine/rng';
import { LANDMARKS } from './assets';

/**
 * The procedural placeholder city, and the anchor points everything else is
 * placed on. Every anchor is an Object3D named `anchor_<id>`; a city.glb can
 * define the same names to move them (see ASSETS.md).
 *
 * Units are metres. The camera looks from +z toward -z; +x is to the right.
 */

export const RIVER_Z = -22;
export const RIVER_WIDTH = 7;
export const RAIL_Z = -30;
export const CHARACTER_HEIGHT = 1.75;

export interface CityRig {
  /** Procedural ground, plaza and buildings: hidden when city.glb loads. */
  procedural: THREE.Group;
  ground: THREE.Mesh<THREE.CircleGeometry, THREE.MeshToonMaterial>;
  river: THREE.Mesh;
  buildings: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshToonMaterial>;
  /** Roof tops: where catastrophe fires burn. */
  rooftops: THREE.Vector3[];
  /** Camera poles that go up with the camera grid. */
  cameraPoles: THREE.Group;
  /** Red blinking lights on top of the poles. */
  cameraLights: THREE.MeshToonMaterial;
  train: THREE.Group;
  /** anchor_<id> -> object. Ids: camera, target, char_<id>, prop_<flag>, landmark_<id>, searchlight_<n>. */
  anchors: Map<string, THREE.Object3D>;
}

function anchor(rig: Pick<CityRig, 'anchors'>, parent: THREE.Object3D, id: string, x: number, z: number, y = 0, rotY = 0): THREE.Object3D {
  const o = new THREE.Object3D();
  o.name = `anchor_${id}`;
  o.position.set(x, y, z);
  o.rotation.y = rotY;
  parent.add(o);
  rig.anchors.set(id, o);
  return o;
}

/** A face of windows: a colour map and a matching emissive map (lit windows). */
function windowTextures(rand: () => number): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const W = 64;
  const H = 128;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const colour = make();
  const glow = make();
  const cc = colour.getContext('2d');
  const gc = glow.getContext('2d');
  if (cc && gc) {
    cc.fillStyle = '#b9b2a6';
    cc.fillRect(0, 0, W, H);
    gc.fillStyle = '#000';
    gc.fillRect(0, 0, W, H);
    for (let y = 6; y < H - 6; y += 12) {
      for (let x = 5; x < W - 5; x += 11) {
        cc.fillStyle = '#3d4552';
        cc.fillRect(x, y, 6, 7);
        if (rand() < 0.45) {
          gc.fillStyle = rand() < 0.8 ? '#ffd9a0' : '#bfe0ff';
          gc.fillRect(x, y, 6, 7);
        }
      }
    }
  }
  const map = new THREE.CanvasTexture(colour);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissive = new THREE.CanvasTexture(glow);
  emissive.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, emissive]) {
    t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = true;
  }
  return { map, emissive };
}

/** Where the six (or however many) characters stand: a shallow arc facing the camera. */
export function characterSpot(i: number, n: number): { x: number; z: number } {
  const x = (i - (n - 1) / 2) * 3;
  return { x, z: 0.5 - (x * x) / 30 };
}

/** Institution props stand on a ring behind the characters: tools on the left, safeguards on the right. */
export function propSpot(index: number, count: number, kind: 'tool' | 'safeguard'): { x: number; z: number; rotY: number } {
  const r = 12.5;
  const span = Math.PI / 2 - 0.12;
  const start = kind === 'tool' ? Math.PI + 0.08 : 1.5 * Math.PI + 0.04;
  const a = start + (count > 1 ? (index / (count - 1)) * span : span / 2);
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r - 1;
  return { x, z, rotY: Math.atan2(-x, -1 - z) };
}

const LANDMARK_SPOTS: Record<string, { x: number; z: number; rotY: number }> = {
  bank: { x: -19, z: -4, rotY: Math.PI / 2.6 },
  hall: { x: 0, z: -16, rotY: 0 },
  tower: { x: 28, z: -34, rotY: 0 },
  castellan: { x: -27, z: -33, rotY: 0.3 },
  station: { x: 15, z: RAIL_Z + 4.5, rotY: 0 },
};

let ramp: THREE.DataTexture | null = null;

/** Three-step light ramp: the painted backdrop is cel-shaded, so the 3D is too. */
export function toonRamp(): THREE.DataTexture {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([105, 185, 255]), 3, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.generateMipmaps = false;
    ramp.needsUpdate = true;
  }
  return ramp;
}

function std(color: THREE.ColorRepresentation, extra: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...extra });
}

const INK = new THREE.MeshBasicMaterial({ color: '#2b2219', side: THREE.BackSide });

/**
 * Ink outlines like the painting's line art: an inverted hull, a slightly
 * larger back-face copy of each mesh drawn in dark brown. Wireframes and
 * glowing parts are left alone.
 */
export function inkOutline(root: THREE.Object3D, width = 0.05): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.ink) return;
    const m = o.material as THREE.Material & { wireframe?: boolean; emissiveIntensity?: number };
    if (m.wireframe || (m.emissiveIntensity ?? 0) > 0) return;
    meshes.push(o);
  });
  for (const mesh of meshes) {
    mesh.geometry.computeBoundingBox();
    const size = mesh.geometry.boundingBox?.getSize(new THREE.Vector3()) ?? new THREE.Vector3(1, 1, 1);
    const hull = new THREE.Mesh(mesh.geometry, INK);
    hull.userData.ink = true;
    hull.scale.set(1 + width / Math.max(size.x, 0.01), 1 + width / Math.max(size.y, 0.01), 1 + width / Math.max(size.z, 0.01));
    hull.raycast = () => undefined;
    hull.castShadow = false;
    mesh.add(hull);
  }
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = h / 2, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

/** Placeholder landmark buildings, recognisable at a glance. */
export function placeholderLandmark(id: string): THREE.Group {
  const g = new THREE.Group();
  const stone = std('#d8d0c0');
  switch (id) {
    case 'bank': {
      g.add(box(9, 5.5, 6, stone));
      g.add(box(9.6, 0.6, 6.6, std('#bfb6a4'), 0, 5.8));
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0, 5.6, 2, 4, 1), std('#a89c86'));
      roof.position.y = 7.1;
      roof.rotation.y = Math.PI / 4;
      roof.scale.z = 0.7;
      g.add(roof);
      for (let i = 0; i < 6; i++) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 5.2, 12), std('#efe9dd'));
        col.position.set(-3.75 + i * 1.5, 2.6, 3.4);
        g.add(col);
      }
      break;
    }
    case 'hall': {
      g.add(box(12, 7, 7, stone));
      const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std('#6f8f8a'));
      dome.position.y = 7;
      g.add(dome);
      g.add(box(3, 3, 0.3, std('#3a3027'), 0, 1.5, 3.6));
      break;
    }
    case 'tower': {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.9, 26, 6, 1, true), std('#8d8f96', { wireframe: true }));
      mast.position.y = 13;
      g.add(mast);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), std('#300', { emissive: '#ff2a1a', emissiveIntensity: 6 }));
      beacon.position.y = 26.3;
      beacon.name = 'beacon';
      g.add(beacon);
      break;
    }
    case 'castellan': {
      g.add(box(7, 30, 7, std('#1b1f26')));
      for (let y = 4; y < 30; y += 4) g.add(box(7.05, 0.12, 7.05, std('#000', { emissive: '#36c4ff', emissiveIntensity: 2.5 }), 0, y));
      break;
    }
    case 'station': {
      g.add(box(14, 4, 4, std('#a76f4f')));
      g.add(box(15, 0.4, 5.5, std('#4a4f57'), 0, 4.2));
      break;
    }
    default:
      g.add(box(4, 4, 4, stone));
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

/** Placeholder prop for an institution: a dark obelisk with a red band (tool) or a white pillar with a teal halo (safeguard). */
export function placeholderProp(kind: 'tool' | 'safeguard'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'tool') {
    g.add(box(0.8, 2.3, 0.8, std('#454852')));
    g.add(box(0.84, 0.16, 0.84, std('#000', { emissive: '#ff3324', emissiveIntensity: 4 }), 0, 1.7));
  } else {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 2.2, 16), std('#f1eee6'));
    p.position.y = 1.1;
    g.add(p);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 32), std('#000', { emissive: '#2de0c0', emissiveIntensity: 4 }));
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 2.45;
    g.add(halo);
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return g;
}

/** Placeholder person: capsule body and a head, in the character's colour. */
export function placeholderPerson(color: THREE.ColorRepresentation): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.85, 6, 16), std(color));
  body.position.y = 0.3 + 0.85 / 2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 14), std('#e8c9a8'));
  head.position.y = 1.56;
  g.add(body, head);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return g;
}

export function buildCity(story: Story, seed = 7): { rig: CityRig; root: THREE.Group } {
  const rand = mulberry32(seed);
  const root = new THREE.Group();
  root.name = 'city';
  const procedural = new THREE.Group();
  procedural.name = 'procedural';
  root.add(procedural);
  const anchors = new Map<string, THREE.Object3D>();
  const rigBase = { anchors };

  // Ground and plaza.
  const ground = new THREE.Mesh(new THREE.CircleGeometry(110, 64), std('#5d6a55'));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  procedural.add(ground);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(16, 64), std('#c9c1b2'));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.02, -2);
  plaza.receiveShadow = true;
  procedural.add(plaza);

  // River (material is swapped for the water shader by the stage).
  const river = new THREE.Mesh(new THREE.PlaneGeometry(240, RIVER_WIDTH, 1, 1), new THREE.MeshBasicMaterial({ color: '#2d5a78' }));
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, 0.05, RIVER_Z);
  river.name = 'river';
  root.add(river);

  // Railway: two rails and a train that the stage moves along x.
  const steel = std('#6b6f76');
  for (const dz of [-0.6, 0.6]) procedural.add(box(240, 0.12, 0.12, steel, 0, 0.06, RAIL_Z + dz));
  const train = new THREE.Group();
  train.name = 'train';
  const carMat = std('#2f5f8a');
  for (let i = 0; i < 4; i++) train.add(box(5.2, 2.2, 2, carMat, i * 5.6, 1.25, 0));
  train.position.set(-60, 0, RAIL_Z);
  train.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  root.add(train);

  // Buildings, instanced.
  const tex = windowTextures(rand);
  const mat = std('#ffffff', { map: tex.map, emissiveMap: tex.emissive, emissive: '#ffffff', emissiveIntensity: 0 });
  const spots: Array<{ x: number; z: number; w: number; d: number; h: number }> = [];
  const keepOut = Object.values(LANDMARK_SPOTS);
  for (let x = -56; x <= 56; x += 7) {
    for (let z = -63; z <= 26; z += 7) {
      const jx = x + (rand() - 0.5) * 2;
      const jz = z + (rand() - 0.5) * 2;
      if (Math.hypot(jx, jz + 3) < 21) continue; // square + props + hall
      if (Math.abs(jz - RIVER_Z) < RIVER_WIDTH / 2 + 3) continue;
      if (Math.abs(jz - RAIL_Z) < 3.5) continue;
      if (jz > 4 && Math.abs(jx) < 30) continue; // keep the camera's view of the square clear
      if (keepOut.some((l) => Math.hypot(jx - l.x, jz - l.z) < 9)) continue;
      if (rand() < 0.12) continue;
      const far = Math.min(1, Math.hypot(jx, jz) / 60);
      spots.push({ x: jx, z: jz, w: 4 + rand() * 2, d: 4 + rand() * 2, h: 4 + rand() * 8 + far * 10 });
    }
  }
  const buildings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, spots.length);
  buildings.castShadow = true;
  buildings.receiveShadow = true;
  const m = new THREE.Matrix4();
  const tint = new THREE.Color();
  const rooftops: THREE.Vector3[] = [];
  spots.forEach((s, i) => {
    m.compose(new THREE.Vector3(s.x, s.h / 2, s.z), new THREE.Quaternion(), new THREE.Vector3(s.w, s.h, s.d));
    buildings.setMatrixAt(i, m);
    tint.setHSL(0.07 + rand() * 0.06, 0.12 + rand() * 0.12, 0.62 + rand() * 0.2);
    buildings.setColorAt(i, tint);
    rooftops.push(new THREE.Vector3(s.x, s.h, s.z));
  });
  procedural.add(buildings);

  // Anchors.
  anchor(rigBase, root, 'camera', 0, 26, 8);
  anchor(rigBase, root, 'target', 0, -10, 4.2);
  story.characters.forEach((ch, i) => {
    const p = characterSpot(i, story.characters.length);
    anchor(rigBase, root, `char_${ch.id}`, p.x, p.z, 0, -p.x * 0.04);
  });
  for (const kind of ['tool', 'safeguard'] as const) {
    const flags = Object.entries(story.flags).filter(([, d]) => d.kind === kind).map(([f]) => f);
    flags.forEach((flag, i) => {
      const p = propSpot(i, flags.length, kind);
      anchor(rigBase, root, `prop_${flag}`, p.x, p.z, 0, p.rotY);
    });
  }
  for (const l of LANDMARKS) {
    const s = LANDMARK_SPOTS[l.id] ?? { x: 0, z: -40, rotY: 0 };
    anchor(rigBase, root, `landmark_${l.id}`, s.x, s.z, 0, s.rotY);
  }
  anchor(rigBase, root, 'searchlight_0', 28, -34, 25);
  anchor(rigBase, root, 'searchlight_1', -27, -33, 30);

  // Camera poles for the camera grid.
  const cameraPoles = new THREE.Group();
  cameraPoles.name = 'camera-poles';
  const poleMat = std('#3b3e44');
  const cameraLights = std('#200', { emissive: '#ff1a10', emissiveIntensity: 0 });
  const polePositions: Array<[number, number]> = [
    [-9, 6], [9, 6], [-16, -10], [16, -10], [-24, 2], [24, 2], [-6, -20], [7, -26], [-36, -14], [36, -16],
  ];
  for (const [x, z] of polePositions) {
    const pole = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.5, 8), poleMat);
    post.position.y = 2.25;
    const cam = box(0.5, 0.25, 0.25, poleMat, 0.2, 4.5, 0.2);
    cam.rotation.y = Math.atan2(-x, -z + 2);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), cameraLights);
    dot.position.set(0.2, 4.68, 0.2);
    pole.add(post, cam, dot);
    pole.position.set(x, 0, z);
    pole.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    cameraPoles.add(pole);
  }
  cameraPoles.visible = false;
  root.add(cameraPoles);

  return { rig: { procedural, ground, river, buildings, rooftops, cameraPoles, cameraLights, train, anchors }, root };
}

// ---------------------------------------------------------------------------
// Backdrop layout: a rooftop terrace in front of the painted city
// ---------------------------------------------------------------------------

/**
 * The camera looks level at the terrace from in front. Its distance follows the
 * frame's shape (see terraceCameraZ) so the figures always fill the same share
 * of the height: feet near the bottom, heads near the top.
 */
export const TERRACE_TARGET = new THREE.Vector3(0, 0.95, 0);
/** Half the frame's height at the figures, in metres. */
export const TERRACE_HALF_HEIGHT = 1.2;
/** Where the terrace ends and the town below begins. */
export const TERRACE_EDGE_Z = -1.1;

export function terraceCameraZ(vfovDeg: number): number {
  return TERRACE_TARGET.z + TERRACE_HALF_HEIGHT / Math.tan(THREE.MathUtils.degToRad(vfovDeg / 2));
}

/** Flagstones for the terrace floor, in the painting's warm whites. */
function flagstoneTexture(rand: () => number): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#8f8476';
    g.fillRect(0, 0, S, S);
    const rows = 6;
    const h = S / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -h * 0.5 : 0;
      while (x < S) {
        const w = h * (0.9 + rand() * 0.9);
        const l = 78 + rand() * 12;
        g.fillStyle = `hsl(${32 + rand() * 10}, ${14 + rand() * 10}%, ${l}%)`;
        g.fillRect(x + 3, r * h + 3, w - 6, h - 6);
        // A painted highlight along the top edge of each stone.
        g.fillStyle = 'rgba(255,250,240,0.35)';
        g.fillRect(x + 3, r * h + 3, w - 6, 5);
        x += w;
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
/** Props on the terrace are a model of the institution, not a building. */
export const TERRACE_PROP_SCALE = 0.36;

/** X of the i-th of n characters in the arc, centred on the terrace. */
export function lineupX(i: number, n: number): number {
  return (i - (n - 1) / 2) * 1.25;
}

/**
 * Institutions stand on the terrace behind the characters: tools on the left,
 * safeguards on the right, in the outer part of the frame. `halfWidth(z)` is
 * half the visible width at depth z, so the props stay in view on any screen.
 */
export function terraceSpot(index: number, kind: 'tool' | 'safeguard', halfWidth: (z: number) => number): { x: number; z: number; rotY: number } {
  const col = index % 4;
  const row = Math.floor(index / 4);
  const side = kind === 'tool' ? -1 : 1;
  const z = -0.5 - row * 0.22 - col * 0.05;
  const x = side * halfWidth(z) * (0.9 - col * 0.13 - row * 0.065);
  return { x, z, rotY: -side * 0.35 };
}

/** Move the prop anchors for the current frame shape (call on resize). */
export function placeTerraceProps(rig: CityRig, story: Story, halfWidth: (z: number) => number): void {
  for (const kind of ['tool', 'safeguard'] as const) {
    const flags = Object.entries(story.flags).filter(([, d]) => d.kind === kind).map(([f]) => f);
    flags.forEach((flag, i) => {
      const a = rig.anchors.get(`prop_${flag}`);
      if (!a) return;
      const p = terraceSpot(i, kind, halfWidth);
      a.position.set(p.x, 0, p.z);
      a.rotation.set(0, p.rotY, 0);
      a.scale.setScalar(TERRACE_PROP_SCALE);
    });
  }
}

/**
 * Re-place the anchors for the painted backdrop: hides the procedural city and
 * moves the camera, props and searchlights onto and around the terrace. The
 * stage re-places the camera and props whenever the frame changes shape.
 * Characters are placed every frame by the stage (only the arc's cast stands there).
 */
export function useTerraceLayout(rig: CityRig, story: Story): void {
  rig.procedural.visible = false;
  rig.river.visible = false;
  rig.train.visible = false;
  rig.anchors.get('camera')?.position.set(TERRACE_TARGET.x, TERRACE_TARGET.y, terraceCameraZ(35));
  rig.anchors.get('target')?.position.copy(TERRACE_TARGET);

  // The terrace: a flagstone floor that ends in a low stone curb, the town beyond.
  const terrace = new THREE.Group();
  terrace.name = 'terrace';
  const depth = 8;
  const floorTex = flagstoneTexture(mulberry32(11));
  floorTex.repeat.set(9, depth / 2.4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, depth), std('#d9cfbe', { map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = TERRACE_EDGE_Z + depth / 2;
  floor.receiveShadow = true;
  const curb = box(22, 0.16, 0.32, std('#e9e1d2'), 0, 0.08, TERRACE_EDGE_Z + 0.16);
  curb.castShadow = curb.receiveShadow = true;
  inkOutline(curb, 0.03);
  terrace.add(floor, curb);
  rig.procedural.parent?.add(terrace);

  placeTerraceProps(rig, story, () => 3);
  // Searchlights on the far fortress towers, sweeping the sky above the town.
  rig.anchors.get('searchlight_0')?.position.set(-16, 7, -38);
  rig.anchors.get('searchlight_1')?.position.set(19, 8, -42);
  // Camera poles: a few on the terrace and the roofs just beyond it.
  rig.cameraPoles.position.set(0, 0, -1.2);
  rig.cameraPoles.userData.baseScale = 0.2;
}

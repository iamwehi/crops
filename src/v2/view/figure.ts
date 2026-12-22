/**
 * A person on a plate: one drawing on a subdivided quad, animated in the vertex shader
 * (breathing, cloth and hair sway, a walk cycle driven by a small rig) and rim-lit in the
 * fragment shader from the drawing's own alpha edge.
 */
import * as THREE from 'three';
import type { Pt } from '../game/path';
import type { Eyes } from './portrait';

export interface Rig {
  /** Height of the hips as a fraction of the drawing, from the feet. Everything below swings when walking. */
  hip: number;
  /** Where the legs part, as a fraction of the width. */
  split: number;
  /** Feet as a fraction of the drawing's height from its bottom edge (cutouts have a little padding). */
  foot: number;
  /** Up to four things that sway: [u, v, radius, amplitude] in drawing fractions (v from the bottom). */
  sway: Array<[number, number, number, number]>;
  /** The eyes in the portrait, one ellipse each, so the portrait can blink (see portrait.ts). */
  eyes?: Eyes;
}

export const DEFAULT_RIG: Rig = { hip: 0.47, split: 0.5, foot: 0.03, sway: [] };

const VERT = /* glsl */ `
uniform float uTime, uWalk, uPhase, uSeed, uHip, uSplit, uH, uW;
uniform vec4 uSway[4];
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float v = uv.y;
  float br = sin(uTime * 1.7 + uSeed * 6.283);
  float chest = smoothstep(uHip, uHip + 0.25, v) * (1.0 - smoothstep(0.80, 0.95, v));
  p.x += (uv.x - 0.5) * uW * 0.014 * br * chest;
  p.y += uH * 0.004 * br * smoothstep(uHip, 0.9, v);
  p.x += uH * 0.003 * sin(uTime * 0.6 + uSeed * 3.0) * v;
  for (int i = 0; i < 4; i++) {
    vec4 s = uSway[i];
    if (s.z > 0.0) {
      float d = distance(uv, s.xy) / s.z;
      float wgt = exp(-d * d * 2.0);
      p.x += uH * s.w * wgt * (sin(uTime * 2.1 + uSeed * 5.0 + v * 9.0 + float(i) * 1.7) + uWalk * 1.5 * sin(uPhase + float(i)));
    }
  }
  float leg = clamp((uHip - v) / uHip, 0.0, 1.0);
  float side = uv.x < uSplit ? -1.0 : 1.0;
  float sw = sin(uPhase) * side;
  p.y += uWalk * uH * 0.040 * max(sw, 0.0) * leg;
  p.x += uWalk * uH * 0.022 * sw * leg * leg;
  p.y += uWalk * uH * 0.012 * abs(cos(uPhase));
  p.x += uWalk * uH * 0.010 * sin(uPhase) * (v - 0.2);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uTint, uRim, uOutlineColor;
uniform vec2 uRimDir, uTexel;
uniform float uOutline, uAlpha;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv);
  float a = c.a;
  float n = texture2D(uMap, vUv + uRimDir * uTexel * 7.0).a;
  float rim = clamp(a - n, 0.0, 1.0) * smoothstep(0.3, 1.0, a);
  vec3 col = c.rgb * uTint + uRim * rim;
  float o = 0.0;
  if (uOutline > 0.0) {
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.7853982;
      o = max(o, texture2D(uMap, vUv + vec2(cos(ang), sin(ang)) * uTexel * 5.0).a);
    }
    o *= (1.0 - a) * uOutline;
  }
  float outA = max(a, o);
  if (outA < 0.01) discard;
  gl_FragColor = vec4(mix(col, uOutlineColor, o / max(outA, 0.001)), outA * uAlpha);
}`;

const SHADOW_FRAG = /* glsl */ `
varying vec2 vUv;
uniform float uAlpha;
void main() {
  float d = length((vUv - 0.5) * 2.0);
  gl_FragColor = vec4(0.05, 0.04, 0.08, smoothstep(1.0, 0.2, d) * 0.42 * uAlpha);
}`;
/** The drawing's own outline laid over on the ground: dark, and thinner the further it is from the feet. */
const CAST_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uAlpha, uShade;
varying vec2 vUv;
void main() {
  float a = texture2D(uMap, vUv).a;
  if (a < 0.03) discard;
  gl_FragColor = vec4(0.05, 0.04, 0.09, a * uShade * uAlpha * (0.3 + 0.7 * (1.0 - vUv.y)));
}`;
const PLAIN_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export class Figure {
  readonly group = new THREE.Group();
  readonly id: string;
  readonly height: number;
  readonly width: number;
  pos: Pt = [0, 0];
  private mesh: THREE.Mesh;
  private shadow: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private shadowMat: THREE.ShaderMaterial;
  private cast: THREE.Mesh;
  private castMat: THREE.ShaderMaterial;
  private walk = 0;
  private phase = 0;
  private legs: Array<{ points: Pt[]; jump?: Pt }> = [];
  private onArrive: (() => void) | null = null;
  private fade = 1;
  private fadeTo = 1;
  private pendingJump: Pt | null = null;
  moving = false;
  speed: number;
  /** On a plate painted with perspective: how much smaller or larger the figure is drawn with its feet at a point. */
  depth: ((p: Pt) => number) | null = null;
  private k = 1;

  constructor(id: string, tex: THREE.Texture, height: number, rig: Rig) {
    this.id = id;
    this.height = height;
    const img = tex.image as { width: number; height: number };
    this.width = (height * img.width) / img.height;
    this.speed = height * 1.25;
    const geo = new THREE.PlaneGeometry(this.width, height, 10, 20);
    geo.translate(0, height / 2 - rig.foot * height, 0);
    const sway = [0, 1, 2, 3].map((i) => {
      const s = rig.sway[i];
      return s ? new THREE.Vector4(s[0], s[1], s[2], s[3]) : new THREE.Vector4(0, 0, 0, 0);
    });
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: tex },
        uTime: { value: 0 },
        uWalk: { value: 0 },
        uPhase: { value: 0 },
        uSeed: { value: (id.charCodeAt(0) * 0.37 + id.length * 0.11) % 1 },
        uHip: { value: rig.hip },
        uSplit: { value: rig.split },
        uH: { value: height },
        uW: { value: this.width },
        uSway: { value: sway },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uRim: { value: new THREE.Color(0, 0, 0) },
        uRimDir: { value: new THREE.Vector2(-0.7, 0.7) },
        uTexel: { value: new THREE.Vector2(1 / img.width, 1 / img.height) },
        uOutline: { value: 0 },
        uOutlineColor: { value: new THREE.Color('#ffe9b0') },
        uAlpha: { value: 1 },
      },
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.shadowMat = new THREE.ShaderMaterial({ vertexShader: PLAIN_VERT, fragmentShader: SHADOW_FRAG, transparent: true, depthTest: false, depthWrite: false, uniforms: { uAlpha: { value: 1 } } });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(this.width * 0.95, height * 0.16), this.shadowMat);
    // The cast shadow is the same quad with the same motion (it shares the uniforms, so it walks
    // and breathes with the figure), laid flat and pushed away from the light.
    const mu = this.mat.uniforms;
    this.castMat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: CAST_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uMap: mu.uMap, uTime: mu.uTime, uWalk: mu.uWalk, uPhase: mu.uPhase, uSeed: mu.uSeed, uHip: mu.uHip, uSplit: mu.uSplit, uH: mu.uH, uW: mu.uW, uSway: mu.uSway, uAlpha: mu.uAlpha, uShade: { value: 0.25 } } as Record<string, THREE.IUniform>,
    });
    this.cast = new THREE.Mesh(geo, this.castMat);
    this.cast.matrixAutoUpdate = false;
    this.group.add(this.shadow, this.cast, this.mesh);
  }

  place(p: Pt): void {
    this.pos = [p[0], p[1]];
    this.group.position.set(p[0], -p[1], 0);
    this.k = this.depth ? this.depth(p) : 1;
    this.group.scale.set(this.k, this.k, 1);
    // Painter's order: lower on the plate is nearer the camera.
    this.shadow.renderOrder = 99.5 + p[1] * 0.001;
    this.cast.renderOrder = 99.6 + p[1] * 0.0001;
    this.mesh.renderOrder = 100 + p[1];
  }

  face(dir: number): void {
    if (dir) this.mesh.scale.x = dir < 0 ? -1 : 1;
  }

  /**
   * `shade` is how dark the shadow on the ground is: nothing in flat light, most under a sun.
   * `sun` is where the plate's own painted shadows fall: how far sideways and how far up the
   * plate the shadow of a post runs, for each unit of the post's height.
   */
  setLight(tint: THREE.Color, rim: THREE.Color, rimDir: [number, number], shade = 0.25, sun: [number, number] = [-0.5, 0.18]): void {
    this.cast.matrix.set(this.mesh.scale.x, sun[0], 0, 0, 0, sun[1], 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    (this.castMat.uniforms.uShade as { value: number }).value = shade;
    (this.mat.uniforms.uTint as { value: THREE.Color }).value.copy(tint);
    (this.mat.uniforms.uRim as { value: THREE.Color }).value.copy(rim);
    (this.mat.uniforms.uRimDir as { value: THREE.Vector2 }).value.set(rimDir[0] * this.mesh.scale.x, rimDir[1]);
  }

  setHover(on: boolean): void {
    (this.mat.uniforms.uOutline as { value: number }).value = on ? 1 : 0;
  }

  /** Follow a route; `then` runs on arrival. A new call replaces the old route. */
  follow(legs: Array<{ points: Pt[]; jump?: Pt }>, then?: () => void): void {
    this.legs = legs.map((l) => ({ points: l.points.slice(1), jump: l.jump }));
    this.onArrive = then ?? null;
    this.moving = true;
  }
  stop(): void {
    this.legs = [];
    this.onArrive = null;
    this.moving = false;
  }

  /** True if the point (plate pixels) is on the drawing's box. */
  hit(p: Pt): boolean {
    return Math.abs(p[0] - this.pos[0]) < this.width * this.k * 0.36 && p[1] < this.pos[1] + 8 && p[1] > this.pos[1] - this.height * this.k * 0.97;
  }

  update(dt: number, time: number): void {
    const u = this.mat.uniforms as Record<string, { value: number }>;
    (u.uTime as { value: number }).value = time;
    if (this.pendingJump) {
      this.fadeTo = 0;
      if (this.fade <= 0.02) {
        this.place(this.pendingJump);
        this.pendingJump = null;
        this.fadeTo = 1;
      }
    }
    this.fade += Math.sign(this.fadeTo - this.fade) * Math.min(Math.abs(this.fadeTo - this.fade), dt * 5);
    (u.uAlpha as { value: number }).value = this.fade;
    (this.shadowMat.uniforms.uAlpha as { value: number }).value = this.fade;

    let stepping = false;
    if (this.moving && !this.pendingJump) {
      let budget = this.speed * this.k * dt;
      while (budget > 0 && this.legs.length) {
        const leg = this.legs[0] as { points: Pt[]; jump?: Pt };
        const next = leg.points[0];
        if (!next) {
          if (leg.jump) this.pendingJump = leg.jump;
          this.legs.shift();
          if (this.pendingJump) break;
          continue;
        }
        const dx = next[0] - this.pos[0];
        const dy = next[1] - this.pos[1];
        const d = Math.hypot(dx, dy);
        if (d <= budget) {
          this.place(next);
          leg.points.shift();
          budget -= d;
        } else {
          this.place([this.pos[0] + (dx / d) * budget, this.pos[1] + (dy / d) * budget]);
          budget = 0;
        }
        if (Math.abs(dx) > 2) this.face(dx);
        stepping = true;
      }
      if (!this.legs.length && !this.pendingJump) {
        this.moving = false;
        const done = this.onArrive;
        this.onArrive = null;
        done?.();
      }
    }
    this.walk += ((stepping ? 1 : 0) - this.walk) * Math.min(1, dt * 9);
    if (this.walk > 0.02) this.phase += dt * 9.5;
    (u.uWalk as { value: number }).value = this.walk;
    (u.uPhase as { value: number }).value = this.phase;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.shadow.geometry.dispose();
    this.mat.dispose();
    this.shadowMat.dispose();
    this.castMat.dispose();
  }
}

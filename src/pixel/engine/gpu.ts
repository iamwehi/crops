/**
 * The light. The scene is still composed on a small 2D canvas; this takes it as a texture, shades it and hands it back.
 * Two stages: the ground (shadows, water, wet stone) before anything stands on it, and the whole picture afterwards
 * (hour, clouds, lamps, mist, bloom). Everything is worked out per game pixel, in steps, with an ordered dither
 * that sticks to the world, so nothing turns into a smooth gradient. Without WebGL2 `gpu()` is null and the scenes draw plainly.
 */
import { H, W, type Ctx } from './screen';

export type RGB = readonly [number, number, number];
/** What the air does to the picture at one moment. */
export interface Air {
  /** Daylight, or at night what is left of it. */
  mul: RGB;
  /** Colour that seeps into the darks. */
  lift: RGB;
  sat: number;
  con: number;
  /** How much lamps count for: nothing at noon. */
  lamp: number;
  clouds: number;
  shafts: number;
  mist: number;
  bloom: number;
  rain: number;
  /** What water and wet stone see overhead. */
  sky: RGB;
}
/** One hour of the day per row; what lies between is mixed. */
const DAY: Array<[number, Omit<Air, 'rain'>]> = [
  [5, { mul: [0.4, 0.42, 0.8], lift: [0.05, 0.03, 0.12], sat: 1, con: 1.02, lamp: 1, clouds: 0, shafts: 0, mist: 0.8, bloom: 0.8, sky: [0.2, 0.22, 0.5] }],
  [6.5, { mul: [0.92, 0.8, 0.92], lift: [0.05, 0.02, 0.09], sat: 1.06, con: 1.02, lamp: 0.4, clouds: 0.3, shafts: 0.5, mist: 0.7, bloom: 0.5, sky: [0.95, 0.7, 0.72] }],
  [8.5, { mul: [0.98, 1, 1.05], lift: [0.015, 0.02, 0.07], sat: 1.06, con: 1.07, lamp: 0, clouds: 0.7, shafts: 0.35, mist: 0.12, bloom: 0.25, sky: [0.62, 0.84, 0.98] }],
  [12, { mul: [1.07, 1.06, 0.99], lift: [0.02, 0.01, 0.055], sat: 1.16, con: 1.08, lamp: 0, clouds: 0.75, shafts: 0, mist: 0, bloom: 0.25, sky: [0.56, 0.84, 1] }],
  [15, { mul: [1.07, 1.02, 0.91], lift: [0.03, 0.005, 0.07], sat: 1.12, con: 1.09, lamp: 0, clouds: 0.75, shafts: 0.2, mist: 0, bloom: 0.25, sky: [0.66, 0.82, 0.92] }],
  [17, { mul: [1.06, 0.88, 0.7], lift: [0.045, 0, 0.1], sat: 1.04, con: 1.12, lamp: 0.25, clouds: 0.5, shafts: 1, mist: 0, bloom: 0.35, sky: [1, 0.74, 0.46] }],
  [18.6, { mul: [0.92, 0.66, 0.62], lift: [0.06, 0.005, 0.13], sat: 1.04, con: 1.1, lamp: 0.75, clouds: 0.2, shafts: 0.8, mist: 0.15, bloom: 0.6, sky: [1, 0.54, 0.42] }],
  [19.7, { mul: [0.6, 0.49, 0.76], lift: [0.06, 0.02, 0.14], sat: 1.1, con: 1.03, lamp: 1, clouds: 0, shafts: 0, mist: 0.4, bloom: 0.9, sky: [0.66, 0.38, 0.62] }],
  [21, { mul: [0.36, 0.42, 0.82], lift: [0.045, 0.03, 0.12], sat: 1.16, con: 1.02, lamp: 1, clouds: 0, shafts: 0, mist: 0.7, bloom: 0.9, sky: [0.16, 0.2, 0.48] }],
  [29, { mul: [0.33, 0.39, 0.8], lift: [0.045, 0.03, 0.12], sat: 1.14, con: 1.02, lamp: 1, clouds: 0, shafts: 0, mist: 0.8, bloom: 0.9, sky: [0.14, 0.17, 0.44] }],
];
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const mix3 = (a: RGB, b: RGB, k: number): RGB => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** The light at an hour (0 to 24). The last one asked for is kept: the hour hardly moves. */
let was: { key: string; air: Air } | null = null;
export function airAt(hour: number, rain = false, fog = false): Air {
  const key = `${Math.round(hour * 60)}${rain}${fog}`;
  if (was?.key === key) return was.air;
  const h = hour < 5 ? hour + 24 : hour;
  let i = 0;
  while (i < DAY.length - 2 && DAY[i + 1]![0] <= h) i++;
  const [h0, a] = DAY[i]!;
  const [h1, b] = DAY[i + 1]!;
  const k = Math.max(0, Math.min(1, (h - h0) / (h1 - h0)));
  const air: Air = { mul: mix3(a.mul, b.mul, k), lift: mix3(a.lift, b.lift, k), sky: mix3(a.sky, b.sky, k), sat: mix(a.sat, b.sat, k), con: mix(a.con, b.con, k), lamp: mix(a.lamp, b.lamp, k), clouds: mix(a.clouds, b.clouds, k), shafts: mix(a.shafts, b.shafts, k), mist: mix(a.mist, b.mist, k), bloom: mix(a.bloom, b.bloom, k), rain: 0 };
  if (rain) {
    const m = air.mul;
    Object.assign(air, { rain: 1, clouds: 0, shafts: 0, sat: air.sat, mul: [m[0] * 0.82, m[1] * 0.88, m[2] * 1.02], sky: mix3(air.sky, [0.6, 0.68, 0.84], 0.6), lamp: Math.max(air.lamp, 0.35), mist: Math.max(air.mist, 0.25) });
  }
  if (fog) air.mist = Math.max(air.mist, 1);
  was = { key, air };
  return air;
}
/** The same hour in a city that has lost nights: 1 to 3 steps darker and colder, with the lamps left on. */
let dim: { from: Air; k: number; air: Air } | null = null;
export function gloomy(a: Air, k: number): Air {
  if (k <= 0) return a;
  if (dim?.from === a && dim.k === k) return dim.air;
  const [r, b] = [0.72 - 0.11 * (k - 1), 0.86 - 0.08 * (k - 1)];
  // A night is dark enough already: there it only turns colder.
  const deep = (v: number, f: number): number => Math.max(Math.min(v, 0.3), v * f);
  const air: Air = { ...a, mul: [deep(a.mul[0], r), deep(a.mul[1], r), deep(a.mul[2], b)], lift: mix3(a.lift, [0.05, 0.02, 0.13], k / 3), sky: mix3(a.sky, [0.3, 0.26, 0.5], k / 3.5), sat: a.sat * (1 - 0.08 * k), lamp: Math.max(a.lamp, 0.2 + 0.18 * k), clouds: 0, shafts: 0, mist: Math.max(a.mist, 0.25 * k) };
  dim = { from: a, k, air };
  return air;
}
/** Out in the dark with the big lamp: blue enough to be night, light enough to fight in. */
export const FIGHT: Air = { mul: [0.33, 0.36, 0.78], lift: [0.04, 0.025, 0.11], sat: 1.12, con: 1.06, lamp: 1, clouds: 0, shafts: 0, mist: 0.6, bloom: 0.6, rain: 0, sky: [0.14, 0.17, 0.46] };

export const MAX_LIGHTS = 48;

const VERT = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
out vec4 o;
uniform ivec2 size;
const int B[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
float bay(ivec2 p) { return (float(B[(p.y & 3) * 4 + (p.x & 3)]) + .5) / 16.; }
float rnd(ivec2 p) { uvec2 q = uvec2(p + 4096) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777216.; }
float noise(vec2 p) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(rnd(i), rnd(i + ivec2(1, 0)), f.x), mix(rnd(i + ivec2(0, 1)), rnd(i + ivec2(1)), f.x), f.y); }
// Bands of flat colour whose edges alone are dithered: dither everywhere is only grain.
float steps(float v, float n, float b) { return floor(v * n + .5 + (b - .5) * .62) / n; }
`;
/** The ground before anything stands on it. */
const GROUND = `${HEAD}
uniform sampler2D ground, info, shade, mirror;
uniform ivec2 cam; uniform float t, rain, dark; uniform vec4 sh; uniform vec3 sky;
const vec3 WATER[6] = vec3[6](vec3(21,53,108)/255., vec3(28,84,144)/255., vec3(36,120,180)/255., vec3(56,160,204)/255., vec3(108,200,224)/255., vec3(184,240,244)/255.);
ivec2 hold(ivec2 p) { return clamp(p, ivec2(0), size - 1); }
// Flames and lit panes come in three colours nothing else uses.
bool fire(vec3 c) { ivec3 z = ivec3(round(c * 255.)); return z == ivec3(255, 216, 115) || z == ivec3(255, 180, 73) || z == ivec3(255, 243, 177); }
vec4 seen(ivec2 p) { return texelFetch(mirror, hold(p), 0); }
float dim(ivec2 p) { return texelFetch(shade, hold(p), 0).a; }
// Rings from falling drops: one now and then in every cell of a loose grid. x: the lit side, y: the dark side.
vec2 rings(ivec2 q, float every) {
  vec2 r = vec2(0.);
  for (int k = 0; k < 2; k++) {
    ivec2 g = q + k * ivec2(11, 7); ivec2 c = ivec2(floor(vec2(g) / vec2(22., 14.)));
    float a = t * every + rnd(c + k * 91) * 9.; int n = int(floor(a)); float f = fract(a) * 1.6;
    if (f > 1.) continue;
    vec2 m = vec2(5. + rnd(c * 3 + n) * 12., 4. + rnd(c * 5 - n) * 6.);
    vec2 d = (vec2(g - c * ivec2(22, 14)) - m) * vec2(1., 1.7);
    float e = abs(length(d) - f * 6.5);
    if (e < .62) { if (d.y < d.x * .3) r.x = 1. - f * .5; else r.y = 1. - f * .5; }
  }
  return r;
}
vec3 water(ivec2 p, ivec2 q, vec4 inf) {
  // Water moves in small jumps, eight a second.
  float T = floor(t * 8.) / 8.;
  float up = inf.g * 255., near = inf.b * 255.; vec2 w = vec2(q);
  float swell = noise(vec2(w.x / 46. - T * .12, w.y / 15. + T * .1)) * 1.5 + noise(vec2(w.x / 15. + T * .3, w.y / 4.5 - T * .22)) * 1.1;
  float tone = 1.35 + swell - smoothstep(4., 34., near) * .75;
  // Crests: short level strokes that drift, swell and go out.
  int row = int(floor(w.y / 3.)); float slide = w.x + rnd(ivec2(row, 7)) * 60. + T * (rnd(ivec2(row, 3)) < .5 ? 3. : -4.);
  ivec2 cell = ivec2(int(floor(slide / 19.)), row); float life = sin(T * (.7 + rnd(cell) * 1.1) + rnd(cell + 5) * 6.3);
  float mid = 4. + rnd(cell + 9) * 11.; float len = max(0., life) * (3. + rnd(cell + 2) * 5.);
  float off = abs(slide - float(cell.x) * 19. - mid); int line = int(w.y) - row * 3;
  bool crest = life > .15 && line == (off < len * .5 ? 0 : 1) && off < len;
  if (crest) tone += 1.3; else if (life > .15 && line == (off < len * .5 ? 1 : 2) && off < len * .8) tone -= .8;
  int i = clamp(int(floor(tone + bay(q) * .55)), 0, 4);
  vec3 c = mix(WATER[i], WATER[i] * (.42 + .95 * sky) + sky * .05, .45);
  // What stands on the shore hangs in it upside down, pulled about by the swell.
  float bend = sin(w.y * .8 + T * 2.6) * 1.1 + (noise(vec2(w.x / 9., w.y / 3. - T * 1.4)) - .5) * (2. + up * .1);
  vec4 r = seen(p + ivec2(int(round(bend)), 0));
  if (r.a > .5 && !crest && rnd(ivec2(q.x / 5 + int(T * 1.3), row * 3 + line)) > .12) c = mix(c, r.rgb * vec3(.72, .84, .98) + vec3(.0, .04, .08), .72);
  if (r.a > .5 && fire(r.rgb) && !(crest && line == 0)) return r.rgb;
  // Low light lies along the crests in its own colour.
  if (i > 1) c = mix(c, sky * vec3(1., .92, .95), clamp((sky.r - sky.b) * 1.3, 0., .75) * float(i - 1) * .33);
  if (crest && line == 0) c += sky * dark * .12;
  // The quay's own shadow, then foam where the water licks at the edge.
  if (up < 5. + bay(q) * 3.) c *= vec3(.62, .66, .82);
  float lick = 1.2 + sin(T * 1.1 + noise(w / 13.) * 9.) * 1.0 + noise(vec2(w.x / 5., w.y / 5. + T * .5)) * 1.4;
  if (near < lick && near > lick - 1.6 && rnd(q / ivec2(3, 1) + int(T * .8)) > .22) c = mix(WATER[5], vec3(1.), .35) * mix(vec3(1.), sky, .3);
  else if (near > lick + 2.5 && near < lick + 3.5 && noise(w / 4. + T * .3) > .56) c = WATER[4] * mix(vec3(1.), sky, .3);
  // Sparks where the light catches.
  ivec2 s = q / ivec2(13, 9); vec2 m = vec2(2.) + floor(vec2(rnd(s + 31), rnd(s + 57)) * vec2(9., 5.));
  float k = sin(T * (1.6 + rnd(s)) + rnd(s + 77) * 6.3); vec2 a = abs(vec2(q - s * ivec2(13, 9)) - m);
  if (rain < .5 && near > 5. && rnd(s + 13 + int(T * .25)) > .45 && k > .72 && (a.x + a.y < .5 || (k > .93 && min(a.x, a.y) < .5 && max(a.x, a.y) < 1.5))) c = mix(vec3(1., .98, .86), sky, dark * .7);
  if (rain > .5) { vec2 g = rings(q, 1.3); c = mix(c, WATER[5] * (.4 + .6 * sky), g.x * .8); c *= 1. - g.y * .3; }
  return c;
}
void main() {
  ivec2 p = ivec2(int(gl_FragCoord.x), size.y - 1 - int(gl_FragCoord.y)), q = p + cam;
  ivec2 size = textureSize(ground, 0);
  if (q.x < 0 || q.y < 0 || q.x >= size.x || q.y >= size.y) { o = vec4(.09, .075, .12, 1.); return; }
  vec3 c = texelFetch(ground, q, 0).rgb; vec4 inf = texelFetch(info, q, 0);
  float b = bay(q);
  if (inf.r > .5) { o = vec4(water(p, q, inf), 1.); return; }
  if (rain > .5 && inf.a > .1) {
    // Wet stone: deeper in colour, its bright edges catch the sky, and pools stand in the hollows.
    float l = dot(c, vec3(.3, .59, .11));
    float pool = noise(vec2(q) / vec2(34., 17.) + 40.) + noise(vec2(q) / vec2(11., 7.)) * .22 - (inf.a < .8 ? .17 : 0.);
    vec3 wet = mix(vec3(l), c, 1.25) * vec3(.74, .75, .84);
    int wave = int(round(sin(float(q.y) * .9 + floor(t * 6.) * .7) * .8));
    vec4 r = seen(p + ivec2(wave, 0));
    if (pool > .76) {
      wet = mix(wet * .72, sky * (.86 + .26 * noise(vec2(q) / vec2(16., 6.) + t * .1)), .58);
      // A lit window lies in the pool as a glimmer: at its own strength it would look like a lamp on the ground.
      if (r.a > .5) wet = fire(r.rgb) ? mix(wet, r.rgb * .8, .5) : mix(wet, r.rgb * .78, .74);
      vec2 g = rings(q, 1.5); wet = mix(wet, sky, g.x * .75); wet *= 1. - g.y * .25;
    } else {
      if (pool > .73) wet *= .74; // the rim
      // Between the pools the stone still holds a broken image, in level strokes.
      bool stroke = noise(vec2(float(q.x) / 6., float(q.y) * .71)) > .6;
      if (r.a > .5 && stroke) wet = mix(wet, r.rgb * .74, fire(r.rgb) ? .3 : .5);
      if (noise(vec2(q) / vec2(4.5, 2.2) + 9.) > .62) wet += sky * smoothstep(.42, .7, l) * .15;
    }
    c = wet;
  }
  if (sh.a > 0.) {
    // The edge of a shadow frays over three pixels.
    float s = texelFetch(shade, p, 0).a * 2.;
    for (int i = -1; i < 2; i += 2) for (int k = 1; k < 3; k++) s += dim(p + ivec2(i * k, 0)) + dim(p + ivec2(0, i * k)) * (k == 1 ? 1. : .0);
    if (s / 8. > b * .86 + .07) c = mix(c, c * sh.rgb, sh.a);
  }
  o = vec4(c, 1.);
}`;
/** The hour, the clouds and every lamp. */
const LIGHT = `${HEAD}
uniform sampler2D scene;
uniform ivec2 cam; uniform float t, lamp, clouds, sat, con, mist; uniform vec3 mul, lift;
uniform int n; uniform vec4 at[${MAX_LIGHTS}], tint[${MAX_LIGHTS}];
vec3 px(ivec2 p) { return texelFetch(scene, clamp(p, ivec2(0), size - 1), 0).rgb; }
float lum(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
void main() {
  ivec2 p = ivec2(int(gl_FragCoord.x), size.y - 1 - int(gl_FragCoord.y)), q = p + cam;
  vec3 raw = px(p); float b = bay(q), l = lum(raw); vec3 c = raw;
  vec3 day = mul;
  if (clouds > .01) {
    vec2 w = vec2(q) / 118. + vec2(-t * .045, -t * .017);
    float f = noise(w) * .62 + noise(w * 2.3 + 7.) * .27 + noise(w * 6.1) * .11;
    float k = steps(smoothstep(.5, .62, f), 3., b);
    day *= mix(vec3(1.), vec3(.77, .8, .97), k * clouds);
  }
  vec3 lit = vec3(0.), air = vec3(0.); float core = 0.;
  if (lamp > .01) {
    // A cheap relief: bright is high. Lamps then catch the near side of every stone and leaf.
    vec2 slope = vec2(lum(px(p + ivec2(1, 0))) - lum(px(p - ivec2(1, 0))), lum(px(p + ivec2(0, 1))) - lum(px(p - ivec2(0, 1))));
    vec3 nor = normalize(vec3(-slope * 2.4, 1.));
    for (int i = 0; i < n; i++) {
      vec2 d = at[i].xy - vec2(p); d.y *= 1.22; float len = length(d), r = at[i].z;
      if (len >= r) continue;
      float k = 1. - len / r; float fall = k * k * (1.6 - .6 * k);
      float side = clamp(dot(nor, normalize(vec3(d, 11. + r * .16))) * 1.25, 0., 1.5);
      lit += tint[i].rgb * fall * mix(1., side, .8) * at[i].w;
      air += tint[i].rgb * k * k * k * tint[i].a;
      core = max(core, tint[i].a * smoothstep(11., 4., len) * smoothstep(.62, .85, max(raw.r, max(raw.g, raw.b))));
    }
    lit *= lamp; air *= lamp;
    float m = max(lit.r, max(lit.g, lit.b));
    if (m > .001) lit *= steps(m, 7., b) / m;
    m = max(air.r, max(air.g, air.b));
    if (m > .001) air *= steps(m, 9., b) / m;
    // By lamplight colours come back; out of it they go blue.
    c = mix(c, vec3(l) * vec3(.74, .88, 1.3), lamp * .3 * (1. - min(1., m * 1.6)) * smoothstep(.95, .4, mul.r));
  }
  // Panes somebody is sitting behind are painted in these three colours and no others.
  ivec3 z = ivec3(round(raw * 255.));
  bool pane = z == ivec3(255, 216, 115) || z == ivec3(255, 180, 73) || z == ivec3(255, 243, 177);
  if (pane) core = max(core, .92);
  c = (c - .5) * con + .5;
  c = mix(vec3(lum(c)), c, sat);
  // Low sun: what is bright goes gold, what is dark keeps the blue of the sky.
  float low = clamp((mul.r - mul.b) * 2.2, 0., 1.);
  day *= mix(vec3(1.), mix(vec3(.84, .93, 1.26), vec3(1.05, 1.02, .98), smoothstep(.12, .62, l)), low);
  float warm = min(1., max(lit.r, max(lit.g, lit.b)));
  // By the moon, pale things are paler and dark ones sink.
  day *= mix(vec3(1.), mix(vec3(.8, .78, .94), vec3(1.12, 1.22, 1.1), smoothstep(.18, .75, l)), lamp * smoothstep(.75, .4, mul.r));
  // Near a flame its colour wins over the night's; but blue and violet things stay what they are.
  vec3 all = min(day * mix(vec3(1.), vec3(.95, .76, .42), warm) + lit * 1.3, vec3(1.3));
  float cool = clamp((raw.b - raw.r) * 2.5, 0., 1.) * min(1., warm * 1.5);
  c *= mix(all, max(all.r, max(all.g, all.b)) * vec3(.84, .88, 1.02), cool * .7);
  c += lift * (1. - smoothstep(0., .5, l)) * (lamp > .5 ? .8 : 1.);
  c = mix(c, raw * vec3(1.06, 1., .92), min(1., core * max(lamp, .3)));
  if (mist > .01) {
    // Low mist: long flat banks sliding over the ground, thicker where nothing is burning.
    float f = noise(vec2(float(q.x) / 74. - t * .09, float(q.y) / 20. + t * .015)) * .66 + noise(vec2(float(q.x) / 27. + t * .06, float(q.y) / 9.)) * .34;
    float k = steps(smoothstep(.46, .8, f), 4., b) * mist * (1. - core);
    c = mix(c, mix(vec3(.34, .36, .68), vec3(.92, .94, 1.), smoothstep(.4, 1., mul.r)) * (.45 + .55 * mul) + lit * .3, k * .3);
  }
  // Glare hangs in front of things, but a dark coat stays dark in it.
  c += air * (.05 + .28 * l) * (1. - core);
  o = vec4(clamp(c, 0., 1.), 1.);
}`;
/** What is bright enough to spill, at a quarter of the size. */
const BRIGHT = `${HEAD}
uniform sampler2D scene; uniform float cut;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * 4; vec3 s = vec3(0.);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec3 c = texelFetch(scene, min(p + ivec2(x, y), size - 1), 0).rgb; s += c * smoothstep(cut, cut + .22, max(c.r, max(c.g, c.b)) * .6 + dot(c, vec3(.3, .5, .2)) * .4); }
  o = vec4(s / 16., 1.);
}`;
const BLUR = `${HEAD}
uniform sampler2D scene; uniform ivec2 dir;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), e = textureSize(scene, 0) - 1; vec3 s = vec3(0.); float w = 0.;
  for (int i = -4; i <= 4; i++) { float k = exp(-float(i * i) / 7.); s += texelFetch(scene, clamp(p + dir * i, ivec2(0), e), 0).rgb * k; w += k; }
  o = vec4(s / w, 1.);
}`;
const FINAL = `${HEAD}
uniform sampler2D scene, glow; uniform ivec2 cam; uniform float t, bloom, shafts, night; uniform vec3 sun;
void main() {
  ivec2 f = ivec2(gl_FragCoord.xy), p = ivec2(f.x, size.y - 1 - f.y), q = p + cam;
  vec3 c = texelFetch(scene, f, 0).rgb; float b = bay(q);
  vec3 g = texture(glow, gl_FragCoord.xy / vec2((size + 3) / 4 * 4)).rgb * bloom;
  float m = max(g.r, max(g.g, g.b));
  // It is thinner over dark things, so that somebody in front of a lamp keeps his outline.
  if (m > .001) { g *= steps(m, 12., b) / m * mix(.3, 1., smoothstep(.05, .5, dot(c, vec3(.3, .59, .11)))); c = 1. - (1. - c) * (1. - min(g, vec3(.9))); }
  if (shafts > .01) {
    // Sun coming in low between the houses, from the upper left.
    vec2 w = vec2(q); float u = dot(w, vec2(.72, -.69));
    float k = noise(vec2(u / 21. + t * .035, 3.)) * .65 + noise(vec2(u / 7.5 - t * .05, 9.)) * .35;
    float a = smoothstep(.44, .78, k) * (1. - float(p.y) / float(size.y) * .75) * (.75 + .25 * noise(w / 60. + t * .1)) * shafts;
    c = 1. - (1. - c) * (1. - sun * steps(a, 5., b) * .3);
  }
  // The corners sink a little, in two dithered steps.
  vec2 v = (vec2(p) / vec2(size) - .5) * vec2(1., .92);
  c *= 1. - steps(smoothstep(.36, .74, length(v)), 4., b) * mix(.1, .4, night) * mix(vec3(1.), vec3(1., .95, .62), .8);
  o = vec4(c, 1.);
}`;

type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Prog { p: WebGLProgram; u: Uniforms }
/** Per place: its painted ground, and what each pixel of it is (r water, g pixels below the shore, b pixels from any shore, a how it takes rain). */
export interface Place { ground: HTMLCanvasElement; info: Uint8Array | null }

class Gpu {
  readonly canvas = document.createElement('canvas');
  private gl: WebGL2RenderingContext;
  private progs!: Record<'ground' | 'light' | 'bright' | 'blur' | 'final', Prog>;
  private tex!: Record<'scene' | 'shade' | 'mirror' | 'blank', WebGLTexture>;
  private buf!: Record<'lit' | 'a' | 'b', { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number }>;
  private places = new Map<HTMLCanvasElement, { ground: WebGLTexture; info: WebGLTexture }>();
  private place: { ground: WebGLTexture; info: WebGLTexture } | null = null;
  private lost = false;
  /** Lights of this frame, in screen pixels: x, y, reach, strength; and red, green, blue, glare. */
  readonly at = new Float32Array(MAX_LIGHTS * 4);
  readonly tint = new Float32Array(MAX_LIGHTS * 4);

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no WebGL2');
    this.gl = gl;
    this.build();
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      try {
        this.places.clear();
        this.place = null;
        this.build();
        this.lost = false;
      } catch {
        // Stays lost: the scenes go on without it.
      }
    });
  }
  get ok(): boolean {
    if (this.lost || this.gl.isContextLost()) return false;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
      this.targets();
    }
    return true;
  }
  private build(): void {
    const { gl } = this;
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.bindVertexArray(gl.createVertexArray());
    const make = (frag: string): Prog => {
      const p = gl.createProgram()!;
      for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
        const s = gl.createShader(kind)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
      const u: Uniforms = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(p, i)!;
        u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    };
    this.progs = { ground: make(GROUND), light: make(LIGHT), bright: make(BRIGHT), blur: make(BLUR), final: make(FINAL) };
    this.tex = { scene: this.texture(), shade: this.texture(), mirror: this.texture(), blank: this.texture() };
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.targets();
  }
  /** The buffers between the passes, as large as the screen is now. */
  private targets(): void {
    const { gl } = this;
    for (const old of this.buf ? Object.values(this.buf) : []) {
      gl.deleteTexture(old.tex);
      gl.deleteFramebuffer(old.fb);
    }
    const target = (w: number, h: number): { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number } => {
      const tex = this.texture(gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const fb = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fb, w, h };
    };
    this.buf = { lit: target(W, H), a: target(Math.ceil(W / 4), Math.ceil(H / 4)), b: target(Math.ceil(W / 4), Math.ceil(H / 4)) };
  }
  private texture(filter: number = this.gl.NEAREST): WebGLTexture {
    const { gl } = this;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  private use(p: Prog, to: { fb: WebGLFramebuffer; w: number; h: number } | null): Uniforms {
    const { gl } = this;
    gl.useProgram(p.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fb ?? null);
    gl.viewport(0, 0, to?.w ?? W, to?.h ?? H);
    if (p.u.size) gl.uniform2i(p.u.size, W, H);
    return p.u;
  }
  /** Puts a texture on a unit; with `src`, sends that picture to it first. */
  private on(unit: number, u: WebGLUniformLocation | null | undefined, tex: WebGLTexture, src?: HTMLCanvasElement): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    if (u) gl.uniform1i(u, unit);
  }
  /** Makes a place current. Its ground is sent once and kept. */
  enter(place: Place): void {
    let e = this.places.get(place.ground);
    if (!e) {
      const { gl } = this;
      e = { ground: this.texture(), info: this.texture() };
      this.on(0, null, e.ground, place.ground);
      this.on(0, null, e.info);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, place.info ? place.ground.width : 1, place.info ? place.ground.height : 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, place.info ?? new Uint8Array(4));
      this.places.set(place.ground, e);
    }
    this.place = e;
  }
  /** `gx`, `gy`: where in the ground picture the screen begins. */
  ground(c: Ctx, gx: number, gy: number, t: number, air: Air, shade: HTMLCanvasElement | null, dark: number, mirror: HTMLCanvasElement | null): void {
    const { gl } = this;
    const u = this.use(this.progs.ground, null);
    this.on(0, u.ground, this.place!.ground);
    this.on(1, u.info, this.place!.info);
    this.on(2, u.shade, shade ? this.tex.shade : this.tex.blank, shade ?? undefined);
    this.on(3, u.mirror, mirror ? this.tex.mirror : this.tex.blank, mirror ?? undefined);
    gl.uniform2i(u.cam!, gx, gy);
    gl.uniform1f(u.t!, t);
    gl.uniform1f(u.rain!, air.rain);
    gl.uniform1f(u.dark!, air.lamp);
    gl.uniform4f(u.sh!, 0.3, 0.2, 0.52, shade ? dark : 0);
    gl.uniform3fv(u.sky!, air.sky);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.canvas, 0, 0);
  }
  /** Shades what is on `c` with the first `n` lights, and puts it back there. */
  shine(c: Ctx, gx: number, gy: number, t: number, air: Air, n: number): void {
    const { gl } = this;
    const { lit, a, b } = this.buf;
    let u = this.use(this.progs.light, lit);
    this.on(0, u.scene, this.tex.scene, c.canvas);
    gl.uniform2i(u.cam!, gx, gy);
    for (const k of ['lamp', 'clouds', 'sat', 'con', 'mist'] as const) gl.uniform1f(u[k]!, air[k]);
    gl.uniform1f(u.t!, t);
    gl.uniform3fv(u.mul!, air.mul);
    gl.uniform3fv(u.lift!, air.lift);
    gl.uniform1i(u.n!, n);
    gl.uniform4fv(u.at!, this.at);
    gl.uniform4fv(u.tint!, this.tint);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    u = this.use(this.progs.bright, a);
    this.on(0, u.scene, lit.tex);
    gl.uniform1f(u.cut!, 0.9 - air.lamp * 0.1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (const [from, to, x] of [[a, b, 1], [b, a, 0]] as const) {
      u = this.use(this.progs.blur, to);
      this.on(0, u.scene, from.tex);
      gl.uniform2i(u.dir!, x, 1 - x);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    u = this.use(this.progs.final, null);
    this.on(0, u.scene, lit.tex);
    this.on(1, u.glow, a.tex);
    gl.uniform2i(u.cam!, gx, gy);
    gl.uniform1f(u.t!, t);
    gl.uniform1f(u.bloom!, air.bloom);
    gl.uniform1f(u.shafts!, air.shafts);
    gl.uniform1f(u.night!, air.lamp);
    gl.uniform3f(u.sun!, 1, 0.76, 0.42);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.canvas, 0, 0);
  }
  /** Waits until everything asked for is drawn. Only for measuring. */
  finish(): void {
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4));
  }
}
export type { Gpu };

let one: Gpu | null | undefined;
let off = false;
/** The light stage, or null where there is none (or it has just been lost): then draw without it. */
export function gpu(): Gpu | null {
  if (off) return null;
  if (one === undefined)
    try {
      one = new Gpu();
    } catch (e) {
      console.warn('CROPS: no WebGL2 light, drawing plainly.', e);
      one = null;
    }
  return one?.ok ? one : null;
}
/** For tests and for looking at the plain drawing. */
export function useGpu(yes: boolean): void {
  off = !yes;
}

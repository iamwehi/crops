// The painted city (backdrop/city), re-lit for the game state. The painting is
// midday; this pulls it toward dawn, dusk or night, lights windows after dark,
// and adds smoke, fire glow and the red river. Output is linear; the output pass
// tone-maps it, so keep the painting itself at or under 1.0 (bloom threshold).
uniform sampler2D uMap;
uniform float uLoaded;     // 0 until the image has loaded: draw a plain gradient meanwhile
uniform vec2 uScale;       // share of the image visible on each axis (cover fit and zoom)
uniform vec2 uCenter;      // image point at the centre of the frame
uniform vec3 uLight;       // time-of-day light, multiplied in
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uNight;      // 0 day .. 1 night
uniform float uWindows;    // 0..1 share of windows lit
uniform float uSmoke;
uniform vec3 uSmokeColor;
uniform float uFire;
uniform vec3 uRiver;
uniform float uRiverAmount;
uniform float uTime;

varying vec2 vUv;

void main() {
  vec2 uv = uCenter + (vUv - 0.5) * uScale;
  if (uLoaded < 0.5) {
    gl_FragColor = vec4(mix(uHorizon, uZenith, vUv.y) * 0.8, 1.0);
    return;
  }
  vec3 src = texture2D(uMap, uv).rgb;
  float lum = dot(src, vec3(0.2126, 0.7152, 0.0722));

  // Masks, from the painting's own colours (linear values).
  // Sky and far hills: the top band of the picture.
  float sky = smoothstep(0.9, 0.965, uv.y);
  // Sea: strongly blue and dark-ish, and only where the harbour is: the left of
  // the painting, below the far shore. The towers and the painted street shadows
  // are blue too.
  float region = (1.0 - smoothstep(0.3, 0.36, uv.x)) * (1.0 - smoothstep(0.88, 0.93, uv.y));
  float water = smoothstep(2.2, 4.0, src.b / max(src.r, 0.01)) * smoothstep(0.06, 0.16, src.b) * region;
  // Lit walls and roofs: everything else that is not in deep shadow.
  float walls = (1.0 - water) * (1.0 - sky) * smoothstep(0.12, 0.4, lum);

  vec3 col = src;

  // Time of day. At night, colour drains toward moonlit blue before the light is applied.
  col = mix(col, vec3(lum) * vec3(0.75, 0.85, 1.15), uNight * 0.45);
  col *= uLight;

  // Red river: the sea takes the catastrophe's colour, keeping the painted
  // highlights. After the light, so it still reads red at night.
  col = mix(col, uRiver * (0.5 + 1.6 * lum) * (0.6 + 0.4 * dot(uLight, vec3(0.333))), water * uRiverAmount);
  // Dusk and night: the sky band follows the procedural sky colours.
  float skyMix = sky * clamp(uNight * 1.2 + (1.0 - uLight.b / max(uLight.r, 0.01)) * 0.8, 0.0, 0.85);
  col = mix(col, mix(uHorizon, uZenith, smoothstep(0.94, 1.0, uv.y)), skyMix);

  // Lit windows after dark: small warm cells on the walls, painted-on in a grid.
  vec2 g = uv * vec2(380.0, 212.0);
  vec2 id = floor(g);
  vec2 f = fract(g);
  float r = hash12(id);
  float cell = step(0.28, f.x) * step(f.x, 0.72) * step(0.25, f.y) * step(f.y, 0.7);
  float flicker = 0.85 + 0.15 * sin(uTime * (0.5 + r * 2.0) + r * 40.0);
  float lit = step(r, 0.16 * uWindows) * cell * walls * flicker;
  col += lit * mix(vec3(1.0, 0.68, 0.34), vec3(0.75, 0.88, 1.0), step(0.86, hash12(id + 7.0))) * (0.6 + 2.2 * uNight);
  // Night water catches the lights of the town.
  col += water * uNight * uWindows * vec3(0.9, 0.6, 0.3) * 0.08 * (0.5 + 0.5 * noise(vec2(uv.x * 90.0, uv.y * 900.0 + uTime * 0.6)));

  // Fire: an orange glow rising from the streets, and darker, browner light.
  if (uFire > 0.001) {
    float n = fbm(uv * vec2(7.0, 4.0) + vec2(0.0, -uTime * 0.25));
    float band = smoothstep(0.85, 0.35, uv.y) * smoothstep(0.0, 0.25, uv.y);
    col *= 1.0 - uFire * 0.35;
    col += vec3(1.0, 0.32, 0.08) * smoothstep(0.45, 0.8, n) * band * uFire * (1.4 + 0.4 * sin(uTime * 9.0 + n * 20.0));
  }

  // Smoke and haze: drifting fbm, thicker toward the horizon.
  if (uSmoke > 0.001) {
    float s = fbm(uv * vec2(3.0, 5.0) + vec2(uTime * 0.02, -uTime * 0.012));
    float amount = uSmoke * smoothstep(0.25, 0.85, s) * (0.45 + 0.5 * uv.y);
    col = mix(col, uSmokeColor, clamp(amount, 0.0, 0.85));
  }

  gl_FragColor = vec4(col, 1.0);
}

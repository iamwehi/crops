// A character's full-body cutout (figures/<id>), standing in front of the
// backdrop. Lit by the time of day, with a rim of light on the edge that faces
// the sun, grey with bars when held, faded when leaving.
uniform sampler2D uMap;
uniform vec3 uLight;
uniform vec3 uRimColor;
uniform vec2 uRimDir;   // uv offset toward the light
uniform float uRim;
uniform float uHeld;
uniform float uFade;

varying vec2 vUv;

void main() {
  vec4 t = texture2D(uMap, vUv);
  // Pull the edge in a little: the cutout keeps a pale fringe of the old background.
  float a = smoothstep(0.45, 0.95, t.a) * uFade;
  if (a < 0.01) discard;

  vec3 col = t.rgb * uLight;

  // Rim light: opaque here, transparent a few pixels toward the light.
  float edge = smoothstep(0.6, 1.0, t.a) * (1.0 - texture2D(uMap, vUv + uRimDir).a);
  col += uRimColor * edge * uRim;

  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, vec3(l) * 0.75, uHeld * 0.85);
  float bars = step(0.8, fract(vUv.x * 9.0)) * step(0.06, vUv.y) * uHeld;
  col = mix(col, vec3(0.035, 0.04, 0.05), bars);

  gl_FragColor = vec4(col, a);
}

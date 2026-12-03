// Final colour grade, in display space (runs after the output pass):
// saturation, contrast, tint, vignette, grain, and the glitch of the great breach.
uniform sampler2D tDiffuse;
uniform vec2 uResolution;
uniform float uTime;
uniform float uSaturation;
uniform float uContrast;
uniform vec3 uTint;
uniform float uTintAmount;
uniform float uVignette;
uniform float uGrain;
uniform float uGlitch;
uniform float uAberration;
uniform float uCracks;   // fragility, revealed at the end

varying vec2 vUv;

void main() {
  vec2 uv = vUv;

  if (uGlitch > 0.001) {
    float t = floor(uTime * 10.0);
    float band = floor(uv.y * 28.0);
    if (hash12(vec2(band, t)) < uGlitch * 0.15) uv.x += (hash12(vec2(band, t + 1.0)) - 0.5) * 0.06 * uGlitch;
  }

  vec2 dir = uv - 0.5;
  float ab = uAberration + uGlitch * 0.008;
  vec3 c;
  c.r = texture2D(tDiffuse, uv + dir * ab).r;
  c.g = texture2D(tDiffuse, uv).g;
  c.b = texture2D(tDiffuse, uv - dir * ab).b;

  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSaturation);
  c = (c - 0.5) * uContrast + 0.5;
  float tmax = max(max(uTint.r, uTint.g), max(uTint.b, 0.001));
  c = mix(c, c * uTint / tmax, uTintAmount);

  if (uGlitch > 0.001) c *= 1.0 - uGlitch * 0.18 * step(0.5, fract(gl_FragCoord.y * 0.5));

  // Fragility: hairline cracks that spread from the frame edges.
  if (uCracks > 0.001) {
    vec2 q = uv * vec2(uResolution.x / uResolution.y, 1.0) * 7.0;
    float n = abs(fbm(q) - 0.5);
    float edge = length(dir * vec2(1.3, 1.0));
    float crack = smoothstep(0.012, 0.0, n) * smoothstep(0.8 - uCracks * 0.45, 0.95, edge);
    c = mix(c, vec3(0.02), crack * 0.6);
  }

  float v = smoothstep(0.9, 0.25, length(dir * vec2(1.25, 1.0)));
  c *= mix(1.0, v, uVignette);
  c += (hash12(gl_FragCoord.xy + fract(uTime * 7.0) * 311.0) - 0.5) * uGrain;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}

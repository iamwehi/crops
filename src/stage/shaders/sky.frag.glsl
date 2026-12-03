// Gradient sky with sun, stars and drifting clouds. Output is linear HDR;
// the output pass tone-maps it.
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uDay;      // 0 night .. 1 day
uniform float uStorm;    // 0 calm .. 1 storm (low stability, smoke)
uniform vec3 uTint;
uniform float uTintAmount;
uniform float uTime;

varying vec3 vDir;

void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);

  vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));
  // Below the horizon: fade to a dark ground haze.
  col = mix(col, uHorizon * 0.35, smoothstep(0.0, -0.15, d.y));

  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  float calm = 1.0 - uStorm * 0.8;
  col += uSunColor * (pow(sd, 900.0) * 6.0 + pow(sd, 10.0) * 0.4) * calm;

  // Stars at night.
  vec2 sp = d.xz / max(d.y, 0.08) * 90.0;
  float star = step(0.9965, hash12(floor(sp))) * (0.6 + 0.4 * sin(uTime * 2.0 + hash12(floor(sp)) * 40.0));
  col += star * (1.0 - uDay) * calm * smoothstep(0.05, 0.4, d.y);

  // Clouds.
  vec2 cp = d.xz / (d.y + 0.2) * 1.4 + vec2(uTime * (0.006 + uStorm * 0.03), 0.0);
  float c = fbm(cp);
  float cover = mix(0.62, 0.3, uStorm);
  float cloud = smoothstep(cover, cover + 0.25, c) * smoothstep(-0.02, 0.25, d.y);
  vec3 lit = uHorizon * 0.9 + uSunColor * 0.25 * uDay;
  vec3 cloudCol = mix(lit, vec3(0.08, 0.085, 0.1) + uHorizon * 0.15, uStorm);
  col = mix(col, cloudCol, cloud * 0.85);

  col = mix(col, col * uTint * 1.4, uTintAmount * (1.0 - h * 0.6));
  gl_FragColor = vec4(col, 1.0);
}

// Floating portrait card above each character: round mask, rim light when the
// character is in the current arc, grey with bars when held, faded when gone.
uniform sampler2D uMap;
uniform vec3 uRimColor;
uniform float uRim;   // 0..1 involved
uniform float uHeld;  // 0..1 in custody
uniform float uFade;  // 1 visible .. 0 gone
uniform float uTime;

varying vec2 vUv;

void main() {
  vec2 c = vUv - 0.5;
  float r = length(c);
  if (r > 0.5) discard;

  // Unlit, so keep whites under the bloom threshold: only the rim should glow.
  vec3 col = texture2D(uMap, vUv).rgb * 0.8;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, vec3(l) * 0.7, uHeld);
  float bars = step(0.78, fract(vUv.x * 6.0)) * uHeld;
  col = mix(col, vec3(0.03), bars);

  float ring = smoothstep(0.43, 0.47, r);
  float pulse = 0.75 + 0.25 * sin(uTime * 3.0);
  vec3 ringCol = mix(vec3(0.85), uRimColor * (1.0 + 2.5 * pulse), uRim);
  col = mix(col, ringCol, ring);

  float alpha = uFade * smoothstep(0.5, 0.48, r);
  gl_FragColor = vec4(col, alpha);
}

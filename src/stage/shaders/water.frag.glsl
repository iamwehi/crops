// The river. uColor turns red for the red-river catastrophe.
uniform vec3 uColor;
uniform vec3 uSky;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uTime;

varying vec2 vUv;
varying vec3 vWorld;

void main() {
  vec2 p = vWorld.xz * 0.35 + vec2(uTime * 0.25, 0.0);
  float n = fbm(p) * 0.6 + fbm(p * 2.7 - uTime * 0.1) * 0.4;
  vec3 view = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(view.y, 0.0), 3.0);
  vec3 col = mix(uColor * (0.6 + n * 0.6), uSky, fres * 0.6);
  // Sun glints.
  vec3 r = reflect(-normalize(uSunDir), vec3(0.0, 1.0, 0.0));
  float glint = pow(max(dot(r, view), 0.0), 60.0) * smoothstep(0.55, 0.8, n);
  col += uSunColor * glint * 2.0;
  // Soft banks.
  float edge = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
  gl_FragColor = vec4(col, 0.92 * edge);
}

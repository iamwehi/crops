varying float vLife;

void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d) * (1.0 - vLife);
  vec3 hot = vec3(1.0, 0.85, 0.45);
  vec3 cool = vec3(0.9, 0.18, 0.04);
  gl_FragColor = vec4(mix(hot, cool, vLife) * 4.0 * a, a);
}

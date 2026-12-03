// Rising embers: each point loops upward from its base with its own phase.
attribute float aSeed;
uniform float uTime;
uniform float uIntensity;
uniform float uPixelRatio;
varying float vLife;

void main() {
  float life = fract(uTime * (0.35 + aSeed * 0.4) + aSeed * 7.0);
  vLife = life;
  vec3 p = position;
  p.y += life * (3.0 + aSeed * 4.0);
  p.x += sin(uTime * 2.0 + aSeed * 30.0) * 0.4 * life;
  p.z += cos(uTime * 1.7 + aSeed * 20.0) * 0.4 * life;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uIntensity * (1.0 - life) * (420.0 + aSeed * 420.0) * uPixelRatio / -mv.z;
}

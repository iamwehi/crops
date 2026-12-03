// A soft light cone (searchlights, spotlights on characters). Additive.
uniform vec3 uColor;
uniform float uIntensity;

varying vec2 vUv;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  float along = pow(vUv.y, 1.6);               // bright at the source (top of the cone)
  float facing = abs(dot(normalize(vNormalV), normalize(-vViewPos)));
  float soft = pow(facing, 2.0);               // fade at the silhouette
  float a = along * soft * uIntensity;
  gl_FragColor = vec4(uColor * a, a);
}

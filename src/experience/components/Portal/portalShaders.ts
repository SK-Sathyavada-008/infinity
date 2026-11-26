export const portalSurfaceVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uProximity;
  uniform float uHover;
  uniform float uDistortion;
  uniform float uReducedMotion;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vWave;

  void main() {
    vUv = uv;
    float motion = 1.0 - uReducedMotion;
    float t = uTime * motion;

    float wave =
      sin(position.x * 4.2 + t * 1.8) *
      cos(position.y * 4.5 - t * 1.4) *
      cos(position.z * 3.9 + t * 1.2);

    float amp = uDistortion * (0.04 + uProximity * 0.06 + uHover * 0.04);
    vec3 displaced = position + normal * wave * amp;

    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vWave = wave;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const portalRiftFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uProximity;
  uniform float uHover;
  uniform float uExpansion;
  uniform float uIsBlackHole;
  uniform float uReducedMotion;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vWave;

  void main() {
    vec2 centered = vUv - 0.5;
    float r = length(centered) * 2.0;
    float angle = atan(centered.y, centered.x);
    float motion = 1.0 - uReducedMotion;
    float t = uTime * motion;

    float swirl = sin(angle * 4.0 + r * 8.0 - t * 2.4 + vWave * 2.0) * 0.5 + 0.5;
    float pulse = 0.85 + 0.15 * sin(t * 2.1);

    if (uIsBlackHole > 0.5) {
      // Pitch-black singularity event horizon with warped accretion ring
      float horizon = smoothstep(0.42, 0.56, r);
      float accretion = smoothstep(0.95, 0.48, r) * smoothstep(0.38, 0.62, r);
      vec3 ringCol = mix(uPrimaryColor, uSecondaryColor, swirl);
      vec3 col = ringCol * accretion * (1.1 + uProximity * 1.1 + uHover * 0.7) * pulse;
      float alpha = clamp(horizon * (1.0 - smoothstep(0.84, 1.0, r)) + (1.0 - horizon), 0.0, 1.0);
      gl_FragColor = vec4(col, alpha);
      return;
    }

    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);

    float coreGlow = smoothstep(1.0, 0.05, r);
    float innerVortex = pow(0.5 + 0.5 * sin(r * 14.0 - t * 3.2 + angle * 2.0), 3.0);
    vec3 col = mix(uPrimaryColor, uSecondaryColor, swirl * 0.75 + fresnel * 0.4);
    col *= 0.58 + coreGlow * 0.88 + innerVortex * 0.38 + uProximity * 0.62 + uHover * 0.5 + uExpansion * 1.15;
    col += vec3(0.92, 0.96, 1.0) * fresnel * (0.3 + uHover * 0.45);

    float alpha = clamp((1.0 - smoothstep(0.82, 1.0, r)) * (0.8 + uProximity * 0.2), 0.16, 0.98);
    gl_FragColor = vec4(col * pulse, alpha);
  }
`;

export const portalOrbFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uProximity;
  uniform float uHover;
  uniform float uExpansion;
  uniform float uIsBlackHole;
  uniform float uReducedMotion;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vWave;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3);
    float motion = 1.0 - uReducedMotion;
    float t = uTime * motion;

    if (uIsBlackHole > 0.5) {
      // Abyssal singularity core with razor-thin gravitational lensing rim
      float rim = pow(1.0 - max(dot(N, V), 0.0), 4.2);
      vec3 lens = mix(uPrimaryColor, uSecondaryColor, vWave * 0.5 + 0.5);
      vec3 col = lens * rim * (1.8 + uProximity * 1.4 + uHover * 0.9 + uExpansion * 2.0);
      gl_FragColor = vec4(col, 1.0);
      return;
    }

    float band = sin(vWave * 5.5 + t * 1.7) * 0.5 + 0.5;
    vec3 inner = mix(uPrimaryColor * 0.18, uSecondaryColor * 0.55, band);
    vec3 rim = mix(uPrimaryColor, uSecondaryColor, fresnel);
    vec3 col = inner + rim * fresnel * (1.1 + uProximity * 1.1 + uHover * 0.75 + uExpansion * 1.4);

    gl_FragColor = vec4(col, 0.92);
  }
`;

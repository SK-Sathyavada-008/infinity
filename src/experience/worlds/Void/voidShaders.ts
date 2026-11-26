export const backdropVertexShader = /* glsl */ `
  varying vec3 vWorldDirection;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldDirection = normalize(worldPosition.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const backdropFragmentShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldDirection;

  void main() {
    vec3 dir = normalize(vWorldDirection);

    // Subtle deep-space directional gradients so the void feels boundless yet structured
    float verticalBand = smoothstep(-0.75, 0.85, dir.y);
    float cosmicWave =
      sin(dir.x * 2.4 + uTime * 0.04) *
      cos(dir.z * 2.1 - uTime * 0.03) *
      0.5 + 0.5;
    float nebulaVeil = smoothstep(0.15, 0.95, cosmicWave) * (1.0 - abs(dir.y) * 0.55);

    vec3 abyssBlack = vec3(0.007, 0.008, 0.018);
    vec3 deepIndigo = vec3(0.018, 0.020, 0.055);
    vec3 darkViolet = vec3(0.038, 0.022, 0.075);

    vec3 color = mix(abyssBlack, deepIndigo, verticalBand * 0.65);
    color = mix(color, darkViolet, nebulaVeil * 0.35);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export const starVertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mvPosition.z, 1.0);

    float twinkle = mix(
      1.0,
      0.62 + 0.38 * sin(uTime * 1.15 + aPhase),
      1.0 - uReducedMotion
    );

    float depthFade = smoothstep(105.0, 22.0, dist);
    vAlpha = twinkle * (0.35 + 0.65 * depthFade);
    vColor = aColor;

    gl_PointSize = clamp(aSize * uPixelRatio * (115.0 / dist), 0.8, 5.5);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const starFragmentShader = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float d = length(centered);
    if (d > 0.5) discard;

    float core = smoothstep(0.5, 0.06, d);
    float alpha = pow(core, 1.8) * vAlpha;

    gl_FragColor = vec4(vColor, alpha);
  }
`;

export const dustVertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReducedMotion;
  uniform float uProximity;

  varying float vAlpha;

  void main() {
    float motion = 1.0 - uReducedMotion;
    float t = uTime * aSpeed * motion;

    vec3 drifted = position + vec3(
      sin(t + aPhase) * 0.42,
      cos(t * 0.78 + aPhase * 1.3) * 0.35,
      sin(t * 0.63 - aPhase * 0.9) * 0.42
    ) * motion;

    vec4 mvPosition = modelViewMatrix * vec4(drifted, 1.0);
    float dist = max(-mvPosition.z, 0.8);

    float nearFade = smoothstep(1.1, 3.2, dist);
    float farFade = smoothstep(26.0, 6.0, dist);
    vAlpha = nearFade * farFade * (0.18 + uProximity * 0.24);

    gl_PointSize = clamp(aSize * uPixelRatio * (68.0 / dist), 1.0, 7.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const dustFragmentShader = /* glsl */ `
  varying float vAlpha;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float d = length(centered);
    if (d > 0.5) discard;

    float soft = pow(smoothstep(0.5, 0.0, d), 2.1);
    vec3 dustColor = vec3(0.56, 0.64, 0.96);

    gl_FragColor = vec4(dustColor, soft * vAlpha);
  }
`;

export const coreVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uProximity;
  uniform float uPulse;
  uniform float uReducedMotion;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vDisplacement;

  float harmonicField(vec3 p, float t) {
    float w1 = sin(p.x * 3.8 + t * 0.9) * cos(p.y * 3.5 - t * 0.7) * sin(p.z * 3.6 + t * 0.5);
    float w2 = sin((p.x + p.y) * 6.2 - t * 1.35) * cos((p.y - p.z) * 5.8 + t * 1.1);
    return w1 * 0.68 + w2 * 0.32;
  }

  void main() {
    float motion = 1.0 - uReducedMotion;
    float t = uTime * motion;

    float amplitude = mix(0.055, 0.125, uProximity) + uPulse * 0.065;
    float disp = harmonicField(position, t) * amplitude;
    vec3 displaced = position + normal * disp;

    // Approximate perturbed normal via small finite differences along tangent directions
    float eps = 0.03;
    float dx = harmonicField(position + vec3(eps, 0.0, 0.0), t) * amplitude - disp;
    float dy = harmonicField(position + vec3(0.0, eps, 0.0), t) * amplitude - disp;
    float dz = harmonicField(position + vec3(0.0, 0.0, eps), t) * amplitude - disp;
    vec3 perturbedNormal = normalize(normal - vec3(dx, dy, dz) * 3.2);

    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(mat3(modelMatrix) * perturbedNormal);
    vDisplacement = disp / max(amplitude, 0.001);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const coreFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uProximity;
  uniform float uPulse;
  uniform float uReducedMotion;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vDisplacement;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);
    float motion = 1.0 - uReducedMotion;
    float pulse = 0.85 + 0.15 * sin(uTime * 1.4 * motion);

    vec3 obsidian = vec3(0.024, 0.028, 0.072);
    vec3 abyssBlue = vec3(0.24, 0.38, 0.96);
    vec3 astralViolet = vec3(0.62, 0.44, 0.98);
    vec3 paleCore = vec3(0.84, 0.88, 1.0);

    float ridge = smoothstep(0.15, 0.95, vDisplacement * 0.5 + 0.5);
    vec3 rimColor = mix(abyssBlue, astralViolet, ridge);

    vec3 color = obsidian;
    color += rimColor * fresnel * (0.85 + uProximity * 1.15 + uPulse * 0.95) * pulse;
    color += paleCore * pow(fresnel, 4.0) * (0.25 + uProximity * 0.75 + uPulse * 0.7);
    color += abyssBlue * ridge * (0.08 + uProximity * 0.24 + uPulse * 0.25);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export const haloVertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const haloFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uProximity;
  uniform float uReducedMotion;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // On a BackSide sphere around the object, |dot(N, V)| peaks at center and fades cleanly to 0 at edges
    float radial = pow(abs(dot(N, V)), 3.4);
    float motion = 1.0 - uReducedMotion;
    float breath = 0.88 + 0.12 * sin(uTime * 0.95 * motion);

    vec3 indigoGlow = vec3(0.18, 0.27, 0.72);
    vec3 violetGlow = vec3(0.45, 0.28, 0.85);
    vec3 glowColor = mix(indigoGlow, violetGlow, uProximity * 0.65);

    float alpha = radial * (0.26 + uProximity * 0.34) * breath;
    gl_FragColor = vec4(glowColor, alpha);
  }
`;

export const causticShaftVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const causticShaftFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uReducedMotion;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float edgeFade = pow(abs(dot(N, V)), 1.6);

    float motion = 1.0 - uReducedMotion;
    float shimmer = 0.72 + 0.28 * sin(vUv.x * 18.0 + uTime * 0.8 * motion);
    float verticalFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);

    vec3 beamColor = vec3(0.08, 0.65, 0.78);
    float alpha = edgeFade * verticalFade * shimmer * 0.14;
    gl_FragColor = vec4(beamColor, alpha);
  }
`;

export const medusaBellVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uSonar;
  uniform float uReducedMotion;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vRimFactor;

  void main() {
    float motion = 1.0 - uReducedMotion;
    float pulse = sin(uTime * 1.9 * motion + uPhase) * 0.5 + 0.5;

    vec3 pos = position;
    // Rhythmic swimming contraction along the bell skirt
    float skirt = smoothstep(0.6, -0.4, pos.y);
    float radialExpand = (pulse * 0.16 + uSonar * 0.12) * skirt;
    pos.x *= 1.0 + radialExpand;
    pos.z *= 1.0 + radialExpand;
    pos.y += (1.0 - pulse) * 0.08 * skirt;

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vRimFactor = skirt;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const medusaBellFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uSonar;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vRimFactor;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.1);

    vec3 core = mix(uPrimaryColor * 0.22, uSecondaryColor * 0.75, vRimFactor);
    vec3 glow = mix(uPrimaryColor, uSecondaryColor, fresnel) * (fresnel * 1.45 + uSonar * 1.1);
    float alpha = clamp(0.24 + fresnel * 0.65 + vRimFactor * 0.2 + uSonar * 0.25, 0.0, 0.95);

    gl_FragColor = vec4(core + glow, alpha);
  }
`;

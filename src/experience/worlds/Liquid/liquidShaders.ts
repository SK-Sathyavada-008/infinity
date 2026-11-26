export const liquidPlaneVertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uRipple;
  uniform float uReducedMotion;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vElevation;

  float fluidWave(vec2 p, float t, vec2 ptr, float ripple) {
    float w1 = sin(p.x * 0.55 + t * 0.9) * cos(p.y * 0.48 - t * 0.75) * 0.55;
    float w2 = sin((p.x + p.y) * 0.95 - t * 1.25) * 0.28;

    // Interactive cursor displacement
    vec2 cursorWorld = ptr * 6.5;
    float distToCursor = length(p - cursorWorld);
    float cursorWake = sin(distToCursor * 2.2 - t * 3.5) * exp(-distToCursor * 0.28) * 0.62;

    // Click / Space radial shockwave
    float shock = sin(length(p) * 2.4 - t * 6.0) * exp(-length(p) * 0.16) * ripple * 0.95;

    return w1 + w2 + cursorWake + shock;
  }

  void main() {
    float motion = 1.0 - uReducedMotion;
    float t = uTime * motion;

    vec3 pos = position;
    vec2 p2 = pos.xz;
    float h = fluidWave(p2, t, uPointer, uRipple);
    pos.y += h;

    float eps = 0.12;
    float hx = fluidWave(p2 + vec2(eps, 0.0), t, uPointer, uRipple);
    float hz = fluidWave(p2 + vec2(0.0, eps), t, uPointer, uRipple);
    vec3 computedNormal = normalize(vec3(h - hx, eps, h - hz));

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(mat3(modelMatrix) * computedNormal);
    vElevation = h;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const liquidSurfaceFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uRipple;
  uniform float uReducedMotion;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vElevation;

  vec3 thinFilmIridescence(float cosTheta, float shift) {
    vec3 phase = vec3(0.0, 2.094, 4.188);
    return 0.5 + 0.5 * cos(6.28318 * (cosTheta * 1.45 + shift) + phase);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.6);

    float motion = 1.0 - uReducedMotion;
    float shift = vElevation * 0.24 + uTime * 0.05 * motion;
    vec3 iri = thinFilmIridescence(ndotv, shift);

    vec3 deepMercury = vec3(0.03, 0.06, 0.12);
    vec3 skyReflect = mix(vec3(0.08, 0.28, 0.42), vec3(0.55, 0.25, 0.65), fresnel);

    vec3 color = mix(deepMercury, skyReflect, 0.35 + fresnel * 0.55);
    color += iri * (0.35 + fresnel * 0.85 + uRipple * 0.45);

    float distFade = smoothstep(22.0, 4.0, length(vWorldPos.xz));
    gl_FragColor = vec4(color, 0.92 * distFade);
  }
`;

export const liquidBlobVertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uRipple;
  uniform float uReducedMotion;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vWave;

  void main() {
    float motion = 1.0 - uReducedMotion;
    float t = uTime * motion;

    float wave =
      sin(position.x * 2.8 + t * 1.4 + uPointer.x * 2.5) *
      cos(position.y * 2.6 - t * 1.2 + uPointer.y * 2.5) *
      sin(position.z * 2.9 + t * 0.9);

    float amp = 0.16 + uRipple * 0.12;
    vec3 displaced = position + normal * wave * amp;

    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vWave = wave;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const transitionVeilVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    // Render directly in clip-space to cover 100% of the viewport regardless of aspect ratio
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const transitionVeilFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uIntensity;
  uniform float uMode; // 0: zoom, 1: warp, 2: fade, 3: morph, 4: dissolve, 5: expansion
  uniform float uAspect;
  uniform vec3 uAccentColor;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    if (uOpacity <= 0.001) discard;

    vec2 centered = vUv - 0.5;
    centered.x *= uAspect;
    float dist = length(centered);
    float angle = atan(centered.y, centered.x);

    vec3 darkBase = vec3(0.012, 0.012, 0.032);
    vec3 color = darkBase;
    float alpha = uOpacity;
    float dither = (hash21(vUv * 420.0 + uTime) - 0.5) * 0.008;

    if (uMode < 0.5) {
      // 0: ZOOM — tunnel vignette with bright portal center flash
      float ring = smoothstep(0.65, 0.08, dist);
      float streak = sin(dist * 24.0 - uTime * 8.0) * 0.5 + 0.5;
      color = mix(darkBase, uAccentColor * 1.25, ring * uIntensity * (0.45 + 0.35 * streak));
      alpha = clamp(uOpacity * (0.65 + 0.55 * smoothstep(0.1, 0.75, dist + uOpacity)), 0.0, 1.0);
    } else if (uMode < 1.5) {
      // 1: WARP — radial hyperspace streaks with subtle chromatic split
      float rays = pow(abs(sin(angle * 18.0 + uTime * 2.5)), 5.0);
      float raysShift = pow(abs(sin(angle * 18.0 + uTime * 2.5 + 0.14)), 5.0);
      float radialPulse = smoothstep(0.05, 0.9, dist);
      vec3 streakColor = vec3(
        mix(uAccentColor.r, 0.96, 0.35) * raysShift,
        mix(uAccentColor.g, 0.95, 0.35) * rays,
        mix(uAccentColor.b, 1.0, 0.4) * rays
      );
      color = mix(darkBase, streakColor * 1.35, radialPulse * uIntensity * 0.9);
      alpha = clamp(uOpacity * (0.55 + 0.65 * radialPulse + uOpacity * 0.45), 0.0, 1.0);
    } else if (uMode < 2.5) {
      // 2: FADE — deep atmospheric eclipse
      float vignette = smoothstep(0.85, 0.1, dist);
      color = mix(darkBase, uAccentColor * 0.22, vignette * uIntensity * 0.55);
      alpha = uOpacity;
    } else if (uMode < 3.5) {
      // 3: MORPH — geometric faceted iris & hexagonal shards
      float hexAngle = floor((angle + 3.14159265) / 1.04719755) * 1.04719755;
      float facet = abs(cos(angle - hexAngle));
      float iris = smoothstep(0.85 - uOpacity * 0.9, 0.15, dist * facet);
      float edge = smoothstep(0.08, 0.0, abs(dist * facet - (1.0 - uOpacity) * 0.75));
      color = mix(darkBase, uAccentColor * 1.35, edge * uIntensity);
      alpha = clamp(uOpacity * (0.8 + 0.4 * iris), 0.0, 1.0);
    } else if (uMode < 4.5) {
      // 4: DISSOLVE — luminous particle ash dissolve
      float n = noise2(vUv * 26.0 + vec2(uTime * 0.4, -uTime * 0.3));
      float threshold = 1.0 - uOpacity;
      float edgeGlow = smoothstep(0.14, 0.0, abs(n - threshold));
      color = mix(darkBase, uAccentColor * 1.4, edgeGlow * uIntensity);
      alpha = smoothstep(threshold - 0.12, threshold + 0.12, n + uOpacity * 0.25);
    } else {
      // 5: EXPANSION — portal aperture expanding radially from center
      float wave = sin(dist * 16.0 - uTime * 5.0) * 0.03;
      float aperture = smoothstep(0.05, 0.85, (dist + wave) * (1.25 - uOpacity * 0.85));
      float rim = smoothstep(0.12, 0.0, abs(dist - uOpacity * 0.85));
      color = mix(darkBase, uAccentColor * 1.45, rim * uIntensity * 0.95);
      alpha = clamp(uOpacity * (0.75 + 0.4 * (1.0 - aperture)), 0.0, 1.0);
    }

    gl_FragColor = vec4(max(color + dither, 0.0), alpha);
  }
`;

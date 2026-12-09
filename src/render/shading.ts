import * as THREE from 'three';

/** Uniforms shared by every stylised material, updated once per frame. */
export const sharedUniforms = {
  uTime: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uDetail: { value: null as THREE.Texture | null },
  uCloudStrength: { value: 0.16 },
  /** See-through cutout around the player: centre (drawing-buffer px), radius px, window depth. */
  uCut: { value: new THREE.Vector4(-1e4, -1e4, 0, 0) },
  /** 0 dry → 1 soaked; darkens and cools the ground in rain. */
  uWet: { value: 0 },
  /** Tint applied to unlit water so it follows the time of day. */
  uWaterLight: { value: new THREE.Color(1, 1, 1) },
};

export interface StyleOptions {
  /** Sway amount per unit of local height. */
  wind?: number;
  /** Bend away from the player (tall grass). */
  push?: boolean;
  /** Drifting cloud shadows. */
  clouds?: boolean;
  /** Terrain surface detail driven by the `surface` attribute. */
  detail?: boolean;
  /** Dither away fragments that hide the player. */
  cutout?: boolean;
}

const vertexPars = /* glsl */`
uniform float uTime;
uniform vec3 uPlayer;
varying vec3 vStWorld;
#ifdef ST_DETAIL
attribute vec3 surface;
varying vec3 vSurface;
#endif
`;

const fragmentPars = /* glsl */`
uniform float uTime;
uniform sampler2D uDetail;
uniform float uCloudStrength;
uniform vec4 uCut;
uniform float uWet;
varying vec3 vStWorld;
#ifdef ST_DETAIL
varying vec3 vSurface;
#endif
`;

const windVertex = /* glsl */`
#include <begin_vertex>
#if defined(ST_WIND)
  vec3 stOrigin = vec3(0.0);
  #ifdef USE_INSTANCING
    stOrigin = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #endif
  stOrigin = (modelMatrix * vec4(stOrigin, 1.0)).xyz;
  float stHeight = max(position.y, 0.0);
  float stSway = stHeight * stHeight * ST_WIND;
  float stGust = 0.65 + 0.35 * sin(uTime * 0.37 + stOrigin.x * 0.05 + stOrigin.z * 0.03);
  vec3 stOffset = vec3(
    sin(uTime * 1.9 + stOrigin.x * 0.7 + stOrigin.z * 0.4) * 0.6 + 0.4,
    0.0,
    cos(uTime * 1.4 + stOrigin.x * 0.5 - stOrigin.z * 0.6) * 0.35
  ) * stSway * stGust;
  #ifdef ST_PUSH
    vec2 stAway = stOrigin.xz - uPlayer.xz;
    float stDist = length(stAway);
    float stPush = 1.0 - smoothstep(0.35, 1.35, stDist);
    stOffset.xz += normalize(stAway + vec2(0.0001)) * stPush * stHeight * 0.55;
    stOffset.y -= stPush * stHeight * 0.32;
  #endif
  #ifdef USE_INSTANCING
    mat3 stBasis = mat3(instanceMatrix);
    float stScale2 = max(dot(stBasis[0], stBasis[0]), 0.0001);
    stOffset = (transpose(stBasis) * stOffset) / stScale2;
  #endif
  transformed += stOffset;
#endif
`;

const worldVertex = /* glsl */`
#include <project_vertex>
vec4 stWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  stWorld = instanceMatrix * stWorld;
#endif
stWorld = modelMatrix * stWorld;
vStWorld = stWorld.xyz;
#ifdef ST_DETAIL
  vSurface = surface;
#endif
`;

const colourFragment = /* glsl */`
#include <color_fragment>
#ifdef ST_CUTOUT
  float stCutDist = distance(gl_FragCoord.xy, uCut.xy);
  if (gl_FragCoord.z < uCut.w && stCutDist < uCut.z) {
    float stFade = 1.0 - smoothstep(uCut.z * 0.55, uCut.z, stCutDist);
    float stDither = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
    if (stDither < stFade * 0.88) discard;
  }
#endif
#ifdef ST_DETAIL
  vec2 stUv = vStWorld.xz * 0.32;
  vec3 stDet = texture2D(uDetail, stUv).rgb;
  float stMottle = texture2D(uDetail, vStWorld.xz * 0.043 + 0.37).r;
  float stD = stDet.r * vSurface.x + stDet.g * vSurface.y + stDet.b * vSurface.z;
  diffuseColor.rgb *= 0.8 + 0.4 * stD;
  diffuseColor.rgb *= 0.92 + 0.16 * stMottle * vSurface.x;
  diffuseColor.rgb *= 1.0 - uWet * 0.22;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.97, 1.05), uWet);
#endif
#ifdef ST_CLOUDS
  float stCloud = texture2D(uDetail, vStWorld.xz * 0.011 + uTime * vec2(0.0045, 0.0021)).r;
  stCloud *= texture2D(uDetail, vStWorld.xz * 0.006 - uTime * vec2(0.0018, 0.003) + 0.5).r;
  diffuseColor.rgb *= 1.0 - uCloudStrength * smoothstep(0.24, 0.42, stCloud);
#endif
`;

export function stylize<T extends THREE.Material>(material: T, options: StyleOptions): T {
  const defines: Record<string, string> = {};
  if (options.wind) defines.ST_WIND = options.wind.toFixed(4);
  if (options.push) defines.ST_PUSH = '';
  if (options.clouds) defines.ST_CLOUDS = '';
  if (options.detail) defines.ST_DETAIL = '';
  if (options.cutout) defines.ST_CUTOUT = '';
  const target = material as THREE.Material & { defines?: Record<string, string> };
  target.defines = { ...(target.defines ?? {}), ...defines };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uPlayer = sharedUniforms.uPlayer;
    shader.uniforms.uDetail = sharedUniforms.uDetail;
    shader.uniforms.uCloudStrength = sharedUniforms.uCloudStrength;
    shader.uniforms.uCut = sharedUniforms.uCut;
    shader.uniforms.uWet = sharedUniforms.uWet;
    shader.vertexShader = vertexPars + shader.vertexShader
      .replace('#include <begin_vertex>', windVertex)
      .replace('#include <project_vertex>', worldVertex);
    shader.fragmentShader = fragmentPars + shader.fragmentShader
      .replace('#include <color_fragment>', colourFragment);
  };
  const key = Object.keys(defines).sort().map((name) => `${name}=${defines[name]}`).join('|');
  material.customProgramCacheKey = () => `stylized:${key}`;
  return material;
}

function wrapNoise(size: number, cells: number, seed: number): Float32Array {
  const lattice = new Float32Array(cells * cells);
  let s = seed >>> 0;
  for (let i = 0; i < lattice.length; i++) {
    s = Math.imul(s ^ (s >>> 15), 2246822519) ^ (s + 0x9e3779b9);
    lattice[i] = ((s >>> 0) % 10000) / 10000;
  }
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = x / size * cells, fy = y / size * cells;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const at = (a: number, b: number) => lattice[((b % cells) * cells) + (a % cells)];
    const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
    out[y * size + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  }
  return out;
}

/** A tileable RGBA texture: R soft mottling, G cobbles, B dirt speckle. Built in code. */
export function detailTexture(): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const n1 = wrapNoise(size, 8, 11), n2 = wrapNoise(size, 16, 23), n3 = wrapNoise(size, 32, 37), n4 = wrapNoise(size, 64, 41);
  // Cobbles: jittered cells, darker mortar near cell edges.
  const cells = 6;
  const points: Array<[number, number]> = [];
  let s = 1234567;
  const r = () => { s = Math.imul(s ^ (s >>> 13), 1103515245) + 12345; return ((s >>> 8) & 0xffff) / 65535; };
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) points.push([(x + 0.2 + r() * 0.6) / cells, (y + 0.2 + r() * 0.6) / cells]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const u = x / size, v = y / size;
    let first = 9, second = 9, owner = 0;
    for (let k = 0; k < points.length; k++) for (const ox of [-1, 0, 1]) for (const oy of [-1, 0, 1]) {
      const dx = points[k][0] + ox - u, dy = points[k][1] + oy - v;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < first) { second = first; first = d; owner = k; } else if (d < second) second = d;
    }
    const edge = Math.min(1, (second - first) * cells * 3.2);
    const stoneTone = 0.72 + ((owner * 0.6180339) % 1) * 0.28;
    const cobble = edge < 0.35 ? 0.3 + edge : stoneTone * (0.9 + n3[i] * 0.2);
    const mottle = n1[i] * 0.5 + n2[i] * 0.3 + n3[i] * 0.2;
    const speckle = 0.55 + n3[i] * 0.25 + n4[i] * 0.35 - (n4[i] > 0.82 ? 0.25 : 0);
    data[i * 4] = Math.round(Math.min(1, mottle) * 255);
    data[i * 4 + 1] = Math.round(Math.min(1, cobble) * 255);
    data[i * 4 + 2] = Math.round(Math.min(1, speckle) * 255);
    data[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Stylised water: depth-tinted, wavy highlights and animated shore foam. */
export function waterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uShallow: { value: new THREE.Color(0x5fd8cf) },
      uDeep: { value: new THREE.Color(0x1d6cb0) },
      uSky: { value: new THREE.Color(0xb6dcf6) },
      uFoam: { value: new THREE.Color(0xf4fbff) },
      uSun: { value: new THREE.Vector3(-0.45, 0.8, 0.4).normalize() },
      uLight: { value: new THREE.Color(1, 1, 1) },
    }]) as Record<string, THREE.IUniform>,
    vertexShader: /* glsl */`
      attribute float depth;
      uniform float uTime;
      varying float vDepth;
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vDepth = depth;
        vec3 p = position;
        p.y += sin(uTime * 1.3 + position.x * 0.8 + position.z * 0.5) * 0.025 * smoothstep(0.1, 0.8, depth);
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform sampler2D uDetail;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uFoam;
      uniform vec3 uSun;
      uniform vec3 uLight;
      uniform vec3 uSky;
      varying float vDepth;
      varying vec3 vWorld;
      #include <fog_pars_fragment>
      void main() {
        float d = clamp(vDepth, 0.0, 2.0);
        vec2 p = vWorld.xz;
        float n1 = texture2D(uDetail, p * 0.07 + uTime * vec2(0.012, 0.008)).r;
        float n2 = texture2D(uDetail, p * 0.11 - uTime * vec2(0.01, -0.013)).r;
        float waves = n1 + n2;
        vec3 normal = normalize(vec3((n1 - 0.5) * 0.9, 1.0, (n2 - 0.5) * 0.9));
        vec3 colour = mix(uShallow, uDeep, smoothstep(0.05, 0.95, d));
        vec3 view = normalize(cameraPosition - vWorld);
        float spec = pow(max(dot(reflect(-uSun, normal), view), 0.0), 60.0);
        // Fresnel: glancing water mirrors the sky.
        float fresnel = 0.04 + 0.42 * pow(1.0 - max(dot(view, normal), 0.0), 4.0);
        // Soft sunlit ripple bands in the shallows (ridged noise, two drifting layers).
        float r1 = 1.0 - abs(texture2D(uDetail, p * 0.16 + uTime * vec2(0.018, 0.011)).r * 2.0 - 1.0);
        float r2 = 1.0 - abs(texture2D(uDetail, p * 0.21 - uTime * vec2(0.014, -0.02)).r * 2.0 - 1.0);
        float caustic = pow(min(r1, r2), 10.0) * (1.0 - smoothstep(0.15, 0.9, d)) * 0.3;
        float glint = texture2D(uDetail, p * 0.45 + uTime * vec2(0.05, -0.04)).r * texture2D(uDetail, p * 0.38 - uTime * vec2(0.03, 0.05)).r;
        float sparkle = smoothstep(0.53, 0.6, glint) * smoothstep(0.2, 0.6, d);
        colour *= 0.93 + 0.14 * n1;
        colour = mix(colour, uSky * 1.05, fresnel);
        colour += vec3(1.0, 0.98, 0.9) * (spec * 0.8 + sparkle * 0.35 + caustic);
        float edge = 1.0 - smoothstep(0.0, 0.2 + 0.08 * sin(uTime * 1.6 + p.x * 1.3 + p.y * 0.7), d);
        float foamBreak = smoothstep(0.38, 0.62, texture2D(uDetail, p * 0.35 + uTime * 0.03).b);
        float foam = clamp(edge * (0.55 + 0.45 * foamBreak), 0.0, 1.0);
        colour = mix(colour, uFoam, foam * 0.9);
        float cloud = texture2D(uDetail, p * 0.011 + uTime * vec2(0.0045, 0.0021)).r;
        colour *= 1.0 - 0.1 * smoothstep(0.55, 0.78, cloud);
        colour *= uLight;
        float alpha = mix(0.42, 0.9, smoothstep(0.0, 0.7, d));
        alpha = max(alpha, foam * 0.95);
        gl_FragColor = vec4(colour, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

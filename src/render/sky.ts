import * as THREE from 'three';
import type { Biome } from '../world';

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog' | 'sandstorm';

export const WEATHER_LABELS: Record<Weather, string> = {
  clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', storm: 'Thunderstorm', snow: 'Snow', fog: 'Fog', sandstorm: 'Sandstorm',
};

/** Weighted weather tables per biome. */
const WEATHER_TABLE: Record<Biome, Array<[Weather, number]>> = {
  grassland: [['clear', 5], ['cloudy', 3], ['rain', 2], ['storm', 0.6], ['fog', 0.6]],
  meadow: [['clear', 6], ['cloudy', 3], ['rain', 1.5], ['fog', 0.8]],
  forest: [['clear', 3], ['cloudy', 3], ['rain', 3], ['fog', 1.5], ['storm', 0.5]],
  jungle: [['clear', 2], ['cloudy', 2], ['rain', 4], ['storm', 1.5], ['fog', 1]],
  mountain: [['clear', 3], ['cloudy', 3], ['snow', 2], ['fog', 2]],
  desert: [['clear', 8], ['cloudy', 1], ['sandstorm', 2]],
  swamp: [['cloudy', 3], ['rain', 3], ['fog', 3], ['storm', 1]],
  tundra: [['clear', 2], ['cloudy', 3], ['snow', 5], ['fog', 1]],
  savanna: [['clear', 7], ['cloudy', 2], ['storm', 1], ['sandstorm', 0.7]],
  coast: [['clear', 5], ['cloudy', 3], ['rain', 2], ['storm', 1.2]],
  river: [['clear', 5], ['cloudy', 3], ['rain', 2], ['fog', 1]],
  ocean: [['clear', 5], ['cloudy', 3], ['rain', 2], ['storm', 1.5]],
};

function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1442695041) ^ 0x2545f491;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Weather for a region during a three-hour period of game time; repeatable for a world. */
export function weatherFor(seedNumber: number, rx: number, rz: number, period: number, biome: Biome): Weather {
  // Neighbouring regions share weather fronts in blocks of 3×3.
  const fx = Math.floor(rx / 3), fz = Math.floor(rz / 3);
  const table = WEATHER_TABLE[biome];
  const total = table.reduce((sum, [, w]) => sum + w, 0);
  let roll = hash(fx * 31 + seedNumber, fz * 17 - seedNumber, period) * total;
  for (const [weather, weight] of table) { roll -= weight; if (roll <= 0) return weather; }
  return 'clear';
}

export interface Environment {
  hour: number;
  weather: Weather;
  /** 0–1, how fully the weather has set in. */
  strength: number;
}

export interface Lighting {
  sky: THREE.Color;
  sunColour: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  sunDirection: THREE.Vector3;
  /** 0 by day, 1 at full night. */
  night: number;
  clouds: number;
  fogScale: number;
  exposure: number;
  wet: number;
}

const KEYS: Array<{ hour: number; sky: number; sun: number; sunI: number; hemi: number; hemiI: number }> = [
  { hour: 0, sky: 0x141c3a, sun: 0x9fb4ff, sunI: 0.42, hemi: 0x3f4f86, hemiI: 0.38 },
  { hour: 4.5, sky: 0x19234a, sun: 0x9fb4ff, sunI: 0.42, hemi: 0x3f4f86, hemiI: 0.4 },
  { hour: 6, sky: 0xf4b48a, sun: 0xffa868, sunI: 2.1, hemi: 0xc8b8e0, hemiI: 0.8 },
  { hour: 8, sky: 0xbfe0f6, sun: 0xffe6bf, sunI: 3.1, hemi: 0xb8d6ff, hemiI: 0.82 },
  { hour: 12, sky: 0xb6dcf6, sun: 0xfff1d8, sunI: 3.4, hemi: 0xbcd8ff, hemiI: 0.88 },
  { hour: 16.5, sky: 0xc4def0, sun: 0xffdca4, sunI: 3.2, hemi: 0xc4d8f6, hemiI: 0.82 },
  { hour: 18.5, sky: 0xf2ae80, sun: 0xff9f62, sunI: 2.4, hemi: 0xd8c0d8, hemiI: 0.85 },
  { hour: 20, sky: 0x37336a, sun: 0x8a9aff, sunI: 0.7, hemi: 0x52548e, hemiI: 0.55 },
  { hour: 24, sky: 0x141c3a, sun: 0x9fb4ff, sunI: 0.42, hemi: 0x3f4f86, hemiI: 0.38 },
];

const a = new THREE.Color(), b = new THREE.Color();

/** Lighting for an hour of the day, adjusted for weather. */
export function lightingFor(env: Environment, out?: Lighting): Lighting {
  const hour = ((env.hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].hour <= hour) i++;
  const k0 = KEYS[i], k1 = KEYS[i + 1];
  const t = (hour - k0.hour) / Math.max(0.001, k1.hour - k0.hour);
  const s = t * t * (3 - 2 * t);
  const result = out ?? {
    sky: new THREE.Color(), sunColour: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(),
    sunDirection: new THREE.Vector3(), sunIntensity: 0, hemiIntensity: 0, night: 0, clouds: 0, fogScale: 1, exposure: 1, wet: 0,
  };
  result.sky.copy(a.setHex(k0.sky)).lerp(b.setHex(k1.sky), s);
  result.sunColour.copy(a.setHex(k0.sun)).lerp(b.setHex(k1.sun), s);
  result.hemiSky.copy(a.setHex(k0.hemi)).lerp(b.setHex(k1.hemi), s);
  result.sunIntensity = k0.sunI + (k1.sunI - k0.sunI) * s;
  result.hemiIntensity = k0.hemiI + (k1.hemiI - k0.hemiI) * s;
  // Sun travels east → west; at night the moon lights from the opposite arc.
  const day = hour >= 5.5 && hour <= 19.5;
  const arc = day ? (hour - 5.5) / 14 : ((hour + 24 - 19.5) % 24) / 10;
  const elevation = Math.max(0.18, Math.sin(arc * Math.PI)) * (day ? 1 : 0.8);
  const azimuth = -Math.PI * 0.85 + arc * Math.PI * 0.9;
  result.sunDirection.set(Math.cos(azimuth) * (1 - elevation * 0.5), elevation + 0.25, Math.sin(azimuth) * 0.6 + 0.35).normalize();
  result.night = hour < 5 || hour > 20.5 ? 1 : hour < 6.5 ? (6.5 - hour) / 1.5 : hour > 18.8 ? Math.min(1, (hour - 18.8) / 1.7) : 0;
  // Ground bounce picks up the grass colour, which keeps shadows lively rather than grey.
  result.hemiGround.setHex(0x5f7d3c).lerp(a.setHex(0x26283e), result.night);

  // Weather dims the sun, greys the sky and pulls the fog in.
  const w = env.strength;
  const grey = { clear: 0, cloudy: 0.35, rain: 0.6, storm: 0.8, snow: 0.45, fog: 0.5, sandstorm: 0.4 }[env.weather] * w;
  const tint = env.weather === 'sandstorm' ? a.setHex(0xd8b878) : env.weather === 'snow' ? a.setHex(0xdfe6ee) : a.setHex(0x8f99a3);
  result.sky.lerp(tint.clone().multiplyScalar(1 - result.night * 0.75), grey * 0.85);
  result.sunIntensity *= 1 - grey * 0.75;
  result.hemiIntensity *= 1 - grey * 0.32;
  result.clouds = 0.16 + { clear: 0, cloudy: 0.2, rain: 0.28, storm: 0.38, snow: 0.18, fog: 0.05, sandstorm: 0.08 }[env.weather] * w;
  result.fogScale = 1 - { clear: 0, cloudy: 0.05, rain: 0.28, storm: 0.38, snow: 0.35, fog: 0.62, sandstorm: 0.55 }[env.weather] * w;
  result.wet = (env.weather === 'rain' || env.weather === 'storm' ? 1 : 0) * w;
  result.exposure = 0.96 + result.night * 0.2 - grey * 0.06;
  return result;
}

/** Rain, snow and dust particles that follow the camera. */
export class Precipitation {
  readonly object = new THREE.Group();
  private readonly rain: THREE.LineSegments;
  private readonly flakes: THREE.Points;
  private readonly uniforms = {
    uTime: { value: 0 },
    uCentre: { value: new THREE.Vector3() },
    uAmount: { value: 0 },
    uWind: { value: new THREE.Vector2(0.15, 0.05) },
    uColour: { value: new THREE.Color(0xffffff) },
    uSize: { value: 6 },
  };
  private mode: 'rain' | 'snow' | 'dust' | null = null;

  constructor() {
    const box = 46, height = 26;
    const count = 2600;
    const rainPositions = new Float32Array(count * 2 * 3);
    const rainSeeds = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * box, y = Math.random() * height, z = (Math.random() - 0.5) * box;
      rainPositions.set([x, y, z, x, y, z], i * 6);
      rainSeeds[i * 2] = 0; rainSeeds[i * 2 + 1] = 1;
    }
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    rainGeometry.setAttribute('tail', new THREE.BufferAttribute(rainSeeds, 1));
    this.rain = new THREE.LineSegments(rainGeometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute float tail; uniform float uTime; uniform vec3 uCentre; uniform float uAmount; uniform vec2 uWind;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float fall = mod(p.y - uTime * 22.0, ${height.toFixed(1)});
          // Wrap the drop's head first so both ends of a streak stay together.
          vec2 head = p.xz + uWind * (${height.toFixed(1)} - fall);
          head = mod(head - uCentre.xz + ${(box / 2).toFixed(1)}, ${box.toFixed(1)}) - ${(box / 2).toFixed(1)} + uCentre.xz;
          p.xz = head + tail * uWind * 1.3;
          p.y = fall + tail * 0.6 + uCentre.y - 2.0;
          float keep = step(fract(position.x * 12.9898 + position.z * 78.233), uAmount);
          vAlpha = keep * (0.14 + 0.2 * tail);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'varying float vAlpha; void main(){ if (vAlpha < 0.01) discard; gl_FragColor = vec4(0.82, 0.88, 0.95, vAlpha); }',
    }));
    this.rain.frustumCulled = false;

    const flakeCount = 1800;
    const flakePositions = new Float32Array(flakeCount * 3);
    for (let i = 0; i < flakeCount; i++) flakePositions.set([(Math.random() - 0.5) * box, Math.random() * height, (Math.random() - 0.5) * box], i * 3);
    const flakeGeometry = new THREE.BufferGeometry();
    flakeGeometry.setAttribute('position', new THREE.BufferAttribute(flakePositions, 3));
    this.flakes = new THREE.Points(flakeGeometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: /* glsl */`
        uniform float uTime; uniform vec3 uCentre; uniform float uAmount; uniform vec2 uWind; uniform float uSize;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float speed = 1.6 + fract(position.x * 3.7) * 1.4;
          float fall = mod(p.y - uTime * speed * (uWind.x > 1.0 ? 0.4 : 1.0), ${height.toFixed(1)});
          p.y = fall;
          p.x += sin(uTime * 0.9 + position.z) * 0.6 + uWind.x * uTime;
          p.z += cos(uTime * 0.7 + position.x) * 0.6 + uWind.y * uTime;
          p.xz = mod(p.xz - uCentre.xz + ${(box / 2).toFixed(1)}, ${box.toFixed(1)}) - ${(box / 2).toFixed(1)} + uCentre.xz;
          p.y += uCentre.y - 2.0;
          vAlpha = step(fract(position.x * 12.9898 + position.z * 78.233), uAmount);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * (30.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`uniform vec3 uColour; varying float vAlpha;
        void main(){ float d = length(gl_PointCoord - 0.5); if (vAlpha < 0.01 || d > 0.5) discard; gl_FragColor = vec4(uColour, vAlpha * smoothstep(0.5, 0.15, d) * 0.85); }`,
    }));
    this.flakes.frustumCulled = false;
    this.object.add(this.rain, this.flakes);
    this.rain.visible = this.flakes.visible = false;
  }

  update(env: Environment, centre: THREE.Vector3, dt: number, reducedMotion: boolean): void {
    if (!reducedMotion) this.uniforms.uTime.value += dt;
    this.uniforms.uCentre.value.copy(centre);
    const w = env.strength;
    this.mode = env.weather === 'rain' || env.weather === 'storm' ? 'rain' : env.weather === 'snow' ? 'snow' : env.weather === 'sandstorm' ? 'dust' : null;
    this.rain.visible = this.mode === 'rain' && w > 0.02;
    this.flakes.visible = (this.mode === 'snow' || this.mode === 'dust') && w > 0.02;
    this.uniforms.uAmount.value = (env.weather === 'storm' ? 1 : env.weather === 'rain' ? 0.6 : env.weather === 'snow' ? 0.8 : 0.9) * w;
    if (this.mode === 'rain') this.uniforms.uWind.value.set(env.weather === 'storm' ? 0.35 : 0.12, 0.06);
    if (this.mode === 'snow') { this.uniforms.uWind.value.set(0.25, 0.1); this.uniforms.uColour.value.setHex(0xffffff); this.uniforms.uSize.value = 7; }
    if (this.mode === 'dust') { this.uniforms.uWind.value.set(4.5, 1.2); this.uniforms.uColour.value.setHex(0xe0c58a); this.uniforms.uSize.value = 5; }
  }

  dispose(): void {
    this.rain.geometry.dispose();
    (this.rain.material as THREE.Material).dispose();
    this.flakes.geometry.dispose();
    (this.flakes.material as THREE.Material).dispose();
  }
}

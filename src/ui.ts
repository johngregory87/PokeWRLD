import type { Biome } from './world';

/** Small inline icons drawn in code (24×24, currentColor). */
const ICONS: Record<string, string> = {
  party: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M3 12h6m6 0h6" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  dex: '<rect x="4" y="3" width="16" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="9" cy="9" r="2.4" fill="currentColor"/><path d="M8 15h8M8 18h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  map: '<path d="M3 6l6-2.5 6 2.5 6-2.5v14.5l-6 2.5-6-2.5-6 2.5z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M9 3.5v14.5M15 6v14.5" stroke="currentColor" stroke-width="2"/>',
  settings: '<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  fish: '<path d="M6 3v11a5 5 0 0 0 10 0v-2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M13 13l3-2 3 2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="3" r="1.6" fill="currentColor"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  coin: '<circle cx="12" cy="12" r="9" fill="#f6c84a" stroke="#b9862a" stroke-width="2"/><path d="M9 8h4a2.5 2.5 0 0 1 0 5H9V8zm0 5v4" fill="none" stroke="#8a5f17" stroke-width="2" stroke-linecap="round"/>',
  ball: '<circle cx="12" cy="12" r="9" fill="#fff" stroke="#26222c" stroke-width="2"/><path d="M3 12a9 9 0 0 1 18 0z" fill="#e2463f" stroke="#26222c" stroke-width="2"/><circle cx="12" cy="12" r="2.8" fill="#fff" stroke="#26222c" stroke-width="2"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" fill="currentColor"/>',
  bag: '<path d="M5 8h14l-1 12H6L5 8z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  swap: '<path d="M5 8h13l-3-3M19 16H6l3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  run: '<path d="M14 4a2 2 0 1 0 0 .01M9 21l3-6 3 2v4M7 12l3-4h4l3 3 3 1M12 8l-2 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  trophy: '<path d="M7 4h10v4a5 5 0 0 1-10 0V4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8M9.5 17h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  sword: '<path d="M14 4h6v6L10 20l-4-4L14 4zM4 20l2-2M8 14l2 2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>',
  pc: '<rect x="3" y="4" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M9 20h6M12 16v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  shop: '<path d="M4 9l2-5h12l2 5M4 9v11h16V9M4 9h16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M10 20v-5h4v5" stroke="currentColor" stroke-width="2.2"/>',
  trade: '<path d="M7 4L3 8l4 4M3 8h12M17 20l4-4-4-4M21 16H9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  home: '<path d="M4 11l8-7 8 7v9H4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M10 20v-6h4v6" stroke="currentColor" stroke-width="2.2"/>',
  sound: '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>',
  oak: '<circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 14v7" stroke="currentColor" stroke-width="2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  target: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4" stroke="currentColor" stroke-width="2"/>',
  sparkle: '<path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z" fill="currentColor"/>',
  arrowLeft: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  arrowRight: '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  town: '<path d="M3 20V11l5-4 5 4v9M13 20v-7l4-3 4 3v7M2 20h20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  tree: '<path d="M12 3l6 9h-3l4 6H5l4-6H6z" fill="currentColor"/><path d="M12 18v3" stroke="currentColor" stroke-width="2.4"/>',
  grass: '<path d="M4 20c1-6 2-9 4-12M9 20c0-6 1-10 3-14M15 20c0-5 1-8 4-12M12 20c1-4 2-6 4-8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  wave: '<path d="M2 9c3-3 5 3 8 0s5 3 8 0 3-2 4-1M2 15c3-3 5 3 8 0s5 3 8 0 3-2 4-1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  mountain: '<path d="M2 20l7-12 4 6 3-4 6 10z" fill="currentColor"/>',
  sun: '<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 3 3-3M9 20l3-3 3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  palm: '<path d="M12 21c0-6 0-9-1-12M11 9c-3-3-7-2-8 0 3 0 5 0 8 0zm0 0c3-3 7-3 9-1-3 1-6 1-9 1zm0 0c-1-3-4-5-6-5 2 2 4 4 6 5zm0 0c1-3 4-5 6-5-2 2-4 4-6 5z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
  moon: '<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11z" fill="currentColor"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.4A3.3 3.3 0 0 0 7 18z" fill="currentColor"/>',
  rain: '<path d="M7 14h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.4A3.3 3.3 0 0 0 7 14z" fill="currentColor"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4"/>',
  tap: '<path d="M9.5 11V5.5a1.5 1.5 0 0 1 3 0V11l1-.2a1.5 1.5 0 0 1 1.7 1V11a1.5 1.5 0 0 1 3 .3V15a6 6 0 0 1-6 6h-.6a5 5 0 0 1-4.1-2.1L4.6 15a1.6 1.6 0 0 1 2.5-2l2.4 2.4z" fill="currentColor"/><path d="M6.5 6.5a4.5 4.5 0 0 1 9 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>',
  tent: '<path d="M3 20 L12 4 L21 20 Z" fill="currentColor"/><path d="M9.5 20 L12 14.5 L14.5 20 Z" fill="#fff" opacity=".85"/><path d="M2 20h20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  fire: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z" fill="currentColor"/><path d="M5 21h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  bait: '<path d="M12 3v7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8.5 13.5c0-2 1.6-3.5 3.5-3.5s3.5 1.5 3.5 3.5c0 2.6-3.5 6.5-3.5 6.5s-3.5-3.9-3.5-6.5z" fill="currentColor"/><path d="M3 21c2-1.4 4-1.4 6 0s4 1.4 6 0 4-1.4 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  plane: '<path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V8.5l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-5z" fill="currentColor"/>',
  bed: '<path d="M3 19V7M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-8v6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.5" cy="11.5" r="2" fill="currentColor"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="9" cy="9" r="1.6" fill="currentColor"/><circle cx="15" cy="15" r="1.6" fill="currentColor"/><circle cx="15" cy="9" r="1.6" fill="currentColor"/><circle cx="9" cy="15" r="1.6" fill="currentColor"/>',
  berry: '<circle cx="9" cy="14" r="5" fill="currentColor"/><circle cx="15.5" cy="15" r="5" fill="currentColor" opacity=".8"/><path d="M12 9c0-3 2-5 5-5-1 3-3 5-5 5z" fill="currentColor"/>',
  swamp: '<path d="M3 16c2-2 4 2 6 0s4 2 6 0 4 2 6 0M7 14V5M11 13V7M7 5c-1 0-2 1-2 2M17 14V8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};

export function icon(name: keyof typeof ICONS | string, className = 'icon'): string {
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] ?? ''}</svg>`;
}

export function biomeIcon(biome: Biome | 'town' | 'city' | 'inside' | 'centre' | 'shop' | 'inn' | 'casino' | 'travel' | 'trade' | 'tent'): string {
  const map: Record<string, string> = {
    town: 'town', city: 'town', inside: 'home', centre: 'heart', shop: 'shop', inn: 'bed', casino: 'dice', travel: 'plane', trade: 'trade', tent: 'tent', grassland: 'grass', meadow: 'grass', forest: 'tree', jungle: 'palm',
    mountain: 'mountain', desert: 'sun', swamp: 'swamp', tundra: 'snow', savanna: 'sun', river: 'wave', coast: 'palm', ocean: 'wave',
  };
  return icon(map[biome] ?? 'grass', 'icon');
}

export const TYPE_COLOURS: Record<string, string> = {
  normal: '#a8a77a', fire: '#ee8130', water: '#6390f0', electric: '#e8bf1c', grass: '#62b544', ice: '#6cc9c5',
  fighting: '#c22e28', poison: '#a33ea1', ground: '#d2a64a', flying: '#8f78e6', psychic: '#f95587', bug: '#97a81a',
  rock: '#b6a136', ghost: '#735797', dragon: '#6f35fc', dark: '#705746', steel: '#8e8eb0', fairy: '#d685ad', stellar: '#40b5a5', unknown: '#68a090',
};

export function typeColour(type: string): string { return TYPE_COLOURS[type] ?? '#8a8a9a'; }

export function typeChip(type: string): string {
  return `<span class="type-chip" style="--type:${typeColour(type)}">${type}</span>`;
}

export function bar(current: number, max: number, kind: 'hp' | 'xp' = 'hp', from?: number): string {
  const pct = Math.max(0, Math.min(100, max ? current / max * 100 : 0));
  const start = from === undefined ? pct : Math.max(0, Math.min(100, max ? from / max * 100 : 0));
  const tone = kind === 'xp' ? 'xp' : pct > 50 ? 'good' : pct > 20 ? 'warn' : 'bad';
  return `<div class="bar bar-${kind}" role="meter" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${current}"><span class="bar-fill ${tone}" data-target="${pct.toFixed(2)}" style="width:${start.toFixed(2)}%"></span></div>`;
}

export function statusChip(status: string | null | undefined): string {
  if (!status) return '';
  const short: Record<string, string> = { burn: 'BRN', poison: 'PSN', paralysis: 'PAR', sleep: 'SLP', freeze: 'FRZ' };
  return `<span class="status-chip status-${status}">${short[status] ?? status}</span>`;
}

export interface SheetOptions {
  theme: string;
  icon: string;
  title: string;
  subtitle?: string;
  body: string;
  closable?: boolean;
  footer?: string;
}

export function sheet(options: SheetOptions): string {
  return `<header class="sheet-head">
      <div class="sheet-badge">${icon(options.icon)}</div>
      <div class="sheet-titles"><h2>${options.title}</h2>${options.subtitle ? `<p>${options.subtitle}</p>` : ''}</div>
      ${options.closable === false ? '' : `<button class="icon-button close-button" data-action="close" aria-label="Close (Esc)">${icon('close')}</button>`}
    </header>
    <div class="sheet-body">${options.body}</div>${options.footer ? `<footer class="sheet-foot">${options.footer}</footer>` : ''}`;
}

/** Battle backdrop colours for a biome and habitat. */
export function battleScene(biome: Biome, habitat: 'grass' | 'water'): { sky: string; far: string; ground: string; platform: string } {
  if (habitat === 'water') return { sky: '#9fdcf0', far: '#4fb3d6', ground: '#2f86b8', platform: '#5fc3dd' };
  const scenes: Partial<Record<Biome, { sky: string; far: string; ground: string; platform: string }>> = {
    grassland: { sky: '#bfe8f2', far: '#9fd08a', ground: '#78b85a', platform: '#a5d872' },
    meadow: { sky: '#cdeef5', far: '#b4dc8e', ground: '#8cc864', platform: '#b9e17a' },
    forest: { sky: '#b5dccf', far: '#5f9a5a', ground: '#4f8c44', platform: '#78b35c' },
    jungle: { sky: '#a8dcc0', far: '#3f8a4a', ground: '#357a3c', platform: '#5aa650' },
    mountain: { sky: '#c4d8e6', far: '#9aa3a8', ground: '#8a917f', platform: '#b2b8a4' },
    desert: { sky: '#fbe2b4', far: '#e8c88a', ground: '#d9b170', platform: '#ecd197' },
    swamp: { sky: '#bfcdb4', far: '#6f8a58', ground: '#5d7448', platform: '#86a065' },
    tundra: { sky: '#dceef6', far: '#c7dce6', ground: '#e8f2f5', platform: '#ffffff' },
    savanna: { sky: '#f6dfae', far: '#d4c06c', ground: '#c2ac58', platform: '#dcc77a' },
    coast: { sky: '#bfe8f2', far: '#e8d8a0', ground: '#d8c486', platform: '#eedc9e' },
  };
  return scenes[biome] ?? scenes.grassland!;
}

function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0; return (s % 100000) / 100000; };
}

function ridge(rand: () => number, baseY: number, amplitude: number, bumps: number, fill: string, sharp = false): string {
  const points: string[] = [`M0 900 L0 ${baseY}`];
  const step = 1600 / bumps;
  for (let i = 0; i <= bumps; i++) {
    const x = i * step;
    const y = baseY - amplitude * (0.4 + rand() * 0.6);
    if (sharp) points.push(`L${x - step / 2} ${y} L${x} ${baseY - amplitude * 0.25 * rand()}`);
    else points.push(`Q${x - step / 2} ${y} ${x} ${baseY - amplitude * 0.2 * rand()}`);
  }
  points.push('L1600 900 Z');
  return `<path d="${points.join(' ')}" fill="${fill}"/>`;
}

/** A layered SVG landscape behind battles, painted from the biome. */
export function battleBackdrop(biome: Biome, habitat: 'grass' | 'water', seed: number): string {
  const scene = battleScene(biome, habitat);
  const rand = seeded(seed);
  const parts: string[] = [];
  const horizon = 420;
  parts.push(`<defs><linearGradient id="bb-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${scene.sky}"/><stop offset="1" stop-color="#ffffff" stop-opacity=".85"/></linearGradient>
    <linearGradient id="bb-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${scene.far}"/><stop offset="1" stop-color="${scene.ground}"/></linearGradient>
    <radialGradient id="bb-sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff8d8"/><stop offset="1" stop-color="#fff8d8" stop-opacity="0"/></radialGradient></defs>`);
  parts.push(`<rect width="1600" height="900" fill="url(#bb-sky)"/>`);
  parts.push(`<circle cx="${1150 + rand() * 250}" cy="${110 + rand() * 60}" r="190" fill="url(#bb-sun)"/>`);
  for (let i = 0; i < 5; i++) {
    const cx = rand() * 1600, cy = 60 + rand() * 200, w = 90 + rand() * 120;
    parts.push(`<g fill="#ffffff" opacity="${0.55 + rand() * 0.35}"><ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${w * 0.28}"/><ellipse cx="${cx - w * 0.35}" cy="${cy - w * 0.12}" rx="${w * 0.45}" ry="${w * 0.3}"/><ellipse cx="${cx + w * 0.25}" cy="${cy - w * 0.18}" rx="${w * 0.5}" ry="${w * 0.36}"/></g>`);
  }
  const shade = (hex: string, f: number) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f))));
    return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  };
  if (habitat === 'water' || biome === 'ocean' || biome === 'river') {
    parts.push(ridge(rand, horizon - 10, 40, 4, shade(scene.far, 1.35)));
    parts.push(`<rect y="${horizon}" width="1600" height="${900 - horizon}" fill="url(#bb-ground)"/>`);
    for (let row = 0; row < 9; row++) {
      const y = horizon + 30 + row * row * 6 + row * 22;
      for (let k = 0; k < 7; k++) {
        const x = ((k * 260 + row * 97 + rand() * 80) % 1700) - 50, w = 60 + row * 12;
        parts.push(`<path d="M${x} ${y} q${w / 4} -${6 + row} ${w / 2} 0 t${w / 2} 0" fill="none" stroke="#ffffff" stroke-opacity="${0.25 + row * 0.03}" stroke-width="${2 + row * 0.5}" stroke-linecap="round"/>`);
      }
    }
  } else {
    const far = shade(scene.far, 1.25), mid = scene.far;
    if (biome === 'mountain' || biome === 'tundra') {
      parts.push(ridge(rand, horizon - 20, 230, 6, shade(far, 1.15), true));
      const snow = biome === 'tundra' ? '#ffffff' : '#f4f7f8';
      for (let i = 0; i < 6; i++) {
        const x = 130 + i * 260 + rand() * 60, y = horizon - 150 - rand() * 60;
        parts.push(`<path d="M${x - 45} ${y + 55} L${x} ${y} L${x + 45} ${y + 55} L${x + 18} ${y + 42} L${x} ${y + 58} L${x - 20} ${y + 40} Z" fill="${snow}" opacity=".9"/>`);
      }
      parts.push(ridge(rand, horizon + 10, 90, 9, mid, true));
    } else if (biome === 'desert' || biome === 'savanna' || biome === 'coast') {
      parts.push(ridge(rand, horizon - 5, 70, 4, far));
      parts.push(ridge(rand, horizon + 25, 50, 6, mid));
    } else {
      parts.push(ridge(rand, horizon - 10, 120, 5, far));
      parts.push(ridge(rand, horizon + 15, 70, 8, mid));
    }
    // Silhouettes along the horizon.
    const silhouette = shade(scene.far, 0.72);
    for (let i = 0; i < 22; i++) {
      const x = rand() * 1600, s = 0.6 + rand() * 0.8, base = horizon + 30 + rand() * 20;
      if (biome === 'forest' || biome === 'mountain' || biome === 'tundra') parts.push(`<path d="M${x} ${base - 120 * s} L${x + 40 * s} ${base} L${x - 40 * s} ${base} Z" fill="${biome === 'tundra' ? '#7fa0a8' : silhouette}"/>`);
      else if (biome === 'jungle' || biome === 'grassland' || biome === 'meadow') parts.push(`<circle cx="${x}" cy="${base - 50 * s}" r="${45 * s}" fill="${silhouette}"/><circle cx="${x + 32 * s}" cy="${base - 35 * s}" r="${32 * s}" fill="${silhouette}"/>`);
      else if (biome === 'desert' && i % 3 === 0) parts.push(`<path d="M${x} ${base} v-${70 * s} m0 30 h-${18 * s} v-${20 * s} m${18 * s} 30 h${18 * s} v-${26 * s}" stroke="${silhouette}" stroke-width="${12 * s}" stroke-linecap="round" fill="none"/>`);
      else if (biome === 'savanna' && i % 3 === 0) parts.push(`<path d="M${x} ${base} v-${60 * s}" stroke="${silhouette}" stroke-width="${8 * s}"/><ellipse cx="${x}" cy="${base - 62 * s}" rx="${70 * s}" ry="${16 * s}" fill="${silhouette}"/>`);
      else if (biome === 'swamp') parts.push(`<path d="M${x} ${base} v-${80 * s} m0 25 l-${25 * s} -${20 * s} m${25 * s} 10 l${22 * s} -${24 * s}" stroke="${silhouette}" stroke-width="${7 * s}" stroke-linecap="round" fill="none"/>`);
      else if (biome === 'coast' && i % 4 === 0) parts.push(`<path d="M${x} ${base} q${10 * s} -${50 * s} ${4 * s} -${90 * s}" stroke="${silhouette}" stroke-width="${7 * s}" fill="none"/><path d="M${x + 4 * s} ${base - 90 * s} l-${40 * s} ${18 * s} M${x + 4 * s} ${base - 90 * s} l${42 * s} ${14 * s} M${x + 4 * s} ${base - 90 * s} l-${20 * s} ${30 * s} M${x + 4 * s} ${base - 90 * s} l${24 * s} ${30 * s}" stroke="${silhouette}" stroke-width="${8 * s}" stroke-linecap="round"/>`);
    }
    parts.push(`<path d="M0 ${horizon + 40} Q800 ${horizon + 10} 1600 ${horizon + 40} L1600 900 L0 900 Z" fill="url(#bb-ground)"/>`);
    // Foreground grass strokes.
    const blade = shade(scene.ground, biome === 'tundra' ? 0.85 : 0.78);
    for (let i = 0; i < 130; i++) {
      const x = rand() * 1600, y = horizon + 60 + Math.pow(rand(), 0.6) * (900 - horizon - 60), h = 8 + (y - horizon) * 0.06;
      parts.push(`<path d="M${x} ${y} l-${h * 0.35} -${h} M${x} ${y} l${h * 0.1} -${h * 1.2} M${x} ${y} l${h * 0.45} -${h * 0.9}" stroke="${blade}" stroke-width="${1.5 + (y - horizon) * 0.006}" stroke-linecap="round" opacity=".7"/>`);
    }
  }
  return `<svg class="battle-backdrop" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${parts.join('')}</svg>`;
}

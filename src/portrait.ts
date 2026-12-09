import { displayName, species } from './species';

type SpriteCode = [number, number, Array<[string, string]>, number, number, number, number];
const spriteLoaders = import.meta.glob<{ default: { start: number; sprites: SpriteCode[] } }>('./data/sprite-code/*.json');
const shinyLoaders = import.meta.glob<{ default: { start: number; sprites: SpriteCode[] } }>('./data/sprite-code-shiny/*.json');
// Sprites for species newer than #1025, imported one file per species as PokeAPI publishes them.
const extraLoaders = import.meta.glob<{ default: SpriteCode }>('./data/sprite-code-extra/*.json');
const extraShinyLoaders = import.meta.glob<{ default: SpriteCode }>('./data/sprite-code-shiny-extra/*.json');
const extraTasks = new Map<string, Promise<void>>();
const hasExtra = (id: number) => `./data/sprite-code-extra/${id}.json` in extraLoaders;
const spritePages = new Map<number, Promise<void>>();
const shinyPages = new Map<number, Promise<void>>();
const sprites = new Map<number, SpriteCode>();
const shinySprites = new Map<number, SpriteCode>();
export function hasSpriteCode(id: number, shiny = false): boolean { return (id > 1025 && !hasExtra(id)) || (shiny ? shinySprites : sprites).has(id); }
export async function loadSpriteCode(ids: number[], shiny = false): Promise<void> {
  const pages = shiny ? shinyPages : spritePages;
  const loaders = shiny ? shinyLoaders : spriteLoaders;
  const collection = shiny ? shinySprites : sprites;
  const extras = ids.filter((id) => id > 1025 && hasExtra(id)).map((id) => {
    const key = `${shiny ? 's' : 'n'}${id}`;
    let task = extraTasks.get(key);
    if (!task) {
      const loader = (shiny ? extraShinyLoaders : extraLoaders)[`./data/${shiny ? 'sprite-code-shiny-extra' : 'sprite-code-extra'}/${id}.json`];
      task = loader ? loader().then(({ default: sprite }) => { collection.set(id, sprite); }) : Promise.resolve();
      extraTasks.set(key, task);
    }
    return task;
  });
  await Promise.all(extras);
  await Promise.all([...new Set(ids.filter((id) => id <= 1025).map((id) => Math.floor((id - 1) / 48)))].map((page) => {
    let task = pages.get(page);
    if (!task) {
      const filename = `./data/${shiny ? 'sprite-code-shiny' : 'sprite-code'}/${String(page).padStart(2, '0')}.json`;
      const loader = loaders[filename];
      if (!loader) throw new Error(`Missing sprite code page ${page}`);
      task = loader().then(({ default: data }) => { data.sprites.forEach((sprite, index) => collection.set(data.start + index, sprite)); });
      pages.set(page, task);
    }
    return task;
  }));
}

// Procedural SVG interpretations. No downloaded images, sprites, or textures.
const palette: Record<string, string> = {
  normal: '#c4aa86', fire: '#ed8157', water: '#68afd2', electric: '#f3ce56', grass: '#77bb72',
  ice: '#a8dfe8', fighting: '#c78370', poison: '#ae87c1', ground: '#c5a173', flying: '#9ab9dd',
  psychic: '#eb9bbd', bug: '#a8bc69', rock: '#ac9d87', ghost: '#9587bd', dragon: '#8490cf',
  dark: '#777382', steel: '#a9bbc2', fairy: '#eebbdc',
};
type Form = 'beast' | 'bird' | 'fish' | 'snake' | 'bug' | 'flower' | 'ghost' | 'rock' | 'person' | 'dragon' | 'turtle' | 'mouse';

function tone(hex: string, shift: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `#${[n >> 16, n >> 8 & 255, n & 255].map((v) => Math.max(0, Math.min(255, v + shift)).toString(16).padStart(2, '0')).join('')}`;
}
function hash(id: number, salt: number): number {
  let n = Math.imul(id ^ salt, 2246822519);
  n = Math.imul(n ^ n >>> 13, 3266489917);
  return (n ^ n >>> 16) >>> 0;
}
function rootOf(id: number): number {
  let current = species(id);
  while (current.evolvesFrom) current = species(current.evolvesFrom);
  return current.id;
}

const known: Partial<Record<number, Form>> = {
  1: 'beast', 4: 'dragon', 7: 'turtle', 10: 'bug', 16: 'bird', 25: 'mouse', 37: 'beast',
  43: 'flower', 54: 'bird', 63: 'person', 74: 'rock', 92: 'ghost', 95: 'snake', 129: 'fish',
  131: 'turtle', 133: 'beast', 147: 'snake', 150: 'person', 152: 'flower', 155: 'beast',
  158: 'turtle', 172: 'mouse', 175: 'bird', 252: 'beast', 255: 'bird', 258: 'turtle',
  387: 'flower', 390: 'beast', 393: 'bird', 495: 'snake', 498: 'beast', 501: 'turtle',
  650: 'beast', 653: 'beast', 656: 'fish', 722: 'bird', 725: 'beast', 728: 'fish',
  810: 'beast', 813: 'mouse', 816: 'fish', 906: 'flower', 909: 'beast', 912: 'bird',
  1026: 'bird', 1027: 'beast', 1028: 'fish',
};
function formOf(id: number): Form {
  const entry = species(id);
  const root = rootOf(id);
  if (known[root]) return known[root]!;
  if (entry.types.includes('ghost')) return 'ghost';
  if (entry.types.includes('bug')) return 'bug';
  if (entry.types.includes('rock') || entry.types.includes('steel')) return hash(root, 4) % 3 ? 'rock' : 'person';
  if (entry.types.includes('dragon')) return hash(root, 8) % 2 ? 'snake' : 'dragon';
  if (entry.types.includes('flying')) return 'bird';
  if (entry.types.includes('water')) return hash(root, 5) % 4 ? 'fish' : 'turtle';
  if (entry.types.includes('grass')) return hash(root, 7) % 3 ? 'beast' : 'flower';
  if (entry.types.includes('psychic') || entry.types.includes('fighting')) return 'person';
  return (['beast', 'mouse', 'person', 'snake'] as Form[])[hash(root, 9) % 4];
}

function eyes(x: number, y: number, gap: number, dark: string): string {
  return `<ellipse cx="${x-gap}" cy="${y}" rx="5" ry="7" fill="#fff9eb"/><ellipse cx="${x+gap}" cy="${y}" rx="5" ry="7" fill="#fff9eb"/>` +
    `<circle cx="${x-gap+1}" cy="${y+1}" r="3" fill="#26363a"/><circle cx="${x+gap+1}" cy="${y+1}" r="3" fill="#26363a"/>` +
    `<path d="M${x-4} ${y+17} Q${x} ${y+20} ${x+4} ${y+17}" fill="none" stroke="${dark}" stroke-width="2"/>`;
}

function draw(id: number): string {
  const entry = species(id);
  const root = rootOf(id);
  const form = formOf(id);
  const base = tone(palette[entry.types[0]] ?? '#b4aaa0', (hash(root, 71) % 5 - 2) * 9);
  const accent = palette[entry.types[1]] ?? tone(base, -35);
  const light = tone(base, 32);
  const dark = tone(base, -59);
  const edge = tone(base, -78);
  const stage = id === root ? 0 : species(entry.evolvesFrom!).evolvesFrom ? 2 : 1;
  const variant = hash(id, 31) % 4;
  const spots = Array.from({ length: 2 + hash(id, 37) % 4 }, (_, i) =>
    `<circle cx="${73 + hash(id, 40+i) % 54}" cy="${98 + hash(id, 50+i) % 28}" r="${3 + hash(id, 60+i) % 5}" fill="${accent}" opacity=".65"/>`).join('');
  const wings = `<path d="M68 96 Q34 42 23 68 Q29 105 65 120 M132 96 Q166 42 177 68 Q171 105 135 120" fill="${accent}" stroke="${edge}" stroke-width="3"/>`;
  const feet = `<ellipse cx="74" cy="141" rx="15" ry="7" fill="${dark}"/><ellipse cx="126" cy="141" rx="15" ry="7" fill="${dark}"/>`;
  let body = '';
  if (form === 'beast') body = `${feet}<path d="M65 112 Q43 91 45 57 L67 77 Q100 49 133 77 L155 57 Q157 93 135 112 L139 131 Q103 150 61 131Z" fill="${base}" stroke="${edge}" stroke-width="3"/><ellipse cx="100" cy="117" rx="32" ry="23" fill="${light}" opacity=".6"/>${spots}${eyes(100, 87, 16, dark)}`;
  if (form === 'mouse') body = `<path d="M136 119 Q177 131 172 101 L181 91" fill="none" stroke="${base}" stroke-width="11" stroke-linecap="round"/><circle cx="62" cy="69" r="20" fill="${base}" stroke="${edge}" stroke-width="3"/><circle cx="138" cy="69" r="20" fill="${base}" stroke="${edge}" stroke-width="3"/><circle cx="62" cy="69" r="11" fill="${accent}"/><circle cx="138" cy="69" r="11" fill="${accent}"/><ellipse cx="100" cy="116" rx="43" ry="31" fill="${base}" stroke="${edge}" stroke-width="3"/><ellipse cx="100" cy="124" rx="26" ry="15" fill="${light}"/>${eyes(100, 105, 15, dark)}<circle cx="100" cy="119" r="4" fill="${dark}"/>`;
  if (form === 'bird') body = `${entry.types.includes('flying') || stage ? wings : ''}<ellipse cx="100" cy="116" rx="39" ry="29" fill="${base}" stroke="${edge}" stroke-width="3"/><path d="M77 93 Q72 67 100 50 Q128 67 123 93Z" fill="${base}" stroke="${edge}" stroke-width="3"/><path d="M94 87 L100 99 L118 87Z" fill="${accent}" stroke="${edge}" stroke-width="2"/><path d="M85 52 L${82+variant*5} 29 L101 51 L113 31 L115 55" fill="${accent}" stroke="${edge}" stroke-width="2"/><circle cx="86" cy="77" r="5" fill="#fff"/><circle cx="114" cy="77" r="5" fill="#fff"/><circle cx="87" cy="78" r="2.5" fill="#243238"/><circle cx="115" cy="78" r="2.5" fill="#243238"/><path d="M76 140 L70 151 M124 140 L130 151" stroke="${dark}" stroke-width="6"/>`;
  if (form === 'fish') body = `<path d="M57 103 L22 75 L25 127Z M70 93 L88 57 L114 89 M100 112 L119 146 L130 111" fill="${accent}" stroke="${edge}" stroke-width="3"/><ellipse cx="106" cy="104" rx="52" ry="34" fill="${base}" stroke="${edge}" stroke-width="3"/><path d="M68 113 Q110 136 153 110" fill="none" stroke="${light}" stroke-width="9"/>${spots}<circle cx="133" cy="94" r="7" fill="#fff"/><circle cx="135" cy="95" r="3.5" fill="#223039"/><path d="M151 114 Q160 118 166 111" fill="none" stroke="${dark}" stroke-width="2"/>`;
  if (form === 'snake') body = `<path d="M42 140 Q31 101 72 106 Q106 107 95 81 Q85 46 115 48 Q146 45 139 78 Q130 101 153 108 Q174 123 142 142" fill="none" stroke="${edge}" stroke-width="34" stroke-linecap="round"/><path d="M42 140 Q31 101 72 106 Q106 107 95 81 Q85 46 115 48 Q146 45 139 78 Q130 101 153 108 Q174 123 142 142" fill="none" stroke="${base}" stroke-width="28" stroke-linecap="round"/><path d="M88 79 L77 52 L101 64 M126 54 L145 31 L137 66" fill="${accent}" stroke="${edge}" stroke-width="2"/>${eyes(115, 67, 12, dark)}<path d="M50 117 L60 109 M67 114 L77 108 M143 126 L153 122" stroke="${accent}" stroke-width="5"/>`;
  if (form === 'bug') body = `<path d="M69 107 Q35 63 28 98 Q41 130 71 123 M131 107 Q165 63 172 98 Q159 130 129 123" fill="${light}" stroke="${edge}" stroke-width="3"/><ellipse cx="100" cy="111" rx="36" ry="37" fill="${base}" stroke="${edge}" stroke-width="3"/><path d="M91 78 Q74 43 65 49 M109 78 Q126 43 135 49" fill="none" stroke="${dark}" stroke-width="4"/><path d="M69 119 L52 132 M131 119 L148 132 M69 101 L48 96 M131 101 L152 96" stroke="${edge}" stroke-width="5"/><path d="M79 120 Q100 134 121 120" fill="none" stroke="${accent}" stroke-width="8"/>${eyes(100, 99, 15, dark)}`;
  if (form === 'flower') body = `<path d="M100 87 Q78 58 58 60 Q63 84 83 94 M100 87 Q122 58 142 60 Q137 84 117 94" fill="${accent}" stroke="${edge}" stroke-width="3"/>${[0,60,120,180,240,300].map((a) => `<ellipse cx="100" cy="62" rx="15" ry="25" transform="rotate(${a} 100 76)" fill="${variant%2 ? accent : light}" stroke="${edge}" stroke-width="2"/>`).join('')}<circle cx="100" cy="76" r="14" fill="${accent}" stroke="${edge}" stroke-width="2"/><path d="M68 130 Q67 91 100 91 Q133 91 132 130 Q108 147 68 130Z" fill="${base}" stroke="${edge}" stroke-width="3"/>${eyes(100, 111, 12, dark)}`;
  if (form === 'ghost') body = `<path d="M54 126 Q49 82 65 63 Q82 43 100 59 Q126 37 143 69 Q160 95 145 132 L128 122 L113 142 L99 124 L79 142 L66 124Z" fill="${base}" stroke="${edge}" stroke-width="3"/><path d="M68 96 Q74 80 88 87 M112 87 Q126 80 132 96" fill="none" stroke="${light}" stroke-width="5"/><ellipse cx="84" cy="103" rx="8" ry="11" fill="#fff"/><ellipse cx="116" cy="103" rx="8" ry="11" fill="#fff"/><circle cx="86" cy="105" r="4" fill="#263045"/><circle cx="118" cy="105" r="4" fill="#263045"/><path d="M88 123 Q100 132 112 123" fill="none" stroke="${dark}" stroke-width="3"/>`;
  if (form === 'rock') body = `<path d="M52 126 L45 83 L67 59 L99 71 L129 48 L154 87 L146 132 L113 145 L75 142Z" fill="${base}" stroke="${edge}" stroke-width="4"/><path d="M45 83 L75 93 L67 59 M75 93 L113 104 L99 71 M113 104 L154 87 M113 104 L113 145" fill="none" stroke="${dark}" stroke-width="2"/><path d="M75 93 L95 83 L113 104 L91 119Z" fill="${light}" opacity=".55"/>${eyes(101, 104, 14, dark)}`;
  if (form === 'person') body = `<path d="M72 89 L45 119 L53 127 L77 112 M128 89 L155 119 L147 127 L123 112 M82 118 L70 146 L82 148 L98 124 M118 118 L130 146 L118 148 L102 124" fill="${base}" stroke="${edge}" stroke-width="4"/><path d="M76 96 Q72 80 88 77 L112 77 Q128 80 124 96 L130 127 Q100 144 70 127Z" fill="${base}" stroke="${edge}" stroke-width="3"/><circle cx="100" cy="65" r="25" fill="${base}" stroke="${edge}" stroke-width="3"/><path d="M77 57 Q94 34 122 52" fill="none" stroke="${accent}" stroke-width="10"/>${eyes(100, 65, 12, dark)}`;
  if (form === 'dragon') body = `${wings}${feet}<path d="M61 134 Q56 94 76 75 Q79 55 100 55 Q122 55 127 79 Q149 94 139 134Z" fill="${base}" stroke="${edge}" stroke-width="3"/><path d="M78 86 Q100 76 122 86 L119 125 Q100 139 81 125Z" fill="${light}" opacity=".7"/><path d="M70 76 L57 40 L85 59 M130 76 L143 40 L115 59" fill="${accent}" stroke="${edge}" stroke-width="3"/><path d="M135 120 Q174 112 162 70" fill="none" stroke="${base}" stroke-width="13" stroke-linecap="round"/>${eyes(100, 79, 15, dark)}`;
  if (form === 'turtle') body = `${feet}<path d="M54 124 Q53 77 100 69 Q147 77 146 124 Q126 144 74 144Z" fill="${accent}" stroke="${edge}" stroke-width="4"/><path d="M69 111 L99 78 L131 111 L100 133Z" fill="${base}" stroke="${dark}" stroke-width="3"/><path d="M78 99 L122 99 M77 119 L123 119 M100 80 L100 133" stroke="${dark}" stroke-width="2"/><circle cx="100" cy="79" r="23" fill="${base}" stroke="${edge}" stroke-width="3"/>${eyes(100, 78, 11, dark)}`;
  // Hand-authored cues for the best-known families, with inherited silhouettes.
  if (root === 1) body += `<ellipse cx="100" cy="73" rx="30" ry="19" fill="#5d9d5a" stroke="#355c3a" stroke-width="3"/><path d="M100 74 Q85 38 105 30 Q121 50 100 74" fill="#78c66b" stroke="#355c3a" stroke-width="2"/>`;
  if (root === 4) body += `<path d="M161 77 Q151 58 166 43 Q169 58 176 55 Q182 74 161 77Z" fill="#ffca55" stroke="#aa542c" stroke-width="2"/>`;
  if (root === 25) body += `<path d="M145 123 L168 116 L158 103 L185 93 L171 113 L181 126 L153 132Z" fill="${base}" stroke="${edge}" stroke-width="3"/>`;
  if (root === 133) body += `<path d="M62 113 Q100 152 138 113" fill="none" stroke="#f2e6c3" stroke-width="15"/>`;
  if (stage === 2 && (form === 'beast' || form === 'rock')) body += `<path d="M78 64 L69 31 L94 58 L105 28 L119 60 L139 35 L132 76" fill="${accent}" stroke="${edge}" stroke-width="2"/>`;
  return `<ellipse cx="100" cy="152" rx="56" ry="7" fill="#11202233"/>${body}`;
}

const cache = new Map<number, string>();
// High-resolution Pokémon HOME renders (cropped, 256px WebP), with each image's size so layouts stay the same.
import homeSizes from './data/home-sprites.json';
const HOME = homeSizes as unknown as { n: Record<string, [number, number]>; s: Record<string, [number, number]> };
const BASE = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';

export function portrait(id: number, className = 'portrait', shiny = false): string {
  const size = (shiny ? HOME.s : HOME.n)[id];
  if (size) {
    const [w, h] = size;
    const label = `${shiny ? 'Shiny ' : ''}${displayName(species(id).name)}`;
    return `<svg class="${className} hd-sprite" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg"><image href="${BASE}sprites/home/${shiny ? 'shiny/' : ''}${id}.webp" width="${w}" height="${h}" decoding="async"/></svg>`;
  }
  const sprite = (shiny ? shinySprites : sprites).get(id);
  if (sprite) {
    const [, , colours, x, y, width, height] = sprite;
    const image = colours.map(([colour, path]) => `<path fill="${colour}" d="${path}"/>`).join('');
    return `<svg class="${className}" viewBox="${x} ${y} ${width} ${height}" role="img" aria-label="${shiny ? 'Shiny ' : ''}pixel sprite of ${displayName(species(id).name)}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${image}</svg>`;
  }
  if (id <= 1025 || hasExtra(id)) return `<span class="${className} sprite-loading" role="img" aria-label="Loading ${shiny ? 'shiny ' : ''}sprite of ${displayName(species(id).name)}"></span>`;
  let image = cache.get(id);
  if (!image) { image = draw(id); cache.set(id, image); }
  return `<svg class="${className}${shiny ? ' shiny-preview' : ''}" viewBox="0 0 200 170" role="img" aria-label="${shiny ? 'Shiny ' : ''}code-drawn interpretation of ${displayName(species(id).name)}" xmlns="http://www.w3.org/2000/svg">${image}</svg>`;
}

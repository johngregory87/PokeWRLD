import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Building } from '../world';
import { hash2, rng } from './noise';
import { stylize } from './shading';

const tmp = new THREE.Color();
/** Buildings are drawn slightly larger than their 3×3-tile lots so people look the right size beside them. */
export const BUILDING_SCALE = 1.2;

function coloured(geometry: THREE.BufferGeometry, colour: number, jitter = 0.03, seed = 1): THREE.BufferGeometry {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  if (geo !== geometry) geometry.dispose();
  if (geo.getAttribute('uv')) geo.deleteAttribute('uv');
  const count = geo.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  const random = rng(seed);
  for (let face = 0; face < count; face += 3) {
    tmp.setHex(colour).multiplyScalar(1 + (random() - 0.5) * jitter * 2);
    for (let k = 0; k < 3 && face + k < count; k++) {
      colours[(face + k) * 3] = tmp.r;
      colours[(face + k) * 3 + 1] = tmp.g;
      colours[(face + k) * 3 + 2] = tmp.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geo;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, colour: number, ry = 0, rx = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return coloured(g, colour);
}

function rbox(w: number, h: number, d: number, x: number, y: number, z: number, colour: number, radius = 0.04, ry = 0): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2, h / 2, d / 2) * 0.999);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return coloured(g, colour, 0.01);
}

/** Overlapping tile courses for a roof slab, each lifted at its lower edge, with staggered joints. */
function tileCourses(width: number, slab: number, angle: number, side: number, y: number, z: number, colour: number, rows: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const depth = slab / rows;
  const joint = tmp.setHex(colour).multiplyScalar(0.72).getHex();
  for (let row = 0; row < rows; row++) {
    const along = depth * (row + 0.5);
    const shade = tmp.setHex(colour).multiplyScalar(row % 2 ? 0.94 : 1.02).getHex();
    const g = new THREE.BoxGeometry(width, 0.05, depth + 0.05);
    g.rotateX(-0.09 * side);
    g.translate(0, 0.1, side * along);
    g.rotateX(side * angle);
    g.translate(0, y, z);
    parts.push(coloured(g, shade, 0.0));
    const tile = 0.36;
    for (let x = -width / 2 + (row % 2 ? tile / 2 : tile); x < width / 2 - 0.05; x += tile) {
      const j = new THREE.BoxGeometry(0.022, 0.055, depth * 0.9);
      j.rotateX(-0.09 * side);
      j.translate(x, 0.105, side * along);
      j.rotateX(side * angle);
      j.translate(0, y, z);
      parts.push(coloured(j, joint, 0.0));
    }
  }
  return parts;
}

function cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, colour: number, segments = 8): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, segments);
  g.translate(x, y, z);
  return coloured(g, colour);
}

function sphere(r: number, x: number, y: number, z: number, colour: number, sy = 1, detail = 2): THREE.BufferGeometry {
  // Smooth-shaded: merge the icosphere's vertices so normals are shared.
  const g = mergeVertices(new THREE.IcosahedronGeometry(r, detail).deleteAttribute('uv').deleteAttribute('normal'));
  g.computeVertexNormals();
  g.scale(1, sy, 1);
  g.translate(x, y, z);
  return coloured(g, colour, 0.015, Math.floor(x * 100 + z * 37));
}

/** Triangular gable mass spanning `width` along x. */
function gable(width: number, depth: number, rise: number, y: number, z: number, colour: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-depth / 2, 0);
  shape.lineTo(depth / 2, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(-width / 2, y, z);
  return coloured(g, colour);
}

/** Two roof slabs over a gable, with an overhang, overlapping tile courses, bargeboards and a ridge cap. */
function gableRoof(width: number, depth: number, rise: number, y: number, z: number, colour: number, overhang = 0.28, rows = 4): THREE.BufferGeometry[] {
  const half = depth / 2 + overhang;
  const angle = Math.atan2(rise, depth / 2);
  const slab = half / Math.cos(angle);
  const span = width + overhang * 1.6;
  const parts: THREE.BufferGeometry[] = [];
  const top = y + rise + 0.06;
  for (const side of [-1, 1]) {
    const g = new THREE.BoxGeometry(span, 0.12, slab);
    g.translate(0, 0, side * slab / 2);
    g.rotateX(side * angle);
    g.translate(0, top, z);
    parts.push(coloured(g, tmp.setHex(colour).multiplyScalar(0.72).getHex(), 0.0, side + 3));
    parts.push(...tileCourses(span - 0.1, slab, angle, side, top, z, colour, rows));
    // Bargeboards trim each gable edge.
    for (const gx of [-1, 1]) {
      const b = new THREE.BoxGeometry(0.07, 0.15, slab + 0.05);
      b.translate(0, 0.03, side * slab / 2);
      b.rotateX(side * angle);
      b.translate(gx * (span / 2 + 0.01), top, z);
      parts.push(coloured(b, 0xf4efe4, 0.0));
    }
  }
  parts.push(rbox(span + 0.06, 0.13, 0.22, 0, top + 0.08, z, tmp.setHex(colour).multiplyScalar(0.7).getHex(), 0.05));
  return parts;
}

type SignKind = 'centre' | 'shop' | 'bnb' | 'hotel' | 'casino' | 'travel' | 'trade' | 'gym';
interface BuildingGeometry {
  body: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  glow: THREE.BufferGeometry | null;
  /** Where the facade sign sits, if any. */
  sign?: { kind: SignKind; y: number; z: number; scale: number };
}
const SIGN_STYLE: Record<SignKind, { bg: string; fg: string; text: string; board: [string, string]; detail: string }> = {
  centre: { bg: '#e2463f', fg: '#ffffff', text: 'POKéMON CENTRE', board: ['Pokémon', 'Centre'], detail: 'Heal · PC · Storage' },
  shop: { bg: '#2f6fcf', fg: '#ffffff', text: 'POKé MART', board: ['Poké', 'Mart'], detail: 'Balls · Items · Gear' },
  bnb: { bg: '#5f7f3a', fg: '#fff6dc', text: 'BED & BREAKFAST', board: ['Bed &', 'Breakfast'], detail: 'Rest till morning' },
  hotel: { bg: '#1f2d4f', fg: '#f2d27a', text: 'GRAND HOTEL', board: ['Grand', 'Hotel'], detail: 'Rooms · Rest · Laptop' },
  casino: { bg: '#3a1a4a', fg: '#ffd94a', text: '★ CASINO ★', board: ['Lucky', 'Casino'], detail: 'Slots · Blackjack' },
  travel: { bg: '#2f8fb0', fg: '#ffffff', text: '✈ TRAVEL', board: ['Travel', 'Agency'], detail: 'Tickets to new worlds' },
  trade: { bg: '#2a6f8a', fg: '#eafff4', text: 'TRADE CENTRE', board: ['Trade', 'Centre'], detail: 'New offers every day' },
  gym: { bg: '#2a2f3a', fg: '#ffd24a', text: 'POKéMON GYM', board: ['Pokémon', 'Gym'], detail: 'Win a badge!' },
};

const ROOFS = [0xd2483a, 0x3a78c8, 0x3f8a46, 0x9358b0, 0xe08a2e, 0x2f7f7a];
const WALLS = [0xfaf2e2, 0xf6eee2, 0xf2e2c8, 0xeef2ec, 0xf6e4d6];
const DOORS = [0x7a4b30, 0x3e6f8f, 0x9b3d3d, 0x4f7a45, 0x5b4a7a];
const FLOWERS = [0xf25c7a, 0xffd34d, 0xf2f2ff, 0xff8f4d, 0xb07cff];

export class BuildingKit {
  readonly bodyMaterial = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), { clouds: true, cutout: true });
  readonly glassMaterial = new THREE.MeshLambertMaterial({ color: 0x9fd6ea, emissive: 0x24485a });
  readonly lampMaterial = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), { clouds: true });
  readonly glowMaterial = new THREE.MeshBasicMaterial({ color: 0xffe4a3 });
  readonly haloMaterial: THREE.SpriteMaterial;
  private readonly cache = new Map<string, BuildingGeometry>();
  private readonly signs: Record<SignKind, THREE.MeshBasicMaterial>;
  private readonly boards: Record<SignKind, THREE.MeshBasicMaterial>;
  private readonly signGeometry = new THREE.PlaneGeometry(1.5, 0.42);
  private readonly boardGeometry = new THREE.PlaneGeometry(1.7, 0.62);
  private readonly boardFrame: THREE.BufferGeometry;
  private readonly lampGeometry: { body: THREE.BufferGeometry; glow: THREE.BufferGeometry };

  constructor() {
    const halo = document.createElement('canvas');
    halo.width = halo.height = 128;
    const hctx = halo.getContext('2d')!;
    const gradient = hctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,228,160,1)');
    gradient.addColorStop(0.25, 'rgba(255,200,120,0.45)');
    gradient.addColorStop(1, 'rgba(255,180,90,0)');
    hctx.fillStyle = gradient;
    hctx.fillRect(0, 0, 128, 128);
    const haloTexture = new THREE.CanvasTexture(halo);
    haloTexture.colorSpace = THREE.SRGBColorSpace;
    this.haloMaterial = new THREE.SpriteMaterial({ map: haloTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const kinds: SignKind[] = ['centre', 'shop', 'bnb', 'hotel', 'casino', 'travel', 'trade', 'gym'];
    this.signs = Object.fromEntries(kinds.map((k) => [k, this.signMaterial(k)])) as Record<SignKind, THREE.MeshBasicMaterial>;
    this.boards = Object.fromEntries(kinds.map((k) => [k, this.boardMaterial(k)])) as Record<SignKind, THREE.MeshBasicMaterial>;
    this.boardFrame = mergeGeometries([
      box(1.86, 0.78, 0.1, 0, 1.25, 0, 0xf4ead2),
      box(0.12, 1.25, 0.12, -0.72, 0.62, -0.02, 0x6d5039),
      box(0.12, 1.25, 0.12, 0.72, 0.62, -0.02, 0x6d5039),
      box(1.98, 0.09, 0.2, 0, 1.68, 0, 0x6d5039),
    ])!;
    this.lampGeometry = {
      body: mergeGeometries([
        cyl(0.06, 0.08, 2.1, 0, 1.05, 0, 0x3b4350, 6),
        cyl(0.17, 0.2, 0.12, 0, 0.06, 0, 0x3b4350, 6),
        cyl(0.02, 0.2, 0.18, 0, 2.43, 0, 0x2e3540, 6),
        box(0.28, 0.04, 0.28, 0, 2.08, 0, 0x2e3540),
      ])!,
      glow: coloured(new THREE.BoxGeometry(0.2, 0.26, 0.2).translate(0, 2.23, 0), 0xffffff),
    };
  }

  private canvas(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    draw(canvas.getContext('2d')!);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  private signMaterial(kind: SignKind): THREE.MeshBasicMaterial {
    const style = SIGN_STYLE[kind];
    const map = this.canvas(512, 144, (ctx) => {
      ctx.fillStyle = style.bg;
      ctx.beginPath(); ctx.roundRect(4, 4, 504, 136, 26); ctx.fill();
      ctx.strokeStyle = style.fg; ctx.lineWidth = 8; ctx.beginPath(); ctx.roundRect(14, 14, 484, 116, 20); ctx.stroke();
      ctx.fillStyle = style.fg;
      ctx.font = '900 62px system-ui, "Segoe UI", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(style.text, 256, 76, 450);
    });
    return new THREE.MeshBasicMaterial({ map, toneMapped: false });
  }

  private boardMaterial(kind: SignKind): THREE.MeshBasicMaterial {
    const style = SIGN_STYLE[kind];
    const map = this.canvas(512, 188, (ctx) => {
      ctx.fillStyle = '#fbf4e2'; ctx.fillRect(0, 0, 512, 188);
      ctx.fillStyle = style.bg;
      ctx.beginPath(); ctx.arc(86, 94, 58, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = style.fg;
      ctx.font = '900 64px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const glyph = { centre: '♥', shop: '◆', bnb: '☾', hotel: 'H', casino: '7', travel: '✈', trade: '⇄', gym: '★' }[kind];
      ctx.fillText(glyph, 86, 98);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#2b2a33';
      ctx.font = '900 46px system-ui, "Segoe UI", sans-serif';
      ctx.fillText(style.board[0], 164, 70, 330);
      ctx.fillText(style.board[1], 164, 122, 330);
      ctx.fillStyle = '#6b6a72'; ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText(style.detail, 164, 162, 330);
    });
    return new THREE.MeshBasicMaterial({ map, toneMapped: false });
  }

  private geometryFor(building: Building): BuildingGeometry {
    const variant = Math.floor(hash2(building.x, building.z, 401) * 997);
    const key = building.kind === 'house' ? `${building.city ? 'city' : 'house'}:${variant % 90}` : building.kind === 'inn' ? (building.city ? 'hotel' : 'bnb') : building.kind;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const body: THREE.BufferGeometry[] = [];
    const glass: THREE.BufferGeometry[] = [];
    const glow: THREE.BufferGeometry[] = [];
    const random = rng(variant + 5);
    const window = (x: number, y: number, z: number, ry: number, w = 0.46, h = 0.5, frame = 0xfbf6ec, shutters?: number, flowers = false) => {
      const dx = Math.sin(ry), dz = Math.cos(ry);
      body.push(box(w + 0.12, h + 0.12, 0.06, x, y, z, frame, ry));
      body.push(box(w + 0.2, 0.05, 0.14, x + dx * 0.05, y - h / 2 - 0.07, z + dz * 0.05, frame, ry));
      glass.push(box(w, h, 0.07, x + dx * 0.012, y, z + dz * 0.012, 0, ry));
      body.push(box(0.04, h, 0.075, x + dx * 0.02, y, z + dz * 0.02, frame, ry));
      body.push(box(w, 0.04, 0.075, x + dx * 0.02, y, z + dz * 0.02, frame, ry));
      if (shutters !== undefined) for (const s of [-1, 1]) {
        const ox = Math.cos(ry) * s * (w / 2 + 0.13), oz = -Math.sin(ry) * s * (w / 2 + 0.13);
        body.push(box(0.17, h + 0.06, 0.05, x + ox, y, z + oz, shutters, ry));
      }
      if (flowers) {
        body.push(box(w + 0.16, 0.13, 0.16, x + dx * 0.08, y - h / 2 - 0.12, z + dz * 0.08, 0x8a5a3a, ry));
        for (let f = -1; f <= 1; f++) {
          const fx = Math.cos(ry) * f * w * 0.32, fz = -Math.sin(ry) * f * w * 0.32;
          body.push(sphere(0.085, x + dx * 0.1 + fx, y - h / 2 - 0.02, z + dz * 0.1 + fz, FLOWERS[Math.floor(random() * FLOWERS.length)], 1, 0));
        }
      }
    };

    let sign: BuildingGeometry['sign'];
    // Floors of ribbon windows wrapped around a block.
    const ribbons = (W: number, D: number, z0: number, base: number, floors: number, floorH: number, from = 1, inset = 0.02) => {
      for (let f = from; f < floors; f++) glass.push(box(W + inset, floorH * 0.42, D + inset, 0, base + f * floorH + floorH * 0.55, z0, 0));
    };
    const cityDoor = (front: number, base: number, colour: number) => {
      body.push(box(1.0, 1.15, 0.1, 0, base + 0.57, front + 0.03, colour));
      glass.push(box(0.8, 1.0, 0.12, 0, base + 0.52, front + 0.04, 0));
      body.push(box(1.3, 0.1, 0.6, 0, 0.12, front + 0.3, 0xb5b1a8));
      body.push(box(1.4, 0.08, 0.5, 0, base + 1.3, front + 0.2, colour));
    };
    if (building.kind === 'house' && building.city) {
      const style = variant % 10 < 4 ? 'tower' : variant % 10 < 6 ? 'apartments' : variant % 10 < 8 ? 'office' : 'shopfront';
      const base = 0.18, W = 2.7, D = 2.5, z0 = -0.1, front = z0 + D / 2;
      body.push(box(2.95, base, 2.8, 0, base / 2, z0, 0xb5b1a8));
      if (style === 'tower') {
        const H = 7 + (variant % 7);
        const frame = [0x8e99a8, 0x9aa6b8, 0x7f8a99, 0xb8b2a6][variant % 4];
        glass.push(box(W - 0.1, H, D - 0.1, 0, base + H / 2, z0, 0));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) body.push(box(0.18, H + 0.1, 0.18, sx * (W / 2 - 0.05), base + H / 2, z0 + sz * (D / 2 - 0.05), frame));
        for (const sx of [-0.45, 0.45]) { body.push(box(0.08, H, 0.06, sx, base + H / 2, front - 0.02, frame)); body.push(box(0.08, H, 0.06, sx, base + H / 2, z0 - D / 2 + 0.02, frame)); }
        for (let f = 1; f * 0.75 < H; f++) body.push(box(W + 0.02, 0.07, D + 0.02, 0, base + f * 0.75, z0, frame));
        body.push(box(W * 0.7, 0.8, D * 0.7, 0, base + H + 0.4, z0, frame));
        body.push(cyl(0.04, 0.06, 1.6, 0.3, base + H + 1.6, z0, 0x6a7280, 6));
        body.push(box(W + 0.1, 1.4, D + 0.1, 0, base + 0.7, z0, 0xd8d4cc));
        cityDoor(front + 0.05, base, frame);
      } else if (style === 'apartments') {
        const floors = 5 + (variant % 3), floorH = 0.82, H = floors * floorH;
        const brick = [0xb8664a, 0xc9a07a, 0xa85a4a, 0xd8c8a8][variant % 4];
        body.push(box(W, H, D, 0, base + H / 2, z0, brick));
        for (let f = 1; f < floors; f++) {
          for (const x of [-0.85, 0, 0.85]) {
            glass.push(box(0.42, 0.45, 0.06, x, base + f * floorH + 0.42, front + 0.01, 0));
            glass.push(box(0.42, 0.45, 0.06, x, base + f * floorH + 0.42, z0 - D / 2 - 0.01, 0));
          }
          for (const sx of [-1, 1]) for (const z of [-0.6, 0.5]) glass.push(box(0.06, 0.45, 0.42, sx * (W / 2 + 0.01), base + f * floorH + 0.42, z0 + z, 0));
          if (f % 2 === 0) {
            body.push(box(W * 0.55, 0.06, 0.4, 0.4, base + f * floorH + 0.08, front + 0.2, 0xe8e4dc));
            body.push(box(W * 0.55, 0.3, 0.03, 0.4, base + f * floorH + 0.24, front + 0.39, 0x4a4f58));
          }
        }
        body.push(box(W + 0.12, 0.2, D + 0.12, 0, base + H + 0.1, z0, 0xe8e4dc));
        body.push(cyl(0.3, 0.3, 0.6, -0.7, base + H + 0.5, z0 - 0.4, 0x8a8f98, 10));
        cityDoor(front, base, 0x5a4a40);
      } else if (style === 'office') {
        const floors = 4 + (variant % 3), floorH = 0.85, H = floors * floorH;
        const concrete = [0xe8e4dc, 0xd8dce2, 0xe2d8c8][variant % 3];
        body.push(box(W, H, D, 0, base + H / 2, z0, concrete));
        ribbons(W, D, z0, base, floors, floorH);
        body.push(box(W + 0.14, 0.18, D + 0.14, 0, base + H + 0.09, z0, 0x8a8f98));
        for (const [x, z] of [[-0.6, -0.4], [0.5, 0.2]]) { body.push(box(0.6, 0.4, 0.5, x, base + H + 0.38, z0 + z, 0xa8adb5)); body.push(cyl(0.18, 0.18, 0.05, x, base + H + 0.6, z0 + z, 0x5a5f68, 10)); }
        cityDoor(front, base, 0x3f5f8a);
      } else {
        const H = 2.5 + (variant % 2) * 0.8;
        const paint = [0xf2c4a0, 0xa8d4c8, 0xf0d890, 0xd4b8e8][variant % 4];
        const awning = [0xe2463f, 0x2f6fcf, 0x3f9a4a, 0x9b6bb5][variant % 4];
        body.push(box(W, H, D, 0, base + H / 2, z0, paint));
        glass.push(box(W - 0.5, 1.0, 0.08, -0.15, base + 0.75, front + 0.02, 0));
        body.push(box(0.8, 1.2, 0.1, 0.85, base + 0.6, front + 0.04, 0x5a4a40));
        for (let s2 = 0; s2 < 6; s2++) {
          const g = new THREE.BoxGeometry(W / 6 + 0.01, 0.06, 0.6);
          g.rotateX(0.4);
          g.translate(-W / 2 + W / 12 + s2 * W / 6, base + 1.5, front + 0.25);
          body.push(coloured(g, s2 % 2 ? 0xffffff : awning));
        }
        for (const x of [-0.75, 0.75]) glass.push(box(0.6, 0.5, 0.06, x, base + H - 0.6, front + 0.01, 0));
        body.push(box(W + 0.1, 0.25, D + 0.1, 0, base + H + 0.12, z0, awning));
        body.push(box(1.4, 0.35, 0.08, 0, base + 1.95, front + 0.04, 0xfbf6ec));
        body.push(box(1.1, 0.12, 0.09, 0, base + 1.95, front + 0.05, awning));
        body.push(box(1.3, 0.1, 0.6, 0, 0.12, front + 0.3, 0xb5b1a8));
      }
    } else if (building.kind === 'inn' && building.city) {
      // Grand hotel: a stone podium and a tall slab with a gold crown.
      const base = 0.2, W = 2.8, D = 2.5, z0 = -0.1, front = z0 + D / 2, H = 8.5, podium = 1.9;
      body.push(box(3.0, base, 2.85, 0, base / 2, z0, 0xc9c3b5));
      body.push(box(W, podium, D, 0, base + podium / 2, z0, 0xe8dcc4));
      body.push(box(W * 0.86, H - podium, D * 0.86, 0, base + podium + (H - podium) / 2, z0, 0x2a3a5a));
      for (let f = 0; f * 0.7 < H - podium - 0.4; f++) for (const x of [-0.8, -0.27, 0.27, 0.8]) {
        glass.push(box(0.36, 0.38, 0.06, x, base + podium + 0.5 + f * 0.7, z0 + D * 0.43 + 0.01, 0));
        glass.push(box(0.36, 0.38, 0.06, x, base + podium + 0.5 + f * 0.7, z0 - D * 0.43 - 0.01, 0));
      }
      body.push(box(W * 0.9, 0.3, D * 0.9, 0, base + H + 0.15, z0, 0xc9a24a));
      body.push(box(W * 0.5, 0.5, D * 0.5, 0, base + H + 0.55, z0, 0xc9a24a));
      for (const x of [-1.1, -0.45, 0.45, 1.1]) body.push(cyl(0.09, 0.1, podium - 0.2, x, base + (podium - 0.2) / 2, front + 0.15, 0xf4ece0, 8));
      body.push(box(W + 0.1, 0.12, 0.5, 0, base + podium - 0.1, front + 0.15, 0xc9a24a));
      glass.push(box(1.1, 1.3, 0.08, 0, base + 0.7, front + 0.02, 0));
      body.push(box(1.8, 0.1, 0.8, 0, 0.12, front + 0.4, 0x8a1f2f));
      sign = { kind: 'hotel', y: base + podium + 0.45, z: z0 + D * 0.43 + 0.05, scale: 1.1 };
    } else if (building.kind === 'inn') {
      // Bed & breakfast: a timbered cottage with a wide porch.
      const H = 1.85, W = 2.6, D = 2.2, z0 = -0.15, base = 0.22, rise = 1.05;
      body.push(box(2.85, base, 2.55, 0, base / 2, z0, 0xb7ad9c));
      body.push(box(W, H, D, 0, base + H / 2, z0, 0xf6ead2));
      for (const x of [-1.25, -0.42, 0.42, 1.25]) body.push(box(0.1, H, 0.06, x, base + H / 2, z0 + D / 2 + 0.01, 0x5a3f2c));
      body.push(box(W + 0.02, 0.1, 0.06, 0, base + H * 0.55, z0 + D / 2 + 0.01, 0x5a3f2c));
      body.push(gable(W, D, rise, base + H + 0.04, z0, 0xf6ead2));
      body.push(...gableRoof(W, D, rise, base + H + 0.04, z0, 0x5f7f3a));
      body.push(box(0.36, 1.1, 0.36, 0.8, base + H + rise * 0.5 + 0.35, z0 - 0.45, 0xa95f48));
      const front = z0 + D / 2;
      body.push(box(0.66, 1.06, 0.08, 0, base + 0.53, front + 0.08, 0x3f6f4f));
      glass.push(box(0.3, 0.22, 0.09, 0, base + 0.82, front + 0.085, 0));
      for (const side of [-1, 1]) window(side * 0.85, base + H * 0.3, front + 0.02, 0, 0.42, 0.42, 0xfbf6ec, 0x5f7f3a, true);
      for (const side of [-1, 1]) window(side * 0.85, base + H * 0.78, front + 0.02, 0, 0.38, 0.32, 0xfbf6ec);
      // Porch with posts and roof.
      body.push(box(2.6, 0.12, 0.75, 0, 0.14, front + 0.38, 0xa07a52));
      for (const x of [-1.2, 1.2]) body.push(box(0.1, 1.35, 0.1, x, base + 0.67, front + 0.68, 0x6b4b34));
      body.push(box(2.75, 0.08, 0.9, 0, base + 1.4, front + 0.4, 0x5f7f3a, 0, 0.25));
      glow.push(box(0.16, 0.22, 0.16, 1.0, base + 1.15, front + 0.6, 0xffffff));
      body.push(box(0.04, 0.2, 0.04, 1.0, base + 1.33, front + 0.6, 0x2e3540));
      for (const side of [-1, 1]) body.push(sphere(0.3, side * 1.3, 0.3, front + 0.95, 0x4f9a43, 0.85));
      sign = { kind: 'bnb', y: base + H + 0.2, z: front + 0.12, scale: 0.85 };
    } else if (building.kind === 'church') {
      // Village church: a stone nave under a steep slate roof, with a bell tower and spire over the door.
      const base = 0.2, W = 2.1, D = 2.5, z0 = -0.25, H = 1.9, rise = 1.45, stone = 0xd8d0bf;
      body.push(box(2.4, base, 2.9, 0, base / 2, z0 + 0.05, 0xa8a090));
      body.push(box(W, H, D, 0, base + H / 2, z0, stone));
      body.push(gable(W, D, rise, base + H + 0.04, z0, stone));
      body.push(...gableRoof(W, D, rise, base + H + 0.04, z0, 0x55606e));
      for (const side of [-1, 1]) for (const z of [-0.8, 0.1]) {
        glass.push(box(0.06, 0.8, 0.32, side * (W / 2 + 0.01), base + 1.0, z0 + z, 0));
        const arch = new THREE.CylinderGeometry(0.16, 0.16, 0.07, 10, 1, false, 0, Math.PI);
        arch.rotateZ(Math.PI / 2);
        arch.rotateY(Math.PI / 2);
        arch.translate(side * (W / 2 + 0.01), base + 1.4, z0 + z);
        glass.push(coloured(arch, 0));
        body.push(box(0.1, 0.06, 0.42, side * (W / 2 + 0.03), base + 0.58, z0 + z, 0xbdb4a2));
      }
      // Buttresses down the sides.
      for (const side of [-1, 1]) for (const z of [-1.15, -0.35, 0.55]) body.push(box(0.18, 1.2, 0.2, side * (W / 2 + 0.08), base + 0.6, z0 + z, 0xc8bfad));
      // Tower over the front door, with a louvred belfry and a spire.
      const tz = z0 + D / 2 + 0.15, T = 0.95, TH = 3.5;
      body.push(box(T, TH, T, 0, base + TH / 2, tz, 0xcfc6b4));
      body.push(box(T + 0.1, 0.12, T + 0.1, 0, base + TH, tz, 0xb5ac9a));
      for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) body.push(box(dx ? 0.06 : 0.34, 0.5, dz ? 0.06 : 0.34, dx * (T / 2 + 0.01), base + TH - 0.55, tz + dz * (T / 2 + 0.01), 0x3a3a40));
      const spire = new THREE.ConeGeometry(0.72, 1.9, 4);
      spire.rotateY(Math.PI / 4);
      spire.translate(0, base + TH + 0.06 + 0.95, tz);
      body.push(coloured(spire, 0x4f5a68));
      body.push(box(0.05, 0.45, 0.05, 0, base + TH + 2.15, tz, 0xc9a24a));
      body.push(box(0.26, 0.05, 0.05, 0, base + TH + 2.22, tz, 0xc9a24a));
      // Clock face and arched oak door.
      const clock = new THREE.CylinderGeometry(0.2, 0.2, 0.04, 16);
      clock.rotateX(Math.PI / 2);
      clock.translate(0, base + TH - 1.15, tz + T / 2 + 0.02);
      glow.push(coloured(clock, 0xffffff));
      const front = tz + T / 2;
      body.push(box(0.5, 0.85, 0.08, 0, base + 0.43, front + 0.03, 0x6a3f26));
      const doorArch = new THREE.CylinderGeometry(0.25, 0.25, 0.08, 12, 1, false, -Math.PI / 2, Math.PI);
      doorArch.rotateX(Math.PI / 2);
      doorArch.translate(0, base + 0.86, front + 0.03);
      body.push(coloured(doorArch, 0x6a3f26));
      body.push(box(0.8, 0.1, 0.5, 0, 0.12, front + 0.25, 0xb5b1a8));
      // Round rose window on the gable beside the tower.
      for (const side of [-1, 1]) glass.push(box(0.36, 0.5, 0.06, side * 0.68, base + 1.15, z0 + D / 2 + 0.01, 0));
    } else if (building.kind === 'travel') {
      // Travel agency: white block with a full-height glass front and a globe on the roof.
      const base = 0.2, W = 2.8, D = 2.4, z0 = -0.1, front = z0 + D / 2, H = 2.9;
      body.push(box(3.0, base, 2.75, 0, base / 2, z0, 0xc9c3b5));
      body.push(box(W, H, D, 0, base + H / 2, z0, 0xf4f2ec));
      glass.push(box(W - 0.5, H - 0.6, 0.08, 0, base + (H - 0.6) / 2 + 0.1, front + 0.02, 0));
      for (const x of [-0.75, 0, 0.75]) body.push(box(0.06, H - 0.6, 0.1, x, base + (H - 0.6) / 2 + 0.1, front + 0.04, 0x2f8fb0));
      body.push(box(W + 0.1, 0.1, 0.1, 0, base + 1.3, front + 0.04, 0x2f8fb0));
      for (const side of [-1, 1]) for (let f = 0; f < 3; f++) glass.push(box(0.06, 0.5, 0.6, side * (W / 2 + 0.01), base + 0.6 + f * 0.8, z0, 0));
      body.push(box(W + 0.14, 0.2, D + 0.14, 0, base + H + 0.1, z0, 0x2f8fb0));
      // Awning stripe in orange.
      body.push(box(W + 0.1, 0.08, 0.55, 0, base + 2.42, front + 0.25, 0xf2a23a, 0, 0.18));
      body.push(cyl(0.05, 0.07, 0.6, 0, base + H + 0.5, z0 - 0.3, 0xc9a24a, 8));
      body.push(sphere(0.55, 0, base + H + 1.25, z0 - 0.3, 0x3f8fd0, 1));
      for (const [dx, dy, dz, r] of [[0.25, 0.2, 0.3, 0.26], [-0.3, -0.1, 0.25, 0.22], [0.1, 0.25, -0.35, 0.2]]) body.push(sphere(r, dx, base + H + 1.25 + dy, z0 - 0.3 + dz, 0x5fb04a, 1));
      body.push(box(1.3, 0.1, 0.6, 0, 0.12, front + 0.3, 0xb5b1a8));
      for (const side of [-1, 1]) body.push(sphere(0.28, side * 1.3, 0.3, front + 0.45, 0x4f9a43, 0.85));
      sign = { kind: 'travel', y: base + 2.75, z: front + 0.06, scale: 0.95 };
    } else if (building.kind === 'trade') {
      // Trade centre: a broad hall with twin arches and a swap-arrow roof fin.
      const base = 0.2, W = 2.9, D = 2.5, z0 = -0.1, front = z0 + D / 2, H = 2.3;
      body.push(box(3.05, base, 2.85, 0, base / 2, z0, 0xc9c3b5));
      body.push(box(W, H, D, 0, base + H / 2, z0, 0xeaf3ec));
      body.push(box(W + 0.04, 0.5, D + 0.04, 0, base + 0.25, z0, 0x3f9a6a));
      for (const x of [-0.75, 0.75]) {
        glass.push(box(1.0, 1.4, 0.08, x, base + 0.95, front + 0.02, 0));
        const arch = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 16, 1, false, -Math.PI / 2, Math.PI);
        arch.rotateX(Math.PI / 2);
        arch.translate(x, base + 1.65, front + 0.04);
        body.push(coloured(arch, 0x2a6f8a));
      }
      // Barrel roof.
      const roof = new THREE.CylinderGeometry(1.25, 1.25, D + 0.2, 20, 1, false, -Math.PI / 2, Math.PI);
      roof.rotateX(Math.PI / 2);
      roof.rotateZ(0);
      roof.scale(1.2, 0.45, 1);
      roof.translate(0, base + H, z0);
      body.push(coloured(roof, 0x2a6f8a));
      glow.push(box(1.6, 0.08, 0.1, 0, base + H + 0.75, z0 + 0.2, 0xffffff));
      body.push(box(1.3, 0.1, 0.7, 0, 0.12, front + 0.35, 0xb5b1a8));
      for (const side of [-1, 1]) body.push(sphere(0.3, side * 1.38, 0.3, front + 0.4, 0x4f9a43, 0.85));
      sign = { kind: 'trade', y: base + H - 0.3, z: front + 0.06, scale: 1.05 };
    } else if (building.kind === 'cave') {
      // A rocky outcrop with a dark cave mouth.
      const rock = [0x8a8578, 0x7a766a, 0x9a9488, 0x6f6b60];
      const lumps: Array<[number, number, number, number, number]> = [[0, 1.0, -0.4, 1.55, 0.85], [-1.05, 0.7, 0.1, 1.0, 0.9], [1.05, 0.75, 0.0, 1.05, 0.85], [0.3, 1.75, -0.6, 1.0, 0.8], [-0.6, 1.5, -0.9, 0.9, 0.8], [0.9, 1.4, -0.9, 0.85, 0.9], [-1.4, 0.35, 0.9, 0.55, 0.7], [1.45, 0.35, 0.85, 0.6, 0.65]];
      for (const [i, [x, y, z, r, sy]] of lumps.entries()) {
        const g = mergeVertices(new THREE.IcosahedronGeometry(r, 1).deleteAttribute('uv').deleteAttribute('normal'));
        g.computeVertexNormals();
        g.scale(1, sy, 1);
        g.translate(x, y, z);
        body.push(coloured(g, rock[i % rock.length], 0.04, i * 17));
      }
      // Mouth: a dark recess framed by a lintel of rock.
      body.push(box(1.0, 1.25, 0.6, 0, 0.62, 1.05, 0x14120f));
      body.push(sphere(0.32, -0.62, 0.55, 1.2, 0x7a766a, 1.4, 1), sphere(0.32, 0.62, 0.55, 1.2, 0x7a766a, 1.4, 1), box(1.5, 0.35, 0.5, 0, 1.35, 1.12, 0x8a8578));
      body.push(sphere(0.18, -1.0, 1.55, 0.3, 0x5f8a3f, 0.5, 1), sphere(0.22, 0.6, 2.4, -0.4, 0x5f8a3f, 0.5, 1));
      glow.push(box(0.1, 0.12, 0.1, -0.3, 0.2, 1.0, 0x8fe0ff), box(0.08, 0.16, 0.08, 0.35, 0.25, 0.95, 0xc49aff));
    } else if (building.kind === 'ruins') {
      // An ancient temple: worn steps, broken columns and a dark archway down.
      const stone = 0xd8c69a, dark = 0xb8a67a;
      body.push(box(3.2, 0.25, 3.0, 0, 0.12, -0.1, dark), box(2.8, 0.25, 2.6, 0, 0.37, -0.2, stone));
      for (const [x, z, h] of [[-1.2, -1.2, 2.2], [1.2, -1.2, 1.3], [-1.2, 0.6, 1.6], [1.2, 0.6, 2.4], [-0.4, -1.3, 0.7], [0.5, -1.3, 2.0]] as const) {
        body.push(cyl(0.2, 0.24, h, x, 0.5 + h / 2, z, stone, 10));
        body.push(box(0.55, 0.14, 0.55, x, 0.5 + 0.07, z, dark));
        if (h > 1.9) body.push(box(0.55, 0.16, 0.55, x, 0.5 + h + 0.08, z, dark));
      }
      body.push(box(0.6, 0.35, 0.4, 1.5, 0.18, 1.2, dark, ), box(0.4, 0.25, 0.4, -1.6, 0.13, 1.3, stone));
      // Archway with the stairway into the dark.
      for (const x of [-0.65, 0.65]) body.push(box(0.4, 1.8, 0.5, x, 1.4, 1.0, stone));
      body.push(box(1.8, 0.4, 0.6, 0, 2.5, 1.0, stone), box(1.0, 1.55, 0.2, 0, 1.27, 0.85, 0x1a1510));
      glow.push(box(0.2, 0.2, 0.04, 0, 2.5, 1.32, 0x8fd6ff));
      for (let i = 0; i < 3; i++) body.push(box(1.2, 0.12, 0.3, 0, 0.44 - i * 0.12, 1.4 + i * 0.28, i % 2 ? stone : dark));
      body.push(sphere(0.25, -1.4, 0.65, 0.8, 0x5f8a3f, 0.6, 1), sphere(0.2, 1.3, 2.95, 0.6, 0x5f8a3f, 0.5, 1));
    } else if (building.kind === 'lighthouse') {
      // Keeper's cottage at the foot of a striped tower, with a lamp room that shines at night.
      const base = 0.2;
      body.push(box(2.8, base, 2.6, 0, base / 2, 0, 0x8f8a80));
      body.push(box(2.0, 1.2, 1.4, 0, base + 0.6, 0.55, 0xf6f2e8));
      body.push(gable(2.0, 1.4, 0.55, base + 1.2, 0.55, 0xf6f2e8), ...gableRoof(2.0, 1.4, 0.55, base + 1.2, 0.55, 0xc8453a));
      body.push(box(0.5, 0.85, 0.08, 0, base + 0.43, 1.27, 0x3e5f7a));
      glass.push(box(0.4, 0.4, 0.06, -0.65, base + 0.7, 1.26, 0), box(0.4, 0.4, 0.06, 0.65, base + 0.7, 1.26, 0));
      const T = 5.6;
      for (let i = 0; i < 6; i++) {
        const y0 = base + (i * T) / 6, r0 = 0.95 - (i * 0.32) / 6, r1 = 0.95 - ((i + 1) * 0.32) / 6;
        body.push(cyl(r1, r0, T / 6, 0, y0 + T / 12, -0.5, i % 2 ? 0xd8453a : 0xfaf6ee, 16));
      }
      const top = base + T;
      body.push(cyl(0.95, 0.95, 0.12, 0, top + 0.06, -0.5, 0x2a2f3a, 16));
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; body.push(box(0.04, 0.35, 0.04, Math.cos(a) * 0.88, top + 0.3, -0.5 + Math.sin(a) * 0.88, 0x2a2f3a)); }
      body.push(cyl(0.9, 0.9, 0.04, 0, top + 0.47, -0.5, 0x2a2f3a, 16));
      glow.push(cyl(0.45, 0.45, 0.7, 0, top + 0.5, -0.5, 0xfff2b0, 12));
      body.push(cyl(0.6, 0.5, 0.12, 0, top + 0.9, -0.5, 0x2a2f3a, 16), cyl(0.05, 0.55, 0.5, 0, top + 1.2, -0.5, 0xd8453a, 16));
      glass.push(box(0.3, 0.6, 0.05, 0, base + 2.2, 0.38, 0), box(0.3, 0.6, 0.05, 0, base + 3.9, 0.3, 0));
    } else if (building.kind === 'lab') {
      // Professor Oak's lab: a long white research building with a blue roof, big windows and a satellite dish.
      const base = 0.2, W = 3.0, D = 2.4, z0 = -0.15, front = z0 + D / 2, H = 1.85, rise = 0.6;
      body.push(box(W + 0.15, base, D + 0.15, 0, base / 2, z0, 0x9c9488));
      body.push(box(W, H, D, 0, base + H / 2, z0, 0xf4f4f0));
      body.push(box(W + 0.04, 0.16, D + 0.04, 0, base + 0.08, z0, 0x6a8aa8));
      body.push(box(W + 0.06, 0.1, D + 0.06, 0, base + H - 0.03, z0, 0x3f5f7f));
      body.push(gable(W, D, rise, base + H + 0.04, z0, 0xf4f4f0), ...gableRoof(W, D, rise, base + H + 0.04, z0, 0x3f6f9f, 0.28, 4));
      // Wide windows either side of the door.
      for (const x of [-0.95, 0.95]) {
        body.push(box(0.78, 0.62, 0.06, x, base + 1.05, front + 0.02, 0xe8eef2));
        glass.push(box(0.66, 0.5, 0.07, x, base + 1.05, front + 0.03, 0));
        body.push(box(0.04, 0.5, 0.08, x, base + 1.05, front + 0.04, 0xe8eef2));
      }
      for (const side of [-1, 1]) for (const z of [-0.6, 0.3]) glass.push(box(0.07, 0.5, 0.5, side * (W / 2 + 0.005), base + 1.1, z0 + z, 0));
      // Sliding glass door with a canopy and a step.
      body.push(box(0.84, 1.2, 0.08, 0, base + 0.6, front + 0.03, 0x3f5f7f));
      glass.push(box(0.7, 1.08, 0.09, 0, base + 0.56, front + 0.04, 0));
      body.push(box(0.04, 1.08, 0.1, 0, base + 0.56, front + 0.06, 0x3f5f7f));
      body.push(box(1.2, 0.07, 0.5, 0, base + 1.3, front + 0.24, 0x3f6f9f));
      body.push(rbox(1.1, 0.1, 0.5, 0, 0.12, front + 0.3, 0xd8d4cc, 0.03));
      // Satellite dish and a vent on the roof.
      const dish = new THREE.SphereGeometry(0.42, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3);
      dish.rotateX(-1.0);
      dish.translate(0.85, base + H + rise + 0.3, z0 - 0.2);
      body.push(coloured(dish, 0xe8eaec));
      body.push(cyl(0.04, 0.05, 0.5, 0.85, base + H + rise + 0.05, z0 - 0.2, 0x8a9098, 6));
      body.push(rbox(0.36, 0.4, 0.36, -0.8, base + H + rise * 0.55 + 0.15, z0 - 0.35, 0xc8ccd0, 0.03));
      // Lamps and shrubs.
      body.push(box(0.12, 0.16, 0.12, 0.6, base + 1.05, front + 0.1, 0x2e3540));
      glow.push(box(0.08, 0.1, 0.13, 0.6, base + 1.05, front + 0.1, 0xffffff));
      for (const side of [-1, 1]) body.push(sphere(0.28, side * 1.5, 0.28, front + 0.4, 0x3f8a3a, 0.9));
    } else if (building.kind === 'gym') {
      // Pokémon Gym: a broad arena hall under a curved roof, with a big badge emblem over the door.
      const base = 0.22, W = 3.0, D = 2.6, z0 = -0.12, front = z0 + D / 2, H = 2.1;
      body.push(box(3.15, base, 2.95, 0, base / 2, z0, 0x9a948a));
      body.push(box(W, H, D, 0, base + H / 2, z0, 0xe9e4da));
      body.push(box(W + 0.05, 0.3, D + 0.05, 0, base + 0.15, z0, 0x5a6070));
      // Curved roof: a half-cylinder running front to back, with ribs.
      const roof = new THREE.CylinderGeometry(W / 2 + 0.08, W / 2 + 0.08, D + 0.2, 20, 1, false, -Math.PI / 2, Math.PI);
      roof.rotateX(Math.PI / 2);
      roof.scale(1, 0.55, 1);
      roof.translate(0, base + H, z0);
      body.push(coloured(roof, 0xd8453a));
      for (const z of [-1.1, -0.1, 0.9]) {
        const rib = new THREE.TorusGeometry(W / 2 + 0.1, 0.05, 6, 20, Math.PI);
        rib.scale(1, 0.55, 1);
        rib.translate(0, base + H, z0 + z);
        body.push(coloured(rib, 0xf4f0e6));
      }
      // Columns, double doors and the emblem.
      for (const x of [-1.3, 1.3]) body.push(box(0.26, H, 0.26, x, base + H / 2, front + 0.08, 0xd8d2c6));
      glass.push(box(1.1, 1.25, 0.08, 0, base + 0.63, front + 0.02, 0));
      body.push(box(0.05, 1.25, 0.1, 0, base + 0.63, front + 0.05, 0x5a6070));
      body.push(box(1.4, 0.12, 0.9, 0, 0.13, front + 0.45, 0xd8453a));
      // Poké Ball emblem: white disc, red top half, black band and button.
      const disc = (r: number, d: number, colour: number, half = false, dz = 0) => {
        const g = new THREE.CylinderGeometry(r, r, d, 24, 1, false, half ? -Math.PI / 2 : 0, half ? Math.PI : Math.PI * 2);
        g.rotateX(Math.PI / 2);
        if (half) g.rotateZ(Math.PI / 2);
        g.translate(0, base + H + 0.38, front + 0.04 + dz);
        return coloured(g, colour);
      };
      body.push(disc(0.42, 0.1, 0xffffff), disc(0.42, 0.11, 0xd8453a, true, 0.005));
      body.push(box(0.86, 0.07, 0.12, 0, base + H + 0.38, front + 0.05, 0x2a2f3a));
      body.push(disc(0.12, 0.14, 0xffffff, false, 0.02));
      for (const side of [-1, 1]) body.push(sphere(0.3, side * 1.55, 0.3, front + 0.45, 0x3f8a3a, 0.9));
      sign = { kind: 'gym', y: base + H - 0.32, z: front + 0.17, scale: 0.95 };
    } else if (building.kind === 'casino') {
      const base = 0.22, W = 2.85, D = 2.5, z0 = -0.1, front = z0 + D / 2, H = 2.6;
      body.push(box(3.0, base, 2.85, 0, base / 2, z0, 0x2a1636));
      body.push(box(W, H, D, 0, base + H / 2, z0, 0x5a2a6a));
      body.push(box(W + 0.06, 0.25, D + 0.06, 0, base + H, z0, 0xe8b830));
      body.push(box(W + 0.04, 0.35, D + 0.04, 0, base + 0.17, z0, 0xe8b830));
      for (const x of [-1.15, -0.55, 0.55, 1.15]) {
        body.push(cyl(0.11, 0.13, H - 0.4, x, base + (H - 0.4) / 2 + 0.3, front + 0.12, 0xf4e6c0, 10));
        body.push(box(0.32, 0.12, 0.32, x, base + H - 0.15, front + 0.12, 0xe8b830));
      }
      glass.push(box(1.0, 1.5, 0.08, 0, base + 0.85, front + 0.02, 0));
      body.push(box(1.2, 0.1, 0.9, 0, 0.12, front + 0.45, 0x8a1f2f));
      // Marquee with chasing bulbs.
      body.push(box(2.4, 0.5, 0.25, 0, base + 1.85, front + 0.35, 0x2a1636));
      for (let i = 0; i < 12; i++) glow.push(box(0.08, 0.08, 0.06, -1.1 + i * 0.2, base + 2.13, front + 0.48, 0xffffff));
      for (let i = 0; i < 12; i++) glow.push(box(0.08, 0.08, 0.06, -1.1 + i * 0.2, base + 1.6, front + 0.48, 0xffffff));
      // Rooftop neon frame.
      body.push(box(2.2, 0.9, 0.12, 0, base + H + 0.6, z0 + 0.3, 0x2a1636));
      glow.push(box(2.3, 0.06, 0.14, 0, base + H + 1.08, z0 + 0.3, 0xffffff));
      glow.push(box(2.3, 0.06, 0.14, 0, base + H + 0.12, z0 + 0.3, 0xffffff));
      for (const side of [-1, 1]) body.push(sphere(0.3, side * 1.35, 0.3, front + 0.4, 0x3f8a3a, 0.9));
      sign = { kind: 'casino', y: base + H + 0.6, z: z0 + 0.37, scale: 1.25 };
    } else if (building.kind === 'house') {
      const wall = WALLS[variant % WALLS.length];
      const roof = ROOFS[(variant >> 2) % ROOFS.length];
      const door = DOORS[(variant >> 4) % DOORS.length];
      const timber = [0x6b4b34, 0x5a3c2a, 0x7a5638][variant % 3];
      const H = 1.6 + (variant % 3) * 0.16;
      const W = 2.5, D = 2.15, z0 = -0.15, base = 0.26, rise = 1.15;
      const front = z0 + D / 2, back = z0 - D / 2;
      // Stone plinth: a band of chunky, slightly irregular blocks.
      body.push(box(W + 0.12, base, D + 0.12, 0, base / 2, z0, 0x9c9488));
      for (let i = 0; i < 9; i++) {
        const sx = -W / 2 + 0.14 + i * (W - 0.28) / 8;
        if (Math.abs(sx) < 0.45) continue;
        body.push(rbox(0.26, 0.15 + random() * 0.05, 0.06, sx, base * 0.52, front + 0.065, [0xb8b0a2, 0xa8a094, 0xc4bcae][i % 3], 0.03));
      }
      // Plaster walls with dark half-timbering.
      body.push(box(W, H, D, 0, base + H / 2, z0, wall));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) body.push(box(0.14, H + 0.02, 0.14, sx * (W / 2 - 0.02), base + H / 2, z0 + sz * (D / 2 - 0.02), timber));
      body.push(box(W + 0.06, 0.13, D + 0.06, 0, base + H - 0.02, z0, timber));
      body.push(box(W + 0.05, 0.1, D + 0.05, 0, base + H * 0.44, z0, timber));
      for (const x of [-0.5, 0.5]) body.push(box(0.1, H, 0.05, x, base + H / 2, front + 0.012, timber));
      // Diagonal braces on the side walls.
      for (const side of [-1, 1]) for (const dz of [-1, 1]) {
        body.push(box(0.05, H * 0.62, 0.09, side * (W / 2 + 0.012), base + H * 0.72, z0 + dz * 0.5, timber, 0, dz * side * 0.55));
      }
      // Gable ends with a timber king post and a round attic window.
      body.push(gable(W, D, rise, base + H + 0.04, z0, wall));
      // The gables face the sides: a timber king post and a round attic window in each.
      for (const gx of [-1, 1]) {
        body.push(box(0.05, rise * 0.8, 0.08, gx * (W / 2 + 0.01), base + H + rise * 0.42, z0, timber));
        const attic = new THREE.CylinderGeometry(0.17, 0.17, 0.06, 16);
        attic.rotateZ(Math.PI / 2);
        attic.translate(gx * (W / 2 + 0.03), base + H + rise * 0.36, z0 + 0.3);
        body.push(coloured(attic, 0xfbf6ec));
        const atticGlass = new THREE.CylinderGeometry(0.12, 0.12, 0.07, 16);
        atticGlass.rotateZ(Math.PI / 2);
        atticGlass.translate(gx * (W / 2 + 0.035), base + H + rise * 0.36, z0 + 0.3);
        glass.push(coloured(atticGlass, 0));
      }
      // Steep roof with deep eaves, tile courses, bargeboards and a ridge.
      const overhang = 0.34;
      body.push(...gableRoof(W, D, rise, base + H + 0.04, z0, roof, overhang, 5));
      // Skylight on the front slope.
      if (variant % 2 === 0) {
        const angle = Math.atan2(rise, D / 2);
        const g = new THREE.BoxGeometry(0.5, 0.06, 0.42);
        g.translate(-0.55, 0.13, 0.5);
        g.rotateX(angle);
        g.translate(0, base + H + 0.04 + rise + 0.06, z0);
        body.push(coloured(g, 0xf4efe4));
        const pane = new THREE.BoxGeometry(0.38, 0.07, 0.3);
        pane.translate(-0.55, 0.14, 0.5);
        pane.rotateX(angle);
        pane.translate(0, base + H + 0.04 + rise + 0.06, z0);
        glass.push(coloured(pane, 0));
      }
      // Brick chimney with a cap.
      const chimneyX = (variant % 2 ? 1 : -1) * 0.72;
      body.push(rbox(0.36, 1.15, 0.36, chimneyX, base + H + rise * 0.55 + 0.38, z0 - 0.42, 0xa95f48, 0.03));
      for (let k = 0; k < 3; k++) body.push(box(0.38, 0.025, 0.38, chimneyX, base + H + rise * 0.55 + 0.1 + k * 0.22, z0 - 0.42, 0x8a4a38));
      body.push(rbox(0.46, 0.09, 0.46, chimneyX, base + H + rise * 0.55 + 0.98, z0 - 0.42, 0x6d6560, 0.03));
      // Panelled door in a timber frame, under a little gabled canopy on brackets.
      body.push(box(0.84, 1.18, 0.08, 0, base + 0.59, front + 0.04, timber));
      body.push(rbox(0.64, 1.04, 0.08, 0, base + 0.52, front + 0.085, door, 0.02));
      for (const py of [0.3, 0.68]) body.push(rbox(0.42, 0.26, 0.03, 0, base + py, front + 0.13, tmp.setHex(door).multiplyScalar(0.85).getHex(), 0.015));
      glass.push(box(0.3, 0.14, 0.09, 0, base + 0.92, front + 0.09, 0));
      body.push(sphere(0.04, 0.22, base + 0.5, front + 0.16, 0xf2cf6a, 1, 1));
      body.push(rbox(1.0, 0.1, 0.48, 0, 0.13, front + 0.28, 0xc9c0ae, 0.03));
      body.push(rbox(0.86, 0.1, 0.32, 0, 0.05, front + 0.5, 0xb8afa0, 0.03));
      {
        const canopy = gableRoof(1.0, 0.5, 0.28, base + 1.24, front + 0.27, roof, 0.08, 1);
        body.push(...canopy);
        for (const side of [-1, 1]) body.push(box(0.05, 0.2, 0.34, side * 0.45, base + 1.18, front + 0.2, timber, 0, -0.6));
      }
      // Lantern by the door.
      body.push(box(0.12, 0.16, 0.12, 0.6, base + 1.0, front + 0.1, 0x2e3540));
      glow.push(box(0.08, 0.1, 0.13, 0.6, base + 1.0, front + 0.1, 0xffffff));
      // Mullioned windows with sills, shutters and window boxes.
      const shutterColour = tmp.setHex(roof).multiplyScalar(0.9).getHex();
      window(-0.9, base + H * 0.6, front + 0.02, 0, 0.42, 0.5, 0xfbf6ec, shutterColour, variant % 3 !== 0);
      window(0.9, base + H * 0.6, front + 0.02, 0, 0.42, 0.5, 0xfbf6ec, shutterColour, variant % 3 !== 1);
      for (const side of [-1, 1]) window(side * (W / 2 + 0.02), base + H * 0.62, z0, side * Math.PI / 2, 0.5, 0.48);
      window(0, base + H * 0.6, back - 0.02, Math.PI, 0.5, 0.48);
      // Rounded shrubs hugging the walls.
      for (const side of [-1, 1]) {
        body.push(sphere(0.3 + random() * 0.08, side * 1.3, 0.3, front + 0.22, 0x3f8a3a, 0.85));
        body.push(sphere(0.2, side * 1.05, 0.22, front + 0.32, 0x4f9a43, 0.85));
        body.push(sphere(0.24, side * 1.32, 0.22, front - 0.6, 0x4a9440, 0.85));
      }
      if (variant % 4 === 0) {
        body.push(cyl(0.05, 0.05, 0.75, 1.0, 0.38, front + 0.75, 0x6b4b34, 6));
        body.push(rbox(0.3, 0.24, 0.42, 1.0, 0.85, front + 0.75, 0xd2463f, 0.08));
      }
    } else if (building.kind === 'centre') {
      const H = 2.05, W = 2.75, D = 2.4, z0 = -0.1, base = 0.24;
      body.push(box(2.95, base, 2.75, 0, base / 2, z0, 0xd8d2c6));
      body.push(box(W, H, D, 0, base + H / 2, z0, 0xfbf7f0));
      body.push(box(W + 0.04, 0.42, D + 0.04, 0, base + 0.21, z0, 0xe2463f));
      body.push(box(W + 0.22, 0.2, D + 0.22, 0, base + H + 0.1, z0, 0xe2463f));
      body.push(box(W + 0.26, 0.08, D + 0.26, 0, base + H + 0.24, z0, 0xffffff));
      const dome = new THREE.SphereGeometry(1.0, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2);
      dome.scale(1.15, 0.72, 1.0);
      dome.translate(0, base + H + 0.26, z0);
      body.push(coloured(dome, 0xe2463f, 0.02));
      body.push(box(2.32, 0.1, 0.1, 0, base + H + 0.62, z0 + 0.0, 0xffffff, 0, 0, 0));
      const band = new THREE.TorusGeometry(1.03, 0.05, 6, 24);
      band.rotateX(Math.PI / 2); band.scale(1.15, 1, 1.0); band.translate(0, base + H + 0.3, z0);
      body.push(coloured(band, 0xffffff));
      body.push(sphere(0.2, 0, base + H + 1.0, z0, 0xffffff, 1, 1));
      const front = z0 + D / 2;
      body.push(box(1.3, 1.45, 0.1, 0, base + 0.72, front + 0.03, 0xe2463f));
      glass.push(box(1.1, 1.28, 0.12, 0, base + 0.68, front + 0.05, 0));
      body.push(box(0.05, 1.28, 0.13, 0, base + 0.68, front + 0.06, 0xfbf7f0));
      body.push(box(1.7, 0.1, 0.7, 0, 0.12, front + 0.35, 0xd8d2c6));
      for (const side of [-1, 1]) window(side * 0.98, base + 1.0, front + 0.02, 0, 0.36, 0.62, 0xfbf7f0);
      for (const side of [-1, 1]) window(side * (W / 2 + 0.02), base + 1.05, z0, side * Math.PI / 2, 0.8, 0.6, 0xfbf7f0);
      for (const side of [-1, 1]) body.push(sphere(0.32, side * 1.3, 0.3, front + 0.2, 0x4f9a43, 0.85));
    } else {
      const H = 1.85, W = 2.7, D = 2.3, z0 = -0.12, base = 0.22, rise = 0.7;
      const blue = 0x2f6fcf;
      body.push(box(2.9, base, 2.65, 0, base / 2, z0, 0xc9c3b5));
      body.push(box(W, H, D, 0, base + H / 2, z0, 0xf4f2ea));
      body.push(box(W + 0.04, 0.34, D + 0.04, 0, base + 0.17, z0, blue));
      body.push(box(W + 0.06, 0.12, D + 0.06, 0, base + H - 0.02, z0, 0xdfe8f5));
      body.push(gable(W, D, rise, base + H + 0.04, z0, 0xf4f2ea));
      body.push(...gableRoof(W, D, rise, base + H + 0.04, z0, blue));
      const front = z0 + D / 2;
      glass.push(box(0.95, 1.1, 0.1, -0.62, base + 0.85, front + 0.03, 0));
      body.push(box(1.07, 1.22, 0.06, -0.62, base + 0.85, front + 0.0, 0xdfe8f5));
      body.push(box(0.78, 1.22, 0.1, 0.55, base + 0.62, front + 0.03, 0xdfe8f5));
      glass.push(box(0.6, 1.08, 0.12, 0.55, base + 0.58, front + 0.04, 0));
      // Striped awning above the shop front.
      for (let s = 0; s < 8; s++) {
        const g = new THREE.BoxGeometry(W / 8 + 0.01, 0.06, 0.62);
        g.rotateX(0.42);
        g.translate(-W / 2 + W / 16 + s * W / 8, base + 1.6, front + 0.26);
        body.push(coloured(g, s % 2 ? 0xffffff : blue));
      }
      body.push(box(W + 0.02, 0.12, 0.06, 0, base + 1.46, front + 0.55, blue));
      body.push(box(1.7, 0.1, 0.62, 0.3, 0.12, front + 0.3, 0xc9c3b5));
      for (const side of [-1, 1]) window(side * (W / 2 + 0.02), base + 1.0, z0, side * Math.PI / 2, 0.7, 0.6, 0xdfe8f5);
      body.push(box(0.5, 0.36, 0.36, -1.15, 0.4, front + 0.35, 0x8a5a3a));
      for (let f = 0; f < 3; f++) body.push(sphere(0.1, -1.3 + f * 0.15, 0.65, front + 0.35, FLOWERS[f], 1, 0));
    }
    if (building.kind === 'centre') sign = { kind: 'centre', y: 2.02, z: 1.13, scale: 1 };
    if (building.kind === 'shop') sign = { kind: 'shop', y: 2.08, z: 1.06, scale: 1 };
    // Some landmarks (caves) have no windows: keep a tiny hidden pane so every building has the same parts.
    if (!glass.length) glass.push(box(0.01, 0.01, 0.01, 0, -1, 0, 0));
    const result: BuildingGeometry = {
      body: mergeGeometries(body)!,
      glass: mergeGeometries(glass)!,
      glow: glow.length ? mergeGeometries(glow)! : null,
      sign,
    };
    [...body, ...glass, ...glow].forEach((g) => g.dispose());
    // Keep each part's own normals: boxes stay crisp, rounded parts stay smooth.
    this.cache.set(key, result);
    return result;
  }

  build(building: Building, group: THREE.Group, heightAt: (x: number, z: number) => number): void {
    const { body, glass, glow, sign: facade } = this.geometryFor(building);
    const ox = building.x + 0.5, oz = building.z + 0.5;
    const y = Math.max(0, heightAt(ox, oz)) - 0.04;
    // Models are authored with the door towards +z; turn the whole lot to face the street.
    const root = new THREE.Group();
    root.position.set(ox, y, oz);
    root.rotation.y = (building.facing ?? 0) * Math.PI / 2;
    root.scale.setScalar(BUILDING_SCALE);
    group.add(root);
    const mesh = new THREE.Mesh(body, this.bodyMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    root.add(new THREE.Mesh(glass, this.glassMaterial));
    if (glow) root.add(new THREE.Mesh(glow, this.glowMaterial));
    if (facade) {
      const sign = new THREE.Mesh(this.signGeometry, this.signs[facade.kind]);
      sign.position.set(0, facade.y, facade.z);
      sign.scale.setScalar(facade.scale);
      root.add(sign);
      const side = facade.kind === 'centre' || facade.kind === 'bnb' || facade.kind === 'hotel' || facade.kind === 'travel' ? 1 : -1;
      const board = new THREE.Group();
      board.position.set(side * 2.0, 0, 2.55);
      board.rotation.y = -side * 0.35;
      board.scale.setScalar(1 / BUILDING_SCALE);
      const frame = new THREE.Mesh(this.boardFrame, this.bodyMaterial);
      frame.castShadow = true;
      board.add(frame);
      const face = new THREE.Mesh(this.boardGeometry, this.boards[facade.kind]);
      face.position.set(0, 1.25, 0.056);
      board.add(face);
      root.add(board);
    }
  }

  lamp(x: number, y: number, z: number, group: THREE.Group): void {
    const post = new THREE.Mesh(this.lampGeometry.body, this.lampMaterial);
    post.position.set(x, y, z);
    post.castShadow = true;
    group.add(post);
    const light = new THREE.Mesh(this.lampGeometry.glow, this.glowMaterial);
    light.position.copy(post.position);
    group.add(light);
    const halo = new THREE.Sprite(this.haloMaterial);
    halo.position.set(x, y + 2.23, z);
    halo.scale.setScalar(2.5);
    halo.renderOrder = 4;
    group.add(halo);
  }

  /** Lamps and windows light up as night falls. */
  setNight(night: number): void {
    this.haloMaterial.opacity = night * 0.75;
    this.glowMaterial.color.setHex(0xfff0c8).lerp(new THREE.Color(0xffd27a), 1 - night).multiplyScalar(0.75 + night * 0.6);
    this.glassMaterial.emissive.setHex(0x24485a).lerp(new THREE.Color(0xffb35a), night * 0.85);
    this.glassMaterial.color.setHex(0x9fd6ea).lerp(new THREE.Color(0xffe2a8), night * 0.7);
  }

  dispose(): void {
    this.haloMaterial.map?.dispose();
    this.haloMaterial.dispose();
    for (const entry of this.cache.values()) { entry.body.dispose(); entry.glass.dispose(); entry.glow?.dispose(); }
    this.cache.clear();
    this.bodyMaterial.dispose();
    this.glassMaterial.dispose();
    this.glowMaterial.dispose();
    this.lampMaterial.dispose();
    for (const m of [...Object.values(this.signs), ...Object.values(this.boards)]) { m.map?.dispose(); m.dispose(); }
    this.signGeometry.dispose();
    this.boardGeometry.dispose();
    this.boardFrame.dispose();
    this.lampGeometry.body.dispose();
    this.lampGeometry.glow.dispose();
  }
}

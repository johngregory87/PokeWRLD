import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Building } from '../world';
import { hash2, rng } from './noise';
import { stylize } from './shading';

const tmp = new THREE.Color();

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

function cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, colour: number, segments = 8): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, segments);
  g.translate(x, y, z);
  return coloured(g, colour);
}

function sphere(r: number, x: number, y: number, z: number, colour: number, sy = 1, detail = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  g.scale(1, sy, 1);
  g.translate(x, y, z);
  return coloured(g, colour, 0.07, Math.floor(x * 100 + z * 37));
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

/** Two roof slabs over a gable, with an overhang and a ridge cap. */
function gableRoof(width: number, depth: number, rise: number, y: number, z: number, colour: number, overhang = 0.28): THREE.BufferGeometry[] {
  const half = depth / 2 + overhang;
  const angle = Math.atan2(rise, depth / 2);
  const slab = half / Math.cos(angle);
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const g = new THREE.BoxGeometry(width + overhang * 1.6, 0.13, slab);
    g.translate(0, 0, side * slab / 2);
    g.rotateX(side * angle);
    g.translate(0, y + rise + 0.06 - Math.sin(angle) * 0, z);
    parts.push(coloured(g, colour, 0.05, side + 3));
    // Shingle rows read from above.
    for (let row = 1; row < 4; row++) {
      const r = new THREE.BoxGeometry(width + overhang * 1.6 + 0.02, 0.03, 0.05);
      r.translate(0, 0.075, side * slab * row / 4);
      r.rotateX(side * angle);
      r.translate(0, y + rise + 0.06, z);
      parts.push(coloured(r, tmp.setHex(colour).multiplyScalar(0.82).getHex()));
    }
  }
  parts.push(box(width + overhang * 1.6 + 0.04, 0.12, 0.2, 0, y + rise + 0.1, z, tmp.setHex(colour).multiplyScalar(0.75).getHex()));
  return parts;
}

const ROOFS = [0xc4553f, 0x4f78b0, 0x6f8f45, 0x8d5a8a, 0xd08a3a, 0x5a6a7a];
const WALLS = [0xf3e6cc, 0xf6eee2, 0xe9d7bd, 0xdfe7e2, 0xf1dccf];
const DOORS = [0x7a4b30, 0x3e6f8f, 0x9b3d3d, 0x4f7a45, 0x5b4a7a];
const FLOWERS = [0xf25c7a, 0xffd34d, 0xf2f2ff, 0xff8f4d, 0xb07cff];

export class BuildingKit {
  readonly bodyMaterial = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), { clouds: true, cutout: true });
  readonly glassMaterial = new THREE.MeshLambertMaterial({ color: 0x9fd6ea, emissive: 0x24485a });
  readonly lampMaterial = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), { clouds: true });
  readonly glowMaterial = new THREE.MeshBasicMaterial({ color: 0xffe4a3 });
  readonly haloMaterial: THREE.SpriteMaterial;
  private readonly cache = new Map<string, { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; glow: THREE.BufferGeometry | null }>();
  private readonly signs: Record<'centre' | 'shop', THREE.MeshBasicMaterial>;
  private readonly boards: Record<'centre' | 'shop', THREE.MeshBasicMaterial>;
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
    this.signs = { centre: this.signMaterial('centre'), shop: this.signMaterial('shop') };
    this.boards = { centre: this.boardMaterial('centre'), shop: this.boardMaterial('shop') };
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

  private signMaterial(kind: 'centre' | 'shop'): THREE.MeshBasicMaterial {
    const map = this.canvas(512, 144, (ctx) => {
      const bg = kind === 'centre' ? '#e2463f' : '#2f6fcf';
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.roundRect(4, 4, 504, 136, 26); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; ctx.beginPath(); ctx.roundRect(14, 14, 484, 116, 20); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 64px system-ui, "Segoe UI", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(kind === 'centre' ? 'POKéMON CENTRE' : 'POKé MART', 256, 76, 440);
    });
    return new THREE.MeshBasicMaterial({ map, toneMapped: false });
  }

  private boardMaterial(kind: 'centre' | 'shop'): THREE.MeshBasicMaterial {
    const map = this.canvas(512, 188, (ctx) => {
      ctx.fillStyle = '#fbf4e2'; ctx.fillRect(0, 0, 512, 188);
      const accent = kind === 'centre' ? '#e2463f' : '#2f6fcf';
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(86, 94, 58, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      if (kind === 'centre') {
        ctx.beginPath();
        ctx.moveTo(86, 128); ctx.bezierCurveTo(30, 92, 52, 50, 86, 74); ctx.bezierCurveTo(120, 50, 142, 92, 86, 128); ctx.fill();
      } else {
        ctx.fillRect(56, 82, 60, 40); ctx.fillRect(66, 64, 40, 22);
        ctx.fillStyle = accent; ctx.fillRect(72, 70, 28, 14);
      }
      ctx.fillStyle = '#2b2a33';
      ctx.font = '900 46px system-ui, "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(kind === 'centre' ? 'Pokémon' : 'Poké', 164, 70, 330);
      ctx.fillText(kind === 'centre' ? 'Centre' : 'Mart', 164, 122, 330);
      ctx.fillStyle = '#6b6a72'; ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText(kind === 'centre' ? 'Heal · PC · Storage' : 'Balls · Items · Gear', 164, 162, 330);
    });
    return new THREE.MeshBasicMaterial({ map, toneMapped: false });
  }

  private geometryFor(building: Building): { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; glow: THREE.BufferGeometry | null } {
    const variant = Math.floor(hash2(building.x, building.z, 401) * 997);
    const key = building.kind === 'house' ? `house:${variant % 90}` : building.kind;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const body: THREE.BufferGeometry[] = [];
    const glass: THREE.BufferGeometry[] = [];
    const glow: THREE.BufferGeometry[] = [];
    const random = rng(variant + 5);
    const window = (x: number, y: number, z: number, ry: number, w = 0.46, h = 0.5, frame = 0xfbf6ec, shutters?: number, flowers = false) => {
      const dx = Math.sin(ry), dz = Math.cos(ry);
      body.push(box(w + 0.12, h + 0.12, 0.06, x, y, z, frame, ry));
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

    if (building.kind === 'house') {
      const wall = WALLS[variant % WALLS.length];
      const roof = ROOFS[(variant >> 2) % ROOFS.length];
      const door = DOORS[(variant >> 4) % DOORS.length];
      const H = 1.55 + (variant % 3) * 0.18;
      const W = 2.5, D = 2.15, z0 = -0.15, base = 0.22, rise = 0.95;
      body.push(box(2.75, base, 2.5, 0, base / 2, z0, 0xb7ad9c));
      body.push(box(W, H, D, 0, base + H / 2, z0, wall));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) body.push(box(0.13, H + 0.02, 0.13, sx * (W / 2 - 0.02), base + H / 2, z0 + sz * (D / 2 - 0.02), 0x6b4b34));
      body.push(box(W + 0.06, 0.12, D + 0.06, 0, base + H - 0.02, z0, 0x6b4b34));
      body.push(gable(W, D, rise, base + H + 0.04, z0, wall));
      body.push(...gableRoof(W, D, rise, base + H + 0.04, z0, roof));
      const chimneyX = (variant % 2 ? 1 : -1) * 0.72;
      body.push(box(0.34, 1.0, 0.34, chimneyX, base + H + rise * 0.55 + 0.3, z0 - 0.42, 0xa95f48));
      body.push(box(0.42, 0.08, 0.42, chimneyX, base + H + rise * 0.55 + 0.82, z0 - 0.42, 0x7d4636));
      const front = z0 + D / 2;
      // Porch, door and step.
      body.push(box(0.9, 1.2, 0.1, 0, base + 0.58, front + 0.04, 0x5c3f2c));
      body.push(box(0.66, 1.06, 0.08, 0, base + 0.53, front + 0.08, door));
      glass.push(box(0.3, 0.22, 0.09, 0, base + 0.82, front + 0.085, 0));
      body.push(sphere(0.045, 0.22, base + 0.5, front + 0.15, 0xf2cf6a, 1, 0));
      body.push(box(1.1, 0.12, 0.55, 0, 0.12, front + 0.3, 0xc9c0ae));
      body.push(box(1.2, 0.08, 0.6, 0, base + 1.3, front + 0.28, roof, 0, 0.32));
      window(-0.78, base + H * 0.55, front + 0.02, 0, 0.46, 0.5, 0xfbf6ec, roof, variant % 3 !== 0);
      window(0.78, base + H * 0.55, front + 0.02, 0, 0.46, 0.5, 0xfbf6ec, roof, variant % 3 !== 1);
      for (const side of [-1, 1]) window(side * (W / 2 + 0.02), base + H * 0.55, z0, side * Math.PI / 2, 0.5, 0.48);
      window(0, base + H * 0.55, z0 - D / 2 - 0.02, Math.PI, 0.5, 0.48);
      // Little garden at the front corners.
      for (const side of [-1, 1]) {
        body.push(sphere(0.34 + random() * 0.1, side * 1.22, 0.32, front + 0.15, 0x4f9a43, 0.85));
        body.push(sphere(0.24, side * 1.25, 0.22, front - 0.55, 0x5daa4a, 0.85));
      }
      if (variant % 4 === 0) {
        body.push(cyl(0.05, 0.05, 0.75, 1.05, 0.38, front + 0.55, 0x6b4b34, 5));
        body.push(box(0.32, 0.24, 0.42, 1.05, 0.85, front + 0.55, 0xd2463f));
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
    const result = {
      body: mergeGeometries(body)!,
      glass: mergeGeometries(glass)!,
      glow: glow.length ? mergeGeometries(glow)! : null,
    };
    [...body, ...glass, ...glow].forEach((g) => g.dispose());
    result.body.computeVertexNormals();
    this.cache.set(key, result);
    return result;
  }

  build(building: Building, group: THREE.Group, heightAt: (x: number, z: number) => number): void {
    const { body, glass } = this.geometryFor(building);
    const ox = building.x + 0.5, oz = building.z + 0.5;
    const y = Math.max(0, heightAt(ox, oz)) - 0.04;
    const mesh = new THREE.Mesh(body, this.bodyMaterial);
    mesh.position.set(ox, y, oz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    const glassMesh = new THREE.Mesh(glass, this.glassMaterial);
    glassMesh.position.copy(mesh.position);
    group.add(glassMesh);
    if (building.kind !== 'house') {
      const kind = building.kind;
      const sign = new THREE.Mesh(this.signGeometry, this.signs[kind]);
      sign.position.set(ox, y + (kind === 'centre' ? 2.02 : 1.98), oz + (kind === 'centre' ? 1.13 : 1.06));
      if (kind === 'shop') sign.position.y = y + 2.08;
      group.add(sign);
      const board = new THREE.Group();
      board.position.set(ox + (kind === 'centre' ? 2.2 : -2.2), heightAt(ox + (kind === 'centre' ? 2.2 : -2.2), building.z + 3.35), building.z + 3.35);
      board.rotation.y = kind === 'centre' ? -0.35 : 0.35;
      const frame = new THREE.Mesh(this.boardFrame, this.bodyMaterial);
      frame.castShadow = true;
      board.add(frame);
      const face = new THREE.Mesh(this.boardGeometry, this.boards[kind]);
      face.position.set(0, 1.25, 0.056);
      board.add(face);
      group.add(board);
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

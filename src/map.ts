import { LANDMARK_CELL, REGION_SIZE, type Biome, type Tile, type World } from './world';

/** Exploration is tracked in square cells of this many tiles. */
export const MAP_CELL = 16;
/** How far around the trainer counts as explored. */
export const REVEAL_RADIUS = 30;

export const cellKey = (cx: number, cz: number) => `${cx},${cz}`;

/** Cells revealed by standing at (x, z). */
export function cellsAround(x: number, z: number, radius = REVEAL_RADIUS): string[] {
  const keys: string[] = [];
  const r = Math.ceil(radius / MAP_CELL) + 1;
  const ox = Math.floor(x / MAP_CELL), oz = Math.floor(z / MAP_CELL);
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const cx = ox + dx, cz = oz + dz;
    const nx = Math.max(cx * MAP_CELL, Math.min(x, (cx + 1) * MAP_CELL)), nz = Math.max(cz * MAP_CELL, Math.min(z, (cz + 1) * MAP_CELL));
    if (Math.hypot(nx - x, nz - z) <= radius) keys.push(cellKey(cx, cz));
  }
  return keys;
}

const BIOME: Record<Biome, [number, number, number]> = {
  grassland: [140, 196, 106], meadow: [166, 208, 112], forest: [103, 160, 84], jungle: [70, 146, 80], mountain: [150, 152, 134],
  desert: [226, 207, 140], swamp: [111, 138, 90], tundra: [214, 224, 226], savanna: [205, 187, 106], river: [140, 196, 106], coast: [232, 220, 168], ocean: [62, 126, 196],
};

function tileColour(tile: Tile): [number, number, number] {
  if (tile.building) {
    const roof: Record<string, [number, number, number]> = { centre: [222, 72, 72], shop: [70, 120, 210], inn: [150, 96, 60], casino: [180, 60, 160], travel: [70, 170, 190], trade: [240, 170, 60], church: [120, 124, 136], tent: [80, 150, 90] };
    return roof[tile.building.kind] ?? [184, 98, 74];
  }
  switch (tile.kind) {
    case 'water': return tile.biome === 'ocean' ? [58, 116, 188] : [86, 150, 214];
    case 'bridge': return [176, 136, 90];
    case 'road': return [222, 196, 140];
    case 'plaza': return [214, 206, 190];
    default: break;
  }
  if (tile.feature === 'windmill' || tile.feature === 'millbase') return [240, 236, 226];
  const [r, g, b] = BIOME[tile.biome];
  if (tile.tree) return [r * 0.68, g * 0.74, b * 0.68];
  if (tile.kind === 'grass') return [r * 0.86, g * 0.9, b * 0.84];
  if (tile.settlement) return [r * 0.95 + 10, g * 0.95 + 8, b * 0.95 + 6];
  return [r, g, b];
}

interface Marker { x: number; z: number; kind: 'town' | 'city' | 'tent' | 'pin' | 'landmark'; label?: string }
export interface MapPin { x: number; z: number; label: string }

/**
 * A pannable, zoomable map of everywhere you've been. Unexplored ground stays
 * as blank parchment; explored cells are drawn one pixel per tile with hill shading.
 */
export class MapView {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly images = new Map<string, HTMLCanvasElement>();
  private pending: string[] = [];
  private host: HTMLElement | null = null;
  private frame = 0;
  private scale = 3;
  private centre = { x: 0, z: 0 };
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private dirty = true;
  private world: World;

  constructor(world: World, private readonly state: () => { x: number; z: number; heading: number; explored: Set<string>; camp: { x: number; z: number } | null; pins?: MapPin[] }) {
    this.world = world;
    this.canvas.className = 'map-canvas';
    this.canvas.addEventListener('pointerdown', (e) => { this.canvas.setPointerCapture(e.pointerId); this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.pinch = 0; });
    this.canvas.addEventListener('pointermove', (e) => this.drag(e));
    const up = (e: PointerEvent) => { this.pointers.delete(e.pointerId); this.pinch = 0; };
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
    this.canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.offsetX, e.offsetY); }, { passive: false });
  }

  setWorld(world: World): void {
    this.world = world;
    this.images.clear();
    this.dirty = true;
  }

  mount(host: HTMLElement): void {
    this.host = host;
    host.appendChild(this.canvas);
    const s = this.state();
    this.centre = { x: s.x, z: s.z };
    this.dirty = true;
    const loop = () => { this.draw(); this.frame = requestAnimationFrame(loop); };
    this.frame = requestAnimationFrame(loop);
  }

  unmount(): void {
    cancelAnimationFrame(this.frame);
    this.canvas.remove();
    this.host = null;
    this.pointers.clear();
  }

  zoomBy(factor: number, sx?: number, sy?: number): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const px = sx ?? w / 2, py = sy ?? h / 2;
    // Keep the point under the cursor fixed while zooming.
    const wx = this.centre.x + (px - w / 2) / this.scale, wz = this.centre.z + (py - h / 2) / this.scale;
    this.scale = Math.max(0.5, Math.min(12, this.scale * factor));
    this.centre = { x: wx - (px - w / 2) / this.scale, z: wz - (py - h / 2) / this.scale };
    this.dirty = true;
  }

  recentre(): void {
    const s = this.state();
    this.centre = { x: s.x, z: s.z };
    this.dirty = true;
  }

  private drag(e: PointerEvent): void {
    const last = this.pointers.get(e.pointerId);
    if (!last) return;
    if (this.pointers.size === 1) {
      this.centre.x -= (e.clientX - last.x) / this.scale;
      this.centre.z -= (e.clientY - last.y) / this.scale;
      this.dirty = true;
    }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch) {
        const rect = this.canvas.getBoundingClientRect();
        this.zoomBy(d / this.pinch, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
      }
      this.pinch = d;
    }
  }

  /** One explored cell, drawn at a pixel per tile with simple hill shading. */
  private cellImage(cx: number, cz: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = MAP_CELL;
    canvas.height = MAP_CELL;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(MAP_CELL, MAP_CELL);
    const x0 = cx * MAP_CELL, z0 = cz * MAP_CELL, n = MAP_CELL + 1;
    const heights = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = this.world.elevation(x0 + i, z0 + j);
    for (let j = 0; j < MAP_CELL; j++) for (let i = 0; i < MAP_CELL; i++) {
      const tile = this.world.tile(x0 + i, z0 + j);
      let [r, g, b] = tileColour(tile);
      const h = heights[j * n + i];
      if (tile.kind !== 'water' && tile.kind !== 'bridge' && !tile.building) {
        // Light from the north-west, and a touch lighter higher up; snow on the peaks.
        const slope = (heights[j * n + i + 1] - h) + (heights[(j + 1) * n + i] - h);
        const shade = Math.max(0.62, Math.min(1.3, 1 - slope * 0.22 + h * 0.008));
        r *= shade; g *= shade; b *= shade;
        if (h > 11.5) { const s = Math.min(1, (h - 11.5) / 3); r += (246 - r) * s; g += (248 - g) * s; b += (250 - b) * s; }
      }
      const k = (j * MAP_CELL + i) * 4;
      image.data[k] = r; image.data[k + 1] = g; image.data[k + 2] = b; image.data[k + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  private draw(): void {
    const s = this.state();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.dirty = true;
    }
    // Build a few missing cell images per frame so opening the map never stalls.
    const start = performance.now();
    while (this.pending.length && performance.now() - start < 10) {
      const key = this.pending.pop()!;
      if (this.images.has(key)) continue;
      const [cx, cz] = key.split(',').map(Number);
      this.images.set(key, this.cellImage(cx, cz));
      this.dirty = true;
    }
    if (!this.dirty) { this.drawPlayer(s, w, h, dpr, true); return; }
    this.dirty = false;
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#efe3c4';
    ctx.fillRect(0, 0, w, h);
    // Faint grid on the unexplored parchment.
    ctx.strokeStyle = 'rgba(150, 120, 80, 0.14)';
    ctx.lineWidth = 1;
    const grid = REGION_SIZE * this.scale;
    const gx0 = ((w / 2 - this.centre.x * this.scale) % grid + grid) % grid, gz0 = ((h / 2 - this.centre.z * this.scale) % grid + grid) % grid;
    ctx.beginPath();
    for (let x = gx0; x < w; x += grid) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = gz0; y < h; y += grid) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();

    const toScreen = (x: number, z: number) => [w / 2 + (x - this.centre.x) * this.scale, h / 2 + (z - this.centre.z) * this.scale] as const;
    const cx0 = Math.floor((this.centre.x - w / 2 / this.scale) / MAP_CELL), cx1 = Math.floor((this.centre.x + w / 2 / this.scale) / MAP_CELL);
    const cz0 = Math.floor((this.centre.z - h / 2 / this.scale) / MAP_CELL), cz1 = Math.floor((this.centre.z + h / 2 / this.scale) / MAP_CELL);
    ctx.imageSmoothingEnabled = this.scale < 1.5;
    const missing: string[] = [];
    for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
      const key = cellKey(cx, cz);
      if (!s.explored.has(key)) continue;
      const image = this.images.get(key);
      const [sx, sy] = toScreen(cx * MAP_CELL, cz * MAP_CELL);
      const size = MAP_CELL * this.scale;
      // Snap both edges to whole pixels so neighbouring cells meet without seams.
      const l = Math.round(sx * dpr) / dpr, t = Math.round(sy * dpr) / dpr, r = Math.round((sx + size) * dpr) / dpr, btm = Math.round((sy + size) * dpr) / dpr;
      if (image) ctx.drawImage(image, l, t, r - l + 1 / dpr, btm - t + 1 / dpr);
      else { ctx.fillStyle = 'rgba(160, 190, 130, 0.5)'; ctx.fillRect(sx, sy, size, size); missing.push(key); }
    }
    // Nearest first.
    const pc = [Math.floor(this.centre.x / MAP_CELL), Math.floor(this.centre.z / MAP_CELL)];
    this.pending = missing.sort((a, b) => {
      const [ax, az] = a.split(',').map(Number), [bx, bz] = b.split(',').map(Number);
      return Math.hypot(bx - pc[0], bz - pc[1]) - Math.hypot(ax - pc[0], az - pc[1]);
    });

    // Towns and cities you've found, and your tent.
    const markers: Marker[] = [];
    const rx0 = Math.floor((this.centre.x - w / 2 / this.scale) / REGION_SIZE) - 1, rx1 = Math.ceil((this.centre.x + w / 2 / this.scale) / REGION_SIZE) + 1;
    const rz0 = Math.floor((this.centre.z - h / 2 / this.scale) / REGION_SIZE) - 1, rz1 = Math.ceil((this.centre.z + h / 2 / this.scale) / REGION_SIZE) + 1;
    for (let gz = rz0; gz <= rz1; gz++) for (let gx = rx0; gx <= rx1; gx++) {
      const town = this.world.settlementAtGrid(gx, gz);
      if (town && s.explored.has(cellKey(Math.floor(town.x / MAP_CELL), Math.floor(town.z / MAP_CELL)))) markers.push({ x: town.x + 0.5, z: town.z + 0.5, kind: town.kind, label: town.name });
    }
    const lx0 = Math.floor((this.centre.x - w / 2 / this.scale) / LANDMARK_CELL) - 1, lx1 = Math.floor((this.centre.x + w / 2 / this.scale) / LANDMARK_CELL) + 1;
    const lz0 = Math.floor((this.centre.z - h / 2 / this.scale) / LANDMARK_CELL) - 1, lz1 = Math.floor((this.centre.z + h / 2 / this.scale) / LANDMARK_CELL) + 1;
    for (let lz = lz0; lz <= lz1; lz++) for (let lx = lx0; lx <= lx1; lx++) {
      const l = this.world.landmark(lx, lz);
      if (l && s.explored.has(cellKey(Math.floor(l.x / MAP_CELL), Math.floor(l.z / MAP_CELL)))) markers.push({ x: l.x + 0.5, z: l.z + 0.5, kind: 'landmark', label: l.kind === 'cave' ? 'Cave' : l.kind === 'ruins' ? 'Ruins' : 'Lighthouse' });
    }
    if (s.camp) markers.push({ x: s.camp.x, z: s.camp.z, kind: 'tent', label: 'Your camp' });
    for (const pin of s.pins ?? []) markers.push({ x: pin.x, z: pin.z, kind: 'pin', label: pin.label });
    ctx.textAlign = 'center';
    for (const m of markers) {
      const [x, y] = toScreen(m.x, m.z);
      if (x < -80 || y < -40 || x > w + 80 || y > h + 40) continue;
      if (m.kind === 'landmark') {
        ctx.fillStyle = '#6a5a4a';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.rect(x - 6, y - 6, 12, 12); ctx.fill(); ctx.stroke();
      } else if (m.kind === 'pin') {
        // Quest pin: a purple diamond (shown even in unexplored areas).
        ctx.fillStyle = '#8a4ae0';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 10); ctx.lineTo(x - 7, y); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (m.kind === 'tent') {
        ctx.fillStyle = '#2f7a46';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 8, y + 6); ctx.lineTo(x - 8, y + 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        const r = m.kind === 'city' ? 8 : 6;
        ctx.fillStyle = m.kind === 'city' ? '#d8453a' : '#f2b33d';
        ctx.strokeStyle = '#2a2420';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      if (m.label && (this.scale >= 1 || m.kind !== 'tent')) {
        ctx.font = `800 ${m.kind === 'city' ? 14 : 12}px system-ui, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(255, 250, 236, 0.95)';
        ctx.strokeText(m.label, x, y - 13);
        ctx.fillStyle = '#2a2420';
        ctx.fillText(m.label, x, y - 13);
      }
    }
    this.snapshot = ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
    this.drawPlayer(s, w, h, dpr, false);
  }

  private snapshot: ImageData | null = null;
  private lastPlayer = '';

  /** The trainer arrow, redrawn on its own so it can move without redrawing the map. */
  private drawPlayer(s: { x: number; z: number; heading: number }, w: number, h: number, dpr: number, onlyIfMoved: boolean): void {
    const key = `${s.x.toFixed(1)},${s.z.toFixed(1)},${s.heading.toFixed(2)}`;
    if (onlyIfMoved && key === this.lastPlayer) return;
    this.lastPlayer = key;
    const ctx = this.ctx;
    if (onlyIfMoved && this.snapshot) ctx.putImageData(this.snapshot, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x = w / 2 + (s.x - this.centre.x) * this.scale, y = h / 2 + (s.z - this.centre.z) * this.scale;
    ctx.save();
    ctx.translate(x, y);
    // Heading h faces world (sin h, cos h); north (−z) is up on the map.
    ctx.rotate(Math.PI - s.heading);
    ctx.fillStyle = '#2f6fe0';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

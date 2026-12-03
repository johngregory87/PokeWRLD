import * as THREE from 'three';
import type { Tile, TileKind } from './world';

const SIZE = 64;
const COLUMNS = 4;
const WIDTH = SIZE * COLUMNS;
const HEIGHT = SIZE * 3;
type TextureKind = TileKind | 'sand' | 'stone' | 'meadow' | 'jungle' | 'snow' | 'swamp';
export const tileOrder: TextureKind[] = ['ground', 'grass', 'road', 'plaza', 'bridge', 'water', 'sand', 'stone', 'meadow', 'jungle', 'snow', 'swamp'];

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = Math.imul(state ^ state >>> 15, 1 | state);
    state ^= state + Math.imul(state ^ state >>> 7, 61 | state);
    return ((state ^ state >>> 14) >>> 0) / 4294967296;
  };
}

function dots(ctx: CanvasRenderingContext2D, rng: () => number, count: number, colours: string[], maxRadius = 2): void {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colours[Math.floor(rng() * colours.length)];
    ctx.beginPath();
    ctx.ellipse(rng() * SIZE, rng() * SIZE, 0.5 + rng() * maxRadius, 0.4 + rng() * maxRadius * 0.5, rng() * 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTile(ctx: CanvasRenderingContext2D, kind: TextureKind, seed: number): void {
  const rng = random(seed);
  const base: Record<TextureKind, string> = {
    ground: '#8cbb76', grass: '#4e984e', road: '#b49a71', plaza: '#cfc3a1', bridge: '#9c7b58', water: '#4b9dc0',
    sand: '#d7bd7d', stone: '#858b85', meadow: '#9dc67e', jungle: '#488d5b', snow: '#d4e2da', swamp: '#697c63',
  };
  ctx.fillStyle = base[kind];
  ctx.fillRect(0, 0, SIZE, SIZE);
  if (kind === 'ground') {
    dots(ctx, rng, 105, ['#7dab6b', '#a1c98a', '#76ad70', '#a3bd78'], 2);
    ctx.strokeStyle = '#b7d491';
    ctx.lineWidth = 1;
    for (let i = 0; i < 11; i++) {
      const x = rng() * SIZE, y = rng() * SIZE;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 2, y - 4); ctx.moveTo(x, y); ctx.lineTo(x + 2, y - 3); ctx.stroke();
    }
  } else if (kind === 'grass') {
    dots(ctx, rng, 95, ['#3c8648', '#5aa65a', '#73b85f', '#43874c'], 2.5);
    for (let i = 0; i < 35; i++) {
      const x = rng() * SIZE, y = rng() * SIZE;
      ctx.strokeStyle = i % 3 ? '#92c963' : '#347a42';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(x, y + 3); ctx.lineTo(x - 2, y - 3); ctx.moveTo(x, y + 3); ctx.lineTo(x + 2, y - 2); ctx.stroke();
    }
  } else if (kind === 'road') {
    dots(ctx, rng, 145, ['#9b815e', '#c3ac84', '#d3bd93', '#a8895f'], 2.3);
    ctx.strokeStyle = '#8f795c'; ctx.lineWidth = 0.8;
    for (let i = 0; i < 11; i++) { const x = rng() * SIZE, y = rng() * SIZE; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3 + rng() * 5, y + 1); ctx.stroke(); }
  } else if (kind === 'plaza') {
    ctx.strokeStyle = '#a99b7e'; ctx.lineWidth = 1.4;
    for (let y = 0; y <= SIZE; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(SIZE, y); ctx.stroke(); }
    for (let row = 0; row < 4; row++) for (let x = (row % 2) * 16; x < SIZE; x += 32) { ctx.beginPath(); ctx.moveTo(x, row * 16); ctx.lineTo(x, row * 16 + 16); ctx.stroke(); }
    dots(ctx, rng, 65, ['#d9cda9', '#bdb08d', '#e1d3b0'], 1.3);
  } else if (kind === 'bridge') {
    for (let y = 0; y < SIZE; y += 12) {
      ctx.fillStyle = y % 24 ? '#a88560' : '#95724f'; ctx.fillRect(0, y, SIZE, 11);
      ctx.fillStyle = '#614c39'; ctx.fillRect(5, y + 2, 2, 2); ctx.fillRect(57, y + 2, 2, 2);
      ctx.strokeStyle = '#b9966b'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, y + 3); ctx.lineTo(SIZE, y + 3); ctx.stroke();
    }
  } else if (kind === 'sand') {
    dots(ctx, rng, 125, ['#ead397', '#c9aa68', '#d0b775', '#f0d9a0'], 1.3);
    ctx.strokeStyle = '#c7a76c'; ctx.lineWidth = 1;
    for (let i = 0; i < 9; i++) { const x = rng() * SIZE, y = rng() * SIZE; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 6, y - 2, x + 13, y); ctx.stroke(); }
  } else if (kind === 'stone') {
    dots(ctx, rng, 90, ['#a1a7a0', '#707b78', '#b3b8a9'], 2.8);
    ctx.strokeStyle = '#65716e'; ctx.lineWidth = 1.1;
    for (let i = 0; i < 11; i++) { const x = rng() * SIZE, y = rng() * SIZE; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 5, y + 2); ctx.lineTo(x + 8, y - 1); ctx.stroke(); }
  } else if (kind === 'meadow') {
    dots(ctx, rng, 110, ['#83b766', '#b0d18c', '#78ac69'], 2);
    dots(ctx, rng, 28, ['#f6db76', '#f4a4bc', '#f9f4d8', '#b8a9e4'], 1.5);
  } else if (kind === 'jungle') {
    dots(ctx, rng, 140, ['#34794d', '#66a462', '#448258', '#76ad61'], 2.7);
    ctx.strokeStyle = '#2c704d'; ctx.lineWidth = 2;
    for (let i = 0; i < 15; i++) { const x = rng() * SIZE, y = rng() * SIZE; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3, y - 7); ctx.lineTo(x + 7, y - 3); ctx.stroke(); }
  } else if (kind === 'snow') {
    dots(ctx, rng, 95, ['#eef6ee', '#b7cfc9', '#f5f7eb'], 2.4);
    ctx.strokeStyle = '#a9c5c8'; ctx.lineWidth = 0.8;
    for (let i = 0; i < 12; i++) { const x = rng() * SIZE, y = rng() * SIZE; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 4, y - 1); ctx.stroke(); }
  } else if (kind === 'swamp') {
    dots(ctx, rng, 125, ['#4e725a', '#81936b', '#506b59', '#97a179'], 2.5);
    ctx.fillStyle = '#527b76';
    for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.ellipse(rng() * SIZE, rng() * SIZE, 2 + rng() * 4, 1 + rng() * 2, 0, 0, Math.PI * 2); ctx.fill(); }
  } else {
    dots(ctx, rng, 35, ['#388bac', '#62aac6', '#70b6ce'], 2);
    ctx.strokeStyle = '#a9dbe0'; ctx.lineWidth = 1.7;
    for (let i = 0; i < 12; i++) {
      const x = rng() * SIZE, y = rng() * SIZE;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 4, y - 2, x + 9, y); ctx.stroke();
    }
  }
}

export function terrainAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH; canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  tileOrder.forEach((kind, index) => {
    ctx.save(); ctx.translate(index % COLUMNS * SIZE, Math.floor(index / COLUMNS) * SIZE);
    drawTile(ctx, kind, 1000 + index * 1973); ctx.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

export function terrainUvs(tile: Tile): [number, number, number, number] {
  let kind: TextureKind = tile.kind;
  if (kind === 'ground' || kind === 'grass') {
    if (tile.biome === 'desert' || tile.biome === 'coast' || tile.biome === 'savanna') kind = 'sand';
    else if (tile.biome === 'mountain') kind = 'stone';
    else if (tile.biome === 'tundra') kind = 'snow';
    else if (tile.biome === 'swamp') kind = 'swamp';
    else if (tile.biome === 'jungle') kind = 'jungle';
    else if (tile.biome === 'meadow') kind = 'meadow';
  }
  const index = tileOrder.indexOf(kind);
  const column = index % COLUMNS, row = Math.floor(index / COLUMNS);
  return [(column * SIZE + 0.5) / WIDTH, 1 - ((row + 1) * SIZE - 0.5) / HEIGHT,
    ((column + 1) * SIZE - 0.5) / WIDTH, 1 - (row * SIZE + 0.5) / HEIGHT];
}

export function wallTexture(kind: 'house' | 'centre' | 'shop'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = kind === 'centre' ? '#f9eee5' : kind === 'shop' ? '#f5dfae' : '#dfd0a8'; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = kind === 'centre' ? '#e1cfc9' : kind === 'shop' ? '#d3b980' : '#c6b18d';
  for (let y = 0; y < 128; y += 15) { ctx.fillRect(0, y, 128, 2); for (let x = (y / 15 % 2) * 24; x < 128; x += 48) ctx.fillRect(x, y, 2, 15); }
  ctx.fillStyle = '#fff8dd'; ctx.fillRect(9, 30, 32, 40); ctx.fillRect(87, 30, 32, 40);
  ctx.fillStyle = '#456c76'; ctx.fillRect(13, 34, 24, 32); ctx.fillRect(91, 34, 24, 32);
  ctx.fillStyle = '#e8f6ef'; ctx.fillRect(15, 36, 7, 13); ctx.fillRect(93, 36, 7, 13);
  ctx.fillStyle = '#f9f2d3'; ctx.fillRect(24, 34, 3, 32); ctx.fillRect(102, 34, 3, 32);
  ctx.fillStyle = kind === 'centre' ? '#d45c62' : kind === 'shop' ? '#4889bd' : '#86614d';
  ctx.fillRect(0, 0, 128, 11); ctx.fillRect(0, 85, 128, 7);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

export function roofTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#d0d0d0'; ctx.lineWidth = 2;
  for (let y = 0; y <= 64; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(64, y); ctx.stroke(); }
  for (let row = 0; row < 6; row++) for (let x = (row % 2) * 8; x < 64; x += 16) { ctx.beginPath(); ctx.moveTo(x, row * 12); ctx.lineTo(x, row * 12 + 12); ctx.stroke(); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.magFilter = THREE.NearestFilter;
  return texture;
}

export function signTexture(kind: 'centre' | 'shop'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = 96; canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = kind === 'centre' ? '#e45d64' : '#428dc0'; ctx.fillRect(0, 0, 96, 64);
  ctx.strokeStyle = '#fff1d1'; ctx.lineWidth = 4; ctx.strokeRect(3, 3, 90, 58);
  if (kind === 'centre') {
    ctx.fillStyle = '#fff7e8'; ctx.beginPath(); ctx.arc(48, 32, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#db5a63'; ctx.fillRect(43, 13, 10, 38); ctx.fillRect(29, 27, 38, 10);
  } else {
    ctx.fillStyle = '#fff7e8'; ctx.fillRect(27, 24, 42, 27);
    ctx.strokeStyle = '#fff7e8'; ctx.beginPath(); ctx.arc(48, 25, 13, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#efc452'; ctx.beginPath(); ctx.arc(48, 38, 5, 0, Math.PI * 2); ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.magFilter = THREE.NearestFilter;
  return texture;
}

export function serviceBoardTexture(kind: 'centre' | 'shop'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 224;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = kind === 'centre' ? '#a93449' : '#226b94';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#fff1ca'; ctx.lineWidth = 15;
  ctx.strokeRect(12, 12, 488, 200);
  ctx.fillStyle = '#fff9e8';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.fillText(kind === 'centre' ? 'POKÉMON' : 'POKÉ', 256, 80);
  ctx.font = '900 86px system-ui, sans-serif';
  ctx.fillText(kind === 'centre' ? 'CENTRE' : 'MART', 256, 158);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

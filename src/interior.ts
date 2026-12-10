import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CharacterFactory, type CharacterRig } from './characters';
import type { Building } from './world';
import { stylize } from './render/shading';

export type InteriorInteraction = 'shop' | 'nurse' | 'pc' | 'house' | 'inn' | 'slots' | 'blackjack' | 'travel' | 'trade' | 'campbed' | 'healtable' | 'church' | 'gym-trainer-0' | 'gym-trainer-1' | 'gym-leader' | 'keeper' | 'statue' | 'crystal' | 'oak' | 'mum' | null;

const tmp = new THREE.Color();

/** Vertex-coloured, non-indexed geometry so every piece can merge into one mesh. */
function colour(geometry: THREE.BufferGeometry, hex: number, jitter = 0.025, seed = 1): THREE.BufferGeometry {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  if (geo !== geometry) geometry.dispose();
  if (geo.getAttribute('uv')) geo.deleteAttribute('uv');
  const count = geo.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  let s = seed * 9301 + 49297;
  for (let face = 0; face < count; face += 3) {
    s = (s * 9301 + 49297) % 233280;
    tmp.setHex(hex).multiplyScalar(1 + (s / 233280 - 0.5) * jitter * 2);
    for (let k = 0; k < 3 && face + k < count; k++) {
      colours[(face + k) * 3] = tmp.r;
      colours[(face + k) * 3 + 1] = tmp.g;
      colours[(face + k) * 3 + 2] = tmp.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geo;
}

/** A compact, deterministic room. Only the active building has a 3D interior. */
export class InteriorScene {
  readonly group = new THREE.Group();
  readonly resident: CharacterRig;
  /** Lanterns and other lights the view dims or brightens with the time of day. */
  readonly lights: THREE.PointLight[] = [];
  /** Where you appear when you walk in, and how far forward you walk to leave. */
  readonly entryZ: number;
  readonly exitZ: number;
  /** Extra idle people, e.g. trainers waiting at the trade centre. */
  readonly extras: CharacterRig[] = [];
  private readonly solid: THREE.BufferGeometry[] = [];
  private readonly glowing: THREE.BufferGeometry[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor(readonly building: Building, characters: CharacterFactory) {
    const kind = building.kind;
    this.entryZ = kind === 'tent' ? 1.95 : 2.7;
    this.exitZ = kind === 'tent' ? 2.4 : 3.55;
    const seed = Math.abs(building.x * 17 + building.z * 31) | 0;
    const hotel = kind === 'inn' && building.city === true;
    const lab = kind === 'lab';
    const wall = lab ? 0xf4f6f4 : kind === 'cave' ? 0x5a554c : kind === 'ruins' ? 0xc8b48a : kind === 'lighthouse' ? 0xeef2f4 : kind === 'gym' ? 0xf2f0ea : kind === 'church' ? 0xeee6d6 : kind === 'tent' ? 0x7aa05e : kind === 'travel' ? 0xe8f4fb : kind === 'trade' ? 0xeaf3ec : kind === 'centre' ? 0xfff4ec : kind === 'shop' ? 0xeef4f6 : kind === 'casino' ? 0x4a2a5a : hotel ? 0xe8e0d2 : kind === 'inn' ? 0xf4e4c8 : [0xf1e2c6, 0xe7eadb, 0xf2dccf][seed % 3];
    const wainscot = lab ? 0x6a8aa8 : kind === 'cave' ? 0x4a463e : kind === 'ruins' ? 0xa89668 : kind === 'lighthouse' ? 0x3f6f8a : kind === 'church' ? 0x8a6a4a : kind === 'tent' ? 0x5f8548 : kind === 'travel' ? 0x2f8fb0 : kind === 'trade' ? 0x3f9a6a : kind === 'centre' ? 0xf28b86 : kind === 'shop' ? 0x8fb7da : kind === 'casino' ? 0x2a1636 : hotel ? 0x2f3f5f : kind === 'inn' ? 0x7a8f5a : [0x9b7a5a, 0x6f8f7a, 0xa0705f][seed % 3];
    const trim = lab ? 0x3f5f7f : kind === 'cave' ? 0x3a3630 : kind === 'ruins' ? 0x8a7a54 : kind === 'lighthouse' ? 0xd8453a : kind === 'church' ? 0x6b4b34 : kind === 'tent' ? 0x8a6a44 : kind === 'travel' ? 0xf2a23a : kind === 'trade' ? 0x2a6f8a : kind === 'centre' ? 0xe2463f : kind === 'shop' ? 0x2f6fcf : kind === 'casino' ? 0xe8b830 : hotel ? 0xc9a24a : kind === 'inn' ? 0x6b4b34 : 0x6b4b34;

    if (kind !== 'tent') {
      // Floor.
      for (let ix = 0; ix < 10; ix++) for (let iz = 0; iz < 8; iz++) {
        const x = -4.5 + ix, z = -3.5 + iz;
        let c: number;
        if (kind === 'casino') c = (ix + iz) % 2 ? 0x8a1f2f : 0x7a1a28;
        else if (lab) c = (ix + iz) % 2 ? 0xf2f2ee : 0xdfe3e6;
        else if (kind === 'cave') c = (ix * 7 + iz * 3) % 3 === 0 ? 0x47433b : (ix + iz) % 2 ? 0x524d44 : 0x4c4840;
        else if (kind === 'ruins') c = (ix + iz) % 2 ? 0xc0ac80 : 0xb4a074;
        else if (kind === 'church') c = Math.abs(x) < 1 ? 0x9a2f36 : (ix + iz) % 2 ? 0xd9d2c4 : 0xc9c0b0;
        else if (kind === 'travel') c = (ix + iz) % 2 ? 0xf4efe4 : 0xd8ecf2;
        else if (kind === 'trade') c = (ix + iz) % 2 ? 0xe4efe6 : 0xcfe2d4;
        else if (hotel) c = (ix + iz) % 2 ? 0x2f4870 : 0x2a4066;
        else if (kind === 'inn') c = [0x9a5a3a, 0x8f5536, 0xa36040][(ix * 3 + iz * 7 + seed) % 3];
        else if (kind === 'centre') c = (ix + iz) % 2 ? 0xfdf8f2 : 0xf6d9d4;
        else if (kind === 'shop') c = (ix + iz) % 2 ? 0xe9eef0 : 0xd6e0e6;
        else c = [0xc28d5e, 0xb98257, 0xcb9868][(ix * 3 + iz * 7 + seed) % 3];
        this.box(0.995, 0.2, 0.995, x, -0.1, z, c);
      }
      if (kind === 'house') for (let iz = -3; iz <= 4; iz++) this.box(10, 0.012, 0.02, 0, 0.006, iz - 0.5, 0x9a6a44);

      // Walls with wainscot, chair rail and baseboard.
      const wallH = 2.7;
      this.box(10.4, wallH, 0.3, 0, wallH / 2, -4.1, wall);
      this.box(0.3, wallH, 8.2, -5.1, wallH / 2, 0, wall);
      this.box(0.3, wallH, 8.2, 5.1, wallH / 2, 0, wall);
      this.box(10, 1.0, 0.06, 0, 0.5, -3.93, wainscot);
      this.box(0.06, 1.0, 7.9, -4.93, 0.5, 0, wainscot);
      this.box(0.06, 1.0, 7.9, 4.93, 0.5, 0, wainscot);
      this.box(10, 0.08, 0.1, 0, 1.02, -3.9, trim);
      this.box(0.1, 0.08, 7.9, -4.9, 1.02, 0, trim);
      this.box(0.1, 0.08, 7.9, 4.9, 1.02, 0, trim);
      // Low front wall so the room stays visible from the camera.
      this.box(4.2, 0.5, 0.22, -2.9, 0.25, 3.95, wall);
      this.box(4.2, 0.5, 0.22, 2.9, 0.25, 3.95, wall);
      this.box(4.2, 0.06, 0.26, -2.9, 0.52, 3.95, trim);
      this.box(4.2, 0.06, 0.26, 2.9, 0.52, 3.95, trim);
      // Doormat.
      this.box(1.5, 0.03, 0.75, 0, 0.015, 3.55, kind === 'house' ? 0x8b5a3c : trim);
      this.box(1.2, 0.035, 0.5, 0, 0.02, 3.55, kind === 'house' ? 0xb07a52 : 0xffffff);
      // Back windows.
      for (const x of [-3.55, 3.55]) {
        if (kind === 'centre' && x > 0) continue;
        if (kind === 'church' || kind === 'cave' || kind === 'ruins') continue;
        this.box(1.3, 0.95, 0.08, x, 1.75, -3.92, 0xffffff);
        this.glow(1.12, 0.78, 0.09, x, 1.75, -3.9, 0xbfe6ff);
        this.box(0.05, 0.78, 0.1, x, 1.75, -3.88, 0xffffff);
        this.box(1.12, 0.05, 0.1, x, 1.75, -3.88, 0xffffff);
        this.box(1.45, 0.08, 0.2, x, 1.25, -3.86, 0xffffff);
      }
      // Ceiling lamps hint as glowing discs on the back wall top.
      this.box(10.2, 0.14, 0.32, 0, wallH, -4.0, trim);
    } else this.tentShell();

    if (kind === 'centre') this.centre();
    else if (kind === 'shop') this.shop(seed);
    else if (kind === 'inn') this.inn(hotel);
    else if (kind === 'casino') this.casino();
    else if (kind === 'travel') this.travel();
    else if (kind === 'trade') this.tradeHall();
    else if (kind === 'tent') this.tent();
    else if (kind === 'church') this.church();
    else if (kind === 'gym') this.gym();
    else if (kind === 'cave') this.cave();
    else if (kind === 'ruins') this.ruins();
    else if (kind === 'lighthouse') this.lighthouse();
    else if (kind === 'lab') this.lab();
    else this.house(seed);

    const merged = mergeGeometries(this.solid)!;
    this.solid.forEach((g) => g.dispose());
    merged.computeVertexNormals();
    // Walls and furniture between the camera and the trainer dither away, since the camera now turns with you.
    const material = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), { cutout: true });
    const mesh = new THREE.Mesh(merged, material);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    this.group.add(mesh);
    this.geometries.push(merged);
    this.materials.push(material);
    if (this.glowing.length) {
      const glow = mergeGeometries(this.glowing)!;
      this.glowing.forEach((g) => g.dispose());
      const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
      this.group.add(new THREE.Mesh(glow, glowMaterial));
      this.geometries.push(glow);
      this.materials.push(glowMaterial);
    }

    const outfit = kind === 'lab' ? 7 : building.home ? 6 : kind === 'lighthouse' ? 3 : kind === 'gym' ? 8 : kind === 'church' ? 6 : kind === 'travel' ? 3 : kind === 'trade' ? 6 : kind === 'centre' ? 1 : kind === 'shop' ? 4 : kind === 'inn' ? 2 : kind === 'casino' ? 5 : [2, 3, 5, 6][seed % 4];
    this.resident = characters.create(outfit, false);
    this.resident.root.scale.setScalar(1.2);
    const spot: Record<string, [number, number]> = { lab: [0, -1.75], cave: [0, 0], ruins: [0, 0], lighthouse: [2.6, -2.2], gym: [0, -3.0], church: [0, -2.35], tent: [0, 0], house: [1.5, -1.5], centre: [0, -2.75], shop: [1.65, -2.75], inn: [-3.0, -2.85], casino: [0, -2.95], travel: [0, -2.75], trade: [0, -2.75] };
    this.resident.root.position.set(spot[kind][0], 0, spot[kind][1]);
    this.resident.root.rotation.y = 0;
    this.group.add(this.resident.root);
    if (kind === 'tent' || kind === 'cave' || kind === 'ruins') this.resident.root.visible = false;
    if (kind === 'gym') {
      // The leader waits on a raised dais; two gym trainers stand guard along the arena.
      this.resident.root.position.y = 0.16;
      for (const [x, z, ry, outfitIndex] of InteriorScene.GYM_TRAINERS) {
        const rig = characters.create(outfitIndex, false);
        rig.root.scale.setScalar(1.2);
        rig.root.position.set(x, 0, z);
        rig.root.rotation.y = ry;
        this.group.add(rig.root);
        this.extras.push(rig);
      }
    }
    if (kind === 'trade') {
      for (const [x, z, ry, outfitIndex] of [[-3.6, 1.2, Math.PI / 2, 2], [3.6, 0.4, -Math.PI / 2, 5], [3.6, 2.2, -Math.PI / 2, 3], [-3.6, -0.4, Math.PI / 2, 4]] as const) {
        const rig = characters.create(outfitIndex, true);
        rig.root.scale.setScalar(1.15);
        rig.root.position.set(x, 0, z);
        rig.root.rotation.y = ry;
        this.group.add(rig.root);
        this.extras.push(rig);
      }
    }
  }

  /** A cavern: rough rock floor, stalagmites, glowing crystals and a couple of lanterns. */
  private cave(): void {
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996, r = 1.2 + (i % 7) * 0.45;
      const x = Math.cos(a) * r * 1.4, z = Math.sin(a) * r - 0.4;
      if (Math.abs(x) > 4.3 || z < -3.6 || z > 2.6 || (Math.abs(x) < 1.2 && z > -0.5) || InteriorScene.CAVE_ROCKS.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < 0.9)) continue;
      this.box(0.3 + (i % 3) * 0.15, 0.05, 0.3 + (i % 4) * 0.1, x, 0.03, z, [0x4a463e, 0x524d44, 0x3f3b34][i % 3]);
    }
    for (const [x, z, h] of InteriorScene.CAVE_ROCKS) {
      this.cyl(0.02, 0.42, h, x, h / 2, z, 0x6f6a5e, 7);
      this.cyl(0.25, 0.5, 0.3, x, 0.15, z, 0x5f5a4f, 7);
    }
    for (const x of [-3.8, -1.6, 1.4, 3.6]) this.cyl(0.18, 0.01, 0.7, x, 2.55, -3.6 + Math.abs(x) * 0.1, 0x6f6a5e, 6);
    const crystals: Array<[number, number, number]> = [[-3.9, -3.3, 0x8fe0ff], [-3.5, -3.0, 0xc49aff], [3.8, 1.8, 0x8fe0ff], [4.0, -2.6, 0xff9ad8], [-4.0, 1.4, 0xc49aff], [2.2, -3.5, 0x8fe0ff]];
    for (const [x, z, colour] of crystals) {
      this.glow(0.14, 0.5, 0.14, x, 0.25, z, colour);
      this.glow(0.1, 0.32, 0.1, x + 0.18, 0.16, z + 0.08, colour);
    }
    // The great crystal at the back of the cave.
    for (const [dx, h, colour] of [[0, 1.4, 0x8fe0ff], [-0.35, 0.9, 0xc49aff], [0.38, 1.0, 0x8fe0ff], [0.15, 0.6, 0xff9ad8]] as const) {
      this.glow(0.28, h, 0.28, dx, h / 2, -3.35 + Math.abs(dx) * 0.3, colour);
    }
    this.cyl(0.7, 0.85, 0.25, 0, 0.12, -3.3, 0x4a463e, 8);
    this.lantern(-1.6, 0.0, 2.2);
    this.lantern(1.7, 0.0, -2.8);
    this.lantern(-3.2, 0.0, -1.0);
  }

  /** Cave stalagmites and boulders: x, z, height. */
  static readonly CAVE_ROCKS: ReadonlyArray<readonly [number, number, number]> = [[-2.4, -1.8, 1.3], [2.6, 0.2, 1.6], [-0.6, -2.9, 0.9], [3.2, -1.6, 1.0], [-3.1, 1.0, 1.1], [1.0, -1.4, 0.7]];

  /** An ancient temple chamber: sandstone, glyph tablets, statues and flickering torches. */
  private ruins(): void {
    for (let iz = 0; iz < 4; iz++) for (let ix = 0; ix < 5; ix++) this.box(1.7, 0.02, 1.7, -3.5 + ix * 1.75, 0.01, -2.8 + iz * 1.75, (ix + iz) % 2 ? 0xc0ac80 : 0xb4a074);
    for (const x of [-3.0, -1.0, 1.0, 3.0]) this.box(1.2, 1.3, 0.06, x, 1.55, -3.93, 0xa89668);
    for (let i = 0; i < 16; i++) this.glow(0.12, 0.12, 0.03, -3.4 + (i % 4) * 0.25 + Math.floor(i / 4) * 2.0, 1.2 + ((i * 7) % 4) * 0.25, -3.88, 0x8fd6ff);
    for (const [x, z] of InteriorScene.RUIN_PILLARS) {
      this.cyl(0.3, 0.34, 2.6, x, 1.3, z, 0xd8c69a, 10);
      this.box(0.8, 0.18, 0.8, x, 0.09, z, 0xb8a67a);
      this.box(0.8, 0.18, 0.8, x, 2.6, z, 0xb8a67a);
    }
    // A statue of some ancient Pokémon on a plinth at the back.
    this.box(1.2, 0.6, 1.0, 0, 0.3, -3.1, 0xb8a67a);
    this.cyl(0.35, 0.45, 1.1, 0, 1.15, -3.1, 0xc8b68a, 8);
    this.cyl(0.42, 0.42, 0.5, 0, 1.95, -3.1, 0xc8b68a, 10);
    for (const x of [-0.3, 0.3]) this.glow(0.08, 0.08, 0.04, x, 2.0, -2.7, 0x8fd6ff);
    for (const [x, z] of [[-4.2, -2.0], [4.2, -2.0], [-4.2, 1.4], [4.2, 1.4]] as const) {
      this.cyl(0.05, 0.07, 1.2, x, 0.6, z, 0x5a4a3a, 6);
      this.glow(0.14, 0.22, 0.14, x, 1.32, z, 0xff9a40);
      const light = new THREE.PointLight(0xff9a50, 0, 5, 1.5);
      light.position.set(x, 1.4, z);
      this.lights.push(light);
      this.group.add(light);
    }
    for (const [x, z] of [[-2.8, 2.4], [3.1, -0.4], [-3.6, -0.6]] as const) this.box(0.6, 0.35, 0.45, x, 0.18, z, 0xa89668);
  }

  static readonly RUIN_PILLARS: ReadonlyArray<readonly [number, number]> = [[-2.2, -1.6], [2.2, -1.6], [-2.2, 1.0], [2.2, 1.0]];

  /** The lighthouse keeper's room: charts, a spiral stair and the big lens waiting to go up. */
  private lighthouse(): void {
    for (let i = 0; i < 9; i++) this.box(8.8, 0.02, 0.85, 0, 0.012, -3.6 + i * 0.85, i % 2 ? 0x9a7a58 : 0x8a6c4c);
    // Spiral stair going up in the corner.
    for (let i = 0; i < 10; i++) {
      const a = i * 0.62;
      this.box(0.9, 0.08, 0.35, -3.0 + Math.cos(a) * 0.45, 0.25 + i * 0.26, -2.6 + Math.sin(a) * 0.45, 0x5a6070, 0);
    }
    this.cyl(0.08, 0.08, 2.9, -3.0, 1.45, -2.6, 0x3a3f4a, 8);
    // Desk with charts, a ship's wheel on the wall, and the great lens.
    this.box(1.6, 0.8, 0.8, 2.6, 0.4, -3.2, 0x7a5236);
    this.box(1.4, 0.03, 0.6, 2.6, 0.82, -3.2, 0xf0e6c8);
    this.cyl(0.5, 0.5, 0.06, 0, 1.9, -3.9, 0x7a5236, 12, Math.PI / 2);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; this.box(0.06, 0.06, 0.3, Math.cos(a) * 0.58, 1.9 + Math.sin(a) * 0.58, -3.85, 0x5a3a26); }
    this.box(0.8, 0.3, 0.8, 1.8, 0.15, 1.2, 0x5a6070);
    this.glow(0.6, 0.8, 0.6, 1.8, 0.72, 1.2, 0xfff2b0);
    for (let i = 0; i < 4; i++) this.box(0.66, 0.04, 0.66, 1.8, 0.4 + i * 0.18, 1.2, 0xc9a24a);
    this.box(0.5, 0.6, 0.5, -3.8, 0.3, 1.9, 0x8a6a4a);
    this.box(0.9, 0.25, 0.5, 3.8, 0.12, 2.6, 0x3f7f9a);
    this.plant(-3.9, 2.8, 0.7);
  }

  /** Gym trainers: x, z, facing, outfit. */
  static readonly GYM_TRAINERS: ReadonlyArray<readonly [number, number, number, number]> = [[-2.0, 0.7, Math.PI / 2, 2], [2.0, -1.0, -Math.PI / 2, 5]];

  /** A gym: an arena court in the gym's type colour, statues by the door, banners and the leader's dais. */
  private gym(): void {
    const accent = this.building.accent ?? 0xd8453a;
    const shade = (hex: number, k: number) => { const c = new THREE.Color(hex).multiplyScalar(k); return c.getHex(); };
    // Court with white lines and a centre circle.
    this.box(5.4, 0.03, 4.6, 0, 0.015, -0.6, accent);
    this.box(5.0, 0.032, 4.2, 0, 0.017, -0.6, shade(accent, 0.86));
    for (const [w, d, x, z] of [[5.0, 0.07, 0, -2.7], [5.0, 0.07, 0, 1.5], [0.07, 4.2, -2.5, -0.6], [0.07, 4.2, 2.5, -0.6], [5.0, 0.07, 0, -0.6]] as const) this.box(w, 0.035, d, x, 0.02, z, 0xfaf6ee);
    this.cyl(0.75, 0.75, 0.036, 0, 0.02, -0.6, 0xfaf6ee, 28);
    this.cyl(0.65, 0.65, 0.038, 0, 0.021, -0.6, shade(accent, 0.86), 28);
    // Leader's dais and banners.
    this.box(2.8, 0.16, 1.3, 0, 0.08, -3.1, 0xd8d2c6);
    this.box(2.9, 0.04, 1.4, 0, 0.17, -3.1, accent);
    for (const x of [-2.6, 2.6]) {
      this.box(0.9, 1.7, 0.04, x, 1.75, -3.92, accent);
      this.box(0.9, 0.18, 0.05, x, 2.62, -3.91, shade(accent, 0.7));
      this.cyl(0.18, 0.18, 0.05, x, 1.9, -3.89, 0xfaf6ee, 18, Math.PI / 2);
    }
    this.box(3.2, 0.5, 0.05, 0, 2.55, -3.92, shade(accent, 0.75));
    // Gym statues either side of the door.
    for (const x of [-2.2, 2.2]) {
      this.box(0.7, 0.5, 0.7, x, 0.25, 2.55, 0xb8b2a6);
      this.box(0.5, 0.06, 0.5, x, 0.53, 2.55, accent);
      this.cyl(0.18, 0.24, 0.7, x, 0.9, 2.55, 0xd0cbc0, 10);
      this.cyl(0.26, 0.26, 0.26, x, 1.38, 2.55, 0xd0cbc0, 14);
    }
    // Spectator benches along the sides.
    for (const side of [-1, 1]) for (const z of [-2.2, 0.4]) this.box(0.5, 0.42, 1.6, side * 4.1, 0.21, z, 0x8a6a4a);
    this.plant(-4.2, 2.6, 0.8);
    this.plant(4.2, 2.6, 0.8);
  }

  /** Professor Oak's lab: his table of three Poké Balls, bookshelves and humming machines. */
  private lab(): void {
    // Oak's table with the starter Poké Balls (only while you've yet to choose).
    this.box(2.6, 0.08, 0.85, 0, 0.78, -0.9, 0xf2f4f6);
    this.box(2.5, 0.7, 0.75, 0, 0.37, -0.9, 0x8aa0b4);
    if (!this.building.starterTaken) for (const x of [-0.75, 0, 0.75]) {
      this.ball(0.15, x, 0.96, -0.9, 0xe2463f, 0.9);
      this.box(0.31, 0.035, 0.31, x, 0.95, -0.9, 0x2a2f3a);
      this.ball(0.05, x, 0.95, -0.75, 0xffffff, 1);
    }
    // Bookshelves along the back wall.
    for (const x of [-3.3, 3.3]) {
      this.box(2.0, 2.1, 0.5, x, 1.05, -3.65, 0x8a6a4a);
      for (let y = 0.28; y < 2.0; y += 0.45) this.box(2.0, 0.05, 0.12, x, y, -3.36, 0x6b4b34);
      for (let y = 0.3; y < 1.9; y += 0.45) for (let b = 0; b < 7; b++) this.box(0.22, 0.36, 0.14, x - 0.78 + b * 0.26, y + 0.2, -3.36, [0x4a6aa0, 0xb45a4a, 0x6a8a4a, 0xd9b45a, 0x8a5aa0][(b * 3 + Math.round(y * 4)) % 5]);
    }
    // Research machines with glowing screens on the right wall.
    for (const z of [-1.6, -0.4]) {
      this.box(0.9, 1.5, 1.05, 4.35, 0.75, z, 0xd8dee4);
      this.glow(0.05, 0.45, 0.7, 3.88, 1.15, z, 0x7fe0c8);
      for (let i = 0; i < 3; i++) this.glow(0.05, 0.08, 0.08, 3.88, 0.7, z - 0.25 + i * 0.25, [0xff6a5a, 0xf2d14a, 0x6ad06a][i]);
    }
    // A desk with a computer by the left wall.
    this.box(0.9, 0.08, 1.4, -4.3, 0.76, 0.6, 0xc9a27a);
    for (const [dx, dz] of [[-0.35, -0.6], [-0.35, 0.6], [0.35, -0.6], [0.35, 0.6]]) this.box(0.06, 0.74, 0.06, -4.3 + dx, 0.37, 0.6 + dz, 0x8a6a4a);
    this.box(0.12, 0.5, 0.7, -4.55, 1.08, 0.6, 0x3a3f48);
    this.glow(0.04, 0.4, 0.6, -4.48, 1.08, 0.6, 0x9ad4ff);
    this.plant(-4.2, 2.8, 0.9);
    this.plant(4.2, 2.8, 0.9);
    this.rug(2.4, 1.6, 0, 1.2, 0x3f5f7f, 0xe8eef2);
  }

  /** Half-width of the tent floor, ridge height and front/back of the tent interior. */
  static readonly TENT = { half: 2.3, ridge: 2.5, back: -2.45, front: 2.45 };

  /**
   * A ridge tent seen as a cutaway diorama: canvas slopes cut off at waist height (with a stitched hem so the
   * cut reads as deliberate), a full back gable, A-frame poles, and the front flaps tied back.
   */
  private tentShell(): void {
    const { half, ridge, back, front } = InteriorScene.TENT;
    const canvas = 0xe8823a, canvasDark = 0xc8682a, hem = 0x9a4a1c;
    const slope = Math.atan2(ridge, half);
    const cut = 0.8;
    const along = cut / Math.sin(slope);
    const depth = front - back;
    // Groundsheet and a ring of pegged edge.
    this.box(half * 2 + 0.3, 0.12, depth + 0.2, 0, -0.06, 0, 0x2f5f86);
    for (let i = 0; i < 6; i++) this.box(half * 2, 0.005, 0.04, 0, 0.002, back + 0.4 + i * 0.8, 0x3a6f98);
    // Waist-high canvas slopes.
    for (const side of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.08, along, depth);
      g.translate(0, along / 2, 0);
      g.rotateZ(side * (Math.PI / 2 - slope));
      g.translate(side * half, 0, 0);
      this.solid.push(colour(g, canvas));
      const top = new THREE.CylinderGeometry(0.05, 0.05, depth, 8);
      top.rotateX(Math.PI / 2);
      top.translate(side * (half - cut / Math.tan(slope)), cut, 0);
      this.solid.push(colour(top, hem));
      for (let k = 1; k < 4; k++) {
        const seam = new THREE.BoxGeometry(0.09, along, 0.03);
        seam.translate(0, along / 2, 0);
        seam.rotateZ(side * (Math.PI / 2 - slope));
        seam.translate(side * half, 0, back + k * depth / 4);
        this.solid.push(colour(seam, canvasDark));
      }
    }
    // Back gable: the full triangle, with a mesh vent.
    const gable = new THREE.Shape();
    gable.moveTo(-half, 0); gable.lineTo(half, 0); gable.lineTo(0, ridge); gable.closePath();
    const vent = new THREE.Path();
    vent.moveTo(-0.35, 1.0); vent.lineTo(0.35, 1.0); vent.lineTo(0, 1.6); vent.closePath();
    gable.holes.push(vent);
    const backWall = new THREE.ExtrudeGeometry(gable, { depth: 0.08, bevelEnabled: false });
    backWall.translate(0, 0, back - 0.08);
    this.solid.push(colour(backWall, canvasDark));
    const mesh = new THREE.Shape();
    mesh.moveTo(-0.35, 1.0); mesh.lineTo(0.35, 1.0); mesh.lineTo(0, 1.6); mesh.closePath();
    const meshGeo = new THREE.ExtrudeGeometry(mesh, { depth: 0.02, bevelEnabled: false });
    meshGeo.translate(0, 0, back - 0.06);
    this.glowing.push(colour(meshGeo, 0x6a7f8a));
    // A-frame poles at both ends and a short ridge stub at the back.
    for (const z of [back + 0.05, front - 0.05]) for (const side of [-1, 1]) {
      const length = Math.hypot(half, ridge);
      const pole = new THREE.CylinderGeometry(0.04, 0.04, length, 8);
      pole.translate(0, length / 2, 0);
      pole.rotateZ(side * (Math.PI / 2 - slope));
      pole.translate(side * half, 0, z);
      this.solid.push(colour(pole, 0x8a6a44));
    }
    // Front flaps rolled back beside the doorway.
    for (const side of [-1, 1]) {
      this.cyl(0.11, 0.11, 1.3, side * 1.2, 0.7, front - 0.05, canvasDark, 10, 0, side * 0.55);
      this.cyl(0.02, 0.02, 0.3, side * 1.05, 0.95, front - 0.02, 0xf4efe4, 6, 0, Math.PI / 2);
    }
    this.box(1.2, 0.03, 0.5, 0, 0.015, front - 0.3, 0x7a5638);
  }

  private tent(): void {
    // Camp bed along the left slope (interaction 'campbed'): blocked x < -0.72, -1.15 < z < 0.75.
    this.box(0.85, 0.06, 1.85, -1.25, 0.33, -0.2, 0x6a8a5a);
    for (const x of [-1.62, -0.88]) for (const z of [-1.05, 0.65]) this.box(0.05, 0.33, 0.05, x, 0.16, z, 0x4a4f58);
    this.box(0.8, 0.1, 1.78, -1.25, 0.41, -0.2, 0x3f7fd0);
    this.box(0.82, 0.12, 1.1, -1.25, 0.48, 0.1, 0xe8a04a);
    this.box(0.6, 0.14, 0.36, -1.25, 0.5, -0.9, 0xf4efe4);
    // Rest table on the right (interaction 'healtable'): blocked x > 0.62, -1.75 < z < -0.75.
    this.box(0.85, 0.06, 0.9, 1.1, 0.62, -1.25, 0xb08050);
    for (const x of [0.75, 1.45]) for (const z of [-1.62, -0.88]) this.box(0.05, 0.6, 0.05, x, 0.3, z, 0x7a5638);
    this.box(0.42, 0.24, 0.3, 1.0, 0.77, -1.4, 0xf4f1ea);
    this.box(0.44, 0.05, 0.32, 1.0, 0.9, -1.4, 0xe2463f);
    this.box(0.06, 0.14, 0.04, 1.0, 0.77, -1.24, 0xe2463f);
    this.box(0.14, 0.04, 0.04, 1.0, 0.77, -1.23, 0xe2463f);
    for (const [z, c] of [[-1.05, 0x7fd0f0], [-0.95, 0xb07ae8]] as const) {
      this.cyl(0.045, 0.05, 0.16, 1.32, 0.73, z, c, 10);
      this.cyl(0.022, 0.022, 0.05, 1.32, 0.83, z, 0xf4f1ea, 8);
    }
    this.ball(0.07, 0.8, 0.7, -0.95, 0x4f9a43);
    // Lanterns: one on the table, one on a crate at the back, one hanging from the ridge.
    this.lantern(1.35, 0.65, -1.5);
    this.box(0.5, 0.42, 0.42, -1.0, 0.21, -1.95, 0x9a7048);
    this.box(0.52, 0.04, 0.44, -1.0, 0.43, -1.95, 0x7a5638);
    this.lantern(-1.0, 0.45, -1.95);
    this.cyl(0.008, 0.008, 0.55, 0, 2.15, -0.3, 0x2e3540, 4);
    this.lantern(0, 1.72, -0.3);
    // Backpack, cooler, rolled sleeping mat and a little stove.
    this.box(0.42, 0.52, 0.28, 1.05, 0.26, -2.0, 0xc4553f);
    this.box(0.44, 0.16, 0.3, 1.05, 0.48, -2.0, 0x9a3f30);
    this.box(0.5, 0.36, 0.34, 1.2, 0.18, 1.3, 0x2f8fd0);
    this.box(0.52, 0.06, 0.36, 1.2, 0.38, 1.3, 0xf4f1ea);
    this.cyl(0.14, 0.14, 0.7, -1.3, 0.14, 1.5, 0xe8a04a, 12, 0, Math.PI / 2);
    this.box(0.3, 0.1, 0.24, 0.55, 0.05, 1.7, 0x4a4f58);
    this.cyl(0.09, 0.09, 0.1, 0.55, 0.15, 1.7, 0x8a8f98, 10);
    this.rug(1.4, 1.8, 0, 0.3, 0xe8a04a, 0xf4ecd8);
  }

  /** A little camping lantern (with a light the view switches on at night). */
  private lantern(x: number, y: number, z: number): void {
    this.cyl(0.07, 0.08, 0.04, x, y + 0.02, z, 0x2e3540, 10);
    this.glow(0.1, 0.16, 0.1, x, y + 0.13, z, 0xffd27a);
    this.cyl(0.03, 0.08, 0.05, x, y + 0.24, z, 0x2e3540, 10);
    this.cyl(0.006, 0.006, 0.07, x, y + 0.3, z, 0x2e3540, 4);
    const light = new THREE.PointLight(0xffb565, 0, 4.5, 1.6);
    light.position.set(x, y + 0.15, z);
    this.lights.push(light);
    this.group.add(light);
  }

  private travel(): void {
    // Booking counter: blocked |x| < 2.6, -2.3 < z < -1.0.
    this.box(5.0, 1.0, 0.9, 0, 0.5, -1.65, 0x2f8fb0);
    this.box(5.15, 0.1, 1.05, 0, 1.05, -1.65, 0xf8f4ea);
    this.box(5.0, 0.1, 0.06, 0, 0.75, -1.18, 0xf2a23a);
    for (const x of [-1.6, 1.4]) {
      this.box(0.45, 0.03, 0.32, x, 1.12, -1.6, 0x3a4048);
      this.glow(0.4, 0.28, 0.03, x, 1.3, -1.85, 0x9fe0ff);
    }
    for (let i = 0; i < 4; i++) this.box(0.28, 0.02, 0.4, -0.4 + i * 0.32, 1.11, -1.45, [0xf2a23a, 0xe2463f, 0x3f9a6a, 0x2f6fcf][i], 0.2 * (i - 1.5));
    // Departures board on the back wall.
    this.box(4.2, 1.1, 0.08, 0, 2.0, -3.92, 0x1f2a36);
    for (let r = 0; r < 4; r++) {
      this.glow(1.6, 0.12, 0.03, -1.0, 2.38 - r * 0.24, -3.87, 0xffd060);
      this.glow(0.7, 0.12, 0.03, 0.6, 2.38 - r * 0.24, -3.87, r % 2 ? 0x7fe08a : 0xffd060);
      this.glow(0.6, 0.12, 0.03, 1.5, 2.38 - r * 0.24, -3.87, 0x9fe0ff);
    }
    // Travel posters.
    for (const [z, a, b] of [[-2.2, 0x3fb0d8, 0xf2d14a], [0, 0x4f9a43, 0xf4f0e6], [2.2, 0xe08a3a, 0x7a4fb0]] as const) {
      this.box(0.06, 1.1, 0.8, -4.92, 1.7, z, 0xffffff);
      this.box(0.07, 0.55, 0.7, -4.91, 1.5, z, a);
      this.box(0.07, 0.35, 0.7, -4.91, 1.95, z, b);
      this.ball(0.12, -4.88, 2.05, z + 0.15, 0xfff2a0);
    }
    // Globe on a stand: blocked by circle at (3.4, 1.4).
    this.cyl(0.25, 0.35, 0.1, 3.4, 0.05, 1.4, 0x6b4b34, 12);
    this.cyl(0.05, 0.05, 0.75, 3.4, 0.45, 1.4, 0xc9a24a, 8);
    this.ball(0.48, 3.4, 1.25, 1.4, 0x3f8fd0);
    for (const [dy, dz, r] of [[0.2, 0.1, 0.22], [-0.1, -0.2, 0.2], [0.05, 0.3, 0.14]] as const) this.ball(r, 3.4 + 0.3, 1.25 + dy, 1.4 + dz, 0x5fb04a);
    const ring = new THREE.TorusGeometry(0.56, 0.03, 6, 24);
    ring.rotateY(Math.PI / 2);
    ring.translate(3.4, 1.25, 1.4);
    this.solid.push(colour(ring, 0xc9a24a));
    // Suitcases and seats.
    this.box(0.7, 0.5, 0.25, -3.2, 0.25, 2.9, 0xb04a4a);
    this.box(0.5, 0.65, 0.22, -2.5, 0.33, 3.0, 0x2f6fcf);
    this.box(0.25, 0.05, 0.05, -3.2, 0.55, 2.9, 0x3a2a24);
    for (const x of [2.3, 3.1, 3.9]) { this.box(0.65, 0.45, 0.6, x, 0.22, 3.1, 0x2f8fb0); this.box(0.65, 0.5, 0.12, x, 0.6, 3.38, 0x2f8fb0); }
    this.rug(2.6, 1.6, 0, 1.4, 0xf2a23a, 0xf4efe4);
    this.plant(-4.3, -3.3, 1.0);
    this.plant(4.3, -3.3, 1.0);
  }

  private tradeHall(): void {
    // Trade terminal counter: blocked |x| < 3.1, -2.3 < z < -1.0.
    this.box(6.0, 1.0, 0.9, 0, 0.5, -1.65, 0x2a6f8a);
    this.box(6.15, 0.1, 1.05, 0, 1.05, -1.65, 0xf2f6f2);
    for (const x of [-2.0, 0, 2.0]) {
      this.box(0.9, 0.04, 0.5, x, 1.12, -1.55, 0x3a4048);
      const screen = new THREE.BoxGeometry(0.85, 0.55, 0.05);
      screen.rotateX(-0.3);
      screen.translate(x, 1.45, -1.95);
      this.solid.push(colour(screen, 0x2a3038));
      this.glow(0.75, 0.45, 0.02, x, 1.46, -1.91, 0x8ff0c4);
      this.ball(0.1, x - 0.25, 1.18, -1.35, 0xe2463f);
      this.ball(0.1, x + 0.25, 1.18, -1.35, 0x2f6fcf);
    }
    // Big swap board on the back wall.
    this.box(5.0, 1.2, 0.08, 0, 2.05, -3.92, 0x1f3a2e);
    for (let i = 0; i < 5; i++) {
      this.glow(0.7, 0.7, 0.03, -2.0 + i, 2.05, -3.87, [0xf2d14a, 0x8ff0c4, 0xffa0b0, 0x9fc8ff, 0xc8a0ff][i]);
    }
    this.glow(4.6, 0.06, 0.03, 0, 2.55, -3.87, 0x8ff0c4);
    // Benches along the side walls where trainers wait.
    for (const sx of [-1, 1]) {
      this.box(0.55, 0.42, 3.4, sx * 4.45, 0.21, 0.9, 0x6b4b34);
      this.box(0.15, 0.55, 3.4, sx * 4.82, 0.65, 0.9, 0x6b4b34);
    }
    this.rug(3.2, 2.0, 0, 1.3, 0x3f9a6a, 0xeaf3ec);
    this.plant(-4.3, -3.3, 1.0);
    this.plant(4.3, -3.3, 1.0);
    this.plant(-4.3, 3.2, 0.9);
    this.plant(4.3, 3.2, 0.9);
  }

  private box(w: number, h: number, d: number, x: number, y: number, z: number, c: number, ry = 0): void {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    this.solid.push(colour(g, c, 0.025, Math.floor(x * 13 + z * 7 + y * 3)));
  }

  private cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, c: number, segments = 12, rx = 0, rz = 0): void {
    const g = new THREE.CylinderGeometry(rt, rb, h, segments);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    this.solid.push(colour(g, c));
  }

  private ball(r: number, x: number, y: number, z: number, c: number, sy = 1): void {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1, sy, 1);
    g.translate(x, y, z);
    this.solid.push(colour(g, c, 0.08, Math.floor(x * 10 + z * 10)));
  }

  private glow(w: number, h: number, d: number, x: number, y: number, z: number, c: number): void {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    this.glowing.push(colour(g, c, 0));
  }

  private plant(x: number, z: number, scale = 1): void {
    this.cyl(0.24 * scale, 0.18 * scale, 0.4 * scale, x, 0.2 * scale, z, 0xc8734a);
    this.cyl(0.25 * scale, 0.25 * scale, 0.05 * scale, x, 0.41 * scale, z, 0xa95f3c);
    this.ball(0.36 * scale, x, 0.78 * scale, z, 0x4f9a43, 1.1);
    this.ball(0.24 * scale, x + 0.18 * scale, 1.02 * scale, z - 0.08 * scale, 0x6fb85a);
    this.ball(0.2 * scale, x - 0.16 * scale, 0.98 * scale, z + 0.1 * scale, 0x5aa84c);
  }

  private rug(w: number, d: number, x: number, z: number, outer: number, inner: number): void {
    this.box(w, 0.025, d, x, 0.013, z, outer);
    this.box(w - 0.3, 0.03, d - 0.3, x, 0.016, z, inner);
    this.box(w - 0.6, 0.034, d - 0.6, x, 0.018, z, outer);
    this.box(w - 0.75, 0.038, d - 0.75, x, 0.02, z, inner);
  }

  private centre(): void {
    // Reception counter: blocked region |x| < 2.85, -2.25 < z < -0.92.
    this.box(5.4, 1.0, 0.9, 0, 0.5, -1.6, 0xfbeeea);
    this.box(5.4, 0.3, 0.92, 0, 0.15, -1.6, 0xe2463f);
    this.box(5.6, 0.1, 1.05, 0, 1.05, -1.6, 0xe2463f);
    this.box(5.4, 0.06, 0.06, 0, 0.72, -1.14, 0xffffff);
    for (const side of [-1, 1]) this.cyl(0.46, 0.46, 1.0, side * 2.7, 0.5, -1.6, 0xfbeeea, 16);
    for (const side of [-1, 1]) this.cyl(0.53, 0.53, 0.1, side * 2.7, 1.05, -1.6, 0xe2463f, 16);
    // Healing machine behind the nurse.
    this.box(2.4, 1.25, 0.55, 0, 0.62, -3.55, 0xeceff3);
    this.box(2.2, 0.2, 0.6, 0, 1.32, -3.55, 0xe2463f);
    for (let i = 0; i < 6; i++) {
      const x = -0.75 + (i % 3) * 0.75, y = 1.0 - Math.floor(i / 3) * 0.42;
      this.cyl(0.14, 0.14, 0.06, x, y, -3.26, 0xc8ced6, 14);
      this.glow(0.18, 0.18, 0.04, x, y, -3.22, i % 2 ? 0xff7a72 : 0xffffff);
    }
    this.box(2.6, 0.45, 0.1, 0, 2.25, -3.92, 0xe2463f);
    this.glow(0.7, 0.3, 0.05, 0, 2.25, -3.86, 0xffffff);
    // PC on the right: blocked region 2.85 < x < 4.25, -3.25 < z < -2.05.
    this.box(1.3, 0.8, 1.0, 3.55, 0.4, -2.65, 0x7f9aa6);
    this.box(1.35, 0.07, 1.05, 3.55, 0.82, -2.65, 0x5d7682);
    this.box(0.95, 0.68, 0.12, 3.55, 1.25, -2.95, 0x39444e);
    this.glow(0.82, 0.55, 0.05, 3.55, 1.25, -2.87, 0x8ff0e4);
    this.box(0.6, 0.04, 0.22, 3.55, 0.88, -2.45, 0xdfe6ea);
    this.box(0.12, 0.3, 0.12, 3.55, 0.95, -3.0, 0x39444e);
    // Waiting area.
    for (const side of [-1, 1]) {
      this.box(0.55, 0.42, 2.0, side * 4.45, 0.21, 1.2, 0xe2463f);
      this.box(0.18, 0.55, 2.0, side * 4.72, 0.62, 1.2, 0xe2463f);
      this.box(0.6, 0.06, 2.05, side * 4.45, 0.44, 1.2, 0xff8c86);
      this.plant(side * 4.35, 2.95, 0.9);
    }
    this.plant(-3.9, -3.3, 1.1);
    this.rug(3.2, 2.0, 0, 1.6, 0xe2463f, 0xfbeeea);
    // Poster on the left wall.
    this.box(0.06, 0.9, 1.3, -4.86, 1.75, -1.2, 0xffffff);
    this.box(0.07, 0.6, 1.0, -4.85, 1.75, -1.2, 0xf6c34a);
  }

  private shop(seed: number): void {
    // Counter: blocked region -0.45 < x < 3.65, -2.3 < z < -0.92.
    this.box(3.6, 1.0, 0.95, 1.6, 0.5, -1.6, 0x9a7352);
    this.box(3.75, 0.1, 1.08, 1.6, 1.05, -1.6, 0x2f6fcf);
    this.box(3.6, 0.08, 0.06, 1.6, 0.6, -1.11, 0xf2d14a);
    this.box(0.55, 0.32, 0.42, 2.7, 1.26, -1.7, 0x4a4f58);
    this.glow(0.32, 0.12, 0.04, 2.7, 1.34, -1.48, 0x9ff0a8);
    this.box(0.5, 0.05, 0.3, 0.6, 1.12, -1.55, 0xffffff);
    // Wall shelving packed with goods.
    const goods = [0xe2463f, 0x2f6fcf, 0xf2d14a, 0x5aa84c, 0xff8c86, 0x9b6bb5, 0xffffff];
    for (const x of [-3.8, -2.2]) {
      this.box(1.45, 2.1, 0.55, x, 1.05, -3.6, 0xb08a64);
      for (let shelf = 0; shelf < 4; shelf++) {
        const y = 0.3 + shelf * 0.5;
        this.box(1.4, 0.05, 0.55, x, y, -3.45, 0x8a6a4a);
        for (let i = 0; i < 5; i++) {
          const c = goods[(i + shelf * 2 + seed + (x < -3 ? 0 : 3)) % goods.length];
          if ((i + shelf) % 3 === 0) this.cyl(0.1, 0.1, 0.28, x - 0.52 + i * 0.26, y + 0.17, -3.42, c, 10);
          else this.box(0.2, 0.3, 0.22, x - 0.52 + i * 0.26, y + 0.18, -3.42, c);
        }
      }
    }
    // Ball display bin near the entrance (walk-through decoration kept low).
    this.box(1.2, 0.5, 0.8, -3.6, 0.25, 1.0, 0x8a6a4a);
    for (let i = 0; i < 6; i++) {
      const x = -3.95 + (i % 3) * 0.35, z = 0.85 + Math.floor(i / 3) * 0.3;
      this.ball(0.13, x, 0.6, z, 0xe2463f, 1);
      this.box(0.27, 0.025, 0.05, x, 0.6, z + 0.12, 0x26222c);
    }
    this.box(0.08, 0.7, 0.08, -3.6, 0.85, 1.6, 0x4a4f58);
    this.box(0.7, 0.4, 0.05, -3.6, 1.35, 1.6, 0xf2d14a);
    // Cooler on the right wall.
    this.box(0.7, 1.9, 1.3, 4.55, 0.95, 1.0, 0xdfe8f5);
    this.glow(0.05, 1.5, 1.05, 4.18, 1.05, 1.0, 0xcfefff);
    for (let shelf = 0; shelf < 3; shelf++) for (let i = 0; i < 3; i++) this.cyl(0.08, 0.08, 0.25, 4.45, 0.5 + shelf * 0.5, 0.65 + i * 0.35, goods[(i + shelf) % goods.length], 8);
    this.plant(4.3, 3.0, 0.9);
    this.rug(2.4, 1.6, -1.4, 1.9, 0x2f6fcf, 0xdfe8f5);
    this.box(2.4, 0.5, 0.06, 1.6, 2.2, -3.9, 0x2f6fcf);
    this.glow(1.8, 0.28, 0.04, 1.6, 2.2, -3.86, 0xffffff);
  }

  private house(seed: number): void {
    // Sofa: blocked region x < -1.3, -2.35 < z < -0.35.
    const sofa = [0x6f8fc0, 0xc06f6f, 0x7aa06a, 0xc9a25a][seed % 4];
    this.box(2.9, 0.42, 1.3, -2.95, 0.3, -1.35, sofa);
    this.box(2.9, 0.75, 0.35, -2.95, 0.62, -1.88, sofa);
    for (const side of [-1, 1]) this.box(0.32, 0.6, 1.3, -2.95 + side * 1.3, 0.45, -1.35, sofa);
    for (const x of [-3.6, -2.3]) this.box(0.6, 0.12, 0.5, x, 0.56, -1.25, tmp.setHex(sofa).multiplyScalar(1.15).getHex());
    this.box(1.3, 0.38, 0.75, -2.95, 0.2, 0.25, 0x8a5a3a);
    this.box(1.38, 0.06, 0.82, -2.95, 0.41, 0.25, 0xa06a44);
    this.cyl(0.12, 0.1, 0.18, -2.7, 0.53, 0.2, 0xf2f0e8, 10);
    this.rug(3.4, 2.4, -2.8, -0.6, [0xb45a4a, 0x4a6aa0, 0x6a8a4a][seed % 3], 0xf2e2c2);
    // Bed and bedside table at the back right.
    this.box(2.2, 0.45, 1.7, 2.8, 0.23, -2.95, 0x8a6244);
    this.box(2.1, 0.18, 1.6, 2.8, 0.52, -2.95, 0xf8f3e8);
    this.box(2.12, 0.2, 1.0, 2.8, 0.55, -2.55, [0x5f8fc9, 0xe08aa0, 0x7cba8a, 0xf0b85a][seed % 4]);
    this.box(0.8, 0.16, 0.45, 2.8, 0.66, -3.5, 0xffffff);
    this.box(2.2, 0.9, 0.12, 2.8, 0.65, -3.82, 0x8a6244);
    this.box(0.55, 0.55, 0.5, 4.3, 0.28, -3.4, 0xa0724c);
    this.cyl(0.08, 0.12, 0.3, 4.3, 0.7, -3.4, 0xf2d14a, 8);
    this.glow(0.22, 0.18, 0.22, 4.3, 0.92, -3.4, 0xffe6a8);
    // Bookshelves against both side walls.
    for (const x of [-4.55, 4.55]) {
      this.box(0.6, 1.9, 1.0, x, 0.95, 1.6, 0x74583d);
      for (let y = 0.35; y < 1.7; y += 0.45) for (let b = 0; b < 4; b++) {
        this.box(0.4, 0.34, 0.18, x + (x < 0 ? 0.08 : -0.08), y + 0.19, 1.25 + b * 0.22, [0x597d70, 0xb96d57, 0x6f6fa8, 0xd9b45a][(b + Math.round(y * 3) + seed) % 4]);
      }
    }
    // Dining table with chairs near the resident.
    this.cyl(0.65, 0.65, 0.07, 1.0, 0.72, 0.9, 0xb07a52, 18);
    this.cyl(0.08, 0.14, 0.7, 1.0, 0.36, 0.9, 0x8a5a3a, 8);
    for (const [cx, cz] of [[0.2, 0.9], [1.8, 0.9]]) {
      this.box(0.45, 0.06, 0.45, cx, 0.45, cz, 0xa06a44);
      this.box(0.06, 0.5, 0.45, cx + (cx < 1 ? -0.2 : 0.2), 0.72, cz, 0xa06a44);
      for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) this.box(0.05, 0.45, 0.05, cx + lx, 0.22, cz + lz, 0x8a5a3a);
    }
    this.ball(0.13, 1.0, 0.85, 0.9, 0xe2463f, 0.8);
    this.ball(0.1, 1.15, 0.83, 1.0, 0xf2d14a, 0.8);
    this.plant(-4.4, -3.4, 1.0);
    this.plant(4.4, 3.1, 0.85);
    // Framed picture on the back wall.
    this.box(1.1, 0.8, 0.06, -1.0, 1.75, -3.92, 0x6b4b34);
    this.box(0.9, 0.6, 0.07, -1.0, 1.75, -3.9, 0x8fc6e8);
    this.box(0.9, 0.22, 0.075, -1.0, 1.55, -3.89, 0x7ab85a);
  }

  private inn(hotel: boolean): void {
    const wood = hotel ? 0x3a2a24 : 0x8a5a3a, accent = hotel ? 0xc9a24a : 0x6f8f45;
    // Front desk: blocked x < -1.3, -2.3 < z < -1.0.
    this.box(3.0, 1.0, 0.9, -3.0, 0.5, -1.65, wood);
    this.box(3.15, 0.1, 1.05, -3.0, 1.05, -1.65, hotel ? 0xe8e0d2 : 0xc9a06a);
    this.box(3.0, 0.08, 0.06, -3.0, 0.7, -1.18, accent);
    this.cyl(0.1, 0.12, 0.08, -2.2, 1.15, -1.5, 0xe8c050, 12);
    this.ball(0.06, -2.2, 1.22, -1.5, 0xf2d870);
    // Key board behind the desk.
    this.box(1.6, 0.9, 0.06, -3.2, 1.9, -3.9, wood);
    for (let i = 0; i < 8; i++) this.box(0.1, 0.16, 0.04, -3.75 + (i % 4) * 0.36, 2.1 - Math.floor(i / 4) * 0.4, -3.85, accent);
    // Bed: blocked x > 1.9, z < -1.3.
    this.box(2.4, 0.45, 2.1, 3.3, 0.23, -2.5, wood);
    this.box(2.3, 0.2, 2.0, 3.3, 0.55, -2.5, 0xf8f3e8);
    this.box(2.32, 0.22, 1.25, 3.3, 0.58, -2.05, hotel ? 0x2f4870 : 0xb04a4a);
    this.box(2.32, 0.05, 0.2, 3.3, 0.7, -1.5, hotel ? 0xc9a24a : 0xf2d14a);
    for (const x of [2.75, 3.85]) this.box(0.8, 0.16, 0.42, x, 0.7, -3.25, 0xffffff);
    this.box(2.4, 1.0, 0.14, 3.3, 0.75, -3.62, wood);
    this.box(0.5, 0.5, 0.45, 1.75, 0.25, -3.4, wood);
    this.cyl(0.07, 0.1, 0.32, 1.75, 0.66, -3.4, accent, 8);
    this.glow(0.26, 0.2, 0.26, 1.75, 0.92, -3.4, 0xffe6a8);
    // Laptop desk on the right wall: blocked x > 3.9, 0.3 < z < 1.9.
    this.box(0.75, 0.08, 1.5, 4.35, 0.76, 1.1, wood);
    for (const z of [0.45, 1.75]) this.box(0.08, 0.76, 0.08, 4.05, 0.38, z, wood);
    for (const z of [0.45, 1.75]) this.box(0.08, 0.76, 0.08, 4.65, 0.38, z, wood);
    this.box(0.5, 0.03, 0.62, 4.3, 0.82, 1.1, 0x3a4048);
    const screen = new THREE.BoxGeometry(0.04, 0.4, 0.62);
    screen.rotateZ(-0.25);
    screen.translate(4.53, 1.02, 1.1);
    this.solid.push(colour(screen, 0x3a4048));
    this.glow(0.02, 0.33, 0.54, 4.5, 1.03, 1.1, 0x8ff0e4);
    this.box(0.5, 0.06, 0.5, 3.6, 0.48, 1.1, accent);
    this.box(0.06, 0.55, 0.5, 3.38, 0.75, 1.1, accent);
    // Lounge corner.
    this.rug(2.6, 2.0, -2.6, 1.6, hotel ? 0xc9a24a : 0x6f8f45, hotel ? 0x2a4066 : 0xf2e2c2);
    this.box(1.6, 0.4, 0.7, -3.6, 0.2, 2.7, hotel ? 0x8a3a4a : 0x5f7fb0);
    this.box(1.6, 0.6, 0.22, -3.6, 0.5, 3.05, hotel ? 0x8a3a4a : 0x5f7fb0);
    this.plant(-4.4, -3.4, 1.0);
    this.plant(1.0, -3.4, 0.8);
    this.box(1.4, 0.9, 0.06, 0.3, 1.8, -3.92, wood);
    this.box(1.2, 0.7, 0.07, 0.3, 1.8, -3.9, hotel ? 0x6f7fa8 : 0x9fc6a8);
    if (hotel) for (const x of [-2.5, 2.5]) this.glow(0.5, 0.12, 0.5, x, 2.62, 0, 0xfff0c0);
  }

  private casino(): void {
    // Neon trim along the walls.
    this.glow(9.9, 0.06, 0.05, 0, 2.2, -3.92, 0xff4fd8);
    this.glow(0.05, 0.06, 7.8, -4.92, 2.2, 0, 0x4fd8ff);
    this.glow(0.05, 0.06, 7.8, 4.92, 2.2, 0, 0x4fd8ff);
    this.box(3.6, 0.7, 0.08, 0, 2.15, -3.9, 0x2a1636);
    this.glow(3.3, 0.45, 0.05, 0, 2.15, -3.85, 0xffd94a);
    // Slot machines on the left wall: blocked x < -3.7, -3.4 < z < 2.3.
    for (let i = 0; i < 4; i++) {
      const z = -2.7 + i * 1.35;
      this.box(0.85, 1.55, 0.95, -4.35, 0.78, z, [0xc0303f, 0x2f6fcf, 0x3f9a4a, 0xe0a020][i]);
      this.box(0.9, 0.25, 1.0, -4.35, 1.65, z, 0x2a1636);
      this.glow(0.05, 0.5, 0.7, -3.92, 1.15, z, 0xfff6d0);
      this.glow(0.05, 0.12, 0.8, -3.92, 1.62, z, [0xff4fd8, 0x4fd8ff, 0xffd94a, 0x9aff6a][i]);
      this.box(0.25, 0.12, 0.8, -3.85, 0.72, z, 0x2a1636);
      this.cyl(0.03, 0.03, 0.5, -3.88, 1.2, z + 0.52, 0xc0c0c8, 6);
      this.ball(0.07, -3.88, 1.48, z + 0.52, 0xe02030);
      this.cyl(0.18, 0.2, 0.5, -3.3, 0.25, z, 0x2a1636, 10);
      this.cyl(0.24, 0.24, 0.08, -3.3, 0.52, z, 0x8a1f2f, 12);
    }
    // Blackjack table in the middle: blocked |x| < 1.7, -2.6 < z < -0.9.
    const table = new THREE.CylinderGeometry(1.75, 1.75, 0.12, 24, 1, false, -Math.PI / 2, Math.PI);
    table.translate(0, 0.82, -2.6);
    this.solid.push(colour(table, 0x1f7a3f, 0.01));
    const rim = new THREE.TorusGeometry(1.75, 0.08, 6, 24, Math.PI);
    rim.rotateX(Math.PI / 2);
    rim.translate(0, 0.86, -2.6);
    this.solid.push(colour(rim, 0x5a3424, 0.02));
    this.box(3.6, 0.12, 0.3, 0, 0.82, -2.55, 0x5a3424);
    this.cyl(0.35, 0.5, 0.78, 0, 0.39, -1.9, 0x3a2418, 10);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.15 + i * 0.175);
      this.box(0.22, 0.01, 0.32, Math.cos(a) * 1.1, 0.89, -2.6 + Math.sin(a) * 1.1, 0xffffff);
    }
    for (const [x, c] of [[-0.5, 0xe02030], [-0.3, 0x2f6fcf], [0.4, 0x1a1a1a]] as const) this.cyl(0.07, 0.07, 0.12, x, 0.95, -2.3, c, 10);
    for (const x of [-1.3, 0, 1.3]) {
      this.cyl(0.16, 0.18, 0.55, x, 0.28, -0.55, 0x2a1636, 10);
      this.cyl(0.22, 0.22, 0.08, x, 0.56, -0.55, 0x8a1f2f, 12);
    }
    // Cashier bar on the right: blocked x > 3.7, -3.4 < z < 0.
    this.box(1.0, 1.05, 3.2, 4.35, 0.52, -1.75, 0x3a2418);
    this.box(1.15, 0.1, 3.3, 4.3, 1.08, -1.75, 0xe8b830);
    for (let i = 0; i < 5; i++) this.cyl(0.08, 0.08, 0.35, 4.7, 1.7, -3.1 + i * 0.6, [0xe02030, 0x3f9a4a, 0xe0a020, 0x2f6fcf, 0xffffff][i], 8);
    this.box(0.3, 1.4, 3.2, 4.85, 1.7, -1.75, 0x2a1636);
    this.plant(4.3, 3.0, 1.0);
    this.plant(-4.4, 3.0, 1.0);
    this.rug(2.4, 1.4, 0, 2.2, 0xe8b830, 0x8a1f2f);
    // Pendant lamps over the table.
    for (const x of [-0.9, 0.9]) { this.cyl(0.01, 0.01, 0.9, x, 2.25, -1.9, 0x1a1a1a, 4); this.cyl(0.05, 0.28, 0.2, x, 1.75, -1.9, 0x1f5a3a, 10); this.glow(0.3, 0.03, 0.3, x, 1.64, -1.9, 0xffe8a0); }
  }

  /** A little village church: pews either side of a red aisle, an altar and stained glass. */
  private church(): void {
    // Altar: blocked |x| < 1.3, z < -2.6 (the vicar stands just in front of it).
    this.box(2.4, 0.95, 0.8, 0, 0.475, -3.2, 0x8a6a4a);
    this.box(2.5, 0.05, 0.9, 0, 0.97, -3.2, 0xf6f2e8);
    this.box(0.5, 0.6, 0.92, 0, 0.62, -3.2, 0xc9a24a);
    for (const x of [-0.9, 0.9]) {
      this.cyl(0.06, 0.08, 0.06, x, 1.02, -3.25, 0xc9a24a, 8);
      this.cyl(0.04, 0.04, 0.34, x, 1.22, -3.25, 0xfaf3e0, 8);
      this.glow(0.04, 0.08, 0.04, x, 1.43, -3.25, 0xffc860);
    }
    // Stained-glass windows: a tall one over the altar and one either side.
    const glass = [0xe04a4a, 0x3f7fe0, 0xf2c94a, 0x4faa5a, 0x9a5ad0];
    const pane = (cx: number, w: number, h: number, y0: number) => {
      this.box(w + 0.22, h + 0.22, 0.08, cx, y0 + h / 2, -3.93, 0x5a4a3a);
      const cols = Math.round(w / 0.3), rows = Math.round(h / 0.3);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        this.glow(w / cols - 0.03, h / rows - 0.03, 0.05, cx - w / 2 + (c + 0.5) * w / cols, y0 + (r + 0.5) * h / rows, -3.9, glass[(r * 3 + c * 2 + Math.abs(Math.round(cx))) % glass.length]);
      }
      this.cyl(w / 2 + 0.11, w / 2 + 0.11, 0.08, cx, y0 + h, -3.93, 0x5a4a3a, 16, Math.PI / 2);
    };
    pane(0, 1.2, 1.2, 1.25);
    pane(-3.55, 0.9, 0.9, 1.35);
    pane(3.55, 0.9, 0.9, 1.35);
    // Lectern and a small organ.
    this.box(0.5, 1.0, 0.4, -1.9, 0.5, -2.6, 0x6b4b34);
    this.box(0.6, 0.06, 0.5, -1.9, 1.05, -2.6, 0x7a5a3c, 0.2);
    this.box(1.6, 1.0, 0.7, 3.5, 0.5, -3.4, 0x5a3a26);
    for (let i = 0; i < 7; i++) this.cyl(0.07, 0.07, 0.8 + (i < 4 ? i : 6 - i) * 0.18, 2.9 + i * 0.2, 1.4 + (i < 4 ? i : 6 - i) * 0.09, -3.6, 0xc9a24a, 8);
    this.box(1.3, 0.08, 0.3, 3.5, 1.02, -3.05, 0xf6f2e8);
    // Pews: blocked 0.95 < |x| < 4.45 in rows.
    for (const z of [-0.95, 0.4, 1.75]) for (const side of [-1, 1]) {
      const cx = side * 2.65;
      this.box(3.3, 0.1, 0.5, cx, 0.45, z, 0x8a5a36);
      this.box(3.3, 0.55, 0.08, cx, 0.78, z + 0.25, 0x7a4e2e);
      for (const end of [-1.6, 1.6]) this.box(0.08, 0.8, 0.56, cx + end, 0.42, z + 0.02, 0x6b4428);
      this.box(3.2, 0.06, 0.12, cx, 0.2, z - 0.2, 0x6b4428);
    }
    // Flowers by the altar and candles on stands.
    this.plant(-4.4, -3.3, 0.8);
    this.plant(1.85, -3.35, 0.7);
    for (const x of [-4.3, 4.3]) {
      this.cyl(0.05, 0.12, 1.2, x, 0.6, 2.8, 0xc9a24a, 8);
      this.cyl(0.05, 0.05, 0.25, x, 1.32, 2.8, 0xfaf3e0, 8);
      this.glow(0.05, 0.1, 0.05, x, 1.5, 2.8, 0xffc860);
    }
  }

  canWalk(x: number, z: number): boolean {
    if (this.building.kind === 'tent') {
      if (Math.abs(x) > 1.55 || z < -2.15 || z > 2.5) return false;
      if (x < -0.72 && z > -1.15 && z < 0.75) return false;
      if (x > 0.62 && z > -1.75 && z < -0.75) return false;
      if (x < -0.68 && z < -1.68) return false;
      if (x > 0.78 && z < -1.78) return false;
      if (x > 0.9 && z > 1.05 && z < 1.55) return false;
      if (x < -0.9 && z > 1.25 && z < 1.75) return false;
      return true;
    }
    if (Math.abs(x) > 4.45 || z < -3.4 || z > 3.65) return false;
    if (this.building.kind === 'centre' && Math.abs(x) < 2.85 && z > -2.25 && z < -0.92) return false;
    if (this.building.kind === 'centre' && x > 2.85 && x < 4.25 && z > -3.25 && z < -2.05) return false;
    if (this.building.kind === 'shop' && x > -0.45 && x < 3.65 && z > -2.3 && z < -0.92) return false;
    if (this.building.kind === 'house' && x < -1.3 && z > -2.35 && z < -0.35) return false;
    // Furniture added in the redesign.
    if (this.building.kind === 'house') {
      if (x > 1.65 && z < -2.0) return false;
      if (Math.abs(x) > 4.2 && z > 1.0 && z < 2.2) return false;
      if (Math.hypot(x - 1.0, z - 0.9) < 0.72) return false;
    }
    if (this.building.kind === 'centre' && Math.abs(x) > 4.12 && z > 0.15 && z < 2.25) return false;
    if (this.building.kind === 'shop' && ((x < -2.9 && z > 0.55 && z < 1.45) || (x > 4.15 && z > 0.3 && z < 1.7))) return false;
    if (this.building.kind === 'inn') {
      if (x < -1.3 && z > -2.3 && z < -1.0) return false;
      if (x > 1.9 && z < -1.3) return false;
      if (x > 3.9 && z > 0.3 && z < 1.9) return false;
      if (x < -2.6 && z > 2.25) return false;
    }
    if (this.building.kind === 'travel') {
      if (Math.abs(x) < 2.6 && z > -2.3 && z < -1.0) return false;
      if (Math.hypot(x - 3.4, z - 1.4) < 0.75) return false;
      if (x < -2.0 && z > 2.6) return false;
      if (x > 1.8 && z > 2.6) return false;
    }
    if (this.building.kind === 'trade') {
      if (Math.abs(x) < 3.1 && z > -2.3 && z < -1.0) return false;
      if (Math.abs(x) > 3.2 && z > -0.9 && z < 2.7) return false;
    }
    if (this.building.kind === 'cave') {
      for (const [rx, rz] of InteriorScene.CAVE_ROCKS) if (Math.hypot(x - rx, z - rz) < 0.55) return false;
      if (Math.abs(x) < 0.85 && z < -2.75) return false;
    }
    if (this.building.kind === 'ruins') {
      for (const [px, pz] of InteriorScene.RUIN_PILLARS) if (Math.hypot(x - px, z - pz) < 0.6) return false;
      if (Math.abs(x) < 0.8 && z < -2.45) return false;
    }
    if (this.building.kind === 'lighthouse') {
      if (x < -2.3 && z < -1.8) return false;
      if (x > 1.7 && z < -2.65) return false;
      if (Math.hypot(x - 1.8, z - 1.2) < 0.65) return false;
    }
    if (this.building.kind === 'lab') {
      if (Math.abs(x) < 1.4 && z > -1.4 && z < -0.4) return false;
      if (Math.hypot(x, z + 1.75) < 0.45) return false;
      if (Math.abs(x) > 2.2 && z < -3.25) return false;
      if (x > 3.75 && z > -2.2 && z < 0.2) return false;
      if (x < -3.75 && z > -0.2 && z < 1.4) return false;
    }
    if (this.building.kind === 'gym') {
      if (Math.abs(x) < 1.5 && z < -2.4) return false;
      for (const [tx, tz] of InteriorScene.GYM_TRAINERS) if (Math.hypot(x - tx, z - tz) < 0.5) return false;
      if (Math.abs(Math.abs(x) - 2.2) < 0.5 && z > 2.1) return false;
      if (Math.abs(x) > 3.75) return false;
    }
    if (this.building.kind === 'church') {
      if (Math.abs(x) < 1.35 && z < -2.65) return false;
      if (x < -1.55 && x > -2.25 && z < -2.25) return false;
      if (x > 2.6 && z < -2.95) return false;
      if (Math.abs(x) > 0.95 && [-0.95, 0.4, 1.75].some((pz) => z > pz - 0.4 && z < pz + 0.45)) return false;
      if (Math.abs(x) > 4.1 && z > 2.5) return false;
    }
    if (this.building.kind === 'casino') {
      if (x < -3.7 && z > -3.4 && z < 2.3) return false;
      if (Math.abs(x) < 1.75 && z > -2.65 && z < -0.85) return false;
      if (x > 3.7 && z > -3.4 && z < 0) return false;
    }
    return true;
  }

  interactionAt(x: number, z: number): InteriorInteraction {
    if (this.building.kind === 'centre') {
      if (x > 2.65 && z < -1.15 && z > -3.2) return 'pc';
      if (Math.abs(x) < 2.65 && z < -0.1 && z > -1.15) return 'nurse';
    } else if (this.building.kind === 'shop') {
      if (x > -0.35 && x < 3.6 && z < -0.1 && z > -1.2) return 'shop';
    } else if (this.building.kind === 'inn') {
      if (x < -1.1 && z > -1.0 && z < 0.25) return 'inn';
      if (x > 3.0 && z > 0.1 && z < 2.1) return 'pc';
    } else if (this.building.kind === 'tent') {
      if (x < -0.3 && z > -1.25 && z < 0.85) return 'campbed';
      if (x > 0.25 && z > -1.95 && z < -0.45) return 'healtable';
    } else if (this.building.kind === 'travel') {
      if (Math.abs(x) < 2.6 && z > -1.0 && z < 0.25) return 'travel';
    } else if (this.building.kind === 'trade') {
      if (Math.abs(x) < 3.1 && z > -1.0 && z < 0.25) return 'trade';
      if (Math.abs(x) > 2.7 && z > -1.0 && z < 2.8) return 'trade';
    } else if (this.building.kind === 'casino') {
      if (x < -2.9 && z > -3.2 && z < 2.2) return 'slots';
      if (Math.abs(x) < 1.9 && z > -0.85 && z < 0.25) return 'blackjack';
    } else if (this.building.kind === 'lighthouse') {
      if (Math.hypot(x - 2.6, z + 1.6) < 1.1) return 'keeper';
    } else if (this.building.kind === 'ruins') {
      if (Math.abs(x) < 1.0 && z < -1.8 && z > -2.6) return 'statue';
    } else if (this.building.kind === 'cave') {
      if (Math.abs(x) < 1.1 && z < -2.1) return 'crystal';
    } else if (this.building.kind === 'gym') {
      for (const [i, [tx, tz]] of InteriorScene.GYM_TRAINERS.entries()) if (Math.hypot(x - tx, z - tz) < 1.15) return i === 0 ? 'gym-trainer-0' : 'gym-trainer-1';
      if (Math.abs(x) < 1.3 && z > -2.4 && z < -1.3) return 'gym-leader';
    } else if (this.building.kind === 'church') {
      if (Math.abs(x) < 1.1 && z > -2.05 && z < -1.15) return 'church';
    } else if (this.building.kind === 'lab') {
      if (Math.abs(x) < 1.6 && z > -0.45 && z < 1.4) return 'oak';
    } else if (Math.hypot(x - 1.5, z + 1.5) < 1.45) return this.building.home ? 'mum' : 'house';
    return null;
  }

  dispose(): void {
    this.geometries.forEach((geometry) => geometry.dispose());
    this.materials.forEach((material) => material.dispose());
  }
}

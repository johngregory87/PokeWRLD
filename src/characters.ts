import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Group;
}

interface Outfit {
  jacket: number;
  shirt: number;
  trousers: number;
  hat: number;
  accent: number;
  skin: number;
  hair: number;
  bag: number;
  shoes: number;
  hatStyle: 'cap' | 'brim' | 'beanie' | 'hair' | 'bun' | 'long';
  /** Long trousers, shorts (bare knees and socks) or a skirt. */
  bottoms?: 'long' | 'shorts' | 'skirt';
  /** Jacket worn open over a shirt, or a plain top. */
  top?: 'jacket' | 'tee' | 'coat';
  sleeves?: 'long' | 'short';
  eyes?: number;
}

// Variant 0 is the player; 1 nurse-like; 4 shopkeeper-like; others townsfolk.
const outfits: Outfit[] = [
  { jacket: 0x2f6fcf, shirt: 0xf6f1e4, trousers: 0x2b3550, hat: 0xe2463f, accent: 0xffffff, skin: 0xf0c3a0, hair: 0x3a2a24, bag: 0xd8913a, shoes: 0xe2463f, hatStyle: 'cap', top: 'jacket', sleeves: 'short', bottoms: 'long', eyes: 0x3a2a24 },
  { jacket: 0xf7c6d4, shirt: 0xffffff, trousers: 0xf7c6d4, hat: 0xffffff, accent: 0xe2463f, skin: 0xf2c7a6, hair: 0xe86f8e, bag: 0x9b6c8a, shoes: 0xffffff, hatStyle: 'bun', top: 'coat', sleeves: 'short', bottoms: 'skirt', eyes: 0x5a2a3a },
  { jacket: 0x3d8a6e, shirt: 0xf1e3b5, trousers: 0x6b5a40, hat: 0xa07a46, accent: 0xf1c26f, skin: 0xe8c19a, hair: 0x5c3e2b, bag: 0x956946, shoes: 0x5a4030, hatStyle: 'brim', top: 'jacket', sleeves: 'long', bottoms: 'shorts', eyes: 0x3a2a1a },
  { jacket: 0xd27a4f, shirt: 0xf6e7c9, trousers: 0x4f4650, hat: 0x513c34, accent: 0xf1a66c, skin: 0x9c644c, hair: 0x241c22, bag: 0x6e5740, shoes: 0x3a3236, hatStyle: 'hair', top: 'tee', sleeves: 'short', bottoms: 'long', eyes: 0x241c22 },
  { jacket: 0x2f6fcf, shirt: 0xeaf2ff, trousers: 0x35445c, hat: 0x2f6fcf, accent: 0x9ed2dc, skin: 0xe8b38c, hair: 0x5b3a2b, bag: 0x6a7481, shoes: 0x2c3442, hatStyle: 'cap', top: 'coat', sleeves: 'long', bottoms: 'long', eyes: 0x2a3a5a },
  { jacket: 0x9b6bb5, shirt: 0xf5e9d8, trousers: 0x4f4467, hat: 0x6a4a86, accent: 0xf6ba80, skin: 0xc98f6e, hair: 0x2f2331, bag: 0x6d5268, shoes: 0x3b3048, hatStyle: 'beanie', top: 'jacket', sleeves: 'long', bottoms: 'long', eyes: 0x2f2331 },
  { jacket: 0xe8b84c, shirt: 0xf8ecd0, trousers: 0x3f6a8a, hat: 0x5d8057, accent: 0xe5cb80, skin: 0xf2c9a8, hair: 0xd9a65a, bag: 0x77634a, shoes: 0xf6f3ec, hatStyle: 'long', top: 'tee', sleeves: 'short', bottoms: 'skirt', eyes: 0x4a6a3a },
  // 7: Professor Oak — white lab coat over a red shirt, grey hair.
  { jacket: 0xf6f6f2, shirt: 0xb8453a, trousers: 0x7a6248, hat: 0xb8b4ae, accent: 0xd8d4cc, skin: 0xeec2a0, hair: 0xb8b4ae, bag: 0x7a6248, shoes: 0x4a3a2e, hatStyle: 'hair', top: 'coat', sleeves: 'long', bottoms: 'long', eyes: 0x3a2a24 },
  // 8: Gym Leader — sharp black and gold.
  { jacket: 0x23262e, shirt: 0xf2efe6, trousers: 0x23262e, hat: 0x23262e, accent: 0xe8b830, skin: 0xd8a27e, hair: 0x1c1a1e, bag: 0x5a4a30, shoes: 0x1c1a1e, hatStyle: 'hair', top: 'jacket', sleeves: 'long', bottoms: 'long', eyes: 0x1c1a1e },
];

/** Soft three-band ramp for cel-style shading on people. */
function toonRamp(): THREE.DataTexture {
  // Smoothly interpolated so the light/shadow edge is soft rather than stripy.
  const tones = new Uint8Array([140, 140, 140, 255, 150, 150, 150, 255, 225, 225, 225, 255, 250, 250, 250, 255, 255, 255, 255, 255]);
  const ramp = new THREE.DataTexture(tones, 5, 1, THREE.RGBAFormat);
  ramp.minFilter = THREE.LinearFilter;
  ramp.magFilter = THREE.LinearFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

/** Smooth jacket/torso silhouette: wide at the hem, narrowing to the shoulders. */
function torsoGeometry(): THREE.BufferGeometry {
  const profile = [[0, 0], [0.235, 0.0], [0.255, 0.06], [0.255, 0.2], [0.235, 0.33], [0.19, 0.42], [0.1, 0.47], [0, 0.48]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(profile, 20);
  g.scale(1, 1, 0.8);
  return g;
}

function skirtGeometry(): THREE.BufferGeometry {
  const profile = [[0.2, 0.2], [0.24, 0.12], [0.3, 0.0], [0.28, -0.01], [0, -0.01]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(profile, 18);
  g.scale(1, 1, 0.85);
  return g;
}

function rounded(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  return new RoundedBoxGeometry(w, h, d, 3, r);
}

export class CharacterFactory {
  private readonly materials = new Map<number, THREE.MeshToonMaterial>();
  private readonly ramp = toonRamp();
  private readonly shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x1c2a22, transparent: true, opacity: 0.22, depthWrite: false });
  private readonly shapes = {
    shadow: new THREE.CircleGeometry(0.42, 18),
    torso: torsoGeometry(),
    skirt: skirtGeometry(),
    hips: new THREE.SphereGeometry(0.2, 14, 10),
    shirtPanel: rounded(0.17, 0.34, 0.04, 0.015),
    zip: new THREE.BoxGeometry(0.018, 0.3, 0.02),
    pocket: rounded(0.12, 0.08, 0.03, 0.01),
    collar: new THREE.TorusGeometry(0.15, 0.045, 6, 16),
    lapel: new THREE.BoxGeometry(0.07, 0.16, 0.03),
    upperArm: new THREE.CapsuleGeometry(0.082, 0.13, 4, 10),
    forearm: new THREE.CapsuleGeometry(0.068, 0.12, 4, 10),
    cuff: new THREE.TorusGeometry(0.075, 0.022, 6, 12),
    hand: new THREE.SphereGeometry(0.078, 12, 10),
    thumb: new THREE.SphereGeometry(0.032, 8, 6),
    thigh: new THREE.CapsuleGeometry(0.092, 0.12, 4, 10),
    shin: new THREE.CapsuleGeometry(0.075, 0.12, 4, 10),
    sock: new THREE.CylinderGeometry(0.078, 0.078, 0.07, 12),
    shoe: rounded(0.17, 0.12, 0.27, 0.055),
    sole: rounded(0.18, 0.04, 0.28, 0.018),
    lace: new THREE.BoxGeometry(0.1, 0.015, 0.1),
    head: new THREE.SphereGeometry(0.37, 24, 18),
    ear: new THREE.SphereGeometry(0.07, 10, 8),
    // Hair pieces.
    hairCap: new THREE.SphereGeometry(0.392, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
    // Three.js sphere phi: π/2 faces +z (front), 3π/2 faces −z (back).
    hairBack: new THREE.SphereGeometry(0.388, 22, 12, Math.PI * 1.08, Math.PI * 0.84, Math.PI * 0.28, Math.PI * 0.38),
    lock: new THREE.SphereGeometry(0.11, 10, 8),
    spike: new THREE.ConeGeometry(0.07, 0.2, 8),
    longHair: new THREE.CapsuleGeometry(0.2, 0.3, 4, 12),
    bun: new THREE.SphereGeometry(0.13, 12, 10),
    // Face.
    eye: new THREE.SphereGeometry(0.06, 14, 10),
    iris: new THREE.SphereGeometry(0.038, 12, 8),
    glint: new THREE.SphereGeometry(0.017, 6, 4),
    brow: new THREE.CapsuleGeometry(0.014, 0.07, 3, 6),
    mouth: new THREE.TorusGeometry(0.038, 0.011, 6, 12, Math.PI),
    nose: new THREE.SphereGeometry(0.025, 8, 6),
    cheek: new THREE.CircleGeometry(0.048, 12),
    // Headwear.
    capCrown: new THREE.SphereGeometry(0.4, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    capFront: new THREE.SphereGeometry(0.404, 12, 8, Math.PI * 0.32, Math.PI * 0.36, Math.PI * 0.08, Math.PI * 0.36),
    capBrim: new THREE.CylinderGeometry(0.27, 0.27, 0.035, 20, 1, false, -Math.PI / 2, Math.PI),
    capButton: new THREE.SphereGeometry(0.045, 8, 6),
    hatCrown: new THREE.CylinderGeometry(0.25, 0.3, 0.26, 18),
    hatBand: new THREE.CylinderGeometry(0.302, 0.302, 0.06, 18, 1, true),
    hatBrim: new THREE.CylinderGeometry(0.56, 0.56, 0.035, 22),
    beanie: new THREE.SphereGeometry(0.405, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    beanieCuff: new THREE.CylinderGeometry(0.41, 0.41, 0.1, 22, 1, true),
    pom: new THREE.SphereGeometry(0.1, 10, 8),
    nurseCap: rounded(0.36, 0.14, 0.18, 0.04),
    // Gear.
    bag: rounded(0.42, 0.46, 0.22, 0.07),
    bagFlap: rounded(0.44, 0.17, 0.24, 0.05),
    bagPocket: rounded(0.26, 0.15, 0.06, 0.03),
    strap: new THREE.BoxGeometry(0.06, 0.4, 0.04),
    badge: new THREE.SphereGeometry(0.045, 8, 6),
  };

  private material(color: number): THREE.MeshToonMaterial {
    let material = this.materials.get(color);
    if (!material) {
      material = new THREE.MeshToonMaterial({ color, gradientMap: this.ramp });
      this.materials.set(color, material);
    }
    return material;
  }

  private part(parent: THREE.Object3D, shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, shadow = true): THREE.Mesh {
    const mesh = new THREE.Mesh(shape, this.material(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = shadow;
    parent.add(mesh);
    return mesh;
  }

  create(variant: number, backpack = false): CharacterRig {
    const o = outfits[((variant % outfits.length) + outfits.length) % outfits.length];
    const root = new THREE.Group();
    const shadow = new THREE.Mesh(this.shapes.shadow, this.shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    shadow.renderOrder = -1;
    root.add(shadow);
    const darker = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k).getHex();

    // ── Body ──
    const body = new THREE.Group();
    root.add(body);
    const top = o.top ?? 'jacket';
    this.part(body, this.shapes.torso, o.jacket, 0, 0.5, 0);
    if (top === 'jacket') {
      // Open jacket over a shirt, with a zip line and pockets.
      this.part(body, this.shapes.shirtPanel, o.shirt, 0, 0.73, 0.192);
      for (const side of [-1, 1]) {
        const lapel = this.part(body, this.shapes.lapel, darker(o.jacket, 0.85), side * 0.1, 0.86, 0.17, 1, 1, 1, false);
        lapel.rotation.z = side * -0.35;
        this.part(body, this.shapes.pocket, darker(o.jacket, 0.82), side * 0.15, 0.6, 0.19, 1, 1, 1, false);
      }
    } else if (top === 'coat') {
      this.part(body, this.shapes.zip, o.accent, 0, 0.7, 0.205, 1, 1, 1, false);
      for (let i = 0; i < 3; i++) this.part(body, this.shapes.badge, o.accent, 0.06, 0.82 - i * 0.11, 0.2, 0.6, 0.6, 0.4, false);
    } else {
      // Tee with a round chest print.
      this.part(body, this.shapes.badge, o.accent, 0, 0.74, 0.2, 1.6, 1.6, 0.4, false);
    }
    const collar = this.part(body, this.shapes.collar, top === 'tee' ? darker(o.jacket, 0.85) : o.shirt, 0, 0.955, 0.0, 1, 1, 0.85, false);
    collar.rotation.x = Math.PI / 2;
    if (o.bottoms === 'skirt') this.part(body, this.shapes.skirt, o.trousers, 0, 0.42, 0);
    else this.part(body, this.shapes.hips, o.trousers, 0, 0.5, 0, 1.15, 0.55, 0.9);

    // ── Arms (pivot at the shoulder) ──
    const leftArm = new THREE.Group();
    const rightArm = new THREE.Group();
    const longSleeves = (o.sleeves ?? 'long') === 'long';
    for (const [arm, side] of [[leftArm, -1], [rightArm, 1]] as const) {
      arm.position.set(side * 0.27, 0.9, 0);
      arm.rotation.z = side * 0.12;
      this.part(arm, this.shapes.upperArm, o.jacket, side * 0.02, -0.1, 0);
      this.part(arm, this.shapes.forearm, longSleeves ? o.jacket : o.skin, side * 0.035, -0.24, 0.01);
      const cuff = this.part(arm, this.shapes.cuff, longSleeves ? o.shirt : o.jacket, side * 0.03, longSleeves ? -0.31 : -0.17, 0.01, 1, 1, 1, false);
      cuff.rotation.x = Math.PI / 2;
      this.part(arm, this.shapes.hand, o.skin, side * 0.045, -0.38, 0.02, 1, 1.1, 0.9);
      this.part(arm, this.shapes.thumb, o.skin, side * 0.015, -0.36, 0.08, 1, 1, 1, false);
      body.add(arm);
    }

    // ── Legs (pivot at the hip) ──
    const leftLeg = new THREE.Group();
    const rightLeg = new THREE.Group();
    const bareKnees = o.bottoms === 'shorts' || o.bottoms === 'skirt';
    for (const [leg, side] of [[leftLeg, -1], [rightLeg, 1]] as const) {
      leg.position.set(side * 0.12, 0.47, 0);
      this.part(leg, this.shapes.thigh, o.bottoms === 'skirt' ? o.skin : o.trousers, 0, -0.08, 0);
      this.part(leg, this.shapes.shin, bareKnees ? o.skin : o.trousers, 0, -0.24, 0);
      if (bareKnees) this.part(leg, this.shapes.sock, 0xf6f3ec, 0, -0.31, 0, 1, 1, 1, false);
      this.part(leg, this.shapes.shoe, o.shoes, 0, -0.38, 0.045);
      this.part(leg, this.shapes.sole, o.shoes === 0xf6f3ec || o.shoes === 0xffffff ? 0x8a8f98 : 0xf4f1ea, 0, -0.445, 0.045, 1, 1, 1, false);
      this.part(leg, this.shapes.lace, o.shoes === 0xffffff || o.shoes === 0xf6f3ec ? 0xd8d4cc : 0xffffff, 0, -0.32, 0.1, 1, 1, 1, false);
      root.add(leg);
    }

    // ── Head ──
    const head = new THREE.Group();
    head.position.y = 1.34;
    this.part(head, this.shapes.head, o.skin, 0, 0, 0, 1.04, 0.96, 1);
    for (const side of [-1, 1]) this.part(head, this.shapes.ear, o.skin, side * 0.37, -0.03, -0.01, 0.6, 1, 0.9);
    // Eyes: dark almond shapes with coloured irises and two highlights.
    for (const side of [-1, 1]) {
      this.part(head, this.shapes.eye, 0x1e1a22, side * 0.13, -0.02, 0.31, 0.95, 1.45, 0.55, false);
      this.part(head, this.shapes.iris, o.eyes ?? 0x3a2a24, side * 0.13, -0.045, 0.338, 1.0, 1.15, 0.45, false);
      this.part(head, this.shapes.glint, 0xffffff, side * 0.13 - 0.022, 0.025, 0.35, 1.2, 1.4, 0.6, false);
      this.part(head, this.shapes.glint, 0xffffff, side * 0.13 + 0.02, -0.075, 0.35, 0.7, 0.7, 0.6, false);
      const brow = this.part(head, this.shapes.brow, o.hair, side * 0.13, 0.11, 0.33, 1, 1, 0.6, false);
      brow.rotation.z = Math.PI / 2 + side * 0.12;
      const cheek = this.part(head, this.shapes.cheek, 0xf2a08e, side * 0.21, -0.1, 0.285, 1, 0.7, 1, false);
      cheek.rotation.y = side * 0.6;
    }
    this.part(head, this.shapes.nose, darker(o.skin, 0.9), 0, -0.07, 0.355, 1, 0.8, 0.6, false);
    const mouth = this.part(head, this.shapes.mouth, 0x8a3a3a, 0, -0.13, 0.33, 1, 0.8, 1, false);
    mouth.rotation.z = Math.PI;

    const hairBack = () => this.part(head, this.shapes.hairBack, o.hair, 0, 0, 0, 1.04, 0.98, 1.02);
    const temples = () => {
      for (const side of [-1, 1]) this.part(head, this.shapes.lock, o.hair, side * 0.33, 0.02, 0.1, 0.45, 0.9, 0.5);
    };
    if (o.hatStyle === 'cap') {
      hairBack();
      temples();
      for (const [x, ry] of [[-0.14, -0.4], [0, 0], [0.14, 0.4]]) {
        const spike = this.part(head, this.shapes.spike, o.hair, x, -0.08, -0.36);
        spike.rotation.set(-2.2, ry, 0);
      }
      const crown = this.part(head, this.shapes.capCrown, o.hat, 0, 0.06, -0.01, 1.04, 0.86, 1.02);
      crown.rotation.x = -0.12;
      const front = this.part(head, this.shapes.capFront, o.accent, 0, 0.06, -0.01, 1.04, 0.86, 1.02, false);
      front.rotation.x = -0.12;
      const brim = this.part(head, this.shapes.capBrim, o.hat, 0, 0.14, 0.3, 1.05, 1, 1.2);
      brim.rotation.x = 0.08;
      this.part(head, this.shapes.capButton, o.hat, 0, 0.41, -0.06);
    } else if (o.hatStyle === 'brim') {
      this.part(head, this.shapes.hairCap, o.hair, 0, 0.0, -0.01, 1.02, 1, 1.02);
      hairBack();
      this.part(head, this.shapes.hatBrim, o.hat, 0, 0.21, 0);
      this.part(head, this.shapes.hatCrown, o.hat, 0, 0.36, 0);
      this.part(head, this.shapes.hatBand, darker(o.hat, 0.6), 0, 0.27, 0, 1, 1, 1, false);
    } else if (o.hatStyle === 'beanie') {
      hairBack();
      for (const x of [-0.16, 0.0, 0.16]) this.part(head, this.shapes.lock, o.hair, x, 0.12, 0.3, 0.6, 0.45, 0.4);
      this.part(head, this.shapes.beanie, o.hat, 0, 0.1, 0, 1, 0.92, 1);
      this.part(head, this.shapes.beanieCuff, o.accent, 0, 0.13, 0, 1, 1, 1, false);
      this.part(head, this.shapes.pom, o.accent, 0, 0.5, 0);
    } else {
      // Bare hair: a full cap with a swept fringe.
      this.part(head, this.shapes.hairCap, o.hair, 0, 0.0, -0.015, 1.05, 1.02, 1.05);
      hairBack();
      temples();
      for (const [x, y, sx, rz] of [[-0.17, 0.2, 0.75, 0.5], [0.0, 0.24, 0.8, 0.1], [0.16, 0.21, 0.7, -0.4]]) {
        const lock = this.part(head, this.shapes.lock, o.hair, x, y, 0.29, sx, 0.55, 0.45);
        lock.rotation.z = rz;
      }
      if (o.hatStyle === 'bun') {
        for (const side of [-1, 1]) this.part(head, this.shapes.bun, o.hair, side * 0.27, 0.24, -0.14);
        this.part(head, this.shapes.nurseCap, o.hat, 0, 0.36, 0.06);
        this.part(head, this.shapes.badge, o.accent, 0, 0.37, 0.155, 0.9, 0.9, 0.4, false);
      } else if (o.hatStyle === 'long') {
        this.part(head, this.shapes.longHair, o.hair, 0, -0.32, -0.18, 1.35, 1, 0.75);
        for (const side of [-1, 1]) this.part(head, this.shapes.longHair, o.hair, side * 0.27, -0.28, -0.02, 0.45, 0.85, 0.5);
      } else {
        // Short tufty hair: a few spikes on top.
        for (const [x, z, rx, rz] of [[-0.12, -0.05, -0.3, 0.5], [0.05, -0.1, -0.5, -0.2], [0.15, 0.05, 0.2, -0.6]]) {
          const spike = this.part(head, this.shapes.spike, o.hair, x, 0.36, z, 0.9, 0.7, 0.9);
          spike.rotation.set(rx, 0, rz);
        }
      }
    }
    body.add(head);

    if (backpack || variant % 3 === 1) {
      this.part(body, this.shapes.bag, o.bag, 0, 0.73, -0.27);
      this.part(body, this.shapes.bagFlap, o.accent === 0xffffff ? 0xf2d14a : o.accent, 0, 0.89, -0.27);
      this.part(body, this.shapes.bagPocket, darker(o.bag, 0.85), 0, 0.64, -0.39, 1, 1, 1, false);
      for (const side of [-1, 1]) {
        const strap = this.part(body, this.shapes.strap, darker(o.bag, 0.75), side * 0.13, 0.77, 0.205, 1, 1, 1, false);
        strap.rotation.x = -0.08;
        const over = this.part(body, this.shapes.strap, darker(o.bag, 0.75), side * 0.13, 0.95, 0.0, 1, 0.55, 5.4, false);
        over.rotation.x = 0;
      }
    }
    return { root, body, leftArm, rightArm, leftLeg, rightLeg, head };
  }

  pose(rig: CharacterRig, phase: number, strength: number): void {
    const step = Math.sin(phase) * strength;
    rig.leftLeg.rotation.x = step * 0.62;
    rig.rightLeg.rotation.x = -step * 0.62;
    rig.leftArm.rotation.x = -step * 0.7;
    rig.rightArm.rotation.x = step * 0.7;
    rig.body.position.y = Math.abs(Math.sin(phase)) * strength * 0.07;
    rig.body.rotation.z = Math.sin(phase) * strength * 0.045;
    // Lean into a run.
    rig.body.rotation.x = strength > 1.1 ? 0.14 : 0;
    rig.head.rotation.z = -rig.body.rotation.z * 0.6;
    // Idle breathing when standing still.
    if (strength < 0.05) rig.body.scale.y = 1 + Math.sin(phase * 0.35 + performance.now() * 0.0025) * 0.012;
    else rig.body.scale.y = 1;
  }

  dispose(): void {
    Object.values(this.shapes).forEach((shape) => shape.dispose());
    this.materials.forEach((material) => material.dispose());
    this.ramp.dispose();
    this.shadowMaterial.dispose();
  }
}

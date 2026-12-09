import * as THREE from 'three';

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
  hatStyle: 'cap' | 'brim' | 'beanie' | 'hair' | 'bun';
}

// Variant 0 is the player; 1 nurse-like; 4 shopkeeper-like; others townsfolk.
const outfits: Outfit[] = [
  { jacket: 0x2f6fcf, shirt: 0xf6f1e4, trousers: 0x2b3550, hat: 0xe2463f, accent: 0xffffff, skin: 0xf0c3a0, hair: 0x3a2a24, bag: 0xd8913a, shoes: 0xe2463f, hatStyle: 'cap' },
  { jacket: 0xf7c6d4, shirt: 0xffffff, trousers: 0xf7c6d4, hat: 0xffffff, accent: 0xe2463f, skin: 0xf2c7a6, hair: 0xe86f8e, bag: 0x9b6c8a, shoes: 0xffffff, hatStyle: 'bun' },
  { jacket: 0x3d8a6e, shirt: 0xf1e3b5, trousers: 0x3a4a44, hat: 0xa07a46, accent: 0xf1c26f, skin: 0xe8c19a, hair: 0x5c3e2b, bag: 0x956946, shoes: 0x5a4030, hatStyle: 'brim' },
  { jacket: 0xd27a4f, shirt: 0xf6e7c9, trousers: 0x4f4650, hat: 0x513c34, accent: 0xf1a66c, skin: 0x9c644c, hair: 0x241c22, bag: 0x6e5740, shoes: 0x3a3236, hatStyle: 'hair' },
  { jacket: 0x2f6fcf, shirt: 0xeaf2ff, trousers: 0x35445c, hat: 0x2f6fcf, accent: 0x9ed2dc, skin: 0xe8b38c, hair: 0x5b3a2b, bag: 0x6a7481, shoes: 0x2c3442, hatStyle: 'cap' },
  { jacket: 0x9b6bb5, shirt: 0xf5e9d8, trousers: 0x4f4467, hat: 0x6a4a86, accent: 0xf6ba80, skin: 0xc98f6e, hair: 0x2f2331, bag: 0x6d5268, shoes: 0x3b3048, hatStyle: 'beanie' },
  { jacket: 0xb79a4c, shirt: 0xf8ecd0, trousers: 0x625943, hat: 0x5d8057, accent: 0xe5cb80, skin: 0xb77c60, hair: 0xc9a36b, bag: 0x77634a, shoes: 0x4a3f33, hatStyle: 'hair' },
];

/** Soft three-band ramp for cel-style shading on people. */
function toonRamp(): THREE.DataTexture {
  const tones = new Uint8Array([120, 120, 120, 255, 190, 190, 190, 255, 238, 238, 238, 255, 255, 255, 255, 255]);
  const ramp = new THREE.DataTexture(tones, 4, 1, THREE.RGBAFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

export class CharacterFactory {
  private readonly materials = new Map<number, THREE.MeshToonMaterial>();
  private readonly ramp = toonRamp();
  private readonly shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x1c2a22, transparent: true, opacity: 0.22, depthWrite: false });
  private readonly shapes = {
    shadow: new THREE.CircleGeometry(0.42, 18),
    torso: new THREE.CapsuleGeometry(0.27, 0.22, 4, 10),
    collar: new THREE.TorusGeometry(0.17, 0.05, 5, 12),
    arm: new THREE.CapsuleGeometry(0.085, 0.24, 3, 7),
    hand: new THREE.SphereGeometry(0.085, 8, 6),
    leg: new THREE.CapsuleGeometry(0.1, 0.18, 3, 7),
    shoe: new THREE.SphereGeometry(0.12, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    head: new THREE.SphereGeometry(0.36, 18, 14),
    hair: new THREE.SphereGeometry(0.375, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    fringe: new THREE.CapsuleGeometry(0.07, 0.16, 3, 6),
    eye: new THREE.SphereGeometry(0.06, 10, 8),
    glint: new THREE.SphereGeometry(0.02, 6, 4),
    cheek: new THREE.CircleGeometry(0.05, 10),
    capCrown: new THREE.SphereGeometry(0.385, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2),
    capBrim: new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16, 1, false, -Math.PI / 2, Math.PI),
    capBand: new THREE.CylinderGeometry(0.39, 0.39, 0.07, 18, 1, true),
    hatCrown: new THREE.CylinderGeometry(0.26, 0.31, 0.26, 14),
    hatBrim: new THREE.CylinderGeometry(0.55, 0.55, 0.04, 18),
    beanie: new THREE.SphereGeometry(0.39, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2),
    pom: new THREE.SphereGeometry(0.09, 8, 6),
    bun: new THREE.SphereGeometry(0.15, 10, 8),
    bag: new THREE.BoxGeometry(0.44, 0.44, 0.22),
    bagFlap: new THREE.BoxGeometry(0.46, 0.16, 0.24),
    strap: new THREE.BoxGeometry(0.06, 0.5, 0.05),
    badge: new THREE.SphereGeometry(0.05, 8, 6),
  };

  private material(color: number): THREE.MeshToonMaterial {
    let material = this.materials.get(color);
    if (!material) {
      material = new THREE.MeshToonMaterial({ color, gradientMap: this.ramp });
      this.materials.set(color, material);
    }
    return material;
  }

  private part(parent: THREE.Object3D, shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx): THREE.Mesh {
    const mesh = new THREE.Mesh(shape, this.material(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  create(variant: number, backpack = false): CharacterRig {
    const palette = outfits[((variant % outfits.length) + outfits.length) % outfits.length];
    const root = new THREE.Group();
    const shadow = new THREE.Mesh(this.shapes.shadow, this.shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    shadow.renderOrder = -1;
    root.add(shadow);

    const body = new THREE.Group();
    root.add(body);
    this.part(body, this.shapes.torso, palette.jacket, 0, 0.66, 0, 1, 1, 0.88);
    this.part(body, this.shapes.torso, palette.shirt, 0, 0.7, 0.09, 0.62, 0.78, 0.6);
    const collar = this.part(body, this.shapes.collar, palette.shirt, 0, 0.9, 0.02);
    collar.rotation.x = Math.PI / 2;
    this.part(body, this.shapes.badge, palette.accent, 0.15, 0.78, 0.22);

    const leftArm = new THREE.Group();
    const rightArm = new THREE.Group();
    for (const [arm, side] of [[leftArm, -1], [rightArm, 1]] as const) {
      arm.position.set(side * 0.3, 0.86, 0);
      const sleeve = this.part(arm, this.shapes.arm, palette.jacket, side * 0.04, -0.17, 0);
      sleeve.rotation.z = side * 0.18;
      this.part(arm, this.shapes.hand, palette.skin, side * 0.08, -0.36, 0.02);
      body.add(arm);
    }

    const leftLeg = new THREE.Group();
    const rightLeg = new THREE.Group();
    for (const [leg, side] of [[leftLeg, -1], [rightLeg, 1]] as const) {
      leg.position.set(side * 0.13, 0.42, 0);
      this.part(leg, this.shapes.leg, palette.trousers, 0, -0.17, 0);
      this.part(leg, this.shapes.shoe, palette.shoes, 0, -0.39, 0.04, 1, 0.9, 1.3);
      root.add(leg);
    }

    const head = new THREE.Group();
    head.position.y = 1.27;
    this.part(head, this.shapes.head, palette.skin, 0, 0, 0);
    this.part(head, this.shapes.hair, palette.hair, 0, 0.04, -0.03, 1, 1, 1);
    for (const side of [-1, 1]) {
      const fringe = this.part(head, this.shapes.fringe, palette.hair, side * 0.15, 0.2, 0.27);
      fringe.rotation.z = side * 0.9;
      fringe.rotation.x = 0.3;
      this.part(head, this.shapes.eye, 0x26222c, side * 0.13, 0.0, 0.32, 0.8, 1.25, 0.6);
      this.part(head, this.shapes.glint, 0xffffff, side * 0.13 - 0.02, 0.035, 0.352);
      const cheek = this.part(head, this.shapes.cheek, 0xf09a8a, side * 0.21, -0.09, 0.29);
      cheek.rotation.y = side * 0.55;
      cheek.castShadow = false;
    }
    if (palette.hatStyle === 'cap') {
      this.part(head, this.shapes.capCrown, palette.hat, 0, 0.06, -0.01, 1, 0.92, 1);
      this.part(head, this.shapes.capBand, palette.accent, 0, 0.07, -0.01);
      const brim = this.part(head, this.shapes.capBrim, palette.hat, 0, 0.08, 0.2, 1, 1, 1.15);
      brim.rotation.x = 0.12;
      this.part(head, this.shapes.badge, palette.accent, 0, 0.3, 0.3, 1.3, 1.3, 0.6);
    } else if (palette.hatStyle === 'brim') {
      this.part(head, this.shapes.hatBrim, palette.hat, 0, 0.2, 0);
      this.part(head, this.shapes.hatCrown, palette.hat, 0, 0.34, 0);
    } else if (palette.hatStyle === 'beanie') {
      this.part(head, this.shapes.beanie, palette.hat, 0, 0.08, 0, 1, 0.95, 1);
      this.part(head, this.shapes.pom, palette.accent, 0, 0.47, 0);
    } else if (palette.hatStyle === 'bun') {
      this.part(head, this.shapes.bun, palette.hair, -0.25, 0.22, -0.12);
      this.part(head, this.shapes.bun, palette.hair, 0.25, 0.22, -0.12);
      this.part(head, this.shapes.capBand, palette.hat, 0, 0.2, -0.02, 0.85, 1.5, 0.85);
    }
    body.add(head);

    if (backpack || variant % 3 === 1) {
      this.part(body, this.shapes.bag, palette.bag, 0, 0.7, -0.3);
      this.part(body, this.shapes.bagFlap, palette.accent === 0xffffff ? 0xf2d14a : palette.accent, 0, 0.86, -0.31);
      for (const side of [-1, 1]) this.part(body, this.shapes.strap, palette.bag, side * 0.17, 0.74, 0.21);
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

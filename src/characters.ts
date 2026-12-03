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
  hatStyle: 'cap' | 'brim' | 'beanie' | 'hair';
}

const outfits: Outfit[] = [
  { jacket: 0x3659a3, shirt: 0xe9e5cf, trousers: 0x243c5d, hat: 0xd8494c, accent: 0xf4d66f, skin: 0xe4b28e, hair: 0x392b29, bag: 0x9b6c48, hatStyle: 'cap' },
  { jacket: 0x8a5b9b, shirt: 0xf0d9b7, trousers: 0x453f64, hat: 0x6a467b, accent: 0xf6ba80, skin: 0xc98f6e, hair: 0x302331, bag: 0x6d5268, hatStyle: 'beanie' },
  { jacket: 0x3d846e, shirt: 0xe9dba9, trousers: 0x344a42, hat: 0x9b7444, accent: 0xf1c26f, skin: 0xe8c19a, hair: 0x59402e, bag: 0x956946, hatStyle: 'brim' },
  { jacket: 0xb46d4f, shirt: 0xf4e3c3, trousers: 0x55484c, hat: 0x513c34, accent: 0xf1a66c, skin: 0x9c624c, hair: 0x292027, bag: 0x6e5740, hatStyle: 'hair' },
  { jacket: 0x5679ac, shirt: 0xe9f0e4, trousers: 0x35445c, hat: 0x244f80, accent: 0x9ed2dc, skin: 0xe4ad85, hair: 0x5b3a2b, bag: 0x6a7481, hatStyle: 'cap' },
  { jacket: 0xa28b4c, shirt: 0xf5e6c3, trousers: 0x625943, hat: 0x5d8057, accent: 0xe5cb80, skin: 0xb77c60, hair: 0x342b28, bag: 0x77634a, hatStyle: 'brim' },
];

export class CharacterFactory {
  private readonly materials = new Map<number, THREE.MeshLambertMaterial>();
  private readonly shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x14291c, transparent: true, opacity: 0.27, depthWrite: false });
  private readonly shapes = {
    shadow: new THREE.CircleGeometry(0.49, 16),
    torso: new THREE.CylinderGeometry(0.32, 0.38, 0.68, 8),
    chest: new THREE.BoxGeometry(0.39, 0.43, 0.065),
    belt: new THREE.BoxGeometry(0.72, 0.085, 0.57),
    arm: new THREE.CylinderGeometry(0.12, 0.13, 0.47, 7),
    hand: new THREE.SphereGeometry(0.115, 8, 6),
    leg: new THREE.BoxGeometry(0.24, 0.52, 0.28),
    shoe: new THREE.BoxGeometry(0.3, 0.16, 0.43),
    head: new THREE.SphereGeometry(0.3, 12, 9),
    hair: new THREE.SphereGeometry(0.31, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    eye: new THREE.SphereGeometry(0.036, 7, 5),
    eyeGlint: new THREE.SphereGeometry(0.012, 5, 4),
    nose: new THREE.SphereGeometry(0.047, 7, 5),
    ear: new THREE.SphereGeometry(0.075, 7, 5),
    capCrown: new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    capBrim: new THREE.BoxGeometry(0.57, 0.055, 0.29),
    hatCrown: new THREE.CylinderGeometry(0.24, 0.29, 0.23, 10),
    hatBrim: new THREE.CylinderGeometry(0.46, 0.46, 0.055, 12),
    beanie: new THREE.SphereGeometry(0.33, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    bag: new THREE.BoxGeometry(0.55, 0.59, 0.25),
    bagFlap: new THREE.BoxGeometry(0.57, 0.17, 0.27),
    strap: new THREE.BoxGeometry(0.075, 0.58, 0.08),
    badge: new THREE.BoxGeometry(0.15, 0.12, 0.025),
  };

  private material(color: number): THREE.MeshLambertMaterial {
    let material = this.materials.get(color);
    if (!material) {
      material = new THREE.MeshLambertMaterial({ color, flatShading: true });
      this.materials.set(color, material);
    }
    return material;
  }

  private part(parent: THREE.Group, shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number): THREE.Mesh {
    const mesh = new THREE.Mesh(shape, this.material(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  create(variant: number, backpack = false): CharacterRig {
    const palette = outfits[((variant % outfits.length) + outfits.length) % outfits.length];
    const root = new THREE.Group();
    const shadow = new THREE.Mesh(this.shapes.shadow, this.shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    root.add(shadow);

    const body = new THREE.Group();
    root.add(body);
    this.part(body, this.shapes.torso, palette.jacket, 0, 0.94, 0);
    this.part(body, this.shapes.chest, palette.shirt, 0, 1.02, 0.345);
    this.part(body, this.shapes.badge, palette.accent, 0.17, 1.12, 0.387);
    this.part(body, this.shapes.belt, 0x343339, 0, 0.62, 0);

    const leftArm = new THREE.Group();
    const rightArm = new THREE.Group();
    for (const [arm, side] of [[leftArm, -1], [rightArm, 1]] as const) {
      arm.position.set(side * 0.39, 1.19, 0);
      this.part(arm, this.shapes.arm, palette.jacket, side * 0.065, -0.24, 0);
      this.part(arm, this.shapes.hand, palette.skin, side * 0.09, -0.49, 0.01);
      body.add(arm);
    }

    const leftLeg = new THREE.Group();
    const rightLeg = new THREE.Group();
    for (const [leg, side] of [[leftLeg, -1], [rightLeg, 1]] as const) {
      leg.position.set(side * 0.19, 0.58, 0);
      this.part(leg, this.shapes.leg, palette.trousers, 0, -0.25, 0);
      this.part(leg, this.shapes.shoe, 0x342f36, 0, -0.49, 0.105);
      root.add(leg);
    }

    const head = new THREE.Group();
    head.position.y = 1.55;
    this.part(head, this.shapes.head, palette.skin, 0, 0, 0);
    this.part(head, this.shapes.hair, palette.hair, 0, 0.075, -0.025);
    for (const side of [-1, 1]) {
      this.part(head, this.shapes.ear, palette.skin, side * 0.294, -0.025, 0);
      this.part(head, this.shapes.eye, 0x211d24, side * 0.105, 0.015, 0.277);
      this.part(head, this.shapes.eyeGlint, 0xffffff, side * 0.095 - 0.012, 0.028, 0.307);
    }
    this.part(head, this.shapes.nose, palette.skin, 0, -0.066, 0.295);
    if (palette.hatStyle === 'cap') {
      this.part(head, this.shapes.capCrown, palette.hat, 0, 0.14, -0.018);
      this.part(head, this.shapes.capBrim, palette.hat, 0, 0.155, 0.28);
      this.part(head, this.shapes.badge, palette.accent, 0, 0.31, 0.233);
    } else if (palette.hatStyle === 'brim') {
      this.part(head, this.shapes.hatBrim, palette.hat, 0, 0.22, 0);
      this.part(head, this.shapes.hatCrown, palette.hat, 0, 0.34, 0);
    } else if (palette.hatStyle === 'beanie') {
      this.part(head, this.shapes.beanie, palette.hat, 0, 0.17, 0);
      this.part(head, this.shapes.badge, palette.accent, 0, 0.27, 0.27);
    }
    body.add(head);

    if (backpack || variant % 3 === 1) {
      this.part(body, this.shapes.bag, palette.bag, 0, 0.89, -0.42);
      this.part(body, this.shapes.bagFlap, palette.accent, 0, 1.12, -0.43);
      for (const side of [-1, 1]) this.part(body, this.shapes.strap, palette.bag, side * 0.26, 0.99, 0.29);
    }
    return { root, body, leftArm, rightArm, leftLeg, rightLeg, head };
  }

  pose(rig: CharacterRig, phase: number, strength: number): void {
    const step = Math.sin(phase) * strength;
    rig.leftLeg.rotation.x = step * 0.53;
    rig.rightLeg.rotation.x = -step * 0.53;
    rig.leftArm.rotation.x = -step * 0.48;
    rig.rightArm.rotation.x = step * 0.48;
    rig.body.position.y = Math.abs(Math.sin(phase)) * strength * 0.055;
    rig.body.rotation.z = Math.sin(phase) * strength * 0.035;
    rig.head.rotation.z = -rig.body.rotation.z * 0.5;
  }

  dispose(): void {
    Object.values(this.shapes).forEach((shape) => shape.dispose());
    this.materials.forEach((material) => material.dispose());
    this.shadowMaterial.dispose();
  }
}

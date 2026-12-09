import * as THREE from 'three';
import { WATER_LEVEL } from './terrain';

/** The fishing rod (held by the trainer), its line, the float and the bite ripples. */
export interface FishingModel {
  /** Rod, parented to the trainer's body so it turns with them. */
  rod: THREE.Group;
  /** Line, float and ripples, in world space. */
  scene: THREE.Group;
  update(time: number, dt: number, bobber: { x: number; z: number }, bite: boolean, reducedMotion: boolean): void;
  dispose(): void;
}

const LINE_POINTS = 18;
const RIPPLES = 3;

/** `float`: a rod cast from the shore. `bait`: bait dangling on a short line off the side of the raft. */
export function buildFishing(kind: 'float' | 'bait' = 'float'): FishingModel {
  const owned: Array<{ dispose(): void }> = [];
  const mat = (color: number) => { const m = new THREE.MeshLambertMaterial({ color }); owned.push(m); return m; };
  const geo = <T extends THREE.BufferGeometry>(g: T) => { owned.push(g); return g; };

  // Rod: held at hand height in front of the right hip, angled up and out over the water.
  const rod = new THREE.Group();
  rod.position.set(0.3, 0.66, kind === 'bait' ? 0.1 : 0.26);
  // Off the raft the rod points out over the side instead of straight ahead.
  if (kind === 'bait') rod.rotation.y = Math.PI / 2;
  const lean = kind === 'bait' ? 0.95 : 0.62;
  const pivot = new THREE.Group();
  pivot.rotation.x = lean; // lean forward from vertical
  rod.add(pivot);
  const handle = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.035, 0.04, 0.34, 8)), mat(0x5a3a22));
  handle.position.y = 0.05;
  const reel = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12)), mat(0xd8d2c4));
  reel.rotation.z = Math.PI / 2;
  reel.position.set(0.05, 0.12, 0);
  const shaft = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.012, 0.024, 1.5, 6)), mat(0x2b2f3a));
  shaft.position.y = 0.95;
  const tip = new THREE.Object3D();
  tip.position.y = 1.7;
  pivot.add(handle, reel, shaft, tip);

  const scene = new THREE.Group();
  const lineGeometry = geo(new THREE.BufferGeometry());
  const linePositions = new Float32Array(LINE_POINTS * 3);
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMaterial = new THREE.LineBasicMaterial({ color: 0xf2f2ee, transparent: true, opacity: 0.9 });
  owned.push(lineMaterial);
  const line = new THREE.Line(lineGeometry, lineMaterial);
  line.frustumCulled = false;

  // Red-and-white float.
  const bobber = new THREE.Group();
  const top = new THREE.Mesh(geo(new THREE.SphereGeometry(0.09, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat(0xe2413a));
  const bottom = new THREE.Mesh(geo(new THREE.SphereGeometry(0.09, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), mat(0xf7f4ec));
  const stem = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6)), mat(0xe2413a));
  stem.position.y = 0.13;
  if (kind === 'float') bobber.add(top, bottom, stem);
  else {
    // A juicy berry bait on a hook, half under the water.
    const berry = new THREE.Mesh(geo(new THREE.SphereGeometry(0.1, 12, 8)), mat(0xd8457a));
    const leaf = new THREE.Mesh(geo(new THREE.ConeGeometry(0.035, 0.08, 6)), mat(0x5aa04a));
    leaf.position.y = 0.08;
    const hook = new THREE.Mesh(geo(new THREE.TorusGeometry(0.05, 0.008, 6, 12, Math.PI * 1.3)), mat(0xc9ccd2));
    hook.position.set(0.03, -0.02, 0);
    bobber.add(berry, leaf, hook);
  }

  const ringGeometry = geo(new THREE.RingGeometry(0.82, 1, 40));
  ringGeometry.rotateX(-Math.PI / 2);
  const ripples = Array.from({ length: RIPPLES }, () => {
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    owned.push(material);
    const ring = new THREE.Mesh(ringGeometry, material);
    ring.renderOrder = 2;
    return ring;
  });
  scene.add(line, bobber, ...ripples);

  const tipWorld = new THREE.Vector3();
  let biteTime = 0;

  return {
    rod,
    scene,
    update(time, dt, spot, bite, reducedMotion) {
      biteTime = bite ? biteTime + dt : 0;
      // Rod sways gently while waiting and jerks when a fish bites.
      pivot.rotation.x = lean + (reducedMotion ? 0 : bite ? Math.sin(time * 26) * 0.07 + 0.12 : Math.sin(time * 1.3) * 0.025);
      const bob = reducedMotion ? 0 : bite ? -0.07 - Math.abs(Math.sin(time * 9)) * 0.06 : Math.sin(time * 2.4) * 0.018;
      const by = WATER_LEVEL + (kind === 'bait' ? -0.03 : 0.02) + bob;
      bobber.position.set(spot.x, by, spot.z);
      bobber.rotation.z = reducedMotion ? 0 : bite ? Math.sin(time * 17) * 0.35 : Math.sin(time * 1.7) * 0.08;

      // Line hangs from the rod tip to the float with a little sag (taut on a bite).
      rod.updateWorldMatrix(true, true);
      tip.getWorldPosition(tipWorld);
      const sag = bite ? 0.05 : kind === 'bait' ? 0.12 : 0.35;
      for (let i = 0; i < LINE_POINTS; i++) {
        const t = i / (LINE_POINTS - 1);
        linePositions[i * 3] = THREE.MathUtils.lerp(tipWorld.x, spot.x, t);
        linePositions[i * 3 + 1] = THREE.MathUtils.lerp(tipWorld.y, by + 0.14, t) - sag * Math.sin(Math.PI * t);
        linePositions[i * 3 + 2] = THREE.MathUtils.lerp(tipWorld.z, spot.z, t);
      }
      lineGeometry.attributes.position.needsUpdate = true;
      lineGeometry.computeBoundingSphere();

      // Ripples: faint rings while waiting, big quick splashing rings on a bite.
      ripples.forEach((ring, i) => {
        const period = bite ? 0.7 : 2.6;
        const phase = ((time / period) + i / RIPPLES) % 1;
        const size = bite ? 0.25 + phase * 1.25 : 0.15 + phase * 0.55;
        ring.position.set(spot.x, WATER_LEVEL + 0.025 + i * 0.002, spot.z);
        ring.scale.setScalar(size);
        const material = ring.material as THREE.MeshBasicMaterial;
        material.opacity = (1 - phase) * (bite ? 0.85 : 0.28) * (reducedMotion && !bite ? 0.5 : 1);
      });
    },
    dispose() { owned.forEach((item) => item.dispose()); },
  };
}

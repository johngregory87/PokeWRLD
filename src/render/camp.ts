import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CAMP_LAYOUT } from '../camp';

const colour = new THREE.Color();
function tint(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  if (geo.getAttribute('uv')) geo.deleteAttribute('uv');
  colour.setHex(hex);
  const n = geo.getAttribute('position').count;
  const data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { data[i * 3] = colour.r; data[i * 3 + 1] = colour.g; data[i * 3 + 2] = colour.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geo;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number, rx = 0, ry = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry);
  g.translate(x, y, z);
  return tint(g, hex);
};
const rbox = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number, r = 0.03) => {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.99);
  g.translate(x, y, z);
  return tint(g, hex);
};
const cyl = (rt: number, rb: number, h: number, x: number, y: number, z: number, hex: number, rx = 0, rz = 0, ry = 0, seg = 10) => {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry);
  g.translate(x, y, z);
  return tint(g, hex);
};
const pebble = (r: number, x: number, y: number, z: number, hex: number) => {
  const g = mergeVertices(new THREE.IcosahedronGeometry(r, 1).deleteAttribute('uv').deleteAttribute('normal'));
  g.scale(1.2, 0.7, 1);
  g.computeVertexNormals();
  g.translate(x, y, z);
  return tint(g, hex);
};

/** Ridge tent: two canvas slopes, gable ends with a tied-back door, poles, guy ropes and pegs. */
function tentGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const half = 1.3, height = 1.95, front = 1.15, back = -1.45, depth = front - back;
  const slope = Math.atan2(height, half), length = Math.hypot(half, height);
  for (const side of [-1, 1]) {
    // Canvas slope, with a darker hem strip at the bottom.
    const g = new THREE.BoxGeometry(0.06, length + 0.12, depth + 0.3);
    g.rotateZ(side * (Math.PI / 2 - slope));
    g.translate(side * half / 2, height / 2, (front + back) / 2);
    parts.push(tint(g, 0xe8823a));
    const hem = new THREE.BoxGeometry(0.07, 0.18, depth + 0.32);
    hem.rotateZ(side * (Math.PI / 2 - slope));
    hem.translate(side * (half - 0.05), 0.12, (front + back) / 2);
    parts.push(tint(hem, 0xb85a22));
  }
  // Gable ends: the back is closed; the front has the door flaps tied back.
  for (const [z, open] of [[back - 0.1, false], [front + 0.1, true]] as const) {
    const shape = new THREE.Shape();
    shape.moveTo(-half, 0); shape.lineTo(half, 0); shape.lineTo(0, height); shape.closePath();
    if (open) {
      const door = new THREE.Path();
      door.moveTo(-0.55, 0); door.lineTo(0.55, 0); door.lineTo(0, 1.45); door.closePath();
      shape.holes.push(door);
    }
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
    g.translate(0, 0, z - 0.025);
    parts.push(tint(g, 0xf2a45a));
  }
  // Dark interior behind the door, and the rolled flaps.
  const inside = new THREE.Shape();
  inside.moveTo(-0.55, 0); inside.lineTo(0.55, 0); inside.lineTo(0, 1.45); inside.closePath();
  const dark = new THREE.ExtrudeGeometry(inside, { depth: 0.02, bevelEnabled: false });
  dark.translate(0, 0, front - 0.25);
  parts.push(tint(dark, 0x3a2418));
  for (const side of [-1, 1]) {
    parts.push(cyl(0.07, 0.07, 0.75, side * 0.5, 0.75, front + 0.14, 0xd86a2a, 0, side * 0.37));
    parts.push(cyl(0.012, 0.012, 0.18, side * 0.42, 0.9, front + 0.16, 0xf4efe4, 0, Math.PI / 2));
  }
  // Ridge pole and upright poles poking through the peak.
  parts.push(cyl(0.035, 0.035, depth + 0.5, 0, height + 0.02, (front + back) / 2, 0x8a6a44, Math.PI / 2));
  for (const z of [back - 0.1, front + 0.1]) parts.push(cyl(0.03, 0.03, 0.25, 0, height + 0.12, z, 0x8a6a44));
  // Guy ropes and pegs from each end of the ridge.
  for (const z of [back - 0.1, front + 0.1]) {
    const dir = z > 0 ? 1 : -1;
    const peg = [0, 0.05, z + dir * 1.0] as const;
    const top = new THREE.Vector3(0, height + 0.05, z);
    const bottom = new THREE.Vector3(peg[0], peg[1], peg[2]);
    const len = top.distanceTo(bottom);
    const mid = top.clone().add(bottom).multiplyScalar(0.5);
    const orient = new THREE.Matrix4().lookAt(top, bottom, new THREE.Vector3(0, 1, 0));
    const ropeGeo = new THREE.CylinderGeometry(0.012, 0.012, len, 4);
    ropeGeo.rotateX(Math.PI / 2);
    ropeGeo.applyMatrix4(orient);
    ropeGeo.translate(mid.x, mid.y, mid.z);
    parts.push(tint(ropeGeo, 0xf4efe4));
    parts.push(cyl(0.03, 0.015, 0.18, peg[0], 0.06, peg[2], 0x6a6f78));
  }
  // Side pegs along the hem.
  for (const side of [-1, 1]) for (const z of [back + 0.2, front - 0.2]) parts.push(cyl(0.025, 0.012, 0.14, side * (half + 0.15), 0.05, z, 0x6a6f78));
  return mergeGeometries(parts)!;
}

function chairGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const fabric = 0x2f6fcf, frame = 0x4a4f58;
  for (const side of [-1, 1]) {
    parts.push(cyl(0.02, 0.02, 0.62, side * 0.26, 0.3, 0.02, frame, 0.5));
    parts.push(cyl(0.02, 0.02, 0.62, side * 0.26, 0.3, -0.02, frame, -0.5));
    parts.push(cyl(0.02, 0.02, 0.46, side * 0.27, 0.62, 0.02, frame, Math.PI / 2));
  }
  parts.push(box(0.5, 0.04, 0.44, 0, 0.44, 0.02, fabric, -0.08));
  parts.push(box(0.5, 0.5, 0.04, 0, 0.72, -0.2, fabric, -0.18));
  for (const side of [-1, 1]) parts.push(box(0.08, 0.035, 0.36, side * 0.27, 0.64, 0.04, 0x1f4f9f));
  // A cup holder on the arm.
  parts.push(cyl(0.05, 0.04, 0.08, 0.31, 0.68, 0.18, 0x1f4f9f));
  return mergeGeometries(parts)!;
}

function tableGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(rbox(1.0, 0.05, 0.62, 0, 0.72, 0, 0xc9a06a, 0.02));
  for (let i = 0; i < 5; i++) parts.push(box(0.012, 0.052, 0.6, -0.4 + i * 0.2, 0.722, 0, 0xa88050));
  for (const sx of [-1, 1]) {
    parts.push(cyl(0.02, 0.02, 0.8, sx * 0.4, 0.36, 0, 0x4a4f58, 0.65));
    parts.push(cyl(0.02, 0.02, 0.8, sx * 0.4, 0.36, 0, 0x4a4f58, -0.65));
  }
  // Mugs, a kettle and a folded map.
  parts.push(cyl(0.05, 0.045, 0.1, 0.25, 0.8, 0.12, 0xe2463f));
  parts.push(cyl(0.05, 0.045, 0.1, 0.38, 0.8, -0.05, 0xf4efe4));
  parts.push(cyl(0.09, 0.11, 0.14, -0.05, 0.82, -0.1, 0x8a8f98));
  parts.push(cyl(0.012, 0.012, 0.1, -0.15, 0.86, -0.1, 0x8a8f98, 0, Math.PI / 3));
  parts.push(box(0.3, 0.01, 0.22, -0.3, 0.75, 0.12, 0xf4ecd8, 0, 0.3));
  return mergeGeometries(parts)!;
}

function lanternGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    cyl(0.07, 0.08, 0.04, 0, 0.77, 0, 0x2e3540),
    cyl(0.03, 0.07, 0.05, 0, 0.98, 0, 0x2e3540),
    cyl(0.008, 0.008, 0.08, 0, 1.04, 0, 0x2e3540),
  ])!;
}

/** The camping backpack left by the door: tap it to pack the camp away. */
function packGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    rbox(0.42, 0.52, 0.3, 0, 0.26, 0, 0x3f8a4a, 0.08),
    rbox(0.44, 0.18, 0.32, 0, 0.5, 0.0, 0x2f6a38, 0.06),
    rbox(0.28, 0.18, 0.08, 0, 0.22, 0.17, 0x2f6a38, 0.035),
    cyl(0.09, 0.09, 0.46, 0, 0.64, -0.05, 0xe8a04a, 0, Math.PI / 2),
    box(0.05, 0.36, 0.03, -0.12, 0.3, -0.16, 0x23482a),
    box(0.05, 0.36, 0.03, 0.12, 0.3, -0.16, 0x23482a),
    rbox(0.06, 0.06, 0.04, 0, 0.44, 0.17, 0xf2cf6a, 0.02),
  ])!;
}

function fireRingGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    parts.push(pebble(0.13 + (i % 3) * 0.02, Math.cos(a) * 0.48, 0.07, Math.sin(a) * 0.48, [0x8c8f88, 0xa5a69c, 0x7f8079][i % 3]));
  }
  // Logs leaning in a little teepee, charred at the tips.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const log = new THREE.CylinderGeometry(0.045, 0.06, 0.62, 7);
    log.rotateZ(0.95);
    log.rotateY(a);
    log.translate(Math.cos(a) * -0.12, 0.2, Math.sin(a) * 0.12);
    parts.push(tint(log, 0x6b4630));
  }
  parts.push(pebble(0.2, 0, 0.02, 0, 0x2a1a14));
  return mergeGeometries(parts)!;
}

export interface CampModel {
  group: THREE.Group;
  update(time: number, night: number, reducedMotion: boolean): void;
  dispose(): void;
}

/** Build the camp in its own frame: tent at the origin, door towards +z. */
export function buildCamp(material: THREE.Material): CampModel {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, x = 0, z = 0, ry = 0) => {
    geometries.push(g);
    const mesh = new THREE.Mesh(g, material);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  add(tentGeometry());
  const [fx, fz] = CAMP_LAYOUT.fire;
  const [cx, cz] = CAMP_LAYOUT.chair;
  const [tx, tz] = CAMP_LAYOUT.table;
  add(chairGeometry(), cx, cz, Math.atan2(fx - cx, fz - cz));
  add(tableGeometry(), tx, tz, 0.15);
  add(lanternGeometry(), tx + 0.3, tz - 0.05);
  add(fireRingGeometry(), fx, fz);
  add(packGeometry(), CAMP_LAYOUT.pack[0], CAMP_LAYOUT.pack[1], -0.5);

  // Flames and glows don't take lighting.
  const flameMaterial = new THREE.MeshBasicMaterial({ color: 0xff8a20, transparent: true, opacity: 0.92 });
  const coreMaterial = new THREE.MeshBasicMaterial({ color: 0xffd060 });
  const glassMaterial = new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false });
  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.ConeGeometry(0.12 - i * 0.015, 0.55 - i * 0.07, 7);
    geometries.push(g);
    const flame = new THREE.Mesh(g, i === 3 ? coreMaterial : flameMaterial);
    const a = i * 2.1;
    flame.position.set(fx + Math.cos(a) * (i === 3 ? 0 : 0.07), 0.35, fz + Math.sin(a) * (i === 3 ? 0 : 0.07));
    group.add(flame);
    flames.push(flame);
  }
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10), glassMaterial);
  geometries.push(lanternGlass.geometry);
  lanternGlass.position.set(tx + 0.3, 0.86, tz - 0.05);
  group.add(lanternGlass);
  const light = new THREE.PointLight(0xff9a40, 0, 10, 1.6);
  light.position.set(fx, 0.8, fz);
  group.add(light);
  return {
    group,
    update(time, night, reducedMotion) {
      flames.forEach((flame, i) => {
        const f = reducedMotion ? 1 : 0.85 + 0.2 * Math.sin(time * (9 + i * 2.3) + i) * Math.sin(time * 5.7 + i * 1.7);
        flame.scale.set(1, f, 1);
        flame.position.y = 0.28 + 0.27 * f * (1 - i * 0.12);
      });
      const flicker = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 13) * Math.sin(time * 7.1);
      light.intensity = (1.5 + night * 13) * flicker;
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      flameMaterial.dispose(); coreMaterial.dispose(); glassMaterial.dispose();
      light.dispose();
    },
  };
}

// Dev-only close-up viewer for models: /lab.html?scene=characters|buildings|trees|props
import * as THREE from 'three';
import { CharacterFactory } from './characters';
import { BuildingKit } from './render/buildings';
import { treeGeometry, type TreeKind } from './render/props';
import * as props from './render/props';
import { stylize } from './render/shading';
import type { Building, BuildingKind } from './world';

const params = new URLSearchParams(location.search);
const sceneName = params.get('scene') ?? 'characters';
const yaw = Number(params.get('yaw') ?? 0.5);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(devicePixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb6dcf6);
scene.add(new THREE.HemisphereLight(0xbcd8ff, 0x5f7d3c, 0.9));
const sun = new THREE.DirectionalLight(0xfff1d8, 3.3);
sun.position.set(-6, 10, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshLambertMaterial({ color: 0x58a836 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 200);

let distance = 6, focusY = 0.8;
if (sceneName === 'characters') {
  const factory = new CharacterFactory();
  for (let i = 0; i < 7; i++) {
    const rig = factory.create(i, i === 0);
    rig.root.position.set((i - 3) * 1.15, 0, 0);
    rig.root.rotation.y = Number(params.get('face') ?? 0);
    factory.pose(rig, Number(params.get('phase') ?? 0), Number(params.get('stride') ?? 0));
    scene.add(rig.root);
  }
  distance = 9; focusY = 0.8;
} else if (sceneName === 'buildings') {
  const kit = new BuildingKit();
  const kinds: Array<[BuildingKind, boolean]> = params.get('city')
    ? [['house', true], ['house', true], ['inn', true], ['casino', true], ['travel', true], ['trade', true]]
    : [['house', false], ['house', false], ['centre', false], ['shop', false], ['inn', false], ['house', false]];
  const group = new THREE.Group();
  kinds.forEach(([kind, city], i) => {
    const b = { kind, x: (i - 2.5) * 4 + Number(params.get('seed') ?? 0) * 101, z: Number(params.get('seed') ?? 0) * 37, city } as unknown as Building;
    kit.build(b, group, () => 0);
  });
  group.position.set(-Number(params.get('seed') ?? 0) * 101, 0, -Number(params.get('seed') ?? 0) * 37);
  scene.add(group);
  distance = 26; focusY = 1.2;
} else if (sceneName === 'trees') {
  const material = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), {});
  const kinds: TreeKind[] = ['broadleaf', 'pine', 'jungle', 'palm', 'acacia', 'willow', 'snowpine', 'cactus'];
  kinds.forEach((kind, i) => {
    const mesh = new THREE.Mesh(treeGeometry(kind, 3), material);
    mesh.position.set((i - 3.5) * 2.4, 0, 0);
    mesh.castShadow = true;
    scene.add(mesh);
  });
  distance = 22; focusY = 1.4;
} else {
  const material = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), {});
  const list = Object.entries(props).filter(([name]) => name.endsWith('Geometry') && !['treeGeometry', 'tuftGeometry'].includes(name)) as Array<[string, () => THREE.BufferGeometry]>;
  list.forEach(([, make], i) => {
    try {
      const mesh = new THREE.Mesh(make(), material);
      mesh.position.set((i % 6 - 2.5) * 2.2, 0, Math.floor(i / 6) * 2.2 - 2);
      mesh.castShadow = true;
      scene.add(mesh);
    } catch { /* needs args */ }
  });
  distance = 20; focusY = 0.6;
}
distance *= Number(params.get('zoom') ?? 1);
camera.position.set(Math.sin(yaw) * distance, focusY + distance * 0.45, Math.cos(yaw) * distance);
camera.lookAt(0, focusY, 0);
renderer.render(scene, camera);
(window as unknown as { ready: boolean }).ready = true;

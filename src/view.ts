import * as THREE from 'three';
import { CHUNK_SIZE, type Building, type Tile, World } from './world';

const palette: Record<Tile['kind'], number> = {
  water: 0x3d87b5,
  grass: 0x5ca54b,
  ground: 0x84af67,
  road: 0xb5a378,
  bridge: 0x93785b,
  plaza: 0xd0c39c,
};

interface ChunkView {
  group: THREE.Group;
  terrain: THREE.BufferGeometry;
  instances: THREE.InstancedMesh[];
}

export class WorldView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera();
  readonly renderer: THREE.WebGLRenderer;
  readonly player = new THREE.Group();
  private readonly surfBoard = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.75), new THREE.MeshLambertMaterial({ color: 0xd1a96d }));
  private readonly chunks = new Map<string, ChunkView>();
  private readonly queued = new Set<string>();
  private readonly queue: Array<[number, number]> = [];
  private readonly groundMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly grassGeometry = new THREE.ConeGeometry(0.12, 0.45, 4);
  private readonly grassMaterial = new THREE.MeshLambertMaterial({ color: 0x28743d });
  private readonly treeGeometry = new THREE.ConeGeometry(0.65, 2.4, 6);
  private readonly treeMaterial = new THREE.MeshLambertMaterial({ color: 0x347b44, flatShading: true });
  private readonly trunkGeometry = new THREE.CylinderGeometry(0.12, 0.17, 0.7, 5);
  private readonly trunkMaterial = new THREE.MeshLambertMaterial({ color: 0x6e5139 });
  private readonly buildingMaterials: Record<Building['kind'], THREE.MeshLambertMaterial> = {
    house: new THREE.MeshLambertMaterial({ color: 0xe8dcb8 }),
    centre: new THREE.MeshLambertMaterial({ color: 0xfff1e3 }),
    shop: new THREE.MeshLambertMaterial({ color: 0xf5e8ad }),
  };
  private readonly roofMaterials: Record<Building['kind'], THREE.MeshLambertMaterial> = {
    house: new THREE.MeshLambertMaterial({ color: 0x986955 }),
    centre: new THREE.MeshLambertMaterial({ color: 0xd95059 }),
    shop: new THREE.MeshLambertMaterial({ color: 0x3978b6 }),
  };
  private readonly bodyGeometry = new THREE.BoxGeometry(3, 2.2, 3);
  private readonly roofGeometry = new THREE.ConeGeometry(2.55, 1.25, 4);
  private readonly doorGeometry = new THREE.BoxGeometry(0.8, 1.2, 0.09);
  private readonly doorMaterial = new THREE.MeshLambertMaterial({ color: 0x594331 });
  private readonly npcBodyGeometry = new THREE.CylinderGeometry(0.26, 0.3, 0.65, 7);
  private readonly npcHeadGeometry = new THREE.SphereGeometry(0.24, 8, 6);
  private readonly npcSkinMaterial = new THREE.MeshLambertMaterial({ color: 0xe1b894 });
  private readonly npcOutfits = [0x8e5caa, 0x4f9b8d, 0xc27957, 0x5671a6].map((color) => new THREE.MeshLambertMaterial({ color }));
  private readonly world: World;
  private viewHeight = 23;
  private reducedMotion = false;

  constructor(container: HTMLElement, world: World) {
    this.world = world;
    this.scene.background = new THREE.Color(0xa9d6d1);
    this.scene.fog = new THREE.Fog(0xa9d6d1, 65, 105);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x657951, 2.2));
    const sun = new THREE.DirectionalLight(0xfff3cd, 2.2);
    sun.position.set(-15, 25, 11);
    this.scene.add(sun);
    this.createPlayer();
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  private createPlayer(): void {
    const clothes = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.8, 8), new THREE.MeshLambertMaterial({ color: 0x394cbb }));
    clothes.position.y = 0.7;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 7), new THREE.MeshLambertMaterial({ color: 0xf0c69d }));
    head.position.y = 1.28;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xd84045 }));
    cap.position.y = 1.37;
    this.player.add(clothes, head, cap);
    this.surfBoard.position.y = 0.08;
    this.surfBoard.visible = false;
    this.player.add(this.surfBoard);
    this.scene.add(this.player);
  }

  private resize = (): void => {
    const width = this.renderer.domElement.parentElement?.clientWidth ?? window.innerWidth;
    const height = this.renderer.domElement.parentElement?.clientHeight ?? window.innerHeight;
    const aspect = width / Math.max(1, height);
    this.camera.left = -this.viewHeight * aspect / 2;
    this.camera.right = this.viewHeight * aspect / 2;
    this.camera.top = this.viewHeight / 2;
    this.camera.bottom = -this.viewHeight / 2;
    this.camera.near = 0.1;
    this.camera.far = 150;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  setZoom(height: number): void {
    this.viewHeight = Math.max(16, Math.min(35, height));
    this.resize();
  }

  setReducedMotion(enabled: boolean): void { this.reducedMotion = enabled; }

  private makeBuilding(building: Building, group: THREE.Group): void {
    const body = new THREE.Mesh(this.bodyGeometry, this.buildingMaterials[building.kind]);
    body.position.set(building.x + 0.5, 1.1, building.z + 0.5);
    group.add(body);
    const roof = new THREE.Mesh(this.roofGeometry, this.roofMaterials[building.kind]);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(building.x + 0.5, 2.7, building.z + 0.5);
    group.add(roof);
    const door = new THREE.Mesh(this.doorGeometry, this.doorMaterial);
    door.position.set(building.x + 0.5, 0.65, building.z + 2.045);
    group.add(door);
    if (building.kind === 'house') {
      const outfit = this.npcOutfits[Math.abs(building.x * 7 + building.z * 13) % this.npcOutfits.length];
      const body = new THREE.Mesh(this.npcBodyGeometry, outfit);
      body.position.set(building.x + 0.5, 0.4, building.z + 2.8);
      const head = new THREE.Mesh(this.npcHeadGeometry, this.npcSkinMaterial);
      head.position.set(building.x + 0.5, 0.93, building.z + 2.8);
      group.add(body, head);
    }
  }

  private createChunk(cx: number, cz: number): void {
    const group = new THREE.Group();
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const grass: Array<[number, number]> = [];
    const trees: Array<[number, number]> = [];
    const visitedBuildings = new Set<string>();
    const color = new THREE.Color();
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const x = cx * CHUNK_SIZE + lx;
        const z = cz * CHUNK_SIZE + lz;
        const tile = this.world.tile(x, z);
        const y = tile.kind === 'water' ? -0.13 : 0;
        const index = positions.length / 3;
        positions.push(x, y, z, x + 1, y, z, x + 1, y, z + 1, x, y, z + 1);
        indices.push(index, index + 2, index + 1, index, index + 3, index + 2);
        color.setHex(palette[tile.kind]);
        if (tile.biome === 'hills' && tile.kind === 'ground') color.multiplyScalar(0.85);
        if (tile.biome === 'wetland' && tile.kind === 'ground') color.multiplyScalar(0.78);
        color.multiplyScalar(tile.shade);
        for (let vertex = 0; vertex < 4; vertex++) colors.push(color.r, color.g, color.b);
        if (tile.kind === 'grass' && (x + z) % 2 === 0) grass.push([x + 0.5, z + 0.5]);
        if (tile.tree) trees.push([x + 0.5, z + 0.5]);
        if (tile.building) {
          const key = `${tile.building.x},${tile.building.z}`;
          if (!visitedBuildings.has(key) && x === tile.building.x && z === tile.building.z) {
            this.makeBuilding(tile.building, group);
            visitedBuildings.add(key);
          }
        }
      }
    }
    const terrain = new THREE.BufferGeometry();
    terrain.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    terrain.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    terrain.setIndex(indices);
    terrain.computeBoundingSphere();
    group.add(new THREE.Mesh(terrain, this.groundMaterial));
    const instances: THREE.InstancedMesh[] = [];
    const transform = new THREE.Object3D();
    const addInstances = (locations: Array<[number, number]>, geometry: THREE.BufferGeometry, material: THREE.Material, height: number): void => {
      if (!locations.length) return;
      const mesh = new THREE.InstancedMesh(geometry, material, locations.length);
      locations.forEach(([x, z], i) => {
        transform.position.set(x, height, z);
        transform.rotation.y = (x * 17 + z * 11) % (Math.PI * 2);
        transform.scale.setScalar(0.8 + ((x * 7 + z * 13) % 5) * 0.06);
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      group.add(mesh);
      instances.push(mesh);
    };
    addInstances(grass, this.grassGeometry, this.grassMaterial, 0.22);
    addInstances(trees, this.treeGeometry, this.treeMaterial, 1.65);
    addInstances(trees, this.trunkGeometry, this.trunkMaterial, 0.4);
    this.scene.add(group);
    this.chunks.set(`${cx},${cz}`, { group, terrain, instances });
  }

  update(x: number, z: number, dt: number): void {
    this.surfBoard.visible = this.world.tile(Math.floor(x), Math.floor(z)).kind === 'water';
    this.player.position.set(x, this.surfBoard.visible ? 0.18 : 0, z);
    const target = new THREE.Vector3(x, 0, z);
    const cameraTarget = new THREE.Vector3(x, 29, z + 18);
    this.camera.position.lerp(cameraTarget, this.reducedMotion ? 1 : Math.min(1, dt * 7));
    this.camera.lookAt(target);
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const needed = new Set<string>();
    const requested: Array<[number, number, number]> = [];
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const qx = cx + dx;
        const qz = cz + dz;
        const key = `${qx},${qz}`;
        needed.add(key);
        if (!this.chunks.has(key) && !this.queued.has(key)) requested.push([qx, qz, dx * dx + dz * dz]);
      }
    }
    requested.sort((a, b) => a[2] - b[2]);
    for (const [qx, qz] of requested) {
      this.queue.push([qx, qz]);
      this.queued.add(`${qx},${qz}`);
    }
    let generated = 0;
    while (this.queue.length && generated < 2) {
      const [qx, qz] = this.queue.shift()!;
      const key = `${qx},${qz}`;
      this.queued.delete(key);
      if (!needed.has(key) || this.chunks.has(key)) continue;
      this.createChunk(qx, qz);
      generated++;
    }
    for (const [key, chunk] of this.chunks) {
      if (needed.has(key)) continue;
      this.scene.remove(chunk.group);
      chunk.terrain.dispose();
      for (const mesh of chunk.instances) mesh.dispose();
      this.chunks.delete(key);
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    window.removeEventListener('resize', this.resize);
    for (const chunk of this.chunks.values()) {
      chunk.terrain.dispose();
      for (const mesh of chunk.instances) mesh.dispose();
    }
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

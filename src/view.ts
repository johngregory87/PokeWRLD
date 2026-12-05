import * as THREE from 'three';
import { CHUNK_SIZE, traderPosition, type Building, type Tile, type TraderSite, World } from './world';
import { roofTexture, serviceBoardTexture, signTexture, terrainAtlas, terrainUvs, wallTexture } from './procedural-textures';
import { CharacterFactory, type CharacterRig } from './characters';
import { InteriorScene, type InteriorInteraction } from './interior';

interface NpcActor { rig: CharacterRig; trader: TraderSite }
interface BoatActor { group: THREE.Group; rig: CharacterRig; x: number; z: number; phase: number }

interface ChunkView {
  group: THREE.Group;
  terrain: THREE.BufferGeometry;
  water?: THREE.BufferGeometry;
  instances: THREE.InstancedMesh[];
  npcs: NpcActor[];
  boats: BoatActor[];
}

export class WorldView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera();
  readonly renderer: THREE.WebGLRenderer;
  readonly player = new THREE.Group();
  private readonly characters = new CharacterFactory();
  private interior: InteriorScene | null = null;
  private playerRig!: CharacterRig;
  private lastPlayerX: number | null = null;
  private lastPlayerZ: number | null = null;
  private playerWalkPhase = 0;
  private cameraYaw = Math.PI;
  private desiredCameraYaw = Math.PI;
  private readonly compassDirection = new THREE.Vector3();
  private npcTime = 0;
  private readonly raft = new THREE.Group();
  private readonly chunks = new Map<string, ChunkView>();
  private readonly queued = new Set<string>();
  private readonly queue: Array<[number, number]> = [];
  private readonly terrainTexture = terrainAtlas();
  private readonly groundMaterial = new THREE.MeshLambertMaterial({ map: this.terrainTexture, vertexColors: true, side: THREE.DoubleSide });
  private readonly waveMaterial = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vWorld; void main(){ vWorld=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform float time; varying vec2 vWorld; void main(){ float a=sin(vWorld.x*1.6+vWorld.y*.7+time*1.2); float b=sin(vWorld.y*2.2-vWorld.x*.35-time*.8); float shimmer=smoothstep(1.28,1.85,a+b); gl_FragColor=vec4(.75,.95,1.0,shimmer*.27); }',
  });
  private readonly grassGeometry = new THREE.ConeGeometry(0.19, 0.58, 5);
  private readonly grassMaterial = new THREE.MeshLambertMaterial({ color: 0x3d8c45, flatShading: true });
  private readonly dryGrassMaterial = new THREE.MeshLambertMaterial({ color: 0x9d9960, flatShading: true });
  private readonly frostGrassMaterial = new THREE.MeshLambertMaterial({ color: 0x9eb8ae, flatShading: true });
  private readonly treeGeometry = new THREE.ConeGeometry(0.78, 1.7, 7);
  private readonly treeUpperGeometry = new THREE.ConeGeometry(0.56, 1.5, 7);
  private readonly roundTreeGeometry = new THREE.IcosahedronGeometry(0.91, 1);
  private readonly treeMaterial = new THREE.MeshLambertMaterial({ color: 0x397c4d, flatShading: true });
  private readonly treeLightMaterial = new THREE.MeshLambertMaterial({ color: 0x55a05a, flatShading: true });
  private readonly trunkGeometry = new THREE.CylinderGeometry(0.12, 0.17, 0.7, 5);
  private readonly trunkMaterial = new THREE.MeshLambertMaterial({ color: 0x6e5139 });
  private readonly rockGeometry = new THREE.DodecahedronGeometry(0.65, 0);
  private readonly rockMaterial = new THREE.MeshLambertMaterial({ color: 0x747d79, flatShading: true });
  private readonly cactusGeometry = new THREE.CylinderGeometry(0.16, 0.22, 1.4, 6);
  private readonly cactusMaterial = new THREE.MeshLambertMaterial({ color: 0x47866a, flatShading: true });
  private readonly boatHullGeometry = new THREE.BoxGeometry(1.18, 0.28, 1.75);
  private readonly boatBowGeometry = new THREE.ConeGeometry(0.59, 0.72, 4);
  private readonly boatSeatGeometry = new THREE.BoxGeometry(1.15, 0.09, 0.35);
  private readonly boatOarGeometry = new THREE.CylinderGeometry(0.035, 0.035, 1.65, 5);
  private readonly boatMaterials = [0x9e6045, 0x477ab0, 0x6a9c72].map((color) => new THREE.MeshLambertMaterial({ color, flatShading: true }));
  private readonly boatWoodMaterial = new THREE.MeshLambertMaterial({ color: 0xc69a68, flatShading: true });
  private readonly wallTextures = { house: wallTexture('house'), centre: wallTexture('centre'), shop: wallTexture('shop') };
  private readonly buildingMaterials: Record<Building['kind'], THREE.MeshLambertMaterial> = {
    house: new THREE.MeshLambertMaterial({ map: this.wallTextures.house }),
    centre: new THREE.MeshLambertMaterial({ map: this.wallTextures.centre }),
    shop: new THREE.MeshLambertMaterial({ map: this.wallTextures.shop }),
  };
  private readonly roofMap = roofTexture();
  private readonly roofMaterials: Record<Building['kind'], THREE.MeshLambertMaterial> = {
    house: new THREE.MeshLambertMaterial({ color: 0xa66750, map: this.roofMap, flatShading: true }),
    centre: new THREE.MeshLambertMaterial({ color: 0xe75f68, map: this.roofMap, flatShading: true }),
    shop: new THREE.MeshLambertMaterial({ color: 0x448fc6, map: this.roofMap, flatShading: true }),
  };
  private readonly bodyGeometry = new THREE.BoxGeometry(3, 2.2, 3);
  private readonly roofGeometry = new THREE.ConeGeometry(2.55, 1.25, 4);
  private readonly foundationGeometry = new THREE.BoxGeometry(3.55, 0.16, 3.55);
  private readonly foundationMaterial = new THREE.MeshLambertMaterial({ color: 0x8f8c75 });
  private readonly doorGeometry = new THREE.BoxGeometry(0.8, 1.2, 0.09);
  private readonly doorMaterial = new THREE.MeshLambertMaterial({ color: 0x594331 });
  private readonly doorKnobGeometry = new THREE.SphereGeometry(0.055, 6, 4);
  private readonly doorKnobMaterial = new THREE.MeshLambertMaterial({ color: 0xf5d17a });
  private readonly signGeometry = new THREE.PlaneGeometry(1.22, 0.8);
  private readonly signTextures = { centre: signTexture('centre'), shop: signTexture('shop') };
  private readonly signMaterials = {
    centre: new THREE.MeshBasicMaterial({ map: this.signTextures.centre, side: THREE.DoubleSide }),
    shop: new THREE.MeshBasicMaterial({ map: this.signTextures.shop, side: THREE.DoubleSide }),
  };
  private readonly serviceBoardTextures = { centre: serviceBoardTexture('centre'), shop: serviceBoardTexture('shop') };
  private readonly serviceBoardMaterials = {
    centre: new THREE.MeshBasicMaterial({ map: this.serviceBoardTextures.centre, side: THREE.DoubleSide }),
    shop: new THREE.MeshBasicMaterial({ map: this.serviceBoardTextures.shop, side: THREE.DoubleSide }),
  };
  private readonly serviceBoardGeometry = new THREE.PlaneGeometry(2.72, 1.05);
  private readonly serviceBoardFrameGeometry = new THREE.BoxGeometry(2.9, 1.2, 0.12);
  private readonly serviceBoardPostGeometry = new THREE.CylinderGeometry(0.095, 0.12, 1.4, 7);
  private readonly serviceBoardFrameMaterial = new THREE.MeshLambertMaterial({ color: 0xead8ab });
  private readonly serviceBoardPostMaterial = new THREE.MeshLambertMaterial({ color: 0x574b3e });
  private readonly world: World;
  private viewHeight = 23;
  private reducedMotion = false;

  constructor(container: HTMLElement, world: World) {
    this.world = world;
    this.scene.background = new THREE.Color(0xb4d9d8);
    this.scene.fog = new THREE.Fog(0xb4d9d8, 65, 105);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 700 ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.35;
    container.appendChild(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight(0xfff9e9, 0x648473, 2.1));
    const sun = new THREE.DirectionalLight(0xffe7b6, 2.4);
    sun.position.set(-15, 25, 11);
    this.scene.add(sun);
    this.createPlayer();
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  private createPlayer(): void {
    this.playerRig = this.characters.create(0, true);
    this.playerRig.root.scale.setScalar(1.08);
    this.playerRig.root.rotation.y = Math.PI;
    this.player.add(this.playerRig.root);
    const logMaterials = [0xb98555, 0xc89762, 0xa97748].map((color) => new THREE.MeshLambertMaterial({ color, flatShading: true }));
    for (let i = 0; i < 5; i++) {
      const log = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.16, 1.25), logMaterials[i % logMaterials.length]);
      log.position.set((i - 2) * 0.28, 0.05, 0);
      this.raft.add(log);
    }
    const bindingMaterial = new THREE.MeshLambertMaterial({ color: 0x684a34 });
    for (const z of [-0.42, 0.42]) {
      const binding = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.06, 0.075), bindingMaterial);
      binding.position.set(0, 0.15, z);
      this.raft.add(binding);
    }
    this.raft.visible = false;
    this.player.add(this.raft);
    this.scene.add(this.player);
  }

  private resize = (): void => {
    const width = this.renderer.domElement.parentElement?.clientWidth ?? window.innerWidth;
    const height = this.renderer.domElement.parentElement?.clientHeight ?? window.innerHeight;
    const aspect = width / Math.max(1, height);
    const viewSpan = this.interior ? Math.min(this.viewHeight, 15) : this.viewHeight;
    this.camera.left = -viewSpan * aspect / 2;
    this.camera.right = viewSpan * aspect / 2;
    this.camera.top = viewSpan / 2;
    this.camera.bottom = -viewSpan / 2;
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

  setFacing(heading: number, snap = false): void {
    this.playerRig.root.rotation.y = heading;
    this.desiredCameraYaw = heading;
    if (snap) {
      this.cameraYaw = heading;
      this.lastPlayerX = null;
      this.lastPlayerZ = null;
    }
  }

  compassRotation(): number {
    this.camera.getWorldDirection(this.compassDirection);
    return Math.atan2(this.compassDirection.x, this.compassDirection.z) - Math.PI;
  }

  enterBuilding(building: Building): void {
    this.exitBuilding();
    this.interior = new InteriorScene(building, this.characters);
    for (const chunk of this.chunks.values()) chunk.group.visible = false;
    this.scene.add(this.interior.group);
    this.scene.background = new THREE.Color(0x353d49);
    this.scene.fog = null;
    this.raft.visible = false;
    this.lastPlayerX = null;
    this.lastPlayerZ = null;
    this.resize();
  }

  exitBuilding(): void {
    if (!this.interior) return;
    this.scene.remove(this.interior.group);
    this.interior.dispose();
    this.interior = null;
    for (const chunk of this.chunks.values()) chunk.group.visible = true;
    this.scene.background = new THREE.Color(0xb4d9d8);
    this.scene.fog = new THREE.Fog(0xb4d9d8, 65, 105);
    this.lastPlayerX = null;
    this.lastPlayerZ = null;
    this.resize();
  }

  canWalkInside(x: number, z: number): boolean { return this.interior?.canWalk(x, z) ?? false; }
  interiorInteractionAt(x: number, z: number): InteriorInteraction { return this.interior?.interactionAt(x, z) ?? null; }

  updateInterior(x: number, z: number, dt: number): void {
    if (!this.interior) return;
    this.player.position.set(x, 0, z);
    const dx = this.lastPlayerX === null ? 0 : x - this.lastPlayerX;
    const dz = this.lastPlayerZ === null ? 0 : z - this.lastPlayerZ;
    const distance = Math.hypot(dx, dz);
    const walking = distance > 0.001 && distance <= dt * 10 + 0.05;
    if (walking) {
      this.playerWalkPhase += distance * 11;
    }
    this.characters.pose(this.playerRig, this.playerWalkPhase, walking && !this.reducedMotion ? 1 : 0);
    this.lastPlayerX = x;
    this.lastPlayerZ = z;
    const focusX = x * 0.35;
    const focusZ = z * 0.18;
    this.camera.position.set(focusX, 13, focusZ + 9);
    this.camera.lookAt(focusX, 0, focusZ);
    this.renderer.render(this.scene, this.camera);
  }

  private makeBuilding(building: Building, group: THREE.Group): void {
    const height = building.kind === 'house' ? 2.15 + Math.abs(building.x * 11 + building.z * 7) % 3 * 0.17 : 2.3;
    const foundation = new THREE.Mesh(this.foundationGeometry, this.foundationMaterial);
    foundation.position.set(building.x + 0.5, 0.07, building.z + 0.5);
    group.add(foundation);
    const body = new THREE.Mesh(this.bodyGeometry, this.buildingMaterials[building.kind]);
    body.scale.y = height / 2.2;
    body.position.set(building.x + 0.5, height / 2 + 0.16, building.z + 0.5);
    group.add(body);
    const roof = new THREE.Mesh(this.roofGeometry, this.roofMaterials[building.kind]);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(building.x + 0.5, height + 0.74, building.z + 0.5);
    group.add(roof);
    const door = new THREE.Mesh(this.doorGeometry, this.doorMaterial);
    door.position.set(building.x + 0.5, 0.75, building.z + 2.045);
    group.add(door);
    const knob = new THREE.Mesh(this.doorKnobGeometry, this.doorKnobMaterial);
    knob.position.set(building.x + 0.76, 0.76, building.z + 2.11);
    group.add(knob);
    if (building.kind !== 'house') {
      const sign = new THREE.Mesh(this.signGeometry, this.signMaterials[building.kind]);
      sign.position.set(building.x + 0.5, height - 0.32, building.z + 2.09);
      group.add(sign);
      const boardX = building.x + 0.5 + (building.kind === 'centre' ? 2.2 : -2.2);
      const boardZ = building.z + 3.35;
      const post = new THREE.Mesh(this.serviceBoardPostGeometry, this.serviceBoardPostMaterial);
      post.position.set(boardX, 0.7, boardZ);
      group.add(post);
      const board = new THREE.Group();
      board.position.set(boardX, 1.45, boardZ);
      board.rotation.x = -0.45;
      board.add(new THREE.Mesh(this.serviceBoardFrameGeometry, this.serviceBoardFrameMaterial));
      const label = new THREE.Mesh(this.serviceBoardGeometry, this.serviceBoardMaterials[building.kind]);
      label.position.z = 0.068;
      board.add(label);
      group.add(board);
    }
  }

  private createChunk(cx: number, cz: number): void {
    const group = new THREE.Group();
    const boats: BoatActor[] = [];
    const boatSite = this.world.boatInChunk(cx, cz);
    if (boatSite) {
      const boat = new THREE.Group();
      boat.rotation.y = boatSite.heading;
      const hullMaterial = this.boatMaterials[boatSite.variant];
      const hull = new THREE.Mesh(this.boatHullGeometry, hullMaterial);
      hull.position.y = 0.1;
      boat.add(hull);
      for (const direction of [-1, 1]) {
        const bow = new THREE.Mesh(this.boatBowGeometry, hullMaterial);
        bow.rotation.x = direction * Math.PI / 2;
        bow.position.set(0, 0.1, direction * 1.06);
        boat.add(bow);
      }
      const seat = new THREE.Mesh(this.boatSeatGeometry, this.boatWoodMaterial);
      seat.position.set(0, 0.29, 0.2);
      boat.add(seat);
      const oar = new THREE.Mesh(this.boatOarGeometry, this.boatWoodMaterial);
      oar.rotation.z = Math.PI / 2;
      oar.position.set(0.12, 0.35, -0.42);
      boat.add(oar);
      const rig = this.characters.create(1 + boatSite.variant);
      rig.root.scale.setScalar(0.67);
      rig.root.position.set(0, 0.32, 0.2);
      boat.add(rig.root);
      boat.position.set(boatSite.x, 0.02, boatSite.z);
      group.add(boat);
      boats.push({ group: boat, rig, x: boatSite.x, z: boatSite.z, phase: boatSite.heading });
    }
    const positions: number[] = [];
    const colors: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const waterPositions: number[] = [];
    const waterIndices: number[] = [];
    const grass: Array<[number, number]> = [];
    const dryGrass: Array<[number, number]> = [];
    const frostGrass: Array<[number, number]> = [];
    const pines: Array<[number, number]> = [];
    const roundTrees: Array<[number, number]> = [];
    const rocks: Array<[number, number]> = [];
    const cacti: Array<[number, number]> = [];
    const npcs: NpcActor[] = [];
    const visitedBuildings = new Set<string>();
    const color = new THREE.Color();
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const x = cx * CHUNK_SIZE + lx;
        const z = cz * CHUNK_SIZE + lz;
        const tile = this.world.tile(x, z);
        if (tile.settlement && x === tile.settlement.x && z === tile.settlement.z) {
          for (const trader of this.world.traders(tile.settlement)) {
            const rig = this.characters.create(1 + Math.abs(trader.x * 11 + trader.z * 7 + trader.index * 3) % 5);
            rig.root.scale.setScalar(1.04);
            group.add(rig.root);
            npcs.push({ rig, trader });
          }
        }
        const y = tile.kind === 'water' ? -0.13 : 0;
        const index = positions.length / 3;
        positions.push(x, y, z, x + 1, y, z, x + 1, y, z + 1, x, y, z + 1);
        indices.push(index, index + 2, index + 1, index, index + 3, index + 2);
        const [u0, v0, u1, v1] = terrainUvs(tile);
        uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
        color.setRGB(1, 1, 1);
        if (tile.biome === 'forest' && tile.kind === 'ground') color.multiplyScalar(0.91);
        if (tile.biome === 'swamp' && tile.kind === 'ground') color.multiplyScalar(0.85);
        color.multiplyScalar(Math.max(0.83, Math.min(1.1, tile.shade)));
        for (let vertex = 0; vertex < 4; vertex++) colors.push(color.r, color.g, color.b);
        if (tile.kind === 'water') {
          const waterIndex = waterPositions.length / 3;
          waterPositions.push(x, -0.115, z, x + 1, -0.115, z, x + 1, -0.115, z + 1, x, -0.115, z + 1);
          waterIndices.push(waterIndex, waterIndex + 2, waterIndex + 1, waterIndex, waterIndex + 3, waterIndex + 2);
        }
        if (tile.kind === 'grass' && (x + z) % 2 === 0) {
          const tufts = ['desert', 'savanna', 'coast'].includes(tile.biome) ? dryGrass : tile.biome === 'tundra' ? frostGrass : grass;
          tufts.push([x + 0.3, z + 0.38], [x + 0.69, z + 0.68]);
        }
        if (tile.tree) (['mountain', 'tundra', 'forest'].includes(tile.biome) || (x * 13 + z * 17) % 3 === 0 ? pines : roundTrees).push([x + 0.5, z + 0.5]);
        if (!tile.settlement && tile.kind === 'ground') {
          const detailRoll = Math.abs(Math.sin(x * 127.1 + z * 311.7) * 43758.5453) % 1;
          if (tile.biome === 'mountain' && detailRoll < 0.13) rocks.push([x + 0.5, z + 0.5]);
          if (tile.biome === 'desert' && detailRoll < 0.025) cacti.push([x + 0.5, z + 0.5]);
        }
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
    terrain.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    terrain.setIndex(indices);
    terrain.computeVertexNormals();
    terrain.computeBoundingSphere();
    group.add(new THREE.Mesh(terrain, this.groundMaterial));
    let water: THREE.BufferGeometry | undefined;
    if (waterPositions.length) {
      water = new THREE.BufferGeometry();
      water.setAttribute('position', new THREE.Float32BufferAttribute(waterPositions, 3));
      water.setIndex(waterIndices);
      water.computeBoundingSphere();
      group.add(new THREE.Mesh(water, this.waveMaterial));
    }
    const instances: THREE.InstancedMesh[] = [];
    const transform = new THREE.Object3D();
    const addInstances = (locations: Array<[number, number]>, geometry: THREE.BufferGeometry, material: THREE.Material, height: number): void => {
      if (!locations.length) return;
      const mesh = new THREE.InstancedMesh(geometry, material, locations.length);
      locations.forEach(([x, z], i) => {
        transform.position.set(x, height, z);
        transform.rotation.y = (x * 17 + z * 11) % (Math.PI * 2);
        transform.scale.setScalar(0.78 + Math.abs(Math.floor(x * 7 + z * 13) % 7) * 0.055);
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      group.add(mesh);
      instances.push(mesh);
    };
    addInstances(grass, this.grassGeometry, this.grassMaterial, 0.27);
    addInstances(dryGrass, this.grassGeometry, this.dryGrassMaterial, 0.27);
    addInstances(frostGrass, this.grassGeometry, this.frostGrassMaterial, 0.27);
    addInstances(pines, this.treeGeometry, this.treeMaterial, 1.48);
    addInstances(pines, this.treeUpperGeometry, this.treeLightMaterial, 2.25);
    addInstances(roundTrees, this.roundTreeGeometry, this.treeLightMaterial, 1.9);
    addInstances([...pines, ...roundTrees], this.trunkGeometry, this.trunkMaterial, 0.4);
    addInstances(rocks, this.rockGeometry, this.rockMaterial, 0.43);
    addInstances(cacti, this.cactusGeometry, this.cactusMaterial, 0.75);
    this.scene.add(group);
    this.chunks.set(`${cx},${cz}`, { group, terrain, water, instances, npcs, boats });
  }

  update(x: number, z: number, dt: number, running = false, pauseTraders = false): void {
    if (!this.reducedMotion) this.waveMaterial.uniforms.time.value += dt;
    this.raft.visible = this.world.tile(Math.floor(x), Math.floor(z)).kind === 'water';
    this.player.position.set(x, this.raft.visible ? 0.18 : 0, z);
    const firstFrame = this.lastPlayerX === null;
    const dx = this.lastPlayerX === null ? 0 : x - this.lastPlayerX;
    const dz = this.lastPlayerZ === null ? 0 : z - this.lastPlayerZ;
    const distance = Math.hypot(dx, dz);
    const walking = distance > 0.001 && distance <= dt * 10 + 0.05;
    if (walking) {
      this.playerWalkPhase += distance * 11;
    }
    const turn = Math.atan2(Math.sin(this.desiredCameraYaw - this.cameraYaw), Math.cos(this.desiredCameraYaw - this.cameraYaw));
    this.cameraYaw += turn * (this.reducedMotion ? 1 : 1 - Math.exp(-8 * dt));
    this.characters.pose(this.playerRig, this.playerWalkPhase, walking && !this.raft.visible && !this.reducedMotion ? 1 : 0);
    this.lastPlayerX = x;
    this.lastPlayerZ = z;
    if (!this.reducedMotion && !pauseTraders) {
      const settlement = this.world.settlementNear(x, z);
      const talkingDistance = settlement && this.world.traders(settlement).some((trader) => {
        const position = traderPosition(trader, this.npcTime);
        return Math.hypot(position.x - x, position.z - z) < 2.8;
      });
      if (!talkingDistance) this.npcTime += dt;
    }
    for (const chunk of this.chunks.values()) for (const boat of chunk.boats) {
      const nearby = Math.abs(boat.x - x) < 35 && Math.abs(boat.z - z) < 35;
      boat.group.visible = nearby;
      if (!nearby) continue;
      const phase = this.npcTime * 0.65 + boat.phase;
      boat.group.position.set(boat.x + (this.reducedMotion ? 0 : Math.sin(phase) * 0.12), 0.02 + (this.reducedMotion ? 0 : Math.sin(phase * 1.7) * 0.035), boat.z + (this.reducedMotion ? 0 : Math.cos(phase) * 0.12));
      boat.group.rotation.y = boat.phase + (this.reducedMotion ? 0 : Math.sin(phase * 0.45) * 0.08);
      this.characters.pose(boat.rig, phase, this.reducedMotion ? 0 : 0.18);
    }
    for (const chunk of this.chunks.values()) for (const npc of chunk.npcs) {
      const position = traderPosition(npc.trader, this.npcTime);
      npc.rig.root.visible = Math.abs(position.x - x) < 27 && Math.abs(position.z - z) < 27;
      if (!npc.rig.root.visible) continue;
      npc.rig.root.position.set(position.x, 0, position.z);
      npc.rig.root.rotation.y = position.heading;
      this.characters.pose(npc.rig, this.npcTime * 8 + npc.trader.index, position.walking && !this.reducedMotion ? 0.55 : 0);
    }
    const target = new THREE.Vector3(x, 0, z);
    const cameraHeight = this.reducedMotion || !walking ? 29 : running ? 14.5 : 21;
    const cameraTarget = new THREE.Vector3(x - Math.sin(this.cameraYaw) * 18, cameraHeight, z - Math.cos(this.cameraYaw) * 18);
    if (firstFrame || this.reducedMotion) this.camera.position.copy(cameraTarget);
    else this.camera.position.lerp(cameraTarget, 1 - Math.exp(-7 * dt));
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
      chunk.water?.dispose();
      for (const mesh of chunk.instances) mesh.dispose();
      this.chunks.delete(key);
    }
    this.renderer.render(this.scene, this.camera);
  }

  nearbyTrader(x: number, z: number): TraderSite | null {
    const settlement = this.world.settlementNear(x, z);
    if (!settlement) return null;
    let nearest: TraderSite | null = null;
    let distance = 2.4;
    for (const trader of this.world.traders(settlement)) {
      const position = traderPosition(trader, this.npcTime);
      const current = Math.hypot(position.x - x, position.z - z);
      if (current < distance) { nearest = trader; distance = current; }
    }
    return nearest;
  }

  dispose(): void {
    this.exitBuilding();
    window.removeEventListener('resize', this.resize);
    for (const chunk of this.chunks.values()) {
      chunk.terrain.dispose();
      chunk.water?.dispose();
      for (const mesh of chunk.instances) mesh.dispose();
    }
    this.renderer.dispose();
    this.terrainTexture.dispose();
    this.roofMap.dispose();
    Object.values(this.wallTextures).forEach((texture) => texture.dispose());
    Object.values(this.signTextures).forEach((texture) => texture.dispose());
    Object.values(this.serviceBoardTextures).forEach((texture) => texture.dispose());
    Object.values(this.serviceBoardMaterials).forEach((material) => material.dispose());
    this.serviceBoardGeometry.dispose();
    this.serviceBoardFrameGeometry.dispose();
    this.serviceBoardPostGeometry.dispose();
    this.serviceBoardFrameMaterial.dispose();
    this.serviceBoardPostMaterial.dispose();
    this.waveMaterial.dispose();
    this.boatHullGeometry.dispose();
    this.boatBowGeometry.dispose();
    this.boatSeatGeometry.dispose();
    this.boatOarGeometry.dispose();
    this.boatMaterials.forEach((material) => material.dispose());
    this.boatWoodMaterial.dispose();
    this.characters.dispose();
    this.renderer.domElement.remove();
  }
}

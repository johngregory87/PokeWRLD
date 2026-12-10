import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHUNK_SIZE, traderPosition, type Biome, type Building, type Feature, type TraderSite, World } from './world';
import { CharacterFactory, type CharacterRig } from './characters';
import { InteriorScene, type InteriorInteraction } from './interior';
import { buildTerrain, heightIn, GROUND_COLOURS, TALL_GRASS_COLOURS, WATER_LEVEL, type ChunkTerrain } from './render/terrain';
import { BUILDING_SCALE } from './render/buildings';
import { buildCamp, type CampModel } from './render/camp';
import { buildFishing, type FishingModel } from './render/fishing';
import { trainerFacing } from './trainers';
import { campPad, type Camp } from './camp';
/** People outdoors are drawn a little smaller than the houses' doors. */
const PEOPLE_SCALE = 0.74;
import { graveGeometry, windmillGeometry, windmillSailsGeometry, planterGeometry, benchGeometry, berryBushGeometry, boulderGeometry, cliffGeometry, flowerGeometry, haybaleGeometry, logGeometry, menhirGeometry, mushroomGeometry, pebbleGeometry, reedGeometry, rockGeometry, signpostGeometry, stumpGeometry, treeGeometry, tuftGeometry, wellGeometry, type TreeKind } from './render/props';
import { BuildingKit } from './render/buildings';
import { detailTexture, sharedUniforms, stylize, waterMaterial } from './render/shading';
import { PostFX } from './render/post';
import { lightingFor, Precipitation, type Environment, type Lighting } from './render/sky';
import { hash2 } from './render/noise';

export type GraphicsQuality = 'high' | 'low';

interface NpcActor { rig: CharacterRig; trader: TraderSite }
interface BoatActor { group: THREE.Group; rig: CharacterRig; x: number; z: number; phase: number }

interface ChunkView {
  group: THREE.Group;
  terrain: ChunkTerrain;
  owned: THREE.BufferGeometry[];
  disposables: Array<{ dispose(): void }>;
  instances: THREE.InstancedMesh[];
  npcs: NpcActor[];
  boats: BoatActor[];
  /** Windmill sails, turned every frame. */
  spinners: THREE.Object3D[];
  /** Hidden-item glints in this chunk. */
  glints: Array<{ sprite: THREE.Sprite; key: string; x: number; z: number; aura?: boolean; hidden?: boolean }>;
  /** Route trainers standing in this chunk. */
  trainers: Array<{ rig: CharacterRig; site: { x: number; z: number; facing: number; key: string } }>;
}

const FLOWER_COLOURS = [0xff6f91, 0xffd447, 0xffffff, 0xb48cff, 0xff9a52, 0x7fc8ff];
const HAZE = 0xcfe6e4;

function treeKindFor(biome: Biome, x: number, z: number): TreeKind {
  const roll = hash2(x, z, 611);
  switch (biome) {
    case 'forest': return roll < 0.6 ? 'pine' : 'broadleaf';
    case 'jungle': return roll < 0.72 ? 'jungle' : 'palm';
    case 'mountain': return 'pine';
    case 'tundra': return 'snowpine';
    case 'desert': return 'cactus';
    case 'swamp': return 'willow';
    case 'savanna': return roll < 0.8 ? 'acacia' : 'broadleaf';
    case 'coast': return 'palm';
    case 'grassland': return (x * 13 + z * 17) % 3 === 0 ? 'pine' : 'broadleaf';
    default: return 'broadleaf';
  }
}

export class WorldView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.5, 260);
  readonly renderer: THREE.WebGLRenderer;
  readonly player = new THREE.Group();
  private readonly characters = new CharacterFactory();
  private interior: InteriorScene | null = null;
  private interiorLight: THREE.PointLight | null = null;
  private playerRig!: CharacterRig;
  private lastPlayerX: number | null = null;
  private lastPlayerZ: number | null = null;
  private playerWalkPhase = 0;
  private cameraYaw = Math.PI;
  private desiredCameraYaw = Math.PI;
  private cameraPitch = 0.78;
  private readonly cameraTarget = new THREE.Vector3();
  private readonly compassDirection = new THREE.Vector3();
  private npcTime = 0;
  private readonly raft = new THREE.Group();
  private readonly chunks = new Map<string, ChunkView>();
  private readonly queued = new Set<string>();
  private readonly queue: Array<[number, number]> = [];
  private readonly detail = detailTexture();
  private readonly terrainMaterial = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), { detail: true, clouds: true });
  private readonly waterMat = waterMaterial();
  private readonly grassMaterial = stylize(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { wind: 0.5, push: true, clouds: true });
  private readonly sprigMaterial = stylize(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { wind: 0.9, push: true, clouds: true });
  private readonly treeMaterial = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), { wind: 0.012, clouds: true, cutout: true });
  private readonly propMaterial = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), { clouds: true });
  private readonly woodMaterial = stylize(new THREE.MeshLambertMaterial({ vertexColors: true }), { clouds: true });
  private readonly kit = new BuildingKit();
  private readonly geometry: {
    tuft: THREE.BufferGeometry; sprig: THREE.BufferGeometry; flower: THREE.BufferGeometry; pebble: THREE.BufferGeometry;
    reed: THREE.BufferGeometry; mushroom: THREE.BufferGeometry; rocks: THREE.BufferGeometry[]; trees: Record<TreeKind, THREE.BufferGeometry[]>;
  };
  private readonly boatParts: { hull: THREE.BufferGeometry[]; trim: THREE.BufferGeometry };
  private readonly featureGeometry: Record<Exclude<Feature, 'falls' | 'signpost' | 'windmill' | 'millbase'> | 'planter', THREE.BufferGeometry[]> & { signpost: THREE.BufferGeometry; cliff: THREE.BufferGeometry[]; windmill: THREE.BufferGeometry; sails: THREE.BufferGeometry };
  private readonly cascadeGeometry = new THREE.CylinderGeometry(0.62, 0.75, 2.5, 14, 6, true, -Math.PI * 0.42, Math.PI * 0.84);
  private readonly foamGeometry = new THREE.RingGeometry(0.15, 1.15, 24, 2);
  private readonly signFaceGeometry = new THREE.PlaneGeometry(1.25, 0.36);
  private readonly cascadeMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: sharedUniforms.uTime, uDetail: sharedUniforms.uDetail },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; uniform sampler2D uDetail; varying vec2 vUv;
      void main(){
        float streak = texture2D(uDetail, vec2(vUv.x * 1.6, vUv.y * 0.35 + uTime * 0.55)).r;
        float fine = texture2D(uDetail, vec2(vUv.x * 4.0 + 0.3, vUv.y * 0.8 + uTime * 0.9)).b;
        vec3 water = mix(vec3(0.45, 0.78, 0.92), vec3(0.97, 1.0, 1.0), smoothstep(0.35, 0.75, streak * 0.7 + fine * 0.45));
        float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
        float alpha = edge * (0.72 + 0.25 * streak) * smoothstep(0.0, 0.06, vUv.y);
        gl_FragColor = vec4(water, alpha);
        #include <colorspace_fragment>
      }`,
  });
  private readonly foamMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: sharedUniforms.uTime, uDetail: sharedUniforms.uDetail },
    vertexShader: 'varying vec2 vUv; varying vec3 vPos; void main(){ vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; uniform sampler2D uDetail; varying vec3 vPos;
      void main(){
        float r = length(vPos.xy);
        float churn = texture2D(uDetail, vPos.xy * 0.6 + vec2(uTime * 0.05, -uTime * 0.08)).r;
        float a = smoothstep(1.15, 0.4, r) * (0.55 + 0.45 * churn);
        gl_FragColor = vec4(vec3(1.0), a * 0.85);
        #include <colorspace_fragment>
      }`,
  });
  private readonly hemi: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;
  private readonly post: PostFX;
  private readonly precipitation = new Precipitation();
  private environment: Environment = { hour: 10, weather: 'clear', strength: 0 };
  private lighting: Lighting = lightingFor({ hour: 10, weather: 'clear', strength: 0 });
  private flash = 0;
  private camp: { data: Camp; model: CampModel } | null = null;
  /** True while the trainer sits in the camping chair. */
  sitting = false;
  /** Lost Pokémon from quests, shown as their picture hopping in the grass. */
  private pets = new Map<string, { sprite: THREE.Sprite; x: number; z: number }>();
  private readonly petLoader = new THREE.TextureLoader();
  /** The route trainer who has just spotted you turns to face you. */
  trainerSpotted: string | null = null;
  /** Dev-only camera overrides for screenshots. */
  debugPitch: number | null = null;
  debugDistance: number | null = null;
  private fishing: { model: FishingModel; spot: { x: number; z: number }; bite: boolean } | null = null;
  private readonly raftBait = new THREE.Group();
  private raftBaitBerry!: THREE.Object3D;
  private raftBaitLine!: THREE.BufferAttribute;
  private raftBaitRipple!: THREE.Mesh;

  /** Show (or clear) the player's camp. */
  /** Show the trainer fishing with the float at `spot`, or put the rod away (null). */
  setFishing(spot: { x: number; z: number } | null, bite = false): void {
    if (!spot) {
      if (!this.fishing) return;
      this.playerRig.root.remove(this.fishing.model.rod);
      this.scene.remove(this.fishing.model.scene);
      this.fishing.model.dispose();
      this.fishing = null;
      return;
    }
    if (!this.fishing) {
      const model = buildFishing();
      this.playerRig.root.add(model.rod);
      this.scene.add(model.scene);
      this.fishing = { model, spot, bite };
    }
    this.fishing.spot = spot;
    this.fishing.bite = bite;
  }

  private buildRaftBait(): void {
    // A little peg on the raft's edge with a short line down to a berry on a hook.
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.28, 6), new THREE.MeshLambertMaterial({ color: 0x5a3a22 }));
    peg.position.set(0.66, 0.32, -0.3);
    const berry = new THREE.Group();
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshLambertMaterial({ color: 0xd8457a }));
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 6), new THREE.MeshLambertMaterial({ color: 0x5aa04a }));
    leaf.position.y = 0.075;
    berry.add(fruit, leaf);
    const geometry = new THREE.BufferGeometry();
    this.raftBaitLine = new THREE.BufferAttribute(new Float32Array(6), 3);
    geometry.setAttribute('position', this.raftBaitLine);
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xf2f2ee }));
    line.frustumCulled = false;
    const ring = new THREE.RingGeometry(0.8, 1, 32);
    ring.rotateX(-Math.PI / 2);
    this.raftBaitRipple = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    this.raftBaitBerry = berry;
    this.raftBait.add(peg, berry, line, this.raftBaitRipple);
    this.raftBait.visible = false;
    this.raft.add(this.raftBait);
  }

  /** A berry tied to the edge of the raft, hanging in the water. */
  setBait(on: boolean): void { this.raftBait.visible = on; }

  /** Show these lost Pokémon (key → spot and species); anything not listed is removed. */
  setPets(list: Array<{ key: string; x: number; z: number; speciesId: number }>): void {
    const keep = new Set(list.map((p) => p.key));
    for (const [key, pet] of this.pets) if (!keep.has(key)) {
      this.scene.remove(pet.sprite);
      (pet.sprite.material as THREE.SpriteMaterial).map?.dispose();
      pet.sprite.material.dispose();
      this.pets.delete(key);
    }
    for (const p of list) {
      if (this.pets.has(p.key)) continue;
      const material = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, opacity: 0 });
      const sprite = new THREE.Sprite(material);
      sprite.scale.set(1.1, 1.1, 1);
      sprite.center.set(0.5, 0);
      this.petLoader.load(`${import.meta.env.BASE_URL}sprites/home/${p.speciesId}.webp`, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        material.map = texture;
        material.opacity = 1;
        material.needsUpdate = true;
        const aspect = texture.image.width / texture.image.height;
        sprite.scale.set(1.1 * Math.min(1, aspect), 1.1 / Math.max(1, aspect), 1);
      });
      this.scene.add(sprite);
      this.pets.set(p.key, { sprite, x: p.x + 0.5, z: p.z + 0.5 });
    }
  }

  setCamp(camp: Camp | null): void {
    // Level (or un-level) the ground under the camp and rebuild the terrain there.
    const previous = this.camp?.data ?? null;
    const changed = (previous?.x ?? null) !== (camp?.x ?? null) || (previous?.z ?? null) !== (camp?.z ?? null);
    if (changed) {
      this.world.setPad(camp ? campPad(camp) : null);
      for (const at of [previous, camp]) {
        if (!at) continue;
        const keys = new Set<string>();
        for (const dz of [-10, 0, 10]) for (const dx of [-10, 0, 10]) keys.add(`${Math.floor((at.x + dx) / CHUNK_SIZE)},${Math.floor((at.z + dz) / CHUNK_SIZE)}`);
        for (const key of keys) { const [cx, cz] = key.split(',').map(Number); this.refreshAt(cx * CHUNK_SIZE + 1, cz * CHUNK_SIZE + 1); }
      }
    }
    if (this.camp) {
      this.scene.remove(this.camp.model.group);
      this.camp.model.dispose();
      this.camp = null;
    }
    if (!camp) return;
    const model = buildCamp(this.woodMaterial);
    model.group.position.set(camp.x, this.groundHeight(camp.x, camp.z) - 0.02, camp.z);
    model.group.rotation.y = camp.heading;
    model.group.visible = !this.interior;
    this.scene.add(model.group);
    this.camp = { data: camp, model };
  }

  /** Tells the view whether a berry bush has been picked and not yet regrown. */
  isBushBare: ((x: number, z: number) => boolean) | null = null;
  /** Has this hidden item been picked up already? */
  isItemFound: ((key: string) => boolean) | null = null;
  /** Hidden items only show once the player has an Itemfinder. */
  showItems = false;
  /** Is a legendary waiting at this summit shrine? */
  isLegendAt: ((key: string) => boolean) | null = null;
  private glintMaterial: THREE.SpriteMaterial | null = null;
  private glint(): THREE.SpriteMaterial {
    if (this.glintMaterial) return this.glintMaterial;
    // A four-pointed white star with a warm halo.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const halo = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    halo.addColorStop(0, 'rgba(255,255,230,0.95)');
    halo.addColorStop(0.3, 'rgba(255,236,150,0.45)');
    halo.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(32, 2); ctx.quadraticCurveTo(35, 29, 62, 32); ctx.quadraticCurveTo(35, 35, 32, 62); ctx.quadraticCurveTo(29, 35, 2, 32); ctx.quadraticCurveTo(29, 29, 32, 2);
    ctx.fill();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.glintMaterial = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    return this.glintMaterial;
  }

  /** Remove a picked-up item's glint straight away. */
  hideGlint(key: string): void {
    for (const chunk of this.chunks.values()) for (const g of chunk.glints) if (g.key === key) { g.hidden = true; g.sprite.visible = false; }
  }
  private readonly torch = new THREE.Group();
  /** The torch throws a warm cone of light onto the ground ahead, plus a faint glow around the hand. */
  private readonly torchBeam = new THREE.SpotLight(0xffb060, 0, 16, 0.62, 0.65, 1.2);
  private readonly torchGlow = new THREE.PointLight(0xffa04a, 0, 3.2, 2);
  private readonly torchFlame: THREE.Mesh;
  /** Called when a lightning bolt strikes, so the app can play thunder. */
  onThunder: ((delay: number) => void) | null = null;
  private readonly world: World;
  private viewHeight = 23;
  private reducedMotion = false;
  private quality: GraphicsQuality;
  private width = 1;
  private height = 1;

  constructor(container: HTMLElement, world: World, quality: GraphicsQuality = 'high') {
    this.world = world;
    this.quality = quality;
    sharedUniforms.uDetail.value = this.detail;
    this.waterMat.uniforms.uTime = sharedUniforms.uTime;
    this.waterMat.uniforms.uDetail = sharedUniforms.uDetail;
    this.scene.background = new THREE.Color(HAZE);
    this.scene.fog = new THREE.Fog(HAZE, 55, 120);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.post = new PostFX();

    this.hemi = new THREE.HemisphereLight(0xdff1ff, 0x7a6448, 1.55);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d6, 2.7);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    const variants = (kind: TreeKind, count: number) => Array.from({ length: count }, (_, i) => treeGeometry(kind, i + 1));
    this.geometry = {
      tuft: tuftGeometry(8, 0.95, 0.24, 3),
      sprig: tuftGeometry(5, 0.3, 0.14, 9, 0.7),
      flower: flowerGeometry(),
      pebble: pebbleGeometry(),
      reed: reedGeometry(),
      mushroom: mushroomGeometry(),
      rocks: [rockGeometry(11), rockGeometry(23), rockGeometry(37)],
      trees: {
        broadleaf: variants('broadleaf', 3), pine: variants('pine', 2), snowpine: variants('snowpine', 2), palm: variants('palm', 3),
        acacia: variants('acacia', 2), willow: variants('willow', 2), cactus: variants('cactus', 3), jungle: variants('jungle', 2),
      },
    };
    this.boatParts = this.makeBoatParts();
    this.featureGeometry = {
      boulder: [boulderGeometry(3), boulderGeometry(8), boulderGeometry(13)],
      log: [logGeometry()], stump: [stumpGeometry()], berry: [berryBushGeometry(), berryBushGeometry(false)], haybale: [haybaleGeometry()],
      menhir: [menhirGeometry(5), menhirGeometry(9)], bench: [benchGeometry()], well: [wellGeometry()], planter: [planterGeometry()],
      signpost: signpostGeometry(), cliff: [cliffGeometry(41), cliffGeometry(77)],
      grave: [graveGeometry(0), graveGeometry(1), graveGeometry(2)], windmill: windmillGeometry(), sails: windmillSailsGeometry(),
    };
    this.scene.add(this.precipitation.object);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.55, 6), new THREE.MeshLambertMaterial({ color: 0x6e4a2e }));
    stick.position.y = 0.2;
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.14, 7), new THREE.MeshLambertMaterial({ color: 0x8a6a4a }));
    wrap.position.y = 0.47;
    this.torchFlame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 7), new THREE.MeshBasicMaterial({ color: 0xffb040, toneMapped: false }));
    this.torchFlame.position.y = 0.66;
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), new THREE.MeshBasicMaterial({ color: 0xfff2b0, toneMapped: false }));
    core.position.y = 0.61;
    const glowSprite = new THREE.Sprite(this.kit.haloMaterial.clone());
    glowSprite.material.opacity = 0.9;
    glowSprite.position.y = 0.66;
    glowSprite.scale.setScalar(1.4);
    this.torch.add(stick, wrap, this.torchFlame, core, glowSprite);
    this.torch.rotation.x = 0.35;
    this.torch.visible = false;
    this.applyQuality();
    this.createPlayer();
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  private makeBoatParts(): { hull: THREE.BufferGeometry[]; trim: THREE.BufferGeometry } {
    const colourise = (g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry => {
      const geo = g.index ? g.toNonIndexed() : g;
      geo.deleteAttribute('uv');
      const c = new THREE.Color(hex);
      const n = geo.getAttribute('position').count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return geo;
    };
    const hullShape = (hex: number) => {
      const hull = new THREE.CylinderGeometry(0.62, 0.45, 0.42, 10, 1, false);
      hull.scale(1, 1, 1.85);
      hull.translate(0, 0.12, 0);
      const rim = new THREE.TorusGeometry(0.6, 0.06, 5, 16);
      rim.rotateX(Math.PI / 2); rim.scale(1, 1, 1.85); rim.translate(0, 0.33, 0);
      const inner = new THREE.CylinderGeometry(0.55, 0.42, 0.05, 10);
      inner.scale(1, 1, 1.8); inner.translate(0, 0.25, 0);
      return mergeGeometries([colourise(hull, hex), colourise(rim, 0xf6f0e2), colourise(inner, 0xb68a5c)])!;
    };
    const trim = mergeGeometries([
      colourise(new THREE.BoxGeometry(1.0, 0.07, 0.3).translate(0, 0.34, 0.25), 0xc69a68),
      colourise(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 5).rotateZ(Math.PI / 2.4).translate(0.15, 0.45, -0.3), 0xc69a68),
    ])!;
    return { hull: [hullShape(0xd0583f), hullShape(0x3f74b8), hullShape(0x5a9a68)], trim };
  }

  private createPlayer(): void {
    this.playerRig = this.characters.create(0, true);
    this.torch.position.set(0.09, -0.4, 0.06);
    this.playerRig.rightArm.add(this.torch);
    // Beam and glow ride on the trainer's body, so they turn with them.
    this.torchBeam.position.set(0.35, 1.5, 0.35);
    this.torchBeam.target.position.set(0.2, 0, 4.2);
    this.torchBeam.shadow.mapSize.set(512, 512);
    this.torchBeam.shadow.bias = -0.002;
    this.torchBeam.shadow.camera.near = 0.3;
    this.playerRig.root.add(this.torchBeam, this.torchBeam.target);
    this.torchGlow.position.set(0.3, 1.25, 0.35);
    this.playerRig.root.add(this.torchGlow);
    this.playerRig.root.rotation.y = Math.PI;
    this.playerRig.root.scale.setScalar(PEOPLE_SCALE);
    this.player.add(this.playerRig.root);
    const logGeo: THREE.BufferGeometry[] = [];
    const tones = [0xb98555, 0xc89762, 0xa97748];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.CylinderGeometry(0.15, 0.15, 1.35, 7);
      g.rotateX(Math.PI / 2);
      g.translate((i - 2) * 0.29, 0.06, 0);
      logGeo.push(this.tint(g, tones[i % 3]));
    }
    for (const z of [-0.45, 0.45]) logGeo.push(this.tint(new THREE.BoxGeometry(1.55, 0.07, 0.09).translate(0, 0.22, z), 0x684a34));
    const raftMesh = new THREE.Mesh(mergeGeometries(logGeo)!, this.woodMaterial);
    raftMesh.castShadow = true;
    this.raft.add(raftMesh);
    this.raft.visible = false;
    this.player.add(this.raft);
    this.buildRaftBait();
    this.scene.add(this.player);
  }

  private tint(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
    const geo = g.index ? g.toNonIndexed() : g;
    if (geo.getAttribute('uv')) geo.deleteAttribute('uv');
    const c = new THREE.Color(hex);
    const n = geo.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const f = 0.94 + ((i / 3 | 0) % 5) * 0.03; arr[i * 3] = c.r * f; arr[i * 3 + 1] = c.g * f; arr[i * 3 + 2] = c.b * f; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  }

  private applyQuality(): void {
    const high = this.quality === 'high';
    const small = window.innerWidth < 700;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, high ? (small ? 2 : 1.75) : 1));
    this.renderer.shadowMap.enabled = high;
    this.sun.castShadow = high;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.renderer.shadowMap.needsUpdate = true;
    // Materials must recompile when shadows toggle.
    for (const m of [this.terrainMaterial, this.grassMaterial, this.sprigMaterial, this.treeMaterial, this.propMaterial, this.woodMaterial, this.kit.bodyMaterial, this.kit.lampMaterial]) m.needsUpdate = true;
  }

  setQuality(quality: GraphicsQuality): void {
    if (quality === this.quality) return;
    this.quality = quality;
    this.applyQuality();
    this.resize();
    // Rebuild chunks so scenery density matches the new setting.
    for (const key of [...this.chunks.keys()]) this.dropChunk(key);
  }

  private resize = (): void => {
    const width = this.renderer.domElement.parentElement?.clientWidth ?? window.innerWidth;
    const height = this.renderer.domElement.parentElement?.clientHeight ?? window.innerHeight;
    this.width = width; this.height = height;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.fov = width < height ? 42 : 32;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.post.setSize(width, height, this.renderer.getPixelRatio());
  };

  private distance(): number {
    const span = this.interior ? Math.min(this.viewHeight, 15) : this.viewHeight;
    const aspect = this.width / Math.max(1, this.height);
    // Keep a similar amount of world visible on portrait screens.
    const portraitBoost = aspect < 1 ? 1 / Math.max(0.6, aspect) * 0.75 : 1;
    return span * portraitBoost / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
  }

  setZoom(height: number): void {
    this.viewHeight = Math.max(12, Math.min(35, height));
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
    // Rooms are modelled at a cosier scale than the town, so the trainer is drawn larger inside.
    this.exitBuilding();
    this.playerRig.root.scale.setScalar(building.kind === 'tent' ? 0.95 : 1.22);
    this.interior = new InteriorScene(building, this.characters);
    for (const chunk of this.chunks.values()) chunk.group.visible = false;
    if (this.camp) this.camp.model.group.visible = false;
    this.scene.add(this.interior.group);
    this.precipitation.object.visible = false;
    this.torch.visible = false;
    this.torchBeam.intensity = 0;
    this.torchGlow.intensity = 0;
    this.renderer.toneMappingExposure = 1.08;
    sharedUniforms.uCloudStrength.value = 0;
    this.interiorLight = new THREE.PointLight(0xffe1b0, 18, 14, 1.6);
    this.interiorLight.position.set(0, 3.2, 0.5);
    this.scene.add(this.interiorLight);
    this.scene.background = new THREE.Color(0x2a2430);
    this.scene.fog = null;
    // Warm daylight through the windows with softer fill, so furniture casts readable shadows.
    this.hemi.intensity = 0.95;
    this.hemi.color.setHex(0xfff1dc);
    this.hemi.groundColor.setHex(0x8a6a50);
    this.sun.intensity = 2.1;
    this.sun.color.setHex(0xfff0d6);
    this.post.setLook(0.18, 0);
    this.raft.visible = false;
    this.lastPlayerX = null;
    this.lastPlayerZ = null;
    this.resize();
  }

  exitBuilding(): void {
    if (!this.interior) return;
    this.playerRig.root.scale.setScalar(PEOPLE_SCALE);
    this.scene.remove(this.interior.group);
    this.interior.dispose();
    this.interior = null;
    if (this.interiorLight) { this.scene.remove(this.interiorLight); this.interiorLight.dispose(); this.interiorLight = null; }
    for (const chunk of this.chunks.values()) chunk.group.visible = true;
    if (this.camp) this.camp.model.group.visible = true;
    this.precipitation.object.visible = true;
    this.scene.background = new THREE.Color(HAZE);
    this.scene.fog = new THREE.Fog(HAZE, 55, 120);
    this.hemi.intensity = 1.55;
    this.sun.intensity = 2.7;
    this.lastPlayerX = null;
    this.lastPlayerZ = null;
    this.resize();
  }

  setEnvironment(environment: Environment): void { this.environment = environment; }

  /** Apply the time of day and weather to lights, sky, water and materials. */
  private applyEnvironment(dt: number): void {
    const env = this.environment;
    const light = lightingFor(env, this.lighting);
    if (env.weather === 'storm' && env.strength > 0.6 && !this.reducedMotion && Math.random() < dt * 0.09) {
      this.flash = 1;
      this.onThunder?.(0.4 + Math.random() * 1.6);
    }
    this.flash = Math.max(0, this.flash - dt * 2.8);
    const flicker = this.flash > 0 ? this.flash * (0.6 + 0.4 * Math.sin(this.flash * 40)) : 0;
    if (this.scene.background instanceof THREE.Color) this.scene.background.copy(light.sky);
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.copy(light.sky);
    this.sun.color.copy(light.sunColour);
    this.sun.intensity = light.sunIntensity + flicker * 1.5;
    this.hemi.color.copy(light.hemiSky);
    this.hemi.groundColor.copy(light.hemiGround);
    this.hemi.intensity = light.hemiIntensity + flicker * 2.5;
    this.renderer.toneMappingExposure = light.exposure;
    this.post.setLook(this.interior ? 0.22 : 0.28 + light.night * 0.55, light.night);
    sharedUniforms.uCloudStrength.value = light.clouds;
    sharedUniforms.uWet.value += (light.wet - sharedUniforms.uWet.value) * Math.min(1, dt * 0.25);
    const waterTint = sharedUniforms.uWaterLight.value.setRGB(1, 1, 1).lerp(new THREE.Color(0.13, 0.17, 0.32), light.night * 0.92);
    waterTint.multiplyScalar(1 - (1 - light.fogScale) * 0.25 + flicker * 0.4);
    this.waterMat.uniforms.uLight.value.copy(waterTint);
    this.waterMat.uniforms.uSun.value.copy(light.sunDirection);
    this.waterMat.uniforms.uSky.value.copy(light.sky);
    this.kit.setNight(light.night);
    // The trainer lights a torch once it gets dark.
    const lit = light.night > 0.3 && !this.interior;
    this.torch.visible = lit;
    const flame = 0.85 + 0.15 * Math.sin(sharedUniforms.uTime.value * 17) * Math.sin(sharedUniforms.uTime.value * 7.3);
    const strength = lit ? Math.min(1, (light.night - 0.3) / 0.4) * (this.reducedMotion ? 1 : flame) : 0;
    this.torchBeam.intensity = 70 * strength;
    this.torchBeam.castShadow = lit && this.quality === 'high';
    this.torchGlow.intensity = 2.2 * strength;
    this.torchFlame.scale.set(1, this.reducedMotion ? 1 : flame * 1.1, 1);
  }

  /** Rebuild the chunk holding a tile, e.g. after a bush is picked. */
  refreshAt(x: number, z: number): void { this.dropChunk(`${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`); }

  canWalkInside(x: number, z: number): boolean { return this.interior?.canWalk(x, z) ?? false; }
  interiorInteractionAt(x: number, z: number): InteriorInteraction { return this.interior?.interactionAt(x, z) ?? null; }

  private readonly cutScratch = new THREE.Vector3();
  private readonly bufferSize = new THREE.Vector2();

  private updateCutout(): void {
    const p = this.cutScratch.set(this.player.position.x, this.player.position.y + 0.9, this.player.position.z).project(this.camera);
    this.renderer.getDrawingBufferSize(this.bufferSize);
    const radius = this.bufferSize.y * (this.interior ? 0.16 : 0.085) * (23 / Math.max(16, this.viewHeight));
    sharedUniforms.uCut.value.set((p.x * 0.5 + 0.5) * this.bufferSize.x, (p.y * 0.5 + 0.5) * this.bufferSize.y, radius, p.z * 0.5 + 0.5 - 0.0004);
  }

  private draw(): void {
    this.updateCutout();
    if (this.quality === 'high') {
      this.post.setBlur(this.interior ? 0.45 : 0.8);
      this.post.render(this.renderer, this.scene, this.camera);
    } else this.renderer.render(this.scene, this.camera);
  }

  updateInterior(x: number, z: number, dt: number): void {
    if (!this.interior) return;
    sharedUniforms.uTime.value += this.reducedMotion ? 0 : dt;
    this.player.position.set(x, 0, z);
    sharedUniforms.uPlayer.value.set(x, 0, z);
    const dx = this.lastPlayerX === null ? 0 : x - this.lastPlayerX;
    const dz = this.lastPlayerZ === null ? 0 : z - this.lastPlayerZ;
    const distance = Math.hypot(dx, dz);
    const walking = distance > 0.001 && distance <= dt * 10 + 0.05;
    if (walking) this.playerWalkPhase += distance * 2.3;
    this.characters.pose(this.playerRig, this.playerWalkPhase, walking && !this.reducedMotion ? 1 : 0);
    this.characters.pose(this.interior.resident, performance.now() / 600, 0);
    for (const rig of this.interior.extras) this.characters.pose(rig, 0, 0);
    this.lastPlayerX = x;
    this.lastPlayerZ = z;
    // Follow behind the trainer, turning with them, but steeper than outdoors so walls hide less.
    const turn = Math.atan2(Math.sin(this.desiredCameraYaw - this.cameraYaw), Math.cos(this.desiredCameraYaw - this.cameraYaw));
    this.cameraYaw += turn * (this.reducedMotion ? 1 : 1 - Math.exp(-5 * dt));
    const pitch = 1.02, d = this.distance() * (this.interior.building.kind === 'tent' ? 0.52 : 0.7);
    const lookAhead = 0.9;
    this.cameraTarget.set(x + Math.sin(this.cameraYaw) * lookAhead, 0.5, z + Math.cos(this.cameraYaw) * lookAhead);
    const horizontal = Math.cos(pitch) * d;
    this.camera.position.set(this.cameraTarget.x - Math.sin(this.cameraYaw) * horizontal, this.cameraTarget.y + Math.sin(pitch) * d, this.cameraTarget.z - Math.cos(this.cameraYaw) * horizontal);
    this.camera.lookAt(this.cameraTarget);
    this.sun.position.set(-6, 12, 8);
    this.sun.target.position.set(0, 0, 0);
    this.sun.shadow.camera.left = -8; this.sun.shadow.camera.right = 8;
    this.sun.shadow.camera.top = 8; this.sun.shadow.camera.bottom = -8;
    this.sun.shadow.camera.updateProjectionMatrix();
    const kind = this.interior.building.kind;
    if (kind === 'tent' || kind === 'cave' || kind === 'ruins') {
      // Tents: daylight glows through the canvas; at night it's dark but for the lanterns.
      // Caves and ruins are always gloomy, lit by crystals and torches.
      const night = kind === 'tent' ? lightingFor(this.environment, this.lighting).night : kind === 'cave' ? 0.62 : 0.72;
      const flicker = this.reducedMotion ? 1 : 0.92 + 0.08 * Math.sin(sharedUniforms.uTime.value * 9) * Math.sin(sharedUniforms.uTime.value * 5.3);
      this.hemi.intensity = THREE.MathUtils.lerp(0.95, 0.07, night);
      this.hemi.color.setHex(night > 0.5 ? 0x5a6a9a : 0xffe2c0);
      this.sun.intensity = THREE.MathUtils.lerp(1.5, 0.0, night);
      this.sun.color.setHex(0xffc890);
      if (this.interiorLight) this.interiorLight.intensity = THREE.MathUtils.lerp(4, 0, night);
      for (const light of this.interior.lights) light.intensity = THREE.MathUtils.lerp(0.5, 3.8, night) * flicker;
      this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.08, 1.0, night);
      if (this.scene.background instanceof THREE.Color) this.scene.background.setHex(night > 0.5 ? 0x0c0e18 : 0x2a2430);
      this.post.setLook(0.18 + night * 0.45, night * 0.5);
    }
    this.draw();
  }

  /** Where to stand on entering the current interior, and how far forward its doorway is. */
  /** Seconds on the NPC clock (route trainers look around on it). */
  get clock(): number { return this.npcTime; }
  get hasInterior(): boolean { return this.interior !== null; }
  get interiorEntryZ(): number { return this.interior?.entryZ ?? 2.7; }
  get interiorExitZ(): number { return this.interior?.exitZ ?? 3.55; }

  private chunkFor(x: number, z: number): ChunkView | undefined {
    return this.chunks.get(`${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`);
  }

  /** Visual ground height. Bridges and water surfaces override the terrain. */
  groundHeight(x: number, z: number): number {
    const tile = this.world.tile(Math.floor(x), Math.floor(z));
    if (tile.kind === 'bridge') return 0.16;
    if (tile.kind === 'water') return WATER_LEVEL;
    const chunk = this.chunkFor(x, z);
    return chunk ? Math.max(WATER_LEVEL, heightIn(chunk.terrain, x, z)) : 0;
  }

  private createChunk(cx: number, cz: number): void {
    const group = new THREE.Group();
    const terrain = buildTerrain(this.world, cx, cz);
    const owned: THREE.BufferGeometry[] = [terrain.geometry];
    const disposables: Array<{ dispose(): void }> = [];
    const ground = new THREE.Mesh(terrain.geometry, this.terrainMaterial);
    ground.receiveShadow = true;
    group.add(ground);
    if (terrain.water) {
      owned.push(terrain.water);
      const water = new THREE.Mesh(terrain.water, this.waterMat);
      water.renderOrder = 2;
      group.add(water);
    }
    const height = (x: number, z: number) => heightIn(terrain, x, z);
    const high = this.quality === 'high';
    const boats: BoatActor[] = [];
    const spinners: THREE.Object3D[] = [];
    const trainers: ChunkView['trainers'] = [];
    const glints: ChunkView['glints'] = [];
    for (let icz = Math.floor(cz * CHUNK_SIZE / 32); icz <= Math.floor((cz * CHUNK_SIZE + CHUNK_SIZE - 1) / 32); icz++) {
      for (let icx = Math.floor(cx * CHUNK_SIZE / 32); icx <= Math.floor((cx * CHUNK_SIZE + CHUNK_SIZE - 1) / 32); icx++) {
        const summit = this.world.summitShrine(icx, icz);
        if (summit && Math.floor(summit.x / CHUNK_SIZE) === cx && Math.floor(summit.z / CHUNK_SIZE) === cz && this.isLegendAt?.(`summit:${summit.x},${summit.z}`)) {
          const material = this.glint().clone();
          material.color.setHex(0x9ad8ff);
          const sprite = new THREE.Sprite(material);
          sprite.renderOrder = 3;
          group.add(sprite);
          disposables.push(material);
          glints.push({ sprite, key: `summit:${summit.x},${summit.z}`, x: summit.x + 0.5, z: summit.z + 0.5, aura: true });
        }
        const item = this.world.itemSite(icx, icz);
        if (!item || Math.floor(item.x / CHUNK_SIZE) !== cx || Math.floor(item.z / CHUNK_SIZE) !== cz || this.isItemFound?.(item.key)) continue;
        const sprite = new THREE.Sprite(this.glint());
        sprite.scale.setScalar(0.7);
        sprite.renderOrder = 3;
        group.add(sprite);
        glints.push({ sprite, key: item.key, x: item.x + 0.5, z: item.z + 0.5 });
      }
    }
    {
      const site = this.world.trainerSite(Math.floor(cx * CHUNK_SIZE / 48), Math.floor(cz * CHUNK_SIZE / 48));
      if (site && Math.floor(site.x / CHUNK_SIZE) === cx && Math.floor(site.z / CHUNK_SIZE) === cz) {
        const rig = this.characters.create(Math.abs(site.x * 7 + site.z * 13) % 8);
        rig.root.scale.setScalar(PEOPLE_SCALE);
        group.add(rig.root);
        trainers.push({ rig, site });
      }
    }
    const boatSite = this.world.boatInChunk(cx, cz);
    if (boatSite) {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(this.boatParts.hull[boatSite.variant], this.woodMaterial);
      hull.castShadow = true;
      boat.add(hull, new THREE.Mesh(this.boatParts.trim, this.woodMaterial));
      const rig = this.characters.create(2 + boatSite.variant);
      rig.root.scale.setScalar(PEOPLE_SCALE * 0.8);
      rig.root.position.set(0, 0.2, 0.25);
      boat.add(rig.root);
      boat.position.set(boatSite.x, WATER_LEVEL, boatSite.z);
      group.add(boat);
      boats.push({ group: boat, rig, x: boatSite.x, z: boatSite.z, phase: boatSite.heading });
    }

    type Placement = { x: number; y: number; z: number; ry: number; s: number; colour?: number };
    const tufts: Placement[] = [], sprigs: Placement[] = [], flowers: Placement[] = [], pebbles: Placement[] = [];
    const reeds: Placement[] = [], mushrooms: Placement[] = [];
    const features = new Map<string, Placement[]>();
    const pushFeature = (kind: string, p: Placement) => { if (!features.has(kind)) features.set(kind, []); features.get(kind)!.push(p); };
    const rocks: Placement[][] = [[], [], []];
    const trees = new Map<string, Placement[]>();
    const npcs: NpcActor[] = [];
    const bridgeParts: THREE.BufferGeometry[] = [];
    const visitedBuildings = new Set<string>();
    const colour = new THREE.Color();
    const pushTree = (kind: TreeKind, variant: number, p: Placement) => {
      const key = `${kind}:${variant % this.geometry.trees[kind].length}`;
      if (!trees.has(key)) trees.set(key, []);
      trees.get(key)!.push(p);
    };

    for (let lz = 0; lz < CHUNK_SIZE; lz++) for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const x = cx * CHUNK_SIZE + lx, z = cz * CHUNK_SIZE + lz;
      const info = terrain.info(x, z);
      const tile = info.tile;
      const r1 = hash2(x, z, 501), r2 = hash2(x, z, 502), r3 = hash2(x, z, 503);
      if (tile.settlement && x === tile.settlement.x && z === tile.settlement.z) {
        for (const trader of this.world.traders(tile.settlement)) {
          const rig = this.characters.create(2 + Math.abs(trader.x * 11 + trader.z * 7 + trader.index * 3) % 5);
          rig.root.scale.setScalar(PEOPLE_SCALE);
          group.add(rig.root);
          npcs.push({ rig, trader });
        }
        const s = tile.settlement;
        for (const [dx, dz] of this.world.townPlan(s).lamps) {
          const lx = s.x + dx, lz = s.z + dz;
          this.kit.lamp(lx, height(lx, lz), lz, group);
        }
        // Front gardens: flower beds by the door and a little white picket fence along each garden path.
        if (s.kind === 'town') for (const b of this.world.buildings(s)) {
          if (b.kind !== 'house' && b.kind !== 'inn') continue;
          this.frontGarden(b, height, bridgeParts);
        }
      }
      if (tile.feature) {
        const fx = x + 0.5, fz = z + 0.5;
        const roll = hash2(x, z, 711);
        if (tile.feature === 'falls') { this.addFalls(fx, fz, Math.floor(roll * 2), group); continue; }
        if (tile.feature === 'millbase') continue;
        if (tile.feature === 'windmill') { this.addWindmill(fx, height(fx, fz), fz, tile.facing, group, spinners); continue; }
        if (tile.feature === 'signpost') { this.addSignpost(fx, height(fx, fz), fz, tile.facing, tile.label ?? '', group, disposables); continue; }
        if (tile.feature === 'berry') {
          const bare = this.isBushBare?.(x, z) ?? false;
          pushFeature(`berry:${bare ? 1 : 0}`, { x: fx, y: height(fx, fz) - 0.02, z: fz, ry: tile.facing, s: 1 });
          continue;
        }
        const variants = this.featureGeometry[tile.feature].length;
        const scale = tile.feature === 'boulder' ? 0.85 + roll * 0.5 : tile.feature === 'menhir' ? 0.9 + roll * 0.3 : 1;
        pushFeature(`${tile.feature}:${Math.floor(roll * variants) % variants}`, { x: fx, y: height(fx, fz) - (tile.feature === 'boulder' ? 0.12 : 0.02), z: fz, ry: tile.facing, s: scale });
        continue;
      }
      if (tile.building) {
        const key = `${tile.building.x},${tile.building.z}`;
        if (!visitedBuildings.has(key) && x === tile.building.x && z === tile.building.z) {
          this.kit.build(tile.building, group, height);
          visitedBuildings.add(key);
        }
        continue;
      }
      if (tile.kind === 'bridge') { this.bridgeTile(x, z, bridgeParts); continue; }
      if (info.water) {
        if (tile.biome === 'swamp' && r1 < 0.08) reeds.push({ x: x + 0.5, y: height(x + 0.5, z + 0.5), z: z + 0.5, ry: r2 * 6, s: 0.9 });
        continue;
      }
      const at = (ox: number, oz: number): [number, number, number] => [x + ox, height(x + ox, z + oz), z + oz];
      if (tile.kind === 'grass' && !this.world.onPad(x + 0.5, z + 0.5)) {
        const count = high ? 5 : 2;
        const base = TALL_GRASS_COLOURS[tile.biome];
        for (let k = 0; k < count; k++) {
          const ox = (k % 3 + 0.5) / 3 + (hash2(x, z, 520 + k) - 0.5) * 0.3;
          const oz = (Math.floor(k / 3) * 0.5 + 0.28) + (hash2(x, z, 540 + k) - 0.5) * 0.35;
          const [px, py, pz] = at(Math.min(0.95, Math.max(0.05, ox)), Math.min(0.95, Math.max(0.05, oz)));
          colour.setHex(base).multiplyScalar(0.88 + hash2(x, z, 560 + k) * 0.24);
          tufts.push({ x: px, y: py - 0.03, z: pz, ry: hash2(x, z, 580 + k) * 6.28, s: 0.85 + hash2(x, z, 600 + k) * 0.35, colour: colour.getHex() });
        }
        continue;
      }
      if (tile.tree) {
        const kind = treeKindFor(tile.biome, x, z);
        const [px, py, pz] = at(0.5 + (r2 - 0.5) * 0.35, 0.5 + (r3 - 0.5) * 0.35);
        colour.setRGB(0.92 + r1 * 0.16, 0.92 + r2 * 0.16, 0.9 + r3 * 0.1);
        pushTree(kind, Math.floor(r1 * 7), { x: px, y: py - 0.06, z: pz, ry: r3 * 6.28, s: 0.85 + r2 * 0.35, colour: colour.getHex() });
        continue;
      }
      if (tile.kind !== 'ground') continue;
      if (!tile.settlement) {
        const detailRoll = Math.abs(Math.sin(x * 127.1 + z * 311.7) * 43758.5453) % 1;
        if (tile.biome === 'mountain' && detailRoll < 0.13) {
          const [px, py, pz] = at(0.5, 0.5);
          rocks[Math.floor(r1 * 3)].push({ x: px, y: py - 0.08, z: pz, ry: r2 * 6.28, s: 0.75 + r3 * 0.6 });
          continue;
        }
        if (tile.biome === 'desert' && detailRoll < 0.025) {
          const [px, py, pz] = at(0.5, 0.5);
          pushTree('cactus', Math.floor(r1 * 7), { x: px, y: py - 0.05, z: pz, ry: r2 * 6.28, s: 0.9 + r3 * 0.3, colour: 0xffffff });
          continue;
        }
        if ((tile.biome === 'desert' || tile.biome === 'coast' || tile.biome === 'savanna') && r1 < 0.02) {
          const [px, py, pz] = at(0.3 + r2 * 0.4, 0.3 + r3 * 0.4);
          rocks[Math.floor(r2 * 3)].push({ x: px, y: py - 0.1, z: pz, ry: r3 * 6.28, s: 0.35 + r2 * 0.25 });
        }
      }
      if (info.shore && (tile.biome === 'swamp' || tile.biome === 'grassland' || tile.biome === 'forest' || tile.biome === 'meadow') && r1 < 0.32) {
        const [px, py, pz] = at(0.5 + (r2 - 0.5) * 0.6, 0.5 + (r3 - 0.5) * 0.6);
        reeds.push({ x: px, y: py, z: pz, ry: r2 * 6.28, s: 0.8 + r3 * 0.4 });
      }
      if (info.path) continue;
      if (tile.settlement?.kind === 'city') {
        const dx = x - tile.settlement.x, dz = z - tile.settlement.z;
        const street = (Math.abs(dz) === 2 && ((dx % 4) + 4) % 4 === 0 && Math.abs(dx) > 3) || (Math.abs(dx) === 2 && ((dz % 4) + 4) % 4 === 0 && Math.abs(dz) > 3);
        if (street) pushFeature('planter:0', { x: x + 0.5, y: height(x + 0.5, z + 0.5), z: z + 0.5, ry: 0, s: 1 });
        continue;
      }
      const lush = tile.biome !== 'desert' && tile.biome !== 'tundra' && tile.biome !== 'coast';
      if (lush && r2 < (tile.settlement ? 0.2 : high ? 0.55 : 0.25)) {
        const [px, py, pz] = at(0.25 + r1 * 0.5, 0.25 + r3 * 0.5);
        colour.setHex(GROUND_COLOURS[tile.biome]).multiplyScalar(0.82 + r3 * 0.16);
        sprigs.push({ x: px, y: py - 0.02, z: pz, ry: r1 * 6.28, s: 0.8 + r2 * 0.6, colour: colour.getHex() });
      }
      const flowerChance = tile.biome === 'meadow' ? 0.2 : tile.biome === 'grassland' ? 0.08 : tile.settlement && lush ? 0.1 : tile.biome === 'jungle' || tile.biome === 'savanna' ? 0.04 : 0;
      if (r3 < flowerChance) {
        const [px, py, pz] = at(0.2 + r2 * 0.6, 0.2 + r1 * 0.6);
        flowers.push({ x: px, y: py, z: pz, ry: r1 * 6.28, s: 0.9 + r2 * 0.4, colour: FLOWER_COLOURS[Math.floor(hash2(Math.floor(x / 5), Math.floor(z / 5), 9) * FLOWER_COLOURS.length + r1 * 1.5) % FLOWER_COLOURS.length] });
      }
      if ((tile.biome === 'mountain' || tile.biome === 'tundra' || tile.biome === 'desert') && r1 > 0.93) {
        const [px, py, pz] = at(0.3 + r2 * 0.4, 0.3 + r3 * 0.4);
        pebbles.push({ x: px, y: py, z: pz, ry: r2 * 6.28, s: 0.8 + r1 * 0.5 });
      }
      if ((tile.biome === 'forest' || tile.biome === 'jungle' || tile.biome === 'swamp') && r1 > 0.965) {
        const [px, py, pz] = at(0.3 + r2 * 0.4, 0.3 + r3 * 0.4);
        mushrooms.push({ x: px, y: py, z: pz, ry: r2 * 6.28, s: 0.9 + r3 * 0.5 });
      }
    }

    const instances: THREE.InstancedMesh[] = [];
    const transform = new THREE.Object3D();
    const add = (list: Placement[], geometry: THREE.BufferGeometry, material: THREE.Material, shadows: boolean): void => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((p, i) => {
        transform.position.set(p.x, p.y, p.z);
        transform.rotation.set(0, p.ry, 0);
        transform.scale.setScalar(p.s);
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
        if (p.colour !== undefined) mesh.setColorAt(i, colour.setHex(p.colour));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
      instances.push(mesh);
    };
    add(tufts, this.geometry.tuft, this.grassMaterial, false);
    add(sprigs, this.geometry.sprig, this.sprigMaterial, false);
    add(flowers, this.geometry.flower, this.propMaterial, false);
    add(pebbles, this.geometry.pebble, this.propMaterial, false);
    add(reeds, this.geometry.reed, this.sprigMaterial, false);
    add(mushrooms, this.geometry.mushroom, this.propMaterial, false);
    rocks.forEach((list, i) => add(list, this.geometry.rocks[i], this.propMaterial, true));
    for (const [key, list] of trees) {
      const [kind, variant] = key.split(':');
      add(list, this.geometry.trees[kind as TreeKind][Number(variant)], this.treeMaterial, true);
    }
    for (const [key, list] of features) {
      const [kind, variant] = key.split(':');
      const geometry = this.featureGeometry[kind as Exclude<Feature, 'falls' | 'signpost' | 'windmill' | 'millbase'> | 'planter'][Number(variant)];
      add(list, geometry, kind === 'bench' || kind === 'well' || kind === 'planter' ? this.woodMaterial : this.propMaterial, true);
    }
    if (bridgeParts.length) {
      const bridge = mergeGeometries(bridgeParts)!;
      bridgeParts.forEach((g) => g.dispose());
      owned.push(bridge);
      const mesh = new THREE.Mesh(bridge, this.woodMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.scene.add(group);
    this.chunks.set(`${cx},${cz}`, { group, terrain, owned, disposables, instances, npcs, boats, spinners, trainers, glints });
  }

  private addWindmill(x: number, y: number, z: number, facing: number, group: THREE.Group, spinners: THREE.Object3D[]): void {
    const root = new THREE.Group();
    root.position.set(x, y - 0.05, z);
    root.rotation.y = facing;
    const body = new THREE.Mesh(this.featureGeometry.windmill, this.propMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    const sails = new THREE.Mesh(this.featureGeometry.sails, this.woodMaterial);
    sails.position.set(0, 4.6, 1.7);
    sails.castShadow = true;
    sails.rotation.z = (x * 0.37 + z * 0.11) % (Math.PI * 2);
    root.add(body, sails);
    group.add(root);
    spinners.push(sails);
  }

  private addFalls(x: number, z: number, variant: number, group: THREE.Group): void {
    const root = new THREE.Group();
    root.position.set(x, WATER_LEVEL, z - 0.2);
    const cliff = new THREE.Mesh(this.featureGeometry.cliff[variant], this.propMaterial);
    cliff.position.z = -0.35;
    cliff.castShadow = true;
    cliff.receiveShadow = true;
    const cascade = new THREE.Mesh(this.cascadeGeometry, this.cascadeMaterial);
    cascade.position.set(0, 1.2, -0.55);
    cascade.renderOrder = 3;
    const foam = new THREE.Mesh(this.foamGeometry, this.foamMaterial);
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, 0.03, 0.15);
    foam.renderOrder = 3;
    root.add(cliff, cascade, foam);
    group.add(root);
  }

  private addSignpost(x: number, y: number, z: number, facing: number, label: string, group: THREE.Group, disposables: Array<{ dispose(): void }>): void {
    const root = new THREE.Group();
    root.position.set(x, y, z);
    root.rotation.y = facing - Math.PI / 2;
    const post = new THREE.Mesh(this.featureGeometry.signpost, this.woodMaterial);
    post.castShadow = true;
    root.add(post);
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 148;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fbf1d8';
    ctx.beginPath(); ctx.roundRect(6, 6, 500, 136, 18); ctx.fill();
    ctx.fillStyle = '#4a3424';
    ctx.font = '900 70px system-ui, "Segoe UI", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 78, 470);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    disposables.push(texture, material);
    for (const side of [1, -1]) {
      const face = new THREE.Mesh(this.signFaceGeometry, material);
      face.position.set(0.06, 1.28, side * 0.04);
      if (side < 0) face.rotation.y = Math.PI;
      root.add(face);
    }
    group.add(root);
  }

  private frontGarden(building: Building, height: (x: number, z: number) => number, parts: THREE.BufferGeometry[]): void {
    // Built in the house's own frame (door towards +z), then turned to face the street.
    const cx = building.x + 0.5, cz = building.z + 0.5;
    const y = height(cx, cz);
    const local: THREE.BufferGeometry[] = [];
    const seed = Math.floor(hash2(building.x, building.z, 909) * 1000);
    const blooms = [[0xf2d14a, 0xffe680], [0xe8506a, 0xff9fb0], [0xf2f2f2, 0xfff6c8], [0xb87ae8, 0xe0c0ff]][seed % 4];
    const place = (g: THREE.BufferGeometry, x: number, gy: number, z: number, hex: number) => { g.translate(x, gy, z); local.push(this.tint(g, hex)); };
    for (const side of [-1, 1]) {
      const bx = side * 0.92, bz = 0.86 * BUILDING_SCALE + 0.12;
      place(new THREE.BoxGeometry(0.7, 0.14, 0.34), bx, 0.07, bz, 0x6a4a32);
      place(new THREE.BoxGeometry(0.76, 0.1, 0.4), bx, 0.04, bz, 0xc9b9a0);
      for (let i = 0; i < 5; i++) {
        place(new THREE.IcosahedronGeometry(0.11, 1), bx - 0.27 + i * 0.135, 0.2, bz + (i % 2 ? 0.05 : -0.05), 0x3f8a34);
        place(new THREE.IcosahedronGeometry(0.065, 1), bx - 0.27 + i * 0.135, 0.3, bz + (i % 2 ? 0.06 : -0.04), blooms[i % 2]);
      }
      // Picket fence along the garden path out to the street.
      const fx = side * 0.62, start = 1.35 * BUILDING_SCALE + 0.1;
      for (let k = 0; k < 6; k++) {
        const pz = start + k * 0.26;
        place(new THREE.BoxGeometry(0.07, 0.42, 0.05), fx, 0.21, pz, 0xf6f3ec);
        const tip = new THREE.ConeGeometry(0.05, 0.08, 4);
        tip.rotateY(Math.PI / 4);
        place(tip, fx, 0.46, pz, 0xf6f3ec);
      }
      for (const ry of [0.13, 0.32]) place(new THREE.BoxGeometry(0.04, 0.05, 1.36), fx, ry, start + 0.65, 0xe8e4da);
    }
    const matrix = new THREE.Matrix4().makeRotationY((building.facing ?? 0) * Math.PI / 2).setPosition(cx, y, cz);
    for (const g of local) parts.push(g.applyMatrix4(matrix));
  }

  private bridgeTile(x: number, z: number, parts: THREE.BufferGeometry[]): void {
    const isDeck = (tx: number, tz: number) => { const k = this.world.tile(tx, tz).kind; return k === 'bridge' || k === 'road' || k === 'plaza'; };
    // A bridge runs whichever way its deck carries on furthest (bridges are 2–3 tiles wide).
    const run = (dx: number, dz: number) => { let n = 0; for (let k = 1; k <= 5 && isDeck(x + dx * k, z + dz * k); k++) n++; return n; };
    const alongX = run(1, 0) + run(-1, 0) > run(0, 1) + run(0, -1);
    const plankCount = 4;
    for (let p = 0; p < plankCount; p++) {
      const w = 1 / plankCount;
      const g = alongX ? new THREE.BoxGeometry(w - 0.03, 0.1, 1.04) : new THREE.BoxGeometry(1.04, 0.1, w - 0.03);
      const offset = -0.5 + w / 2 + p * w;
      g.translate(x + 0.5 + (alongX ? offset : 0), 0.1, z + 0.5 + (alongX ? 0 : offset));
      parts.push(this.tint(g, hash2(x * 4 + p, z, 77) < 0.5 ? 0xb48a5a : 0xa57c4f));
    }
    const sides: Array<[number, number]> = alongX ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
    for (const [sx, sz] of sides) {
      if (isDeck(x + sx, z + sz)) continue;
      const rail = alongX ? new THREE.BoxGeometry(1.02, 0.07, 0.08) : new THREE.BoxGeometry(0.08, 0.07, 1.02);
      rail.translate(x + 0.5 + sx * 0.48, 0.55, z + 0.5 + sz * 0.48);
      parts.push(this.tint(rail, 0x8a623e));
      const post = new THREE.BoxGeometry(0.1, 0.55, 0.1);
      post.translate(x + 0.5 + sx * 0.48 + (alongX ? -0.45 : 0), 0.35, z + 0.5 + sz * 0.48 + (alongX ? 0 : -0.45));
      parts.push(this.tint(post, 0x7a5434));
    }
    const pile = new THREE.CylinderGeometry(0.09, 0.09, 1.2, 6);
    pile.translate(x + 0.5 + (alongX ? 0 : -0.42), -0.5, z + 0.5 + (alongX ? -0.42 : 0));
    parts.push(this.tint(pile, 0x6a4a30));
  }

  private dropChunk(key: string): void {
    const chunk = this.chunks.get(key);
    if (!chunk) return;
    this.scene.remove(chunk.group);
    chunk.owned.forEach((g) => g.dispose());
    chunk.disposables.forEach((d) => d.dispose());
    for (const mesh of chunk.instances) mesh.dispose();
    this.chunks.delete(key);
  }

  update(x: number, z: number, dt: number, running = false, pauseTraders = false): void {
    if (!this.reducedMotion) sharedUniforms.uTime.value += dt;
    const onWater = this.world.tile(Math.floor(x), Math.floor(z)).kind === 'water';
    this.raft.visible = onWater;
    const groundY = this.groundHeight(x, z);
    const bob = onWater && !this.reducedMotion ? Math.sin(sharedUniforms.uTime.value * 2.2) * 0.04 : 0;
    const playerY = onWater ? WATER_LEVEL + 0.08 + bob : groundY;
    this.player.position.set(x, this.lastPlayerX === null ? playerY : THREE.MathUtils.lerp(this.player.position.y, playerY, 1 - Math.exp(-14 * dt)), z);
    if (onWater) this.raft.rotation.z = this.reducedMotion ? 0 : Math.sin(sharedUniforms.uTime.value * 1.7) * 0.04;
    if (this.raftBait.visible) {
      // Raft-local: the water surface sits just below the logs.
      const t = sharedUniforms.uTime.value, still = this.reducedMotion;
      const waterY = WATER_LEVEL - playerY;
      const bx = 0.84 + (still ? 0 : Math.sin(t * 1.9) * 0.025), bz = -0.3 + (still ? 0 : Math.cos(t * 1.3) * 0.03);
      this.raftBaitBerry.position.set(bx, waterY + 0.01 + (still ? 0 : Math.sin(t * 2.6) * 0.015), bz);
      const p = this.raftBaitLine.array as Float32Array;
      p.set([0.66, 0.46, -0.3, bx, waterY + 0.08, bz]);
      this.raftBaitLine.needsUpdate = true;
      const phase = still ? 0.5 : (t / 2.2) % 1;
      this.raftBaitRipple.position.set(bx, waterY + 0.015, bz);
      this.raftBaitRipple.scale.setScalar(0.12 + phase * 0.35);
      (this.raftBaitRipple.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.4;
    }
    sharedUniforms.uPlayer.value.set(x, playerY, z);
    const firstFrame = this.lastPlayerX === null;
    const dx = this.lastPlayerX === null ? 0 : x - this.lastPlayerX;
    const dz = this.lastPlayerZ === null ? 0 : z - this.lastPlayerZ;
    const distance = Math.hypot(dx, dz);
    const walking = distance > 0.001 && distance <= dt * 10 + 0.05;
    // About 1.6 strides a second walking and 2.3 running, with longer strides when running.
    if (walking) this.playerWalkPhase += distance * (running ? 1.8 : 2.3);
    const turn = Math.atan2(Math.sin(this.desiredCameraYaw - this.cameraYaw), Math.cos(this.desiredCameraYaw - this.cameraYaw));
    this.cameraYaw += turn * (this.reducedMotion ? 1 : 1 - Math.exp(-5 * dt));
    this.characters.pose(this.playerRig, this.playerWalkPhase, walking && !onWater && !this.reducedMotion ? (running ? 1.25 : 1) : 0);
    // Sitting in the camping chair: knees forward, hips at seat height, hands in the lap.
    if (this.sitting) {
      this.playerRig.leftLeg.rotation.x = this.playerRig.rightLeg.rotation.x = -1.45;
      this.playerRig.leftArm.rotation.x = this.playerRig.rightArm.rotation.x = -0.55;
      this.playerRig.body.position.y = 0;
      this.playerRig.root.position.y = 0.14;
    } else this.playerRig.root.position.y = 0;
    // Fishing: both hands forward on the rod.
    if (this.fishing) {
      this.playerRig.rightArm.rotation.x = -0.95;
      this.playerRig.leftArm.rotation.x = -0.75;
      this.playerRig.leftArm.rotation.z = 0.45;
      this.fishing.model.update(sharedUniforms.uTime.value, dt, this.fishing.spot, this.fishing.bite, this.reducedMotion);
    } else this.playerRig.leftArm.rotation.z = -0.12;
    if (this.camp) {
      this.camp.model.group.position.y = this.groundHeight(this.camp.data.x, this.camp.data.z) - 0.02;
      this.camp.model.update(sharedUniforms.uTime.value, this.lighting.night, this.reducedMotion);
    }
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
    if (!this.reducedMotion) for (const chunk of this.chunks.values()) for (const sails of chunk.spinners) sails.rotation.z -= dt * 0.7;
    for (const chunk of this.chunks.values()) for (const boat of chunk.boats) {
      const nearby = Math.abs(boat.x - x) < 40 && Math.abs(boat.z - z) < 40;
      boat.group.visible = nearby;
      if (!nearby) continue;
      const phase = this.npcTime * 0.65 + boat.phase;
      const still = this.reducedMotion;
      boat.group.position.set(boat.x + (still ? 0 : Math.sin(phase) * 0.12), WATER_LEVEL - 0.08 + (still ? 0 : Math.sin(phase * 1.7) * 0.035), boat.z + (still ? 0 : Math.cos(phase) * 0.12));
      boat.group.rotation.set(still ? 0 : Math.sin(phase * 1.3) * 0.04, boat.phase + (still ? 0 : Math.sin(phase * 0.45) * 0.08), still ? 0 : Math.cos(phase * 1.1) * 0.05);
      this.characters.pose(boat.rig, phase, still ? 0 : 0.18);
    }
    for (const chunk of this.chunks.values()) for (const g of chunk.glints) {
      g.sprite.visible = !g.hidden && (g.aura || this.showItems);
      if (!g.sprite.visible) continue;
      // Twinkle: a quick flash every couple of seconds, a soft glow otherwise.
      const t = (this.npcTime * 0.6 + g.x * 0.13) % 1;
      const flash = this.reducedMotion ? 0.8 : 0.5 + Math.max(0, 1 - Math.abs(t - 0.5) * 8) * 1.0;
      // Legendary auras: a big, slowly pulsing shimmer.
      g.sprite.scale.setScalar(g.aura ? 2.6 + Math.sin(this.npcTime * 2) * 0.5 : flash);
      g.sprite.position.set(g.x, heightIn(chunk.terrain, g.x, g.z) + (g.aura ? 1.0 : 0.35), g.z);
    }
    for (const pet of this.pets.values()) {
      const hop = this.reducedMotion ? 0 : Math.max(0, Math.sin(this.npcTime * 5 + pet.x)) * 0.25;
      pet.sprite.position.set(pet.x, this.groundHeight(pet.x, pet.z) + 0.05 + hop, pet.z);
      pet.sprite.visible = !this.interior && Math.abs(pet.x - x) < 40 && Math.abs(pet.z - z) < 40;
    }
    for (const chunk of this.chunks.values()) for (const t of chunk.trainers) {
      const tx = t.site.x + 0.5, tz = t.site.z + 0.5;
      t.rig.root.position.set(tx, heightIn(chunk.terrain, tx, tz), tz);
      t.rig.root.rotation.y = this.trainerSpotted === t.site.key ? Math.atan2(x - tx, z - tz) : trainerFacing(t.site, this.npcTime);
      this.characters.pose(t.rig, this.npcTime * 7 + t.site.x, 0);
    }
    for (const chunk of this.chunks.values()) for (const npc of chunk.npcs) {
      const position = traderPosition(npc.trader, this.npcTime);
      npc.rig.root.visible = Math.abs(position.x - x) < 32 && Math.abs(position.z - z) < 32;
      if (!npc.rig.root.visible) continue;
      npc.rig.root.position.set(position.x, heightIn(chunk.terrain, position.x, position.z), position.z);
      npc.rig.root.rotation.y = position.heading;
      this.characters.pose(npc.rig, this.npcTime * 7 + npc.trader.index, position.walking && !this.reducedMotion ? 0.7 : 0);
    }

    this.applyEnvironment(dt);
    this.precipitation.update(this.environment, this.cameraTarget, dt, this.reducedMotion);
    // Camera: behind the facing direction, dipping lower while moving.
    const pitchTarget = this.debugPitch ?? (this.reducedMotion || !walking ? 0.78 : running ? 0.62 : 0.7);
    this.cameraPitch += (pitchTarget - this.cameraPitch) * (this.reducedMotion ? 1 : 1 - Math.exp(-2.2 * dt));
    const d = this.debugDistance ?? this.distance();
    const lookAhead = 1.6;
    this.cameraTarget.set(x + Math.sin(this.cameraYaw) * lookAhead, playerY + 0.6, z + Math.cos(this.cameraYaw) * lookAhead);
    const horizontal = Math.cos(this.cameraPitch) * d;
    const desired = new THREE.Vector3(
      this.cameraTarget.x - Math.sin(this.cameraYaw) * horizontal,
      this.cameraTarget.y + Math.sin(this.cameraPitch) * d,
      this.cameraTarget.z - Math.cos(this.cameraYaw) * horizontal,
    );
    // Keep the camera above hillsides between it and the trainer.
    for (const t of [1, 0.75, 0.5]) {
      const sx = THREE.MathUtils.lerp(this.cameraTarget.x, desired.x, t), sz = THREE.MathUtils.lerp(this.cameraTarget.z, desired.z, t);
      const lineY = THREE.MathUtils.lerp(this.cameraTarget.y, desired.y, t);
      const clearance = this.groundHeight(sx, sz) + 1.6 - lineY;
      if (clearance > 0) desired.y += clearance / t;
    }
    if (firstFrame || this.reducedMotion) this.camera.position.copy(desired);
    else this.camera.position.lerp(desired, 1 - Math.exp(-8 * dt));
    this.camera.lookAt(this.cameraTarget);
    const fogNear = d * (0.55 + 0.5 * this.lighting.fogScale), fogFar = d * (0.95 + 1.45 * this.lighting.fogScale);
    if (this.scene.fog instanceof THREE.Fog) { this.scene.fog.near = fogNear; this.scene.fog.far = fogFar; }

    // The sun's shadow box follows the player in texel-sized steps to avoid shimmer.
    const reach = Math.max(18, d * 0.75);
    const step = (reach * 2) / this.sun.shadow.mapSize.x;
    const sx = Math.round(x / step) * step, sz = Math.round(z / step) * step;
    this.sun.target.position.set(sx, 0, sz);
    const dir = this.lighting.sunDirection;
    this.sun.position.set(sx + dir.x * 40, dir.y * 40, sz + dir.z * 40);
    const cam = this.sun.shadow.camera;
    if (cam.right !== reach) {
      cam.left = -reach; cam.right = reach; cam.top = reach; cam.bottom = -reach;
      cam.near = 1; cam.far = 90;
      cam.updateProjectionMatrix();
    }

    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const needed = new Set<string>();
    const requested: Array<[number, number, number]> = [];
    for (let qz = -2; qz <= 2; qz++) {
      for (let qx = -2; qx <= 2; qx++) {
        const key = `${cx + qx},${cz + qz}`;
        needed.add(key);
        if (!this.chunks.has(key) && !this.queued.has(key)) requested.push([cx + qx, cz + qz, qx * qx + qz * qz]);
      }
    }
    requested.sort((a, b) => a[2] - b[2]);
    for (const [qx, qz] of requested) {
      this.queue.push([qx, qz]);
      this.queued.add(`${qx},${qz}`);
    }
    // Build nearby chunks first; spread the rest over frames.
    const budget = this.chunks.size < 9 ? 4 : 1;
    let generated = 0;
    while (this.queue.length && generated < budget) {
      const [qx, qz] = this.queue.shift()!;
      const key = `${qx},${qz}`;
      this.queued.delete(key);
      if (!needed.has(key) || this.chunks.has(key)) continue;
      this.createChunk(qx, qz);
      generated++;
    }
    for (const key of [...this.chunks.keys()]) if (!needed.has(key)) this.dropChunk(key);
    this.draw();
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

  /** Screen position of a world point, for HUD markers. */
  project(x: number, y: number, z: number): { x: number; y: number; visible: boolean; behind: boolean } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2 * this.width, y: (1 - v.y) / 2 * this.height, visible: v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2, behind: v.z > 1 };
  }

  playerScreenPosition(): { x: number; y: number; visible: boolean } {
    return this.project(this.player.position.x, this.player.position.y + 2.1, this.player.position.z);
  }

  dispose(): void {
    this.exitBuilding();
    window.removeEventListener('resize', this.resize);
    for (const key of [...this.chunks.keys()]) this.dropChunk(key);
    const g = this.geometry;
    for (const list of Object.values(this.featureGeometry)) (Array.isArray(list) ? list : [list]).forEach((geo) => geo.dispose());
    [this.cascadeGeometry, this.foamGeometry, this.signFaceGeometry, this.cascadeMaterial, this.foamMaterial].forEach((d) => d.dispose());
    [g.tuft, g.sprig, g.flower, g.pebble, g.reed, g.mushroom, ...g.rocks, ...Object.values(g.trees).flat(), ...this.boatParts.hull, this.boatParts.trim].forEach((geo) => geo.dispose());
    [this.terrainMaterial, this.waterMat, this.grassMaterial, this.sprigMaterial, this.treeMaterial, this.propMaterial, this.woodMaterial].forEach((m) => m.dispose());
    this.kit.dispose();
    this.precipitation.dispose();
    this.detail.dispose();
    this.post.dispose();
    this.characters.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

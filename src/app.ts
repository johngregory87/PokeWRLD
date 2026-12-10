import './style.css';
import { BALLS, BERRY_REGROW_HOURS, encounterMood, Game, isNocturnal, researchGrant, makePokemon, maxHp, monName, RAFT_PRICE, ROD_PRICE, SHINY_ODDS, TRACKER_PRICE, xpProgress, type BallKind, type Battle, type Pokemon, type SaveData, NUGGET_PRICES, xpForLevel, NATURES, natureEffect, STAT_NAMES, stat, EV_TOTAL_MAX, ITEM_FINDER_PRICE, BALL_RETURN_PRICE } from './game';
import { type Move, type Species, move, dexNumber, displayName, encounterPool, isReleased, minimumWildLevel, rarityOf, RELEASED_COUNT, RELEASED_SPECIES, releasedId, ROSTER_VERSION, SPECIES_COUNT, species, STARTER_IDS } from './species';
import { doorstep, REGION_SIZE, World, type Settlement, type Biome, type Building, type Tile, type TraderSite } from './world';
import { MapView, MAP_CELL, cellsAround } from './map';
import { ABILITIES, ACTIVE_ABILITIES, abilityName, abilityOf, speciesAbilities, HELD_ITEMS, type HeldItemId } from './abilities';
import { questFor, questSummary, residentName, REWARD_NAMES, type Quest } from './quests';
import { legendFor, SHRINE_HINTS, type ShrineKind } from './legends';
import { BIOME_TYPE, gymFor, gymTrainers, GYM_TYPES, routeTrainer, trainerFacing, type TrainerSpec } from './trainers';
import { WorldView, type GraphicsQuality } from './view';
import { WEATHER_LABELS, weatherFor, type Weather } from './render/sky';
import { bar, battleBackdrop, battleScene, biomeIcon, icon, sheet, statusChip, typeChip, typeColour } from './ui';
import { hasSpriteCode, loadSpriteCode, portrait } from './portrait';
import { GameAudio, type MusicScene } from './audio';
import { itemArt, type ItemKind } from './items';
import { CAMP_HEAL_SECONDS, CAMP_KIT_PRICE, CAMP_LAYOUT, CAMP_LEASH, campBlocks, campInFront, campSiteProblem, entersTent, findCampSite, nearChair, nearPack, tentDoorstep, toWorld, type Camp } from './camp';
import { BLACKJACK_BETS, dealHand, handValue, hit, SLOT_BETS, SLOT_SYMBOLS, slotPayout, spinReels, stand, type BlackjackHand, type Card, type SlotSymbol } from './casino';
import { steer } from './controls';

const SAVE_KEY = 'pokewrld.game.v2';
const OLD_SAVE_KEY = 'pokewrld.exploration.v1';
const gameElement = document.querySelector<HTMLDivElement>('#game')!;
const placeElement = document.querySelector<HTMLDivElement>('#place')!;
const positionElement = document.querySelector<HTMLDivElement>('#position')!;
const progressElement = document.querySelector<HTMLDivElement>('#progress')!;
const trackingElement = document.querySelector<HTMLDivElement>('#tracking')!;
const compassDialElement = document.querySelector<SVGSVGElement>('#compass-dial')!;
const messageElement = document.querySelector<HTMLDivElement>('#message')!;
const interactionHintElement = document.querySelector<HTMLButtonElement>('#interaction-hint')!;
const partyStripElement = document.querySelector<HTMLDivElement>('#party-strip')!;
/** Phones and tablets get "Tap to…" prompts; keyboards get "Press E to…". */
const touchQuery = window.matchMedia('(pointer: coarse)');
let touchMode = touchQuery.matches;
touchQuery.addEventListener('change', () => { touchMode = touchQuery.matches; interactionHintElement.dataset.label = ''; });
window.addEventListener('pointerdown', (event) => {
  const touch = event.pointerType === 'touch' || event.pointerType === 'pen';
  if (touch !== touchMode && event.pointerType !== '') { touchMode = touch; interactionHintElement.dataset.label = ''; }
}, { capture: true });
window.addEventListener('keydown', () => { if (touchMode && !touchQuery.matches) { touchMode = false; interactionHintElement.dataset.label = ''; } }, { capture: true });
let runLocked = false;
const running = () => runLocked || keys.has('shift') || keys.has('runhold') || keys.has('runslide');
const overlayElement = document.querySelector<HTMLDivElement>('#overlay')!;
const dialogElement = document.querySelector<HTMLDivElement>('#dialog')!;
const keys = new Set<string>();

type Panel = 'learnmove' | 'oakgift' | 'oakstop' | 'starter' | 'party' | 'bag' | 'dex' | 'map' | 'gym' | 'badges' | 'quests' | 'keeper' | 'centre' | 'pc' | 'shop' | 'house' | 'church' | 'inn' | 'casino' | 'travel' | 'trade' | 'trader' | 'settings' | 'campbed' | 'healtable' | 'camp' | null;
let casinoTab: 'slots' | 'blackjack' = 'slots';
let slotBet = SLOT_BETS[0];
let blackjackBet = BLACKJACK_BETS[0];
let reels: SlotSymbol[] = ['seven', 'ball', 'seven'];
let slotMessage = 'Pick a bet and pull the lever!';
let slotWin = false;
let blackjack: BlackjackHand | null = null;
/** Night for gameplay purposes (torch, nocturnal Pokémon). */
const isNight = () => { const h = (game.data.time ?? 9) % 24; return h < 6 || h >= 20; };
const inSettlementCity = () => !!(activeBuilding?.city);
const innPrice = () => (inSettlementCity() ? 300 : 120);
interface StarterOffer { lab?: boolean; seed: string; speciesId: number | null; generation: number; shiny: boolean; replaceGame: boolean; name: string; step: 'name' | 'starter'; slot: number }
const SLOT_COUNT = 3;
const LAST_SLOT_KEY = 'pokewrld.lastSlot';
const slotKey = (slot: number): string => `pokewrld.slot.${slot}`;
let currentSlot = 1;
let pendingSlotAction: string | null = null;
interface UiSettings { largeText: boolean; highContrast: boolean; reducedMotion: boolean; zoom: number; music: boolean; effects: boolean; volume: number; quality: GraphicsQuality; controls: 'joystick' | 'buttons'; simpleFishing: boolean; noEncounters: boolean; cries: 'modern' | 'retro' | 'off' }
const SETTINGS_KEY = 'pokewrld.settings.v1';
let panel: Panel = null;
let starterOffer: StarterOffer | null = null;
let activeBuilding: Building | null = null;
let activeTrader: TraderSite | null = null;
let dexQuery = '';
let dexPage = 0;
let dexSelected = 1;
let storagePage = 0;
let messageTimer = 0;
let autosaveTimer = 0;
let encounterDistance = 0;
let lastEnteredDoor: Building | null = null;
let battleIntro: { battle: Battle; phase: 'spiral' | 'silhouette' | 'reveal' | 'ready' } | null = null;
let lastTime = performance.now();

function randomSeed(): string { return Math.random().toString(36).slice(2, 10).toUpperCase(); }

function loadSettings(): UiSettings {
  const defaults = { largeText: false, highContrast: false, reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches, zoom: 19, music: true, effects: true, volume: 0.55, quality: 'high' as GraphicsQuality, controls: 'buttons' as 'joystick' | 'buttons', simpleFishing: false, noEncounters: false, cries: 'modern' as 'modern' | 'retro' | 'off' };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const value = JSON.parse(raw) as Partial<UiSettings>;
    return {
      largeText: typeof value.largeText === 'boolean' ? value.largeText : defaults.largeText,
      highContrast: typeof value.highContrast === 'boolean' ? value.highContrast : defaults.highContrast,
      reducedMotion: typeof value.reducedMotion === 'boolean' ? value.reducedMotion : defaults.reducedMotion,
      zoom: Number.isFinite(value.zoom) ? Math.max(12, Math.min(35, value.zoom!)) : defaults.zoom,
      music: typeof value.music === 'boolean' ? value.music : defaults.music,
      effects: typeof value.effects === 'boolean' ? value.effects : defaults.effects,
      volume: Number.isFinite(value.volume) ? Math.max(0, Math.min(1, value.volume!)) : defaults.volume,
      quality: value.quality === 'high' || value.quality === 'low' ? value.quality : defaults.quality,
      controls: value.controls === 'joystick' || value.controls === 'buttons' ? value.controls : defaults.controls,
      simpleFishing: typeof value.simpleFishing === 'boolean' ? value.simpleFishing : defaults.simpleFishing,
      cries: value.cries === 'retro' || value.cries === 'off' ? value.cries : defaults.cries,
      noEncounters: typeof value.noEncounters === 'boolean' ? value.noEncounters : defaults.noEncounters,
    };
  } catch { return defaults; }
}

function parseSave(raw: string): SaveData | null {
  const data = JSON.parse(raw) as Partial<SaveData>;
  if (data.version !== 2 || typeof data.seed !== 'string' || data.seed.length > 80 || !Number.isFinite(data.x) || !Number.isFinite(data.z) || !Number.isFinite(data.money) || !Number.isFinite(data.balls) || !Number.isFinite(data.potions) || typeof data.surf !== 'boolean' || !Array.isArray(data.party) || (!data.party.length && data.pokedex !== false) || data.party.length > 6 || !Array.isArray(data.storage) || !Array.isArray(data.seen) || !Array.isArray(data.caught)) return null;
  data.stones ??= 0;
  data.heading = Number.isFinite(data.heading) ? Math.atan2(Math.sin(data.heading!), Math.cos(data.heading!)) : Math.PI;
  data.greatBalls ??= 0;
  data.ultraBalls ??= 0;
  data.linkCables ??= 0;
  data.rod ??= false;
  data.tracker ??= false;
  data.shinySeen ??= [];
  data.shinyCaught ??= [];
  if (!Number.isInteger(data.greatBalls) || data.greatBalls < 0 || !Number.isInteger(data.ultraBalls) || data.ultraBalls < 0 || !Number.isFinite(data.stones) || !Number.isFinite(data.linkCables) || typeof data.rod !== 'boolean' || typeof data.tracker !== 'boolean') return null;
  if (!Array.isArray(data.shinySeen) || !Array.isArray(data.shinyCaught) || [...data.shinySeen, ...data.shinyCaught].some((id) => !Number.isInteger(id) || id < 1 || id > SPECIES_COUNT)) return null;
  for (const mon of [...data.party, ...data.storage]) {
    if (!mon || typeof mon.uid !== 'string' || !/^[a-f0-9-]{36}$/i.test(mon.uid) || !Number.isInteger(mon.speciesId) || mon.speciesId < 1 || mon.speciesId > SPECIES_COUNT || !Number.isInteger(mon.level) || mon.level < 1 || !Number.isFinite(mon.hp) || !Number.isFinite(mon.xp)) return null;
    if (!mon.pp || typeof mon.pp !== 'object' || Array.isArray(mon.pp)) mon.pp = {};
    mon.shiny ??= false;
    if (typeof mon.shiny !== 'boolean') return null;
    if (!['burn', 'poison', 'paralysis', 'sleep', 'freeze'].includes(mon.status ?? '')) mon.status = null;
    if (!Number.isInteger(mon.statusTurns) || mon.statusTurns! < 0) mon.statusTurns = 0;
  }
  if (!Array.isArray(data.trades)) data.trades = [];
  data.trackedSpeciesId ??= null;
  data.trackedMisses ??= 0;
  data.trackedLocationIndex ??= 0;
  if (data.trackedSpeciesId !== null && (!Number.isInteger(data.trackedSpeciesId) || data.trackedSpeciesId < 1 || data.trackedSpeciesId > SPECIES_COUNT)) data.trackedSpeciesId = null;
  if (!data.tracker) data.trackedSpeciesId = null;
  if (!Number.isInteger(data.trackedMisses) || data.trackedMisses < 0) data.trackedMisses = 0;
  if (!Number.isInteger(data.trackedLocationIndex) || data.trackedLocationIndex < 0 || data.trackedLocationIndex > 8) data.trackedLocationIndex = 0;
  if (data.camp && (!Number.isFinite(data.camp.x) || !Number.isFinite(data.camp.z) || !Number.isFinite(data.camp.heading))) data.camp = null;
  if (data.camp && !data.campKit) data.campKit = true;
  if (data.inside?.tent && !data.camp) data.inside = undefined;
  if (data.inside && (!Number.isInteger(data.inside.x) || !Number.isInteger(data.inside.z) || !Number.isFinite(data.inside.px) || !Number.isFinite(data.inside.pz) || Math.abs(data.inside.px) > 4.5 || Math.abs(data.inside.pz) > 3.7)) data.inside = undefined;
  if (typeof data.trainerName !== 'string' || !data.trainerName.trim()) data.trainerName = 'Trainer';
  data.trainerName = data.trainerName.trim().slice(0, 14);
  if (!Number.isFinite(data.distance) || data.distance! < 0) data.distance = 0;
  if (!Number.isFinite(data.playTime) || data.playTime! < 0) data.playTime = 0;
  if (!Number.isFinite(data.time) || data.time! < 0) data.time = 9;
  data.rosterVersion = ROSTER_VERSION;
  return data as SaveData;
}

function readSlot(slot: number): SaveData | null {
  try {
    const raw = localStorage.getItem(slotKey(slot));
    return raw ? parseSave(raw) : null;
  } catch { return null; }
}

/** Older builds kept one save; move it into slot 1 the first time slots are used. */
function migrateLegacySave(): void {
  try {
    for (let slot = 1; slot <= SLOT_COUNT; slot++) if (localStorage.getItem(slotKey(slot))) return;
    const saved = localStorage.getItem(SAVE_KEY);
    if (saved && parseSave(saved)) { localStorage.setItem(slotKey(1), saved); return; }
    const old = localStorage.getItem(OLD_SAVE_KEY);
    if (old) {
      const data = JSON.parse(old) as { seed?: string; x?: number; z?: number };
      if (typeof data.seed === 'string' && Number.isFinite(data.x) && Number.isFinite(data.z)) {
        const legacy = Game.fresh(data.seed);
        legacy.data.x = data.x!;
        legacy.data.z = data.z!;
        localStorage.setItem(slotKey(1), JSON.stringify(legacy.data));
      }
    }
  } catch { /* storage unavailable */ }
}

function load(): Game | null {
  migrateLegacySave();
  let last = 1;
  try { last = Number(localStorage.getItem(LAST_SLOT_KEY)) || 1; } catch { /* storage unavailable */ }
  if (last < 1 || last > SLOT_COUNT) last = 1;
  for (const slot of [last, ...Array.from({ length: SLOT_COUNT }, (_, i) => i + 1).filter((n) => n !== last)]) {
    const data = readSlot(slot);
    if (data) { currentSlot = slot; return new Game(data); }
  }
  currentSlot = last;
  return null;
}

const loadedGame = load();
let game = loadedGame ?? Game.fresh(randomSeed(), null);
if (!loadedGame) {
  starterOffer = { seed: game.data.seed, speciesId: null, generation: 1, shiny: Math.random() < 1 / SHINY_ODDS, replaceGame: false, name: '', step: 'name', slot: currentSlot };
  panel = 'starter';
}
let world = new World(game.data.seed);
let view = new WorldView(gameElement, world, loadSettings().quality);
view.isBushBare = (x, z) => bushBare(x, z);
view.isItemFound = (key) => game.itemFound(key);
view.isLegendAt = (key) => !!legendFor(game.data.seed, 'summit', key) && game.legendHere(key);
view.setFacing(game.data.heading, true);
/** The tent counts as a little building of its own while you're inside it. */
function tentBuilding(camp: Camp): Building {
  return { kind: 'tent', x: Math.round(camp.x), z: Math.round(camp.z), width: 3, depth: 3, facing: 0 };
}
/** Whatever building the trainer is currently inside, including their own tent. */
function currentBuilding(): Building | null {
  const inside = game.data.inside;
  if (!inside) return null;
  if (inside.tent) return game.data.camp ? tentBuilding(game.data.camp) : null;
  return world.buildingAt(inside.x, inside.z);
}
const dexButtonElement = document.querySelector<HTMLButtonElement>('#dex-button')!;
const mapButtonElement = document.querySelector<HTMLButtonElement>('#map-button')!;
/** The Pokédex and map only appear once Professor Oak has handed them over. */
function syncUnlocks(): void {
  view.showItems = !!game.data.itemFinder;
  const locked = !game.hasPokedex;
  if (dexButtonElement.hidden !== locked) { dexButtonElement.hidden = locked; mapButtonElement.hidden = locked; }
}
/** Rooms are laid out with the door behind you, whichever way the building faces outside, so step in facing the room. */
function faceIntoRoom(): void {
  game.data.heading = Math.PI;
  view.setFacing(Math.PI, true);
}

/** Your house in the starting town (new games begin inside it). */
function homeBuilding(seed = game.data.seed): Building | null {
  const homeWorld = seed === world.seed ? world : new World(seed);
  const town = homeWorld.settlementAtGrid(0, 0);
  return town ? homeWorld.buildings(town).find((b) => b.home) ?? null : null;
}
function labBuilding(): Building | null {
  const town = world.settlementAtGrid(0, 0);
  return town ? world.buildings(town).find((b) => b.kind === 'lab') ?? null : null;
}
let oakGift = '';
/** Like in FireRed: try to leave town without a Pokémon and Professor Oak stops you. */
function oakStops(): void {
  if (panel || game.battle) return;
  panel = 'oakstop';
  audio.play('menu');
  renderPanel();
}
function followOak(): void {
  const lab = labBuilding();
  panel = null;
  overlayElement.hidden = true;
  if (!lab) return;
  const step = doorstep(lab);
  game.data.x = step.x; game.data.z = step.z; game.data.heading = Math.PI;
  game.data.inside = { x: lab.x, z: lab.z, px: 0, pz: 1.1 };
  prepareBuilding(lab);
  view.enterBuilding(lab);
  view.setFacing(Math.PI, true);
  audio.play('door');
  showMessage('Oak: Here we are — my lab! Go on, pick one of the Poké Balls on the table.');
  save();
}

function restoreInterior(): void {
  view.setCamp(game.data.camp ?? null);
  const inside = game.data.inside;
  if (!inside) return;
  const building = currentBuilding();
  if (building?.x === inside.x && building.z === inside.z) { prepareBuilding(building); view.enterBuilding(building); }
  else game.data.inside = undefined;
}

/** Towns are laid out differently now, so an older save may stand the trainer in a wall or a stream: step them out. */
function rescueFromBlockedSpot(): void {
  if (game.data.inside) return;
  const blocked = (x: number, z: number) => { const t = world.tile(x, z); return !!t.building || t.obstacle || t.tree || (t.kind === 'water' && !game.data.surf); };
  const tx = Math.floor(game.data.x), tz = Math.floor(game.data.z);
  if (!blocked(tx, tz)) return;
  for (let r = 1; r < 40; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    if (blocked(tx + dx, tz + dz) || world.tile(tx + dx, tz + dz).kind === 'water') continue;
    game.data.x = tx + dx + 0.5;
    game.data.z = tz + dz + 0.5;
    view.setFacing(game.data.heading, true);
    return;
  }
}
restoreInterior();
rescueFromBlockedSpot();
queueMicrotask(() => syncPets());
const settings = loadSettings();
if (!loadedGame) { settings.quality = 'high'; settings.controls = 'buttons'; }
const audio = new GameAudio();

function applySettings(): void {
  document.body.classList.toggle('large-text', settings.largeText);
  document.body.classList.toggle('high-contrast', settings.highContrast);
  document.body.classList.toggle('reduced-motion', settings.reducedMotion);
  document.body.classList.toggle('button-controls', settings.controls === 'buttons');
  view.setQuality(settings.quality);
  view.setReducedMotion(settings.reducedMotion);
  view.setZoom(settings.zoom);
  audio.setOptions(settings.music, settings.effects, settings.volume);
  audio.cryStyle = settings.cries;
  view.onThunder = (delay) => audio.thunder(delay);
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
}
applySettings();

function showMessage(text: string): void {
  messageElement.textContent = text;
  messageElement.classList.toggle('show', Boolean(text));
  messageTimer = Math.min(7, 3 + text.length / 30);
}

function save(announce = false): void {
  if (starterOffer && !starterOffer.replaceGame) return;
  try {
    game.data.savedAt = Date.now();
    localStorage.setItem(slotKey(currentSlot), JSON.stringify(game.data));
    localStorage.setItem(LAST_SLOT_KEY, String(currentSlot));
    if (announce) showMessage('Game saved.');
  } catch { if (announce) showMessage('Could not save to this browser.'); }
}

/** Replace the running game, world and view with another save. */
function startSession(data: SaveData): void {
  view.dispose();
  game = new Game(data);
  world = new World(data.seed);
  mapView.setWorld(world);
  lastReveal = { x: Infinity, z: Infinity };
  view = new WorldView(gameElement, world, settings.quality);
  view.isBushBare = (x, z) => bushBare(x, z);
  view.isItemFound = (key) => game.itemFound(key);
  view.isLegendAt = (key) => !!legendFor(game.data.seed, 'summit', key) && game.legendHere(key);
  applySettings();
  view.setFacing(game.data.heading, true);
  restoreInterior();
  rescueFromBlockedSpot();
  syncPets();
  panel = null;
  activeTrader = null;
  activeBuilding = null;
  overlayElement.hidden = true;
  encounterDistance = 0;
  lastEnteredDoor = null;
}

function beginNewGame(slot: number, seed = randomSeed(), name = ''): void {
  audio.play('menu');
  // Every new adventure starts on high graphics with the button controls; both can be changed in Settings.
  settings.quality = 'high';
  settings.controls = 'buttons';
  joystickTurn = 0; joystickForward = 0;
  applySettings();
  starterOffer = { seed, speciesId: null, generation: 1, shiny: Math.random() < 1 / SHINY_ODDS, replaceGame: true, name, step: 'name', slot };
  panel = 'starter';
  renderPanel();
}

// Older saves can be standing on a walkway that has become open sea.
if (loadedGame && !game.data.surf && !game.data.inside && world.tile(Math.floor(game.data.x), Math.floor(game.data.z)).kind === 'water') {
  const { x, z } = game.data;
  let shore: [number, number] | null = null;
  for (let distance = 1; distance <= 160 && !shore; distance += 2) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = Math.floor(x + dx * distance), nz = Math.floor(z + dz * distance);
      const tile = world.tile(nx, nz);
      if (tile.kind !== 'water' && !tile.island && !tile.building) { shore = [nx + 0.5, nz + 0.5]; break; }
    }
  }
  [game.data.x, game.data.z] = shore ?? [1.5, 1.5];
  showMessage('Ocean walkways are gone. You were moved to nearby shore; buy a raft to cross open water.');
  save();
}

function health(mon: Pokemon): string { return bar(mon.hp, maxHp(mon), 'hp'); }

function experience(mon: Pokemon): string {
  const xp = xpProgress(mon);
  return bar(xp.earned, xp.needed, 'xp');
}

function shinyMark(shiny: boolean): string { return shiny ? `<span class="shiny-mark" title="Shiny">${icon('sparkle')}</span>` : ''; }
function closePanel(): void {
  if (game.battle || battleBusy) return;
  if (panel === 'starter' && starterOffer && !starterOffer.replaceGame) return;
  if (panel === 'starter') starterOffer = null;
  if (panel === 'map') mapView.unmount();
  panel = null;
  activeBuilding = null;
  activeTrader = null;
  overlayElement.hidden = true;
  overlayElement.classList.remove('map-mode');
}

// ───────── Gyms and trainer battles ─────────
let gymPick = 0;
let badgesBefore = game.badgeCount;
function gymAt(building: Building) {
  const city = world.settlementNear(building.x, building.z)!;
  return gymFor(game.data.seed, city);
}
/** Gyms are themed by type: tint the arena before it's built. */
function prepareBuilding(building: Building): void {
  if (building.kind === 'lab') building.starterTaken = game.hasPokemon;
  if (building.kind === 'gym') building.accent = parseInt(gymAt(building).colour.slice(1), 16);
}
function gymWelcome(building: Building): string {
  const gym = gymAt(building);
  return `${gym.city} Gym — ${displayName(gym.type)} type. Leader ${gym.leader} waits at the back.`;
}
function startTrainerFight(spec: TrainerSpec): void {
  if (!game.startTrainerBattle(spec)) { showMessage('Your Pokémon need healing first.'); return; }
  badgesBefore = game.badgeCount;
  panel = null;
  audio.play('encounter');
  renderBattle();
  save();
}

// ───────── Weather, time and place ─────────
let placeCache = { x: NaN, z: NaN, place: null as 'churchyard' | 'peak' | 'lighthouse' | null };
/** Is the trainer in a churchyard (among the graves) or up above the snowline? */
function specialPlace(tile: Tile): 'churchyard' | 'peak' | 'lighthouse' | null {
  const tx = Math.floor(game.data.x), tz = Math.floor(game.data.z);
  if (placeCache.x === tx && placeCache.z === tz) return placeCache.place;
  let place: 'churchyard' | 'peak' | 'lighthouse' | null = null;
  if (tile.settlement && !tile.building) {
    for (let dz = -3; dz <= 3 && !place; dz++) for (let dx = -3; dx <= 3 && !place; dx++) if (world.tile(tx + dx, tz + dz).feature === 'grave') place = 'churchyard';
  } else if (!tile.settlement && world.elevation(game.data.x, game.data.z) > 11.5) place = 'peak';
  else if (!tile.settlement && world.landmarksNear(game.data.x, game.data.z).some((l) => l.kind === 'lighthouse')) place = 'lighthouse';
  placeCache = { x: tx, z: tz, place };
  return place;
}
/** The place card line when the weather, hour or place changes who's about (only where wild Pokémon live). */
function moodLabel(tile: Tile): string | null {
  const place = specialPlace(tile);
  const wild = tile.kind === 'grass' || (tile.kind === 'water' && baitWaiting) || place === 'peak' || (place === 'churchyard' && isNight());
  if (!wild) return null;
  return encounterMood({ weather: weatherStrength > 0.4 ? weatherNow : 'clear', hour: (game.data.time ?? 9) % 24, place }, isNight()).label;
}

// ───────── Legendary Pokémon ─────────
/**
 * Try to meet the legendary at a shrine. Returns true if a battle started.
 * `quiet` skips the "nothing here" message (for places where nothing may be expected).
 */
function shrine(kind: ShrineKind, key: string, quiet = false): boolean {
  const speciesId = legendFor(game.data.seed, kind, key);
  if (!speciesId) { if (!quiet) showMessage(kind === 'ruins' ? 'An ancient statue. It seems to be watching you…' : kind === 'cave' ? 'A great crystal, humming softly. Nothing stirs.' : 'Nothing happens.'); return false; }
  if (!game.legendHere(key)) {
    if (!quiet) showMessage(game.data.legends?.[`${game.data.seed}|${key}`] === 'caught' ? 'It\'s quiet now. The legendary Pokémon that lived here travels with you.' : 'The air is still. Whatever was here has gone for now — maybe it will be back tomorrow.');
    return false;
  }
  if (!game.data.party.some((m) => m.hp > 0)) { showMessage('You sense something powerful… but your Pokémon need healing first.'); return false; }
  showMessage(SHRINE_HINTS[kind]);
  if (!game.startLegendBattle(speciesId, key)) return false;
  lastLegendKey = key;
  panel = null;
  audio.play('encounter');
  renderBattle();
  save();
  return true;
}

function nearbySummit(): { key: string; x: number; z: number } | null {
  if (game.data.inside) return null;
  const cx = Math.floor(game.data.x / 32), cz = Math.floor(game.data.z / 32);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const site = world.summitShrine(cx + dx, cz + dz);
    const key = site && `summit:${site.x},${site.z}`;
    if (site && key && legendFor(game.data.seed, 'summit', key) && game.legendHere(key) && Math.hypot(site.x + 0.5 - game.data.x, site.z + 0.5 - game.data.z) < 1.6) return { key, x: site.x, z: site.z };
  }
  return null;
}

let churchChill = -1;
let lastLegendKey: string | null = null;
/** Around midnight in a churchyard that holds a legendary, it rises as you walk among the graves. */
function churchyardLegend(tile: Tile): void {
  const hour = (game.data.time ?? 9) % 24;
  if (!(hour >= 23 || hour < 1) || game.battle || panel || !tile.settlement) return;
  const church = world.buildings(tile.settlement).find((b) => b.kind === 'church');
  if (!church || specialPlace(tile) !== 'churchyard') return;
  const key = `church:${church.x},${church.z}`;
  const day = Math.floor((game.data.time ?? 0) / 24);
  if (churchChill === day) return;
  churchChill = day;
  shrine('churchyard', key, true);
}

// ───────── Hidden items ─────────
function nearbyItem(): { key: string; kind: string; x: number; z: number } | null {
  if (game.data.inside || !game.data.itemFinder) return null;
  const cx = Math.floor(game.data.x / 32), cz = Math.floor(game.data.z / 32);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const site = world.itemSite(cx + dx, cz + dz);
    if (site && !game.itemFound(site.key) && Math.hypot(site.x + 0.5 - game.data.x, site.z + 0.5 - game.data.z) < 1.4) return site;
  }
  return null;
}

// ───────── Quests ─────────
/** Lost quest Pokémon still out in the wild. */
function syncPets(): void {
  view.setPets((game.data.quests ?? []).filter((q) => q.kind === 'lost' && !q.found && q.id.startsWith(`${game.data.seed}|`)).map((q) => ({ key: q.id, x: q.spot!.x, z: q.spot!.z, speciesId: q.speciesId! })));
}
function nearbyPet(): Quest | null {
  if (game.data.inside) return null;
  return (game.data.quests ?? []).find((q) => q.kind === 'lost' && !q.found && q.id.startsWith(`${game.data.seed}|`) && Math.hypot(q.spot!.x + 0.5 - game.data.x, q.spot!.z + 0.5 - game.data.z) < 1.6) ?? null;
}
/** Map pins: where to go next for each quest in this world. */
function questPins(): Array<{ x: number; z: number; label: string }> {
  return (game.data.quests ?? []).filter((q) => q.id.startsWith(`${game.data.seed}|`)).map((q) => {
    if (q.kind === 'deliver') return { x: q.target!.x + 0.5, z: q.target!.z + 0.5, label: `Parcel for ${q.target!.name}` };
    if (q.kind === 'lost' && !q.found) return { x: q.spot!.x + 0.5, z: q.spot!.z + 0.5, label: `Lost ${displayName(species(q.speciesId!).name)}` };
    return { x: q.giver.x + 0.5, z: q.giver.z + 0.5, label: q.giver.name };
  });
}

// ───────── Route trainers ─────────
type RouteSite = { x: number; z: number; facing: number; key: string };
const trainerAlert = document.querySelector<HTMLDivElement>('#trainer-alert')!;

function routeSitesNear(x: number, z: number): RouteSite[] {
  const out: RouteSite[] = [];
  const cx = Math.floor(x / 48), cz = Math.floor(z / 48);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const site = world.trainerSite(cx + dx, cz + dz); if (site) out.push(site); }
  return out;
}

function nearbyRouteTrainer(): RouteSite | null {
  if (game.data.inside) return null;
  return routeSitesNear(game.data.x, game.data.z).find((s) => Math.hypot(s.x + 0.5 - game.data.x, s.z + 0.5 - game.data.z) < 1.7) ?? null;
}

/** Your strongest able Pokémon's level: trainers match it, just like wild Pokémon. */
function partyLevel(): number { return Math.max(5, game.levelBasis); }

/** Each route trainer can only be battled once. */
function routeBeaten(site: RouteSite): boolean { return game.beat(`route:${site.x},${site.z}`) || game.beat(`route:${Math.floor(site.x / 48)},${Math.floor(site.z / 48)}`); }

function routeSpec(site: RouteSite): TrainerSpec {
  return routeTrainer(game.data.seed, site.x, site.z, partyLevel(), BIOME_TYPE[world.tile(site.x, site.z).biome] ?? null);
}

function challengeRouteTrainer(site: RouteSite): void {
  const spec = routeSpec(site);
  if (routeBeaten(site)) { showMessage(`${spec.title} ${spec.name}: "${spec.defeat} Good luck out there!"`); return; }
  if (!game.data.party.some((m) => m.hp > 0)) { showMessage(`${spec.title} ${spec.name}: "Your Pokémon look worn out. Heal up and come back!"`); return; }
  showMessage(`${spec.title} ${spec.name}: "${spec.intro}"`);
  startTrainerFight(spec);
}

/** Route trainers wait for you to come and challenge them (walk up and talk). */
function updateRouteTrainers(_dt: number): void {
  trainerAlert.hidden = true;
  // A trainer you walk up to turns to face you.
  view.trainerSpotted = nearbyRouteTrainer()?.key ?? null;
}

// ───────── World map ─────────
/** Explored map cells for the world you're in. */
let explored = new Set<string>();
let exploredSeed = '';
function exploredCells(): Set<string> {
  if (exploredSeed !== game.data.seed) {
    exploredSeed = game.data.seed;
    explored = new Set(game.data.explored?.[game.data.seed] ?? []);
  }
  return explored;
}
let lastReveal = { x: Infinity, z: Infinity };
/** Reveal the map around the trainer (only when they've moved a few steps). */
function revealAround(): void {
  if (game.data.inside) return;
  if (Math.hypot(game.data.x - lastReveal.x, game.data.z - lastReveal.z) < 4) return;
  lastReveal = { x: game.data.x, z: game.data.z };
  const cells = exploredCells();
  let added = false;
  for (const key of cellsAround(game.data.x, game.data.z)) if (!cells.has(key)) { cells.add(key); added = true; }
  if (added) (game.data.explored ??= {})[game.data.seed] = [...cells];
}
const mapView = new MapView(world, () => ({ x: game.data.x, z: game.data.z, heading: game.data.heading, explored: exploredCells(), camp: game.data.camp ?? null, pins: questPins() }));

function openMap(): void {
  if (game.battle || battleBusy || starterOffer || panel === 'map') return;
  if (!game.hasPokedex) { showMessage('You don\'t have a map yet — Professor Oak might have one.'); return; }
  if (panel) closePanel();
  revealAround();
  audio.play('menu');
  panel = 'map';
  renderPanel();
}


function delay(ms: number): Promise<void> { return new Promise((resolve) => window.setTimeout(resolve, ms)); }

type BattleTab = 'fight' | 'bag' | 'party';
let battleTab: BattleTab = 'fight';
let battleBusy = false;
let battleFx: { allyLunge?: boolean; allyEnter?: boolean } = {};
let shownHp: { wild: number; wildUid: string; lead: number; leadUid: string } | null = null;
let battleBiome: Biome = 'grassland';
let battleHabitat: 'grass' | 'water' = 'grass';
let backdropMarkup = '';

/** After markup is inserted, slide every bar from its starting width to its target. */
function animateBars(): void {
  const fills = Array.from(dialogElement.querySelectorAll<HTMLSpanElement>('.bar-fill[data-target]'));
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const fill of fills) fill.style.width = `${fill.dataset.target}%`;
  }));
}

function sparkleBurst(count = 7): string {
  return `<div class="sparkles" aria-hidden="true">${Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return `<i style="left:${50 + Math.cos(angle) * 34}%;top:${50 + Math.sin(angle) * 34}%;animation-delay:${i * 70}ms">${icon('sparkle')}</i>`;
  }).join('')}</div>`;
}

async function playBattleIntro(intro: NonNullable<typeof battleIntro>, lead: Pokemon, wild: Pokemon): Promise<void> {
  let spritesLoaded = true;
  audio.preloadCry(wild.speciesId);
  audio.preloadCry(lead.speciesId);
  try {
    await Promise.all([loadSpriteCode([lead.speciesId], lead.shiny), loadSpriteCode([wild.speciesId], wild.shiny), delay(settings.reducedMotion ? 0 : 750)]);
  } catch { spritesLoaded = false; }
  if (battleIntro !== intro || game.battle !== intro.battle) return;
  intro.phase = settings.reducedMotion || !spritesLoaded ? 'ready' : 'silhouette';
  if (intro.phase === 'ready') { battleFx.allyEnter = true; void audio.cry(wild.speciesId); }
  renderBattle();
  if (intro.phase === 'ready') return;
  await delay(900);
  if (battleIntro !== intro || game.battle !== intro.battle) return;
  intro.phase = 'reveal';
  audio.play(intro.battle.wild.shiny ? 'shiny' : 'reveal');
  void audio.cry(wild.speciesId, { delay: 0.2 });
  renderBattle();
  await delay(intro.battle.wild.shiny ? 1400 : 1000);
  if (battleIntro !== intro || game.battle !== intro.battle) return;
  intro.phase = 'ready';
  battleFx.allyEnter = true;
  renderBattle();
}

function battleClasses(): string {
  const hour = (game.data.time ?? 9) % 24;
  const tod = hour < 5.5 || hour >= 20 ? 'night' : hour < 7.5 || hour >= 17.5 ? 'dusk' : 'day';
  return ` tod-${tod}${weatherStrength > 0.5 && weatherNow !== 'clear' ? ` wx-${weatherNow}` : ''}`;
}

function battleStyle(): string {
  const scene = battleScene(battleBiome, battleHabitat);
  return `--sky:${scene.sky};--far:${scene.far};--ground:${scene.ground};--platform:${scene.platform}`;
}

function foeCard(wild: Pokemon, fromHp?: number): string {
  const entry = species(wild.speciesId);
  const trainer = game.battle?.trainer;
  const team = trainer ? `<div class="trainer-team" aria-label="${trainer.party.filter((m) => m.hp > 0).length} of ${trainer.party.length} Pokémon left">${trainer.title} ${trainer.name} ${trainer.party.map((m) => `<i class="${m.hp > 0 ? '' : 'out'}"></i>`).join('')}</div>` : '';
  return `<div class="info-card foe">${team}
    <div class="row1">${shinyMark(wild.shiny)}<span>${displayName(entry.name)}</span>${statusChip(wild.status)}<span class="lv">Lv ${wild.level}</span></div>
    <div class="types">${entry.types.map(typeChip).join('')}</div>
    <div class="hp-line"><span>HP</span>${bar(wild.hp, maxHp(wild), 'hp', fromHp)}</div>
  </div>`;
}

function allyCard(lead: Pokemon, fromHp?: number): string {
  const xp = xpProgress(lead);
  return `<div class="info-card ally">
    <div class="row1">${shinyMark(lead.shiny)}<span>${displayName(species(lead.speciesId).name)}</span>${statusChip(lead.status)}<span class="lv">Lv ${lead.level}</span></div>
    <div class="hp-line"><span>HP</span>${bar(lead.hp, maxHp(lead), 'hp', fromHp)}</div>
    <div class="hp-num">${lead.hp} / ${maxHp(lead)}</div>
    ${bar(xp.earned, xp.needed, 'xp')}
  </div>`;
}

function battleTabBody(lead: Pokemon): string {
  if (battleTab === 'bag') {
    const balls = (Object.keys(BALLS) as BallKind[]).map((kind) => `<button class="tile-button" data-action="ball" data-kind="${kind}" ${game.data[BALLS[kind].inventory] <= 0 ? 'disabled' : ''}>${itemArt(kind)}<span>${BALLS[kind].name}<small>× ${game.data[BALLS[kind].inventory]}</small></span></button>`).join('');
    return `<div class="bag-grid">${balls}<button class="tile-button" data-action="potion" ${game.data.potions <= 0 || lead.hp >= maxHp(lead) ? 'disabled' : ''}>${itemArt('potion')}<span>Potion<small>× ${game.data.potions} · +20 HP</small></span></button><button class="tile-button" data-action="berry" ${!game.data.berries || lead.hp >= maxHp(lead) ? 'disabled' : ''}>${itemArt('berry')}<span>Berry<small>× ${game.data.berries ?? 0} · +${game.berryHeal(lead)} HP</small></span></button></div>`;
  }
  if (battleTab === 'party') {
    return `<div class="switch-grid">${game.data.party.map((mon, i) => `<button class="party-switch${mon === lead ? ' current' : ''}" data-action="switch" data-index="${i}" ${mon.hp <= 0 || mon === lead ? 'disabled' : ''}>${portrait(mon.speciesId, 'mini', mon.shiny)}<span>${displayName(species(mon.speciesId).name)} <small>Lv ${mon.level}</small>${bar(mon.hp, maxHp(mon))}</span></button>`).join('')}</div>`;
  }
  return `<div class="move-grid">${game.movesFor(lead).map((entry, index) => {
    const pp = game.ppFor(lead, entry);
    const power = entry.damageClass === 'status' ? 'Status' : entry.power ? `Pow ${entry.power}` : 'Varies';
    const type = game.moveType(lead, entry);
    return `<div class="move-wrap"><button class="move" style="--type:${typeColour(type)}" data-action="attack" data-move="${entry.id}" data-move-slot="${index + 1}" aria-keyshortcuts="${index + 1}" title="${htmlText(moveSummary(entry))}" ${pp <= 0 ? 'disabled' : ''}>
      <span class="key">${index + 1}</span><span><span class="move-name">${displayName(entry.name)}</span><span class="move-meta">${displayName(type)} · ${power}</span></span><span class="pp">${pp}/${entry.pp}</span></button><button class="move-info${battleMoveInfo === entry.id ? ' active' : ''}" data-action="move-info" data-move="${entry.id}" aria-label="About ${displayName(entry.name)}">i</button></div>`;
  }).join('')}</div>`;
}

/** Which move's description is showing in the battle text box (tap ⓘ on a move). */
let battleMoveInfo: number | null = null;
/** A move's facts: category, power, accuracy, PP and its added effects (flinching, draining, priority…). */
function moveFacts(m: Move): string[] {
  const facts = [m.damageClass === 'status' ? 'Status' : `${m.damageClass === 'physical' ? 'Physical' : 'Special'}${m.power ? ` · Power ${m.power}` : ''}`];
  facts.push(m.accuracy === null ? 'Never misses' : `Accuracy ${m.accuracy}%`, `${m.pp} PP`);
  if (m.priority) facts.push(`Priority ${m.priority > 0 ? '+' : ''}${m.priority}`);
  if (m.minHits > 1 || m.maxHits > 1) facts.push(m.minHits === m.maxHits ? `Hits ${m.minHits} times` : `Hits ${m.minHits}–${m.maxHits} times`);
  if (m.critRate > 0) facts.push('High critical-hit ratio');
  if (m.flinchChance > 0) facts.push(`${m.flinchChance}% chance to flinch`);
  if (m.drain > 0) facts.push(`Drains ${m.drain}% of damage dealt`);
  if (m.drain < 0) facts.push(`${-m.drain}% recoil`);
  if (m.healing > 0) facts.push(`Heals ${m.healing}% of max HP`);
  const ailment = m.ailment !== 'none' ? m.ailment.replace(/-/g, ' ') : '';
  if (ailment && m.damageClass !== 'status' && (m.ailmentChance || m.effectChance)) facts.push(`${m.ailmentChance || m.effectChance}% chance to ${ailment === 'paralysis' ? 'paralyse' : ailment === 'sleep' ? 'cause sleep' : ailment === 'confusion' ? 'confuse' : ailment === 'freeze' ? 'freeze' : ailment === 'burn' ? 'burn' : ailment === 'poison' ? 'poison' : ailment}`);
  return facts;
}
function moveSummary(m: Move): string { return `${displayName(m.name)} (${displayName(m.type)}): ${m.text ? `${m.text} ` : ''}${moveFacts(m).join(' · ')}`; }
function moveInfoCard(m: Move): string {
  return `<div class="move-info-card"><strong>${displayName(m.name)}</strong> <span class="type-chip" style="--type:${typeColour(m.type)}">${displayName(m.type)}</span><p>${htmlText(m.text || 'No description.')}</p><small>${moveFacts(m).join(' · ')}</small></div>`;
}

function renderBattle(): void {
  const battle = game.battle;
  if (!battle) {
    if (battleBusy) return;
    battleIntro = null;
    overlayElement.classList.remove('battle-mode', 'battle-wipe');
    overlayElement.hidden = true;
    return;
  }
  overlayElement.hidden = false;
  overlayElement.classList.add('battle-mode');
  dialogElement.className = 'battle-host';
  const lead = game.lead;
  const wild = battle.wild;
  if (battleIntro?.battle !== battle) {
    battleIntro = { battle, phase: 'spiral' };
    battleTab = 'fight';
    shownHp = null;
    battleFx = {};
    const tile = world.tile(Math.floor(game.data.x), Math.floor(game.data.z));
    battleBiome = tile.biome;
    // The backdrop shows where you are (or where you cast your line), not what kind of Pokémon it is.
    battleHabitat = game.battle?.habitat ?? (tile.kind === 'water' ? 'water' : 'grass');
    backdropMarkup = battleBackdrop(battleBiome, battleHabitat, Math.floor(game.data.x) * 31 + Math.floor(game.data.z) * 17);
    audio.play('encounter');
    void playBattleIntro(battleIntro, lead, wild);
  }
  const phase = battleIntro.phase;
  overlayElement.classList.toggle('battle-wipe', phase === 'spiral');
  if (phase === 'spiral') {
    dialogElement.innerHTML = `<div class="encounter-wipe" role="status" aria-label="A wild Pokémon is appearing">${Array.from({ length: 8 }, (_, i) => `<span style="top:${i * 12.5 - 0.5}%;animation-delay:${i * 45}ms"></span>`).join('')}</div>`;
    return;
  }
  if (!hasSpriteCode(lead.speciesId, lead.shiny)) void loadSpriteCode([lead.speciesId], lead.shiny).then(() => { if (game.battle === battle) renderBattle(); });
  if (!hasSpriteCode(wild.speciesId, wild.shiny)) void loadSpriteCode([wild.speciesId], wild.shiny).then(() => { if (game.battle === battle) renderBattle(); });
  const foeArt = `<div class="${wild.shiny ? 'shiny-art' : ''}">${portrait(wild.speciesId, 'portrait', wild.shiny)}</div>`;
  if (phase === 'silhouette' || phase === 'reveal') {
    const trainer = battle.trainer;
    const banner = battle.legend ? (phase === 'silhouette' ? 'A powerful presence…' : `${wild.shiny ? '✦ ' : ''}The legendary ${monName(wild)} appeared!`) : trainer ? (phase === 'silhouette' ? `${trainer.title} ${trainer.name} wants to battle!` : `${trainer.name} sent out ${monName(wild)}!`) : phase === 'silhouette' ? 'Something stirs…' : `${wild.shiny ? '✦ ' : ''}A wild ${monName(wild)} appeared!`;
    dialogElement.innerHTML = `<div class="battle${battleClasses()}" style="${battleStyle()}">${backdropMarkup}
      <div class="battle-field">
        <div class="battle-stage foe"><div class="platform"></div><div class="battle-mon ${phase === 'silhouette' ? 'enter-foe silhouette' : 'reveal'}">${foeArt}</div>${phase === 'reveal' && wild.shiny ? sparkleBurst(9) : ''}</div>
        <div class="battle-banner${wild.shiny && phase === 'reveal' ? ' shiny' : ''}" role="status" aria-live="polite">${banner}</div>
      </div>
      ${phase === 'silhouette' ? `<div class="encounter-wipe out">${Array.from({ length: 8 }, (_, i) => `<span style="top:${i * 12.5 - 0.5}%;animation-delay:${i * 40}ms"></span>`).join('')}</div><div class="encounter-flash"></div>` : ''}
    </div>`;
    return;
  }
  const foeHit = shownHp !== null && wild.hp < shownHp.wild;
  const sameLead = shownHp !== null && shownHp.leadUid === lead.uid;
  const allyHit = sameLead && lead.hp < shownHp!.lead;
  const allyEnter = battleFx.allyEnter || (shownHp !== null && !sameLead);
  const allyClass = allyEnter ? 'enter-ally' : battleFx.allyLunge ? 'lunge' : allyHit ? 'hit' : 'idle';
  // Cries: your Pokémon as it's sent out, a trainer's next Pokémon, and a lower, slower cry when one faints.
  if (allyEnter && lead.hp > 0) void audio.cry(lead.speciesId, { delay: 0.25 });
  if (shownHp !== null && shownHp.wildUid !== wild.uid) void audio.cry(wild.speciesId, { delay: 0.2 });
  else if (shownHp !== null && shownHp.wild > 0 && wild.hp === 0) void audio.cry(wild.speciesId, { delay: 0.3, pitch: 0.78 });
  if (sameLead && shownHp!.lead > 0 && lead.hp === 0) void audio.cry(lead.speciesId, { delay: 0.3, pitch: 0.78 });
  const foeClass = foeHit ? 'hit' : 'idle';
  const fromWild = shownHp?.wild, fromLead = sameLead ? shownHp!.lead : undefined;
  dialogElement.innerHTML = `<div class="battle${battleClasses()}" style="${battleStyle()}">${backdropMarkup}
    <div class="battle-field">
      ${foeCard(wild, fromWild)}
      <div class="battle-stage foe"><div class="platform"></div><div class="battle-mon ${foeClass}" ${foeHit && battleFx.allyLunge ? 'style="animation-delay:.25s"' : ''}>${foeArt}</div></div>
      <div class="battle-stage ally"><div class="platform"></div><div class="battle-mon ${allyClass}" ${allyHit && !battleFx.allyLunge ? 'style="animation-delay:.5s"' : ''}>${portrait(lead.speciesId, 'portrait', lead.shiny)}</div></div>
      ${allyCard(lead, fromLead)}
    </div>
    <div class="battle-panel">
      <div class="battle-log" aria-live="polite">${battleMoveInfo !== null && game.movesFor(lead).some((entry) => entry.id === battleMoveInfo) ? moveInfoCard(move(battleMoveInfo)) : battle.log || `What will ${displayName(species(lead.speciesId).name)} do?`}</div>
      <div class="battle-actions">
        <div class="battle-tabs" role="tablist">
          <button class="tab" data-action="battle-tab" data-tab="fight" aria-pressed="${battleTab === 'fight'}">${icon('sword')}Fight</button>
          <button class="tab" data-action="battle-tab" data-tab="bag" aria-pressed="${battleTab === 'bag'}">${icon('bag')}Bag</button>
          <button class="tab" data-action="battle-tab" data-tab="party" aria-pressed="${battleTab === 'party'}">${icon('swap')}Party</button>
          <button class="tab run-tab" data-action="run" aria-keyshortcuts="R" ${battle.trainer ? 'disabled title="You can\'t run from a trainer battle"' : ''}>${icon('run')}Run</button>
        </div>
        <div class="battle-tab-body">${battleTabBody(lead)}</div>
      </div>
    </div>
  </div>`;
  shownHp = { wild: wild.hp, wildUid: wild.uid, lead: lead.hp, leadUid: lead.uid };
  battleFx = {};
  animateBars();
}

function closeBattleOverlay(): void {
  battleBusy = false;
  battleIntro = null;
  overlayElement.classList.remove('battle-mode', 'battle-wipe');
  overlayElement.hidden = true;
}

/** Wild Pokémon fainted or the player's team was defeated: let the moment land. */
async function endBattleSequence(result: string, foeFainted: boolean): Promise<void> {
  battleBusy = true;
  const log = dialogElement.querySelector<HTMLDivElement>('.battle-log');
  if (log) log.textContent = result;
  const actions = dialogElement.querySelector<HTMLDivElement>('.battle-actions');
  if (actions) actions.style.visibility = 'hidden';
  const foe = dialogElement.querySelector<HTMLDivElement>('.battle-stage.foe .battle-mon');
  const ally = dialogElement.querySelector<HTMLDivElement>('.battle-stage.ally .battle-mon');
  if (foeFainted) {
    ally?.classList.replace('idle', 'lunge');
    const fill = dialogElement.querySelector<HTMLSpanElement>('.info-card.foe .bar-fill');
    if (fill) { fill.style.width = '0%'; fill.className = 'bar-fill bad'; }
    window.setTimeout(() => { foe?.classList.remove('idle', 'hit'); foe?.classList.add('faint'); }, settings.reducedMotion ? 0 : 450);
  } else ally?.classList.add('faint');
  await delay(settings.reducedMotion ? 300 : 1900);
  closeBattleOverlay();
  // Whited out: wake inside your tent, or at the last Pokémon Centre you used.
  const whitedOut = !foeFainted && result.includes('Your party fainted');
  if (whitedOut && game.data.inside) { if (view.hasInterior) view.exitBuilding(); restoreInterior(); if (game.data.inside && !game.data.inside.tent) { view.setFacing(Math.PI, true); audio.play('heal'); } save(); }
  else if (!game.data.inside && view.hasInterior) view.exitBuilding();
  if (lastLegendKey && !game.legendHere(lastLegendKey)) { view.hideGlint(lastLegendKey); lastLegendKey = null; }
  // A new badge: show it off.
  if (badgesBefore < game.badgeCount) { badgesBefore = game.badgeCount; audio.play('evolve'); panel = 'badges'; renderPanel(); }
  showMessage(result);
}

async function playThrow(kind: BallKind, caught: boolean, result: string, wild: Pokemon): Promise<void> {
  battleBusy = true;
  const battleRoot = dialogElement.querySelector<HTMLDivElement>('.battle');
  const foeStage = dialogElement.querySelector<HTMLDivElement>('.battle-stage.foe');
  const foeMon = foeStage?.querySelector<HTMLDivElement>('.battle-mon');
  const actions = dialogElement.querySelector<HTMLDivElement>('.battle-actions');
  if (actions) actions.style.visibility = 'hidden';
  const log = dialogElement.querySelector<HTMLDivElement>('.battle-log');
  if (log) log.textContent = `You threw a ${BALLS[kind].name}!`;
  if (!battleRoot || !foeStage || !foeMon || settings.reducedMotion) {
    if (caught) { closeBattleOverlay(); showMessage(result); } else { battleBusy = false; renderBattle(); }
    return;
  }
  const rootRect = battleRoot.getBoundingClientRect();
  const foeRect = foeMon.getBoundingClientRect();
  const startX = rootRect.left + rootRect.width * 0.18 + 22, startY = rootRect.bottom - rootRect.height * 0.22 - 22;
  const ball = document.createElement('div');
  ball.className = 'thrown-ball';
  ball.innerHTML = itemArt(kind);
  ball.style.setProperty('--tx', `${foeRect.left + foeRect.width / 2 - startX}px`);
  ball.style.setProperty('--ty', `${foeRect.top + foeRect.height * 0.55 - startY}px`);
  battleRoot.appendChild(ball);
  await delay(650);
  foeMon.classList.remove('idle', 'hit');
  foeMon.classList.add('captured');
  await delay(450);
  const wobbles = caught ? 3 : 1 + Math.floor(Math.random() * 3);
  ball.style.setProperty('--wobbles', String(wobbles));
  ball.className = 'thrown-ball wobble';
  await delay(wobbles * 500 + 250);
  if (caught) {
    ball.className = 'thrown-ball caught';
    audio.play('catch');
    foeStage.insertAdjacentHTML('beforeend', sparkleBurst(8));
    battleRoot.insertAdjacentHTML('beforeend', `<div class="battle-banner">Gotcha! ${monName(wild)} was caught!</div>`);
    if (log) log.textContent = result;
    await delay(1800);
    closeBattleOverlay();
    showMessage(result);
  } else {
    ball.className = 'thrown-ball burst';
    foeMon.classList.remove('captured');
    foeMon.classList.add('enter-foe');
    await delay(350);
    battleBusy = false;
    if (game.battle) renderBattle();
    else { closeBattleOverlay(); showMessage(result); }
  }
}

function runFromBattle(): void {
  if (!game.battle || battleBusy || battleIntro?.phase !== 'ready') return;
  const result = game.run();
  audio.play('run');
  renderBattle();
  showMessage(result);
  save();
}

function evolutionButtons(mon: Pokemon, availableOnly = false): string {
  const available = new Set(game.evolutionOptions(mon).map((entry) => entry.id));
  return game.evolutionCandidates(mon).filter((entry) => !availableOnly || available.has(entry.id)).map((entry) => `<button class="btn-small ${available.has(entry.id) ? 'btn-primary' : ''}" data-action="evolve" data-uid="${mon.uid}" data-target="${entry.id}" ${available.has(entry.id) ? '' : 'disabled'} title="${game.evolutionRequirement(mon, entry)}">${icon('sparkle')}Evolve → ${displayName(entry.name)}<small style="font-weight:700;opacity:.8">&nbsp;${game.evolutionRequirement(mon, entry)}</small></button>`).join('');
}

function artBackground(speciesId: number): string { return `--art-bg:${typeColour(species(speciesId).types[0])}38`; }

function monCard(mon: Pokemon, actions: string, options: { moves?: boolean; lead?: boolean } = {}): string {
  const entry = species(mon.speciesId);
  if (!hasSpriteCode(mon.speciesId, mon.shiny)) void loadSpriteCode([mon.speciesId], mon.shiny).then(() => { if (panel === 'party' || panel === 'pc') renderPanel(); });
  return `<article class="mon-card${mon.hp <= 0 ? ' fainted' : ''}">
    <div class="mon-art" data-action="cry" data-species="${mon.speciesId}" title="Hear its cry" style="${artBackground(mon.speciesId)}">${portrait(mon.speciesId, 'portrait', mon.shiny)}</div>
    <div class="mon-info">
      <div class="mon-name">${shinyMark(mon.shiny)}${displayName(entry.name)}${options.lead ? '<span class="lead-badge">Lead</span>' : ''}${statusChip(mon.status)}<span class="mon-level">Lv ${mon.level}</span></div>
      <div class="types">${entry.types.map(typeChip).join('')}</div>
      <div class="mon-extra">${abilityChip(mon)}${natureChip(mon)}${mon.held ? `<span title="${HELD_ITEMS[mon.held].text}">🎒 ${HELD_ITEMS[mon.held].name}</span>` : ''}</div>
      <div class="mon-statline">${statLine(mon)}</div>
      <div class="mon-stat"><span>HP</span><span>${mon.hp} / ${maxHp(mon)}</span></div>${health(mon)}
      <div class="mon-stat"><span>XP</span><span>${xpProgress(mon).earned} / ${xpProgress(mon).needed} to Lv ${mon.level + 1}</span></div>${experience(mon)}
      ${options.moves ? `<div class="move-list">${game.movesFor(mon).map((m) => `<button class="move-pill" style="--type:${typeColour(game.moveType(mon, m))}" data-action="move-about" data-move="${m.id}" title="${htmlText(moveSummary(m))}">${displayName(m.name)} <small>${game.ppFor(mon, m)}/${m.pp}</small></button>`).join('')}</div>` : ''}
    </div>
    ${actions ? `<div class="mon-actions">${actions}</div>` : ''}
  </article>`;
}

/** The Pokémon's ability, with its in-game description (and a note if it has no effect in battle here). */
function abilityChip(mon: Pokemon): string {
  const id = abilityOf(mon);
  const hidden = mon.abilitySlot === 2;
  const text = `${ABILITIES[id]?.text ?? ''}${ACTIVE_ABILITIES.has(id) ? '' : ' (No effect in battle in this game yet.)'}`;
  return `<span class="ability-chip${hidden ? ' hidden-ability' : ''}${ACTIVE_ABILITIES.has(id) ? '' : ' inactive'}" title="${htmlText(text)}">✦ ${abilityName(id)}${hidden ? ' <small>Hidden</small>' : ''}</span>`;
}

/** Nature, stats and effort values, on the Party card. */
function natureChip(mon: Pokemon): string {
  const effect = natureEffect(mon.nature);
  const short = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
  const stats = [`HP ${maxHp(mon)}`, ...[1, 2, 3, 4, 5].map((i) => `${short[i]} ${stat(mon, i)}${effect?.up === i ? '↑' : effect?.down === i ? '↓' : ''}`)].join(' · ');
  const evTotal = (mon.evs ?? []).reduce((sum, value) => sum + value, 0);
  const name = mon.nature === undefined ? 'No nature' : NATURES[mon.nature];
  const detail = effect ? `+${STAT_NAMES[effect.up]}, −${STAT_NAMES[effect.down]}` : 'Neutral';
  return `<span title="${name}: ${detail}. ${stats}. Effort values: ${evTotal}/${EV_TOTAL_MAX}.">☯ ${name}</span>`;
}

function statLine(mon: Pokemon): string {
  const effect = natureEffect(mon.nature);
  const short = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
  return [1, 2, 3, 4, 5].map((i) => `<span class="${effect?.up === i ? 'up' : effect?.down === i ? 'down' : ''}">${short[i]} ${stat(mon, i)}</span>`).join('');
}

/** Nuggets you can sell to the shopkeeper. */
function treasureToSell(): string {
  const rows = ([['nugget', 'Nugget', game.data.nuggets ?? 0], ['bignugget', 'Big Nugget', game.data.bigNuggets ?? 0]] as const).filter(([, , count]) => count > 0);
  if (!rows.length) return '';
  return `<div class="sell-row"><strong>Sell</strong>${rows.map(([kind, name, count]) => `<div class="bag-item">${itemArt(kind)}<div><strong>${name} × ${count}</strong><small>₽${NUGGET_PRICES[kind].toLocaleString()} each</small></div><button class="btn-small btn-blue" data-action="sell-nuggets" data-item="${kind}">Sell · ₽${(NUGGET_PRICES[kind] * count).toLocaleString()}</button></div>`).join('')}</div>`;
}

/** Reorder the party: first place, or one step up or down. */
function orderButtons(mon: Pokemon): string {
  const party = game.data.party;
  if (party.length < 2) return '';
  const index = party.indexOf(mon);
  return `<span class="order-buttons">${index > 0 ? `<button class="btn-small" data-action="party-first" data-uid="${mon.uid}" title="Move to the front">Make lead</button>` : ''}<button class="icon-button small" data-action="party-up" data-uid="${mon.uid}" aria-label="Move up" ${index === 0 ? 'disabled' : ''}>${icon('arrowLeft')}</button><button class="icon-button small" data-action="party-down" data-uid="${mon.uid}" aria-label="Move down" ${index === party.length - 1 ? 'disabled' : ''}>${icon('arrowRight')}</button></span>`;
}

/** Choose what a Pokémon holds (from the bag). */
function heldPicker(mon: Pokemon): string {
  const bag = game.data.heldItems ?? {};
  const owned = (Object.keys(HELD_ITEMS) as HeldItemId[]).filter((id) => (bag[id] ?? 0) > 0 || mon.held === id);
  if (!owned.length) return '';
  return `<select class="held-select" data-action="give-held" data-uid="${mon.uid}" aria-label="Held item"><option value="">${mon.held ? 'Take item' : 'Give an item…'}</option>${owned.map((id) => `<option value="${id}" ${mon.held === id ? 'selected' : ''}>${HELD_ITEMS[id].name}${mon.held === id ? '' : ` (×${bag[id] ?? 0})`}</option>`).join('')}</select>`;
}
/** Each Mart stocks the basics plus a couple of type boosters. */
function shopHeldItems(): HeldItemId[] {
  const boosters = (Object.keys(HELD_ITEMS) as HeldItemId[]).filter((id) => HELD_ITEMS[id].boosts);
  const seed = Math.abs((activeBuilding?.x ?? 0) * 7 + (activeBuilding?.z ?? 0) * 13);
  return ['oran-berry', 'quick-claw', 'leftovers', 'focus-sash', 'lucky-egg', boosters[seed % boosters.length], boosters[(seed + 5) % boosters.length]];
}

function bagChips(): string {
  const chip = (kind: ItemKind, label: string, count: number | boolean) => `<span class="bag-chip${count === false || count === 0 ? ' owned-off' : ''}">${itemArt(kind)}${label}${typeof count === 'number' ? ` × ${count}` : ''}</span>`;
  return `<div class="bag-row">
    <span class="bag-chip">${icon('coin')}₽${game.data.money.toLocaleString()}</span>
    ${chip('poke', 'Poké', game.data.balls)}${chip('great', 'Great', game.data.greatBalls)}${chip('ultra', 'Ultra', game.data.ultraBalls)}
    ${chip('potion', 'Potion', game.data.potions)}${chip('berry', 'Berry', game.data.berries ?? 0)}${chip('stone', 'Evo item', game.data.stones)}${chip('cable', 'Link Cable', game.data.linkCables)}
    ${chip('rod', 'Rod', game.data.rod)}${chip('tracker', 'Tracker', game.data.tracker)}${chip('finder', 'Itemfinder', !!game.data.itemFinder)}${chip('ballreturn', 'Ball Return', !!game.data.ballReturn)}${chip('raft', 'Raft', game.data.surf)}
  </div>`;
}

function shopCard(kind: ItemKind, name: string, price: number, detail: string, action: string, stock?: number, owned = false): string {
  return `<article class="shop-card">${itemArt(kind)}<strong>${name}</strong><small>${detail}</small>
    <div class="price-row"><span class="price">${icon('coin')}${price.toLocaleString()}</span>${owned ? '<span class="owned-tag">Owned</span>' : `<button class="btn-small ${game.data.money >= price ? 'btn-blue' : ''}" data-action="${action}"${kind === 'poke' || kind === 'great' || kind === 'ultra' ? ` data-kind="${kind}"` : ''}>Buy</button>`}</div>
    ${stock === undefined ? '' : `<span class="in-bag">In bag: ${stock}</span>`}</article>`;
}

const STAT_LABELS = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
const STAT_COLOURS = ['#ff5959', '#f5ac78', '#fae078', '#9db7f5', '#a7db8d', '#fa92b2'];

/** Pokédex entries, category, height, weight and colour (from PokeAPI), loaded the first time the Pokédex opens. */
interface DexInfo { genus: string; height: number | null; weight: number | null; colour: string; entries: Array<{ game: string; text: string }> }
let dexInfo: Record<string, DexInfo> | null = null;
let dexInfoLoading = false;
let dexEntryIndex = 0;
function loadDexInfo(): void {
  if (dexInfo || dexInfoLoading) return;
  dexInfoLoading = true;
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  fetch(`${base}data/dex.json`).then((response) => response.json()).then((data: Record<string, DexInfo>) => {
    dexInfo = data;
    if (panel === 'dex') renderDexList();
  }).catch(() => { dexInfoLoading = false; });
}
function dexDetails(selected: Species, seen: boolean, caught: boolean): string {
  if (!seen) return '';
  loadDexInfo();
  const info = dexInfo?.[selected.id];
  if (!info) return dexInfo ? '' : '<div class="dex-entry muted">Loading Pokédex data…</div>';
  const feet = info.height !== null ? Math.round(info.height * 3.28084 * 12) : null;
  const facts = [
    info.genus ? `<div><small>Category</small><b>${htmlText(info.genus.replace(/ Pokémon$/, ''))}</b></div>` : '',
    info.height !== null ? `<div><small>Height</small><b>${info.height.toFixed(1)} m</b><em>${Math.floor(feet! / 12)}′${feet! % 12}″</em></div>` : '',
    info.weight !== null ? `<div><small>Weight</small><b>${info.weight.toFixed(1)} kg</b><em>${(info.weight * 2.20462).toFixed(1)} lb</em></div>` : '',
    info.colour ? `<div><small>Colour</small><b class="dex-colour"><i style="background:${DEX_COLOURS[info.colour] ?? '#999'}"></i>${info.colour[0].toUpperCase()}${info.colour.slice(1)}</b></div>` : '',
  ].join('');
  const abilities = speciesAbilities(selected.id);
  const abilityList = caught ? `<div class="dex-abilities"><small>Abilities</small>${abilities.map((id, i) => id ? `<span class="ability-chip${i === 2 ? ' hidden-ability' : ''}" title="${htmlText(ABILITIES[id]?.text ?? '')}">${abilityName(id)}${i === 2 ? ' <small>Hidden</small>' : ''}</span>` : '').join('')}</div>` : '';
  const entry = info.entries.length ? info.entries[dexEntryIndex % info.entries.length] : null;
  const text = caught
    ? entry ? `<div class="dex-entry"><p>${htmlText(entry.text)}</p><div class="dex-entry-foot"><span>Pokémon ${htmlText(entry.game)}</span>${info.entries.length > 1 ? `<button class="btn-small" data-action="dex-entry-next">Another entry (${dexEntryIndex % info.entries.length + 1}/${info.entries.length})</button>` : ''}</div></div>` : ''
    : '<div class="dex-entry muted">Catch one to read its Pokédex entry.</div>';
  return `<div class="dex-facts">${facts}</div>${abilityList}${text}<button class="btn-small dex-cry" data-action="cry" data-species="${selected.id}">${icon('sound')}Cry</button>`;
}
const DEX_COLOURS: Record<string, string> = { black: '#3a3a3a', blue: '#3b7dd8', brown: '#9a6b3f', gray: '#9a9a9a', green: '#4caf50', pink: '#f08fc0', purple: '#8e5bc8', red: '#e0453a', white: '#f4f4f4', yellow: '#f2cd3a' };

function renderDexList(): void {
  const list = dialogElement.querySelector<HTMLDivElement>('#dex-list');
  if (!list) return;
  const query = dexQuery.toLowerCase().trim();
  const matches = RELEASED_SPECIES.filter((entry) => !query || entry.name.includes(query) || String(entry.id).includes(query));
  const pageCount = Math.max(1, Math.ceil(matches.length / 48));
  dexPage = Math.min(dexPage, pageCount - 1);
  const selected = species(dexSelected);
  const selectedShiny = game.data.shinyCaught.includes(selected.id);
  const visible = matches.slice(dexPage * 48, dexPage * 48 + 48);
  const portraitIds = [selected.id, ...visible.map((entry) => entry.id)];
  if (portraitIds.some((id) => !hasSpriteCode(id))) void loadSpriteCode(portraitIds).then(() => { if (panel === 'dex') renderDexList(); });
  if (selectedShiny && !hasSpriteCode(selected.id, true)) void loadSpriteCode([selected.id], true).then(() => { if (panel === 'dex') renderDexList(); });
  const caught = game.data.caught.includes(selected.id);
  const seen = caught || game.data.seen.includes(selected.id);
  const tracked = game.data.trackedSpeciesId === selected.id;
  const preview = dialogElement.querySelector<HTMLDivElement>('#dex-preview');
  if (preview) {
    preview.className = `dex-detail${seen ? '' : ' unseen'}`;
    preview.innerHTML = `<div class="dex-feature-art" style="${artBackground(selected.id)}">${portrait(selected.id, 'portrait', selectedShiny)}</div>
      <div><span class="dex-no">${dexNumber(selected)}${selected.provisional ? ' · Preview species' : ''}</span><h4>${shinyMark(selectedShiny)}${displayName(selected.name)}</h4></div>
      <div class="types">${selected.types.map(typeChip).join('')}<span class="rarity rarity-${rarityOf(selected).replace(' ', '.')}">${rarityOf(selected)}</span></div>
      <div class="hint-text">${caught ? 'Caught' : seen ? 'Seen in the wild' : 'Not yet seen'}${selectedShiny ? ' · ✦ Shiny caught' : game.data.shinySeen.includes(selected.id) ? ' · ✦ Shiny seen' : ''}</div>
      ${dexDetails(selected, seen, caught)}
      <div class="stat-rows">${selected.stats.map((value, i) => `<div class="stat-row"><span>${STAT_LABELS[i]}</span><b>${value}</b><div class="stat-track"><span style="width:${Math.min(100, value / 1.6)}%;--stat:${STAT_COLOURS[i]}"></span></div></div>`).join('')}</div>
      <div class="dex-note">${tracked ? game.locationHint(selected.id) : game.data.tracker ? 'Track this Pokémon to find where it lives.' : 'Buy a Tracker at a Poké Mart to locate Pokémon.'}${isNocturnal(selected) ? '<br>☾ More common at night' : ''}${minimumWildLevel(selected) > 1 ? `<br>Wild from Lv ${minimumWildLevel(selected)} · appears once your party reaches Lv ${Math.max(1, minimumWildLevel(selected) - 2)}` : ''}</div>
      <button class="${tracked ? '' : 'btn-primary'} btn-wide" data-action="track" data-species="${selected.id}" ${game.data.tracker ? '' : 'disabled'}>${icon('target')}${tracked ? 'Stop tracking' : 'Track'}</button>`;
  }
  list.innerHTML = visible.map((entry) => {
    const isCaught = game.data.caught.includes(entry.id);
    const isSeen = isCaught || game.data.seen.includes(entry.id);
    return `<button class="dex-card ${isCaught ? 'caught' : isSeen ? 'seen' : 'unseen'}" data-action="dex-view" data-species="${entry.id}" aria-pressed="${entry.id === dexSelected}">
      ${isCaught ? icon('ball', 'caught-dot') : ''}${game.data.trackedSpeciesId === entry.id ? icon('target', 'tracked-dot') : ''}
      ${portrait(entry.id, 'dex-thumb')}<small>${dexNumber(entry)}</small><span>${displayName(entry.name)}</span></button>`;
  }).join('') || '<p class="muted">No species found.</p>';
  const paging = dialogElement.querySelector<HTMLDivElement>('#dex-paging');
  if (paging) paging.innerHTML = `<button class="icon-button" data-action="dex-prev" aria-label="Previous page" ${dexPage === 0 ? 'disabled' : ''}>${icon('arrowLeft')}</button><span>Page ${dexPage + 1} / ${pageCount} · ${matches.length} species</span><button class="icon-button" data-action="dex-next" aria-label="Next page" ${dexPage + 1 >= pageCount ? 'disabled' : ''}>${icon('arrowRight')}</button>`;
}

function tradeOffer(trader: TraderSite): { request: number; offer: number; key: string } {
  const rx = Math.round(trader.x / 96);
  const rz = Math.round(trader.z / 96);
  const pool = encounterPool(rx, rz, 'grass');
  let hash = 2166136261;
  for (const char of `${game.data.seed}:${trader.key}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const request = pool.length ? pool[(hash >>> 0) % pool.length].id : releasedId((hash >>> 0) % SPECIES_COUNT + 1);
  const offer = releasedId(((request + 199 + ((hash >>> 8) % 500)) % SPECIES_COUNT) + 1);
  // Trades are remembered per world; the first world keeps its older, unprefixed keys.
  const home = game.data.homeSeed ?? game.data.seed;
  return { request, offer, key: game.data.seed === home && game.data.trades.includes(trader.key) ? trader.key : `${game.data.seed}|${trader.key}` };
}

// ───────── Travel agency and trade centre ─────────
const TRADE_TRAINERS = ['Ava', 'Ben', 'Cleo', 'Dev', 'Esme', 'Finn', 'Gia', 'Hugo', 'Iris', 'Jude', 'Kai', 'Lena', 'Milo', 'Nia', 'Omar', 'Pip', 'Quinn', 'Rosa', 'Sam', 'Tara', 'Uma', 'Vic', 'Wren', 'Yusuf', 'Zoe'];
const TRAINER_TITLES = ['Ace Trainer', 'Hiker', 'Swimmer', 'Collector', 'Bug Catcher', 'Breeder', 'Ranger', 'Camper', 'Scientist', 'Fisher', 'Picnicker', 'Veteran'];
const TRAINER_COLOURS = ['#e2463f', '#2f6fcf', '#3f9a4a', '#e0a020', '#9b4ab5', '#2a8f8a', '#d0607a', '#6a5acd'];

function hashString(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}
function seededRandom(text: string): () => number {
  let state = hashString(text) || 1;
  return () => { state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0; state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
}
const gameDay = () => Math.floor((game.data.time ?? 0) / 24);
const pick = <T,>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)];

/** Towns and cities you've discovered (the ones shown on your map). */
function discoveredTowns(): Settlement[] {
  const cells = exploredCells();
  const grids = new Set<string>();
  for (const key of cells) {
    const [cx, cz] = key.split(',').map(Number);
    grids.add(`${Math.round((cx * MAP_CELL + MAP_CELL / 2) / REGION_SIZE)},${Math.round((cz * MAP_CELL + MAP_CELL / 2) / REGION_SIZE)}`);
  }
  const towns: Settlement[] = [];
  for (const key of grids) {
    const [gx, gz] = key.split(',').map(Number);
    const town = world.settlementAtGrid(gx, gz);
    if (town && cells.has(`${Math.floor(town.x / MAP_CELL)},${Math.floor(town.z / MAP_CELL)}`)) towns.push(town);
  }
  return towns;
}

/** Fares go up with distance: a short hop is cheap, the far side of the world costs a lot more. */
function fareTo(from: { x: number; z: number }, to: Settlement): number {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  return Math.max(200, Math.round((150 + distance * 1.2) / 50) * 50);
}

function compassPoint(dx: number, dz: number): string {
  // North is −z, matching the compass.
  const points = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const angle = Math.atan2(dx, -dz);
  return points[((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8];
}

function travelToTown(gx: number, gz: number): void {
  const here = activeBuilding;
  const town = world.settlementAtGrid(gx, gz);
  if (!here || !town) return;
  const fare = fareTo(here, town);
  if (game.data.camp) { showMessage('You left your tent pitched! Go back and pack it up before travelling.'); return; }
  if (game.data.money < fare) { showMessage('You need a little more money for that ticket.'); return; }
  game.data.money -= fare;
  // Arrive outside the Pokémon Centre.
  const centre = world.buildings(town).find((b) => b.kind === 'centre');
  const step = centre ? doorstep(centre) : { x: town.x + 1.5, z: town.z + 1.5, heading: Math.PI };
  document.body.classList.add('travelling');
  audio.play('door');
  closePanel();
  setTimeout(() => {
    view.exitBuilding();
    game.data.inside = undefined;
    activeBuilding = null;
    // Face the Pokémon Centre you've arrived at.
    game.data.x = step.x; game.data.z = step.z; game.data.heading = step.heading + Math.PI;
    view.setFacing(game.data.heading, true);
    lastEnteredDoor = centre ?? null;
    encounterDistance = 0;
    revealAround();
    save();
    showMessage(`Welcome to ${town.name}! The ticket cost ₽${fare.toLocaleString()}.`);
  }, 700);
  setTimeout(() => document.body.classList.remove('travelling'), 2200);
}

interface CityTrade { index: number; trainer: string; title: string; colour: string; request: number; offer: number; key: string }
function cityTrades(building: Building): CityTrade[] {
  const settlement = world.settlementNear(building.x, building.z);
  const sx = settlement?.x ?? building.x, sz = settlement?.z ?? building.z;
  const rx = Math.round(sx / 96), rz = Math.round(sz / 96);
  const day = gameDay();
  const random = seededRandom(`${game.data.seed}:${sx},${sz}:trades:${day}`);
  // Requests come from nearby routes, so they can be caught; offers come from far-off regions.
  const near: number[] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const habitat of ['grass', 'water'] as const) {
    for (const entry of encounterPool(rx + dx, rz + dz, habitat)) {
      const rarity = rarityOf(entry);
      if (rarity !== 'legendary' && rarity !== 'mythical' && minimumWildLevel(entry) <= 30 && !near.includes(entry.id)) near.push(entry.id);
    }
  }
  if (!near.length) near.push(10, 13, 16, 19);
  const names = [...TRADE_TRAINERS];
  const trades: CityTrade[] = [];
  for (let index = 0; index < 10; index++) {
    const name = names.splice(Math.floor(random() * names.length), 1)[0];
    const request = pick(near, random);
    let offer = request;
    for (let tries = 0; tries < 12 && (offer === request || ['legendary', 'mythical'].includes(rarityOf(species(offer)))); tries++) {
      const far = encounterPool(rx + Math.round((random() - 0.5) * 40), rz + Math.round((random() - 0.5) * 40), random() < 0.75 ? 'grass' : 'water');
      offer = pick(far, random).id;
    }
    if (offer === request || !isReleased(offer)) offer = releasedId((request % SPECIES_COUNT) + 1);
    trades.push({ index, trainer: name, title: pick(TRAINER_TITLES, random), colour: pick(TRAINER_COLOURS, random), request, offer, key: `${game.data.seed}|${sx},${sz}|day${day}|${index}` });
  }
  return trades;
}

/** Remove the most expendable Pokémon of a species: stored before party, non-shiny before shiny, lowest level first. */
function takeForTrade(speciesId: number): Pokemon | null {
  const candidates = [
    ...game.data.storage.map((mon) => ({ mon, party: false })),
    ...game.data.party.map((mon) => ({ mon, party: true })),
  ].filter(({ mon }) => mon.speciesId === speciesId)
    .sort((a, b) => Number(a.mon.shiny) - Number(b.mon.shiny) || Number(a.party) - Number(b.party) || a.mon.level - b.mon.level);
  const chosen = candidates[0];
  if (!chosen) return null;
  const list = chosen.party ? game.data.party : game.data.storage;
  list.splice(list.indexOf(chosen.mon), 1);
  return chosen.mon;
}

function receiveFromTrade(speciesId: number, level: number): Pokemon {
  const received = makePokemon(speciesId, level);
  if (game.data.party.length < 6) game.data.party.push(received);
  else game.data.storage.push(received);
  if (!game.data.caught.includes(speciesId)) game.data.caught.push(speciesId);
  if (!game.data.seen.includes(speciesId)) game.data.seen.push(speciesId);
  return received;
}

function formatGameCountdown(hours: number): string {
  const total = Math.max(1, Math.round(hours * 60));
  const h = Math.floor(total / 60), m = total % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function ownedPokemon(speciesId: number): { party: number; storage: number; shiny: number; total: number } {
  const party = game.data.party.filter((mon) => mon.speciesId === speciesId);
  const storage = game.data.storage.filter((mon) => mon.speciesId === speciesId);
  return { party: party.length, storage: storage.length, shiny: [...party, ...storage].filter((mon) => mon.shiny).length, total: party.length + storage.length };
}

function tradeCard(speciesId: number, heading: string): string {
  const entry = species(speciesId);
  const owned = ownedPokemon(speciesId);
  return `<div class="trade-card"><span class="trade-role">${heading}</span><div class="mon-art" style="${artBackground(speciesId)};width:140px;height:120px">${portrait(speciesId)}</div><strong>${displayName(entry.name)}</strong><div class="types">${entry.types.map(typeChip).join('')}</div><span class="${owned.total ? 'trade-owned' : 'trade-missing'}">You own ${owned.total}</span><small class="hint-text">${owned.party} in party · ${owned.storage} in storage${owned.shiny ? ` · ✦ ${owned.shiny} shiny` : ''}</small></div>`;
}

function formatDistance(units: number): string {
  return units >= 1000 ? `${(units / 1000).toFixed(units >= 100000 ? 0 : 1)} km` : `${Math.round(units)} m`;
}

function formatPlayTime(seconds: number): string {
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function trainerId(data: SaveData): string {
  let hash = 2166136261;
  for (const char of `${data.seed}:${data.trainerName}:${data.createdAt ?? 0}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return String((hash >>> 0) % 100000).padStart(5, '0');
}

function trainerAvatar(kind: 'player' | 'oak' = 'player'): string {
  const hat = kind === 'oak' ? '' : '<path d="M14 30c0-12 8-20 18-20s18 8 18 20z" fill="#e2463f"/><path d="M12 29h40v5H12z" fill="#fff"/><path d="M30 29h24c2 0 3 3 0 4H30z" fill="#e2463f"/><circle cx="32" cy="21" r="3.5" fill="#fff"/>';
  const hair = kind === 'oak' ? '<path d="M15 30c0-12 8-18 17-18s17 6 17 18c-4-6-10-8-17-8s-13 2-17 8z" fill="#9a9aa0"/>' : '<path d="M16 32c2 4 4 6 4 6M48 32c-2 4-4 6-4 6" stroke="#3a2a24" stroke-width="4" stroke-linecap="round"/>';
  const coat = kind === 'oak' ? '#f4f1ea' : '#2f6fcf';
  return `<svg class="avatar" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="${kind === 'oak' ? '#e8f1e6' : '#fff1c9'}"/>
    <path d="M10 64c2-12 10-18 22-18s20 6 22 18z" fill="${coat}"/><path d="M27 46l5 8 5-8" fill="${kind === 'oak' ? '#7a5a3a' : '#f6f1e4'}"/>
    <circle cx="32" cy="32" r="15" fill="#f0c3a0"/>${hair}${hat}
    <ellipse cx="26.5" cy="34" rx="2" ry="2.8" fill="#26222c"/><ellipse cx="37.5" cy="34" rx="2" ry="2.8" fill="#26222c"/>
    <path d="M28 40q4 3 8 0" stroke="#b5654f" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
}

function trainerCard(): string {
  const d = game.data;
  const started = d.createdAt ? new Date(d.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  return `<section class="trainer-card">
    <div class="tc-top"><span class="tc-brand">TRAINER CARD</span><span class="tc-id">ID No. ${trainerId(d)}</span></div>
    <div class="tc-body">${trainerAvatar()}
      <div class="tc-name"><small>Name</small><strong>${d.trainerName}</strong><span class="tc-seed">World ${d.seed}</span></div>
      <dl class="tc-stats">
        <div><dt>Pokédex</dt><dd>${d.caught.length} caught · ${d.seen.length} seen</dd></div>
        <div><dt>Shiny</dt><dd>✦ ${d.shinyCaught.length}</dd></div>
        <div><dt>Money</dt><dd>₽${d.money.toLocaleString()}</dd></div>
        <div><dt>Distance</dt><dd>${formatDistance(d.distance ?? 0)}</dd></div>
        <div><dt>Play time</dt><dd>${formatPlayTime(d.playTime ?? 0)}</dd></div>
        <div><dt>Started</dt><dd>${started}</dd></div>
      </dl>
    </div>
    <div class="tc-party">${d.party.map((mon) => portrait(mon.speciesId, 'mini', mon.shiny)).join('')}</div>
  </section>`;
}

function slotCard(slot: number): string {
  const data = slot === currentSlot ? game.data : readSlot(slot);
  const confirmNew = pendingSlotAction === `slot-new:${slot}`, confirmDelete = pendingSlotAction === `slot-delete:${slot}`;
  if (!data) return `<div class="slot-card empty"><span class="slot-no">${slot}</span><div><strong>Empty slot</strong><small>Start a fresh adventure here</small></div><div class="slot-actions"><button class="btn-small btn-primary" data-action="slot-new" data-slot="${slot}">New game</button></div></div>`;
  const current = slot === currentSlot;
  return `<div class="slot-card${current ? ' current' : ''}"><span class="slot-no">${slot}</span>
    <div><strong>${data.trainerName ?? 'Trainer'}${current ? ' <span class="lead-badge">Playing</span>' : ''}</strong>
    <small>Pokédex ${data.caught.length} · ${formatPlayTime(data.playTime ?? 0)} · World ${data.seed}${data.savedAt ? ` · saved ${new Date(data.savedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}</small></div>
    <div class="slot-actions">${current ? '' : `<button class="btn-small btn-blue" data-action="slot-load" data-slot="${slot}">Load</button>`}
      <button class="btn-small${confirmNew ? ' btn-primary' : ''}" data-action="slot-new" data-slot="${slot}">${confirmNew ? 'Tap again to overwrite' : 'New game'}</button>
      ${current ? '' : `<button class="btn-small${confirmDelete ? ' btn-primary' : ''}" data-action="slot-delete" data-slot="${slot}">${confirmDelete ? 'Tap again to delete' : 'Delete'}</button>`}</div></div>`;
}

function toggle(action: string, label: string, detail: string, on: boolean): string {
  return `<div class="setting"><span>${label}<small>${detail}</small></span><button class="switch" role="switch" aria-checked="${on}" aria-label="${label}" data-action="${action}"></button></div>`;
}

function clockText(hour: number): string {
  return `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 6) * 10).padStart(2, '0')}`;
}

const SLOT_ART: Record<SlotSymbol, string> = {
  cherry: '<circle cx="15" cy="30" r="8" fill="#e0303f"/><circle cx="29" cy="31" r="8" fill="#c8202f"/><path d="M15 22c3-9 8-13 14-15M29 23c-1-7 0-12 0-16" stroke="#3f7a2a" stroke-width="2.5" fill="none"/>',
  lemon: '<ellipse cx="22" cy="24" rx="14" ry="10" fill="#f2d33a" stroke="#c9a21a" stroke-width="2"/><circle cx="17" cy="21" r="3" fill="#fff" opacity=".5"/>',
  bell: '<path d="M22 8c-7 0-10 6-10 13v6l-3 4h26l-3-4v-6c0-7-3-13-10-13z" fill="#f2b33a" stroke="#a8731a" stroke-width="2"/><circle cx="22" cy="34" r="3" fill="#a8731a"/>',
  star: '<path d="M22 5l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#ffcf3a" stroke="#c98a1a" stroke-width="2" stroke-linejoin="round"/>',
  seven: '<path d="M10 9h24l-12 28" fill="none" stroke="#e2463f" stroke-width="7" stroke-linejoin="round"/><path d="M10 9h24l-12 28" fill="none" stroke="#fff" stroke-width="2" opacity=".5"/>',
  ball: '<circle cx="22" cy="22" r="15" fill="#fff" stroke="#26222c" stroke-width="2.5"/><path d="M7 22a15 15 0 0 1 30 0z" fill="#e2463f" stroke="#26222c" stroke-width="2.5"/><circle cx="22" cy="22" r="4.5" fill="#fff" stroke="#26222c" stroke-width="2.5"/>',
};
const slotGlyph = (symbol: SlotSymbol) => `<svg class="slot-glyph" viewBox="0 0 44 44" aria-label="${symbol}">${SLOT_ART[symbol]}</svg>`;
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const cardMarkup = (card: Card, hidden: boolean) => hidden ? '<div class="card back"></div>' : `<div class="card${card.suit === 1 || card.suit === 2 ? ' red' : ''}"><b>${RANKS[card.rank]}</b><span>${SUITS[card.suit]}</span></div>`;

function settleBlackjack(): void {
  if (!blackjack?.done || (blackjack as BlackjackHand & { paid?: boolean }).paid) return;
  (blackjack as BlackjackHand & { paid?: boolean }).paid = true;
  game.data.money += blackjack.payout;
  if (blackjack.outcome === 'win' || blackjack.outcome === 'blackjack') audio.play('buy');
}

let spinning = false;
async function spinSlots(): Promise<void> {
  if (spinning || game.data.money < slotBet) return;
  spinning = true;
  game.data.money -= slotBet;
  const result = spinReels();
  slotWin = false;
  slotMessage = 'Spinning…';
  renderPanel();
  const symbols = SLOT_SYMBOLS.map((s) => s.id);
  const reelEls = () => Array.from(dialogElement.querySelectorAll<HTMLDivElement>('.reel'));
  const reduced = settings.reducedMotion;
  for (let i = 0; i < 3; i++) {
    const stopAt = performance.now() + (reduced ? 120 : 500 + i * 380);
    while (performance.now() < stopAt) {
      const el = reelEls()[i];
      if (el) { el.innerHTML = slotGlyph(symbols[Math.floor(Math.random() * symbols.length)]); el.classList.add('spinning'); }
      audio.play('step');
      await new Promise((r) => setTimeout(r, 70));
    }
    reels[i] = result[i];
    const el = reelEls()[i];
    if (el) { el.innerHTML = slotGlyph(result[i]); el.classList.remove('spinning'); }
    audio.play('menu');
  }
  const { win, label } = slotPayout(result, slotBet);
  game.data.money += win;
  slotWin = win > 0;
  slotMessage = win ? `${label} You win ₽${win}!` : label;
  if (win) audio.play(win >= slotBet * 10 ? 'catch' : 'buy');
  spinning = false;
  if (panel === 'casino') renderPanel();
  save();
}

function sleepAtInn(): void {
  const price = innPrice();
  if (game.data.money < price) { showMessage('You need a little more money for a room.'); return; }
  game.data.money -= price;
  const time = game.data.time ?? 9;
  const hour = time % 24;
  game.data.time = time - hour + (hour < 7 ? 7 : 31);
  game.heal();
  audio.play('heal');
  panel = null;
  renderPanel();
  document.body.classList.add('sleeping');
  setTimeout(() => document.body.classList.remove('sleeping'), 1800);
  showMessage('You slept soundly. Good morning! Your party is fully rested.');
  save(true);
}

// ───────── Developer tools (PIN-locked, for testing) ─────────
const DEV_PIN = '4224';
let devUnlocked = false;
function findSpecies(query: string): number | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const asNumber = Number(q.replace('#', ''));
  if (Number.isInteger(asNumber) && asNumber >= 1 && asNumber <= SPECIES_COUNT) return asNumber;
  const exact = RELEASED_SPECIES.find((entry) => entry.name === q.replace(/\s+/g, '-') || displayName(entry.name).toLowerCase() === q);
  return (exact ?? RELEASED_SPECIES.find((entry) => entry.name.startsWith(q.replace(/\s+/g, '-'))))?.id ?? null;
}
function devToolsMarkup(): string {
  if (!devUnlocked) return `<div class="setting"><span>Locked<small>Enter the PIN to open testing tools</small></span>
    <div class="seed-row"><input id="dev-pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Developer PIN" placeholder="PIN" /><button class="btn-small" data-action="dev-unlock">Unlock</button></div></div>`;
  const btn = (action: string, label: string, value = '') => `<button class="btn-small" data-action="${action}" data-value="${value}">${label}</button>`;
  return `<div class="dev-tools">
    <div class="dev-row"><strong>Money</strong>${btn('dev-money', '+₽1,000', '1000')}${btn('dev-money', '+₽10,000', '10000')}${btn('dev-money', '+₽100,000', '100000')}</div>
    <div class="dev-row"><strong>Items</strong>${btn('dev-item', '+10 Poké Balls', 'balls')}${btn('dev-item', '+10 Great Balls', 'greatBalls')}${btn('dev-item', '+10 Ultra Balls', 'ultraBalls')}${btn('dev-item', '+10 Potions', 'potions')}${btn('dev-item', '+10 Berries', 'berries')}${btn('dev-item', '+5 Evolution Items', 'stones')}${btn('dev-item', '+5 Link Cables', 'linkCables')}</div>
    <div class="dev-row"><strong>Key items</strong>${btn('dev-keys', 'Give rod, tracker, Itemfinder, Ball Return, raft & camping kit')}</div>
    <div class="dev-row"><strong>Pokémon</strong><input id="dev-species" placeholder="Name or number" aria-label="Species" /><input id="dev-level" type="number" min="1" max="100" value="20" aria-label="Level" /><label class="dev-check"><input id="dev-shiny" type="checkbox" /> Shiny</label>${btn('dev-spawn', 'Add to party')}${btn('dev-battle', 'Wild battle')}</div>
    <div class="dev-row"><strong>Party</strong>${btn('dev-heal', 'Heal & revive all')}${btn('dev-hurt', 'Hurt all (testing healing)')}${btn('dev-levelup', 'Party +5 levels')}</div>
    <div class="dev-row"><strong>Time</strong>${btn('dev-time', 'Morning', '7')}${btn('dev-time', 'Noon', '12')}${btn('dev-time', 'Evening', '19')}${btn('dev-time', 'Night', '23')}</div>
    <div class="dev-row"><strong>Weather</strong>${btn('dev-weather', 'Natural', '')}${(['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog', 'sandstorm'] as Weather[]).map((w) => btn('dev-weather', WEATHER_LABELS[w], w)).join('')}</div>
    <div class="dev-row"><strong>Pokédex</strong>${btn('dev-dex', 'Mark all as seen')}</div>
    <div class="dev-row"><strong>Wild encounters</strong>${btn('dev-encounters', settings.noEncounters ? 'Off — turn back on' : 'On — turn off')}<small class="muted">Grass, cave and bait encounters. Fishing, trainers and legendaries still work.</small></div>
    <div class="dev-row">${btn('dev-lock', 'Lock developer tools')}</div>
  </div>`;
}
function devAction(action: string, target: HTMLElement): void {
  const value = target.dataset.value ?? '';
  const d = game.data;
  if (action === 'dev-unlock') {
    const pin = dialogElement.querySelector<HTMLInputElement>('#dev-pin')?.value ?? '';
    if (pin === DEV_PIN) { devUnlocked = true; audio.play('reveal'); showMessage('Developer tools unlocked.'); }
    else { audio.play('run'); showMessage('That PIN isn\'t right.'); }
  } else if (action === 'dev-lock') devUnlocked = false;
  else if (action === 'dev-encounters') { settings.noEncounters = !settings.noEncounters; applySettings(); showMessage(settings.noEncounters ? 'Wild encounters are off.' : 'Wild encounters are back on.'); }
  else if (action === 'dev-money') { d.money += Number(value); showMessage(`Added ₽${Number(value).toLocaleString()}.`); }
  else if (action === 'dev-item') {
    const amount = value === 'stones' || value === 'linkCables' ? 5 : 10;
    const record = d as unknown as Record<string, number>;
    record[value] = (record[value] ?? 0) + amount;
    showMessage('Items added to your bag.');
  } else if (action === 'dev-keys') { d.rod = true; d.tracker = true; d.itemFinder = true; d.ballReturn = true; d.surf = true; d.campKit = true; showMessage('Key items added.'); }
  else if (action === 'dev-spawn' || action === 'dev-battle') {
    const id = findSpecies(dialogElement.querySelector<HTMLInputElement>('#dev-species')?.value ?? '');
    const level = Math.max(1, Math.min(100, Math.round(Number(dialogElement.querySelector<HTMLInputElement>('#dev-level')?.value) || 20)));
    const shiny = dialogElement.querySelector<HTMLInputElement>('#dev-shiny')?.checked ?? false;
    if (!id) { showMessage('No Pokémon matches that name or number.'); return; }
    if (action === 'dev-battle') {
      if (game.data.inside) { showMessage('Head outside to start a wild battle.'); return; }
      panel = null;
      game.devWildBattle(id, level, shiny);
      renderPanel();
      renderBattle();
      return;
    }
    const mon = makePokemon(id, level, shiny);
    if (d.party.length < 6) d.party.push(mon); else d.storage.push(mon);
    if (!d.caught.includes(id)) d.caught.push(id);
    if (!d.seen.includes(id)) d.seen.push(id);
    if (shiny) { if (!d.shinySeen.includes(id)) d.shinySeen.push(id); if (!d.shinyCaught.includes(id)) d.shinyCaught.push(id); }
    showMessage(`${monName(mon)} (Lv ${level}) joined your ${d.party.includes(mon) ? 'party' : 'PC storage'}.`);
  } else if (action === 'dev-heal') { for (const mon of d.party) { mon.hp = maxHp(mon); mon.status = null; } showMessage('Party fully healed.'); }
  else if (action === 'dev-hurt') { for (const mon of d.party) mon.hp = Math.max(1, Math.floor(maxHp(mon) * 0.3)); showMessage('Party hurt to 30% HP.'); }
  else if (action === 'dev-levelup') { for (const mon of d.party) { const ratio = mon.hp / maxHp(mon); const before = mon.level; game.knownMoves(mon); mon.level = Math.min(100, mon.level + 5); mon.xp = xpForLevel(mon.speciesId, mon.level); game.learnNewMoves(mon, before); mon.hp = Math.max(mon.hp > 0 ? 1 : 0, Math.round(maxHp(mon) * ratio)); } showMessage('Party gained 5 levels.'); }
  else if (action === 'dev-time') { d.time = Math.floor((d.time ?? 0) / 24) * 24 + Number(value); showMessage(`Time set to ${clockText(Number(value))}.`); }
  else if (action === 'dev-weather') { forcedWeather = (value || null) as Weather | null; if (forcedWeather) { weatherNow = forcedWeather; weatherStrength = 1; } showMessage(value ? `Weather set to ${WEATHER_LABELS[value as Weather]}.` : 'Weather back to normal.'); }
  else if (action === 'dev-dex') { for (const entry of RELEASED_SPECIES) if (!d.seen.includes(entry.id)) d.seen.push(entry.id); showMessage('Every Pokémon is now marked as seen.'); }
  stripKey = '';
  renderPanel();
  save();
}

function renderPanel(): void {
  if (game.battle) { renderBattle(); return; }
  overlayElement.classList.remove('battle-mode', 'battle-wipe');
  if (!panel) { overlayElement.hidden = true; return; }
  overlayElement.hidden = false;
  dialogElement.className = `sheet-${panel}`;
  if (panel === 'learnmove') {
    const pending = game.data.pendingMoves ?? [];
    const next = pending.find((entry) => [...game.data.party, ...game.data.storage].some((mon) => mon.uid === entry.uid));
    if (!next) { game.data.pendingMoves = []; panel = null; overlayElement.hidden = true; return; }
    const mon = [...game.data.party, ...game.data.storage].find((entry) => entry.uid === next.uid)!;
    const learning = move(next.moveId);
    const name = displayName(species(mon.speciesId).name);
    const known = game.knownMoves(mon).map((id) => move(id));
    dialogElement.innerHTML = sheet({ theme: 'party', icon: 'sparkle', title: `${name} wants to learn ${displayName(learning.name)}`, subtitle: 'But it already knows four moves', closable: false,
      body: `<div class="learn-head">${portrait(mon.speciesId, 'portrait', mon.shiny)}<p>Should ${name} forget a move to make room for <strong>${displayName(learning.name)}</strong>?</p></div>
        <h3>New move</h3>${moveInfoCard(learning)}
        <h3>Forget which move?</h3>
        <div class="learn-moves">${known.map((entry) => `<button class="learn-option" style="--type:${typeColour(entry.type)}" data-action="forget-move" data-forget="${entry.id}">${moveInfoCard(entry)}<span class="learn-forget">Forget ${displayName(entry.name)}</span></button>`).join('')}</div>`,
      footer: `<button data-action="forget-move" data-forget="none">Don't learn ${displayName(learning.name)}</button>` });
    dialogElement.dataset.learnUid = next.uid;
    dialogElement.dataset.learnMove = String(next.moveId);
    overlayElement.hidden = false;
    return;
  }
  if (panel === 'oakgift') {
    dialogElement.innerHTML = sheet({ theme: 'starter', icon: 'oak', title: 'Professor Oak', subtitle: 'Your adventure begins', closable: false,
      body: `<div class="oak-intro">${trainerAvatar('oak')}<div class="speech">Take good care of ${oakGift}! Here — a <strong>Pokédex</strong> to record every Pokémon you meet, and a <strong>Town Map</strong> to find your way.<br><br>One more thing! Catch as many Pokémon as you can. If you end up with more than you need, send them to me from the PC in any Pokémon Centre. Every one helps my research, and I'll pay you a research grant for each. Rarer, stronger and shiny Pokémon are worth the most!<br><br>Now off you go, ${game.data.trainerName} — the world is waiting!</div></div>`,
      footer: '<button class="btn-primary" data-action="oak-gift-done">Thanks, Professor!</button>' });
    overlayElement.hidden = false;
    return;
  }
  if (panel === 'oakstop') {
    dialogElement.innerHTML = sheet({ theme: 'starter', icon: 'oak', title: 'Professor Oak', subtitle: 'Wait! Don\'t go out!', closable: false,
      body: `<div class="oak-intro">${trainerAvatar('oak')}<div class="speech">Hey! Wait! Don't go out! It's unsafe! Wild Pokémon live in tall grass — you need your own Pokémon for your protection. Come with me to my lab!</div></div>`,
      footer: '<button class="btn-primary" data-action="follow-oak">Follow Professor Oak</button>' });
    overlayElement.hidden = false;
    return;
  }
  if (panel === 'starter' && starterOffer && starterOffer.step === 'name') {
    const offer = starterOffer;
    dialogElement.innerHTML = sheet({ theme: 'starter', icon: 'oak', title: 'Professor Oak', subtitle: offer.replaceGame ? `New adventure · slot ${offer.slot}` : 'Welcome!', closable: offer.replaceGame,
      body: `<div class="oak-intro">${trainerAvatar('oak')}<div class="speech">Hello there! Welcome to the world of Pokémon — a land that stretches on forever, with every species out there somewhere. Before we begin… what's your name? Then pop home — and come and see me at my lab when you're ready!</div></div>
        <label class="name-field"><span>Your name</span><input id="trainer-name" maxlength="14" autocomplete="off" spellcheck="false" placeholder="e.g. Red" value="${offer.name.replace(/"/g, '&quot;')}" /></label>`,
      footer: `${offer.replaceGame ? '<button data-action="cancel-starter">Cancel</button>' : ''}<button class="btn-primary" data-action="name-continue">Continue</button>` });
    const input = dialogElement.querySelector<HTMLInputElement>('#trainer-name')!;
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') dialogElement.querySelector<HTMLButtonElement>('[data-action="name-continue"]')?.click(); });
    window.setTimeout(() => input.focus(), 60);
  } else if (panel === 'starter' && starterOffer) {
    const offer = starterOffer;
    const choices = STARTER_IDS.slice((offer.generation - 1) * 3, offer.generation * 3).map(species);
    const selected = offer.speciesId ? species(offer.speciesId) : null;
    const missing = choices.filter((entry) => !hasSpriteCode(entry.id)).map((entry) => entry.id);
    if (missing.length) void loadSpriteCode(missing).then(() => { if (panel === 'starter') renderPanel(); });
    if (selected && !hasSpriteCode(selected.id, offer.shiny)) void loadSpriteCode([selected.id], offer.shiny).then(() => { if (panel === 'starter' && starterOffer?.speciesId === selected.id) renderPanel(); });
    const body = `<div class="speech">${offer.lab ? `Ah, ${offer.name}! I've been expecting you. I'm studying every Pokémon in this endless world, and I need your help to fill this Pokédex. Choose one of these Pokémon as your partner. Pick a generation, then choose!` : `${offer.name}, is it? A fine name! Now, every trainer needs a partner. Pick a generation, then choose your first Pokémon.`}</div>
      <div class="gen-tabs" role="group" aria-label="Choose a Pokémon generation">${Array.from({ length: STARTER_IDS.length / 3 }, (_, i) => `<button class="gen-tab" data-action="starter-generation" data-generation="${i + 1}" aria-pressed="${offer.generation === i + 1}">Gen ${i + 1}</button>`).join('')}</div>
      <div class="starter-options">${choices.map((entry) => {
        const chosen = offer.speciesId === entry.id;
        return `<button class="starter-option" style="--type:${typeColour(entry.types[0])}" data-action="select-starter" data-species="${entry.id}" aria-pressed="${chosen}">${chosen && offer.shiny ? sparkleBurst(5) : ''}${portrait(entry.id, 'starter-option-art', chosen && offer.shiny)}<strong>${chosen && offer.shiny ? '✦ ' : ''}${displayName(entry.name)}</strong><span class="types">${entry.types.map(typeChip).join('')}</span></button>`;
      }).join('')}</div>`;
    const footer = `<div class="starter-foot" style="width:100%"><span class="hint-text">${selected ? `${offer.shiny ? '✦ A rare shiny! ' : ''}${displayName(selected.name)} · Lv 5 · Generation ${offer.generation}${offer.generation === 10 ? ' preview' : ''}` : 'Select a Pokémon to continue.'}</span>
      ${offer.lab ? '' : '<button data-action="name-back">Back</button>'}${offer.replaceGame ? '<button data-action="cancel-starter">Cancel</button>' : ''}<button class="btn-primary" data-action="accept-starter" ${selected ? '' : 'disabled'}>${selected ? `Start with ${displayName(selected.name)}` : 'Choose a partner'}</button></div>`;
    dialogElement.innerHTML = sheet({ theme: 'starter', icon: 'oak', title: 'Professor Oak', subtitle: offer.lab ? 'Choose your first partner' : offer.replaceGame ? `New world · seed ${offer.seed}` : 'Choose your first partner', body, footer, closable: offer.replaceGame });
  } else if (panel === 'party') {
    const lead = game.lead;
    dialogElement.innerHTML = sheet({ theme: 'party', icon: 'party', title: 'Your party', subtitle: `${game.data.party.length} of 6 · ${game.data.storage.length} in storage`,
      body: `${bagChips()}<div class="mon-grid">${game.data.party.map((mon) => monCard(mon, `${orderButtons(mon)}${evolutionButtons(mon, true)}${heldPicker(mon)}${game.data.berries && mon.hp > 0 && mon.hp < maxHp(mon) ? `<button class="btn-small" data-action="feed-berry" data-uid="${mon.uid}">${icon('berry')}Berry +${game.berryHeal(mon)}</button>` : ''}`, { moves: true, lead: mon === lead })).join('')}</div>
        <p class="muted">Win battles to earn XP. Use the arrows to reorder your party — the first Pokémon that can still battle leads. Evolve here when ready, or visit a Pokémon Centre PC to swap Pokémon in and out.</p>` });
  } else if (panel === 'map') {
    overlayElement.classList.add('map-mode');
    const here = world.settlementNear(game.data.x, game.data.z);
    const tiles = exploredCells().size * 256;
    dialogElement.innerHTML = sheet({ theme: 'map', icon: 'map', title: 'Map', subtitle: `${here ? `In ${here.name}` : 'Out in the wilds'} · ${tiles >= 1e6 ? `${(tiles / 1e6).toFixed(1)} million` : tiles.toLocaleString()} tiles explored`,
      body: `<div class="map-host"></div>
        <div class="map-tools"><button class="btn-small" data-action="map-zoom-in" aria-label="Zoom in">+</button><button class="btn-small" data-action="map-zoom-out" aria-label="Zoom out">−</button><button class="btn-small" data-action="map-centre">Centre on me</button></div>
        <p class="map-key"><i class="key-city"></i>City <i class="key-town"></i>Town <i class="key-tent"></i>Camp <i class="key-landmark"></i>Landmark <i class="key-quest"></i>Quest <i class="key-you"></i>You · drag to move, pinch or scroll to zoom</p>` });
    mapView.mount(dialogElement.querySelector<HTMLElement>('.map-host')!);
    return;
  } else if (panel === 'dex') {
    const caughtCount = game.data.caught.length;
    dialogElement.innerHTML = sheet({ theme: 'dex', icon: 'dex', title: 'Pokédex', subtitle: `${caughtCount} caught · ${game.data.seen.length} seen · ✦ ${game.data.shinyCaught.length} shiny`,
      body: `${caughtCount >= RELEASED_COUNT ? '<p class="victory">Pokédex complete! You caught every species in this roster.</p>' : ''}
        <div class="dex-top"><div class="dex-progress"><strong>${caughtCount} / ${RELEASED_COUNT} caught</strong>${bar(caughtCount, RELEASED_COUNT, 'hp')}</div>
        <label class="search">${icon('search')}<input id="dex-search" aria-label="Search Pokédex" placeholder="Name or number" /></label></div>
        <div class="dex-layout"><div><div id="dex-list" class="dex-list"></div><div id="dex-paging" class="pager"></div></div><aside id="dex-preview" class="dex-detail"></aside></div>
        <p class="muted">Roster ${ROSTER_VERSION}${game.data.tracker ? '' : ' · Buy a Tracker at a Poké Mart to locate Pokémon.'}</p>` });
    dialogElement.querySelector<HTMLInputElement>('#dex-search')!.value = dexQuery;
    dialogElement.querySelector('.dex-progress .bar-fill')?.classList.remove('good', 'warn', 'bad');
    renderDexList();
  } else if (panel === 'centre') {
    const noBalls = game.data.balls + game.data.greatBalls + game.data.ultraBalls === 0;
    const hurt = game.data.party.some((mon) => mon.hp < maxHp(mon) || mon.status);
    dialogElement.innerHTML = sheet({ theme: 'centre', icon: 'heart', title: 'Pokémon Centre', subtitle: 'Nurse',
      body: `<div class="speech">Welcome to the Pokémon Centre! ${hurt ? 'Your Pokémon look tired — shall I restore them to full health?' : 'Your Pokémon are in perfect health.'}</div>
        <div class="party-heal-preview">${game.data.party.map((mon) => `<div class="mini-mon${mon.hp <= 0 ? ' fainted' : ''}">${portrait(mon.speciesId, 'mini', mon.shiny)}<small>Lv ${mon.level}</small>${health(mon)}</div>`).join('')}</div>
        <div class="heal-row"><button class="btn-primary" data-action="heal">${icon('heart')}Heal my party</button>${noBalls ? '<button data-action="emergency-balls">Collect 3 basic balls</button>' : ''}</div>
        <p class="muted">The PC on the right manages your party and storage, and lets you send Pokémon to Professor Oak for his research.</p>` });
  } else if (panel === 'pc') {
    const pageCount = Math.max(1, Math.ceil(game.data.storage.length / 30));
    storagePage = Math.min(storagePage, pageCount - 1);
    const stored = game.data.storage.slice(storagePage * 30, storagePage * 30 + 30);
    if (stored.some((mon) => !hasSpriteCode(mon.speciesId, mon.shiny))) void Promise.all([loadSpriteCode(stored.filter((m) => !m.shiny).map((m) => m.speciesId)), loadSpriteCode(stored.filter((m) => m.shiny).map((m) => m.speciesId), true)]).then(() => { if (panel === 'pc') renderPanel(); });
    dialogElement.innerHTML = sheet({ theme: 'pc', icon: 'pc', title: 'Storage PC', subtitle: 'Arrange your party, store Pokémon, or send them to Professor Oak',
      body: `<p class="muted oak-note">${trainerAvatar('oak')}<span>Professor Oak studies any Pokémon you send him, and pays a research grant for each. Rarer, stronger and shiny Pokémon help him most. Sent Pokémon stay at his lab, so you won't get them back.</span></p>
        <h3>Party · ${game.data.party.length}/6</h3>
        <div class="mon-grid">${game.data.party.map((mon) => monCard(mon, `${evolutionButtons(mon)}<button class="btn-small" data-action="store" data-uid="${mon.uid}">Store</button>${oakButton(mon)}`)).join('')}</div>
        <h3>Storage · ${game.data.storage.length}</h3>
        <div class="storage-list">${stored.map((mon) => `<div class="storage-item">${portrait(mon.speciesId, 'mini', mon.shiny)}<div><strong>${shinyMark(mon.shiny)}${displayName(species(mon.speciesId).name)}</strong><small>Lv ${mon.level}</small><div class="mon-actions">${evolutionButtons(mon)}<button class="btn-small" data-action="withdraw" data-uid="${mon.uid}">To party</button>${oakButton(mon)}</div></div></div>`).join('') || '<p class="muted">No stored Pokémon yet.</p>'}</div>
        ${pageCount > 1 ? `<div class="pager"><button class="icon-button" data-action="storage-prev" aria-label="Previous page" ${storagePage === 0 ? 'disabled' : ''}>${icon('arrowLeft')}</button><span>Page ${storagePage + 1} / ${pageCount}</span><button class="icon-button" data-action="storage-next" aria-label="Next page" ${storagePage + 1 >= pageCount ? 'disabled' : ''}>${icon('arrowRight')}</button></div>` : ''}` });
  } else if (panel === 'shop') {
    dialogElement.innerHTML = sheet({ theme: 'shop', icon: 'shop', title: 'Poké Mart', subtitle: 'Supplies for every trainer',
      body: `<div class="speech">Welcome! What can I get you today?</div>
        ${treasureToSell()}
        <div class="shop-grid">
        ${shopCard('poke', BALLS.poke.name, BALLS.poke.price, 'Standard catch rate', 'buy-ball', game.data.balls)}
        ${shopCard('great', BALLS.great.name, BALLS.great.price, '1.5× catch rate', 'buy-ball', game.data.greatBalls)}
        ${shopCard('ultra', BALLS.ultra.name, BALLS.ultra.price, '2× catch rate', 'buy-ball', game.data.ultraBalls)}
        ${shopHeldItems().map((id) => `<article class="shop-card held-card"><span class="held-icon">🎒</span><strong>${HELD_ITEMS[id].name}</strong><small>${HELD_ITEMS[id].text}</small><div class="price-row"><span class="price">${icon('coin')}${HELD_ITEMS[id].price.toLocaleString()}</span><button class="btn-small ${game.data.money >= HELD_ITEMS[id].price ? 'btn-blue' : ''}" data-action="buy-held" data-item="${id}">Buy</button></div><span class="in-bag">In bag: ${game.data.heldItems?.[id] ?? 0}</span></article>`).join('')}
        ${shopCard('potion', 'Potion', 300, 'Restores 20 HP in battle', 'buy-potion', game.data.potions)}
        ${shopCard('stone', 'Evolution Item', 500, 'Evolves item-triggered Pokémon', 'buy-stone', game.data.stones)}
        ${shopCard('cable', 'Link Cable', 500, 'Evolves trade-triggered Pokémon', 'buy-cable', game.data.linkCables)}
        ${shopCard('rod', 'Fishing Rod', ROD_PRICE, 'Fish from the shore (F) — tap the ripples when a fish bites', 'buy-rod', undefined, game.data.rod)}
        ${shopCard('tracker', 'Pokémon Tracker', TRACKER_PRICE, 'Locate any species from the Pokédex', 'buy-tracker', undefined, game.data.tracker)}
        ${shopCard('finder', 'Itemfinder', ITEM_FINDER_PRICE, 'Makes hidden items sparkle so you can pick them up', 'buy-finder', undefined, !!game.data.itemFinder)}
        ${shopCard('ballreturn', 'Ball Return', BALL_RETURN_PRICE, 'Sometimes returns a ball a Pokémon breaks free from: 1 in 5 Poké Balls, 1 in 7 Great, 1 in 12 Ultra', 'buy-ballreturn', undefined, !!game.data.ballReturn)}
        ${shopCard('raft', 'Raft', RAFT_PRICE, 'Sail rivers, lakes and oceans', 'buy-raft', undefined, game.data.surf)}
        ${shopCard('camp', 'Camping Kit', CAMP_KIT_PRICE, 'Tent, chair, table and campfire', 'buy-camp', undefined, game.data.campKit)}
        </div>`,
      footer: `<span class="money-banner" style="margin-right:auto">${icon('coin')}₽${game.data.money.toLocaleString()}</span>` });
  } else if (panel === 'gym' && activeBuilding) {
    const gym = gymAt(activeBuilding);
    const spec = gymTrainers(game.data.seed, gym, game.badgeCount, partyLevel())[gymPick];
    const beaten = game.beat(spec.key);
    const hasBadge = (game.data.badges ?? []).some((b) => b.id === gym.badge.id && b.seed === game.data.seed);
    const leader = spec.kind === 'gym-leader';
    const line = leader && hasBadge ? `Wear the ${gym.badge.name} with pride. Good luck at the other Gyms!` : beaten ? spec.defeat : spec.intro;
    dialogElement.innerHTML = sheet({ theme: 'gym', icon: leader ? 'trophy' : 'sword', title: `${spec.title} ${spec.name}`, subtitle: `${gym.city} Gym · ${displayName(gym.type)} type`,
      body: `<div class="speech">${line}</div>
        <div class="gym-team">${spec.team.map(() => '<i></i>').join('')}<span>${spec.team.length} Pokémon · around Lv ${spec.team[0][1]}–${Math.max(...spec.team.map((t) => t[1]))}</span></div>
        ${leader ? `<div class="badge-preview"><span class="badge-medal" style="--badge:${gym.colour}">${icon('trophy')}</span><div><strong>${gym.badge.name}</strong><p class="muted">${hasBadge ? 'Already yours.' : `Beat ${gym.leader} to earn it. Gym teams match your strongest Pokémon, and leaders bring more Pokémon as your badges add up (you have ${game.badgeCount}).`}</p></div></div>` : `<p class="muted">Prize ₽${spec.prize.toLocaleString()}${beaten ? ' · already beaten' : ''}</p>`}`,
      footer: beaten || hasBadge ? '<span class="muted">You\'ve already beaten this trainer.</span>' : `<button class="btn-primary" data-action="gym-battle" ${game.data.party.some((m) => m.hp > 0) ? '' : 'disabled'}>${icon('sword')}Battle!</button>` });
  } else if (panel === 'badges') {
    const badges = (game.data.badges ?? []);
    dialogElement.innerHTML = sheet({ theme: 'gym', icon: 'trophy', title: 'Badges', subtitle: `${badges.length} earned`,
      body: badges.length ? `<div class="badge-case">${badges.map((b) => `<div class="badge-slot"><span class="badge-medal" style="--badge:${b.colour}">${icon('trophy')}</span><strong>${b.name}</strong><small>${b.city} Gym · ${displayName(b.type)}</small></div>`).join('')}</div>
        <p class="muted">Every city has a Pokémon Gym. Gym battles get tougher with each badge you hold. Each badge also makes trainers pay 10% more prize money.</p>`
        : '<div class="speech">No badges yet. Every city has a Pokémon Gym — beat its leader to earn a badge!</div>' });
  } else if (panel === 'bag') {
    const items: Array<[ItemKind, string, number, string]> = [
      ['poke', 'Poké Ball', game.data.balls, 'Standard catch rate'],
      ['great', 'Great Ball', game.data.greatBalls, '1.5× catch rate'],
      ['ultra', 'Ultra Ball', game.data.ultraBalls, '2× catch rate'],
      ['potion', 'Potion', game.data.potions, 'Restores 20 HP in battle'],
      ['berry', 'Berry', game.data.berries ?? 0, 'Restores 10% HP · feed from the Party screen'],
      ['stone', 'Evolution Item', game.data.stones, 'Evolves item-triggered Pokémon'],
      ['cable', 'Link Cable', game.data.linkCables, 'Evolves trade-triggered Pokémon'],
      ['nugget', 'Nugget', game.data.nuggets ?? 0, `Sell at a Poké Mart for ₽${NUGGET_PRICES.nugget.toLocaleString()}`],
      ['bignugget', 'Big Nugget', game.data.bigNuggets ?? 0, `Sell at a Poké Mart for ₽${NUGGET_PRICES.bignugget.toLocaleString()}`],
    ];
    const keyItems: Array<[ItemKind, string, boolean, string]> = [
      ['rod', 'Fishing Rod', game.data.rod, 'Fish near water with F, then tap the ripples on a bite'],
      ['tracker', 'Pokémon Tracker', game.data.tracker, 'Track species from the Pokédex'],
      ['raft', 'Raft', game.data.surf, 'Sail across rivers, lakes and seas'],
      ['camp', 'Camping Kit', !!game.data.campKit, game.data.camp ? 'Your tent is pitched — use the backpack by the door to pack up' : 'Pitch a tent out in the wild'],
    ];
    const owned = items.filter(([, , count]) => count > 0);
    const keys = keyItems.filter(([, , has]) => has);
    dialogElement.innerHTML = sheet({ theme: 'bag', icon: 'bag', title: 'Bag', subtitle: `${game.data.trainerName}'s belongings`,
      body: `${trainerCard()}
        <button class="badge-strip quest-strip" data-action="quests"><span class="quest-kind">📜</span><span><strong>${(game.data.quests ?? []).length} quest${(game.data.quests ?? []).length === 1 ? '' : 's'} in progress</strong><small>Help townsfolk for rewards · tap to view</small></span></button>
        <button class="badge-strip" data-action="badges">${(game.data.badges ?? []).slice(0, 8).map((b) => `<span class="badge-medal mini" style="--badge:${b.colour}">${icon('trophy')}</span>`).join('') || `<span class="badge-medal mini empty">${icon('trophy')}</span>`}<span><strong>${game.badgeCount} badge${game.badgeCount === 1 ? '' : 's'}</strong><small>Win them at city Gyms · tap to view</small></span></button>
        <h3>Items</h3>
        ${owned.length ? `<div class="bag-grid-panel">${owned.map(([kind, name, count, detail]) => `<div class="bag-item">${itemArt(kind)}<div><strong>${name}</strong><small>${detail}</small></div><span class="bag-count">× ${count}</span></div>`).join('')}</div>` : '<p class="muted">Your bag is empty. Visit a Poké Mart to stock up.</p>'}
        <h3>Key items</h3>
        ${keys.length ? `<div class="bag-grid-panel">${keys.map(([kind, name, , detail]) => `<div class="bag-item">${itemArt(kind)}<div><strong>${name}</strong><small>${detail}</small></div>${kind === 'camp' ? (game.data.camp ? '' : `<button class="btn-small btn-primary" data-action="pitch-tent">${icon('tent')}Pitch tent</button>`) : ''}</div>`).join('')}</div>` : '<p class="muted">No key items yet — the Poké Mart sells a Fishing Rod, a Tracker and a Raft.</p>'}` });
  } else if (panel === 'settings') {
    dialogElement.innerHTML = sheet({ theme: 'settings', icon: 'settings', title: 'Settings', subtitle: 'Display, sound and controls',
      body: `<div class="setting-list">
        <div class="setting"><span>Graphics<small>High adds shadows, depth of field and denser grass</small></span><div class="segmented"><button data-action="quality" data-value="high" aria-pressed="${settings.quality === 'high'}">High</button><button data-action="quality" data-value="low" aria-pressed="${settings.quality === 'low'}">Low</button></div></div>
        <div class="setting"><span>Touch controls<small>Joystick, or Walk on the left (slide up to run) with turn buttons on the right</small></span><div class="segmented"><button data-action="controls" data-value="joystick" aria-pressed="${settings.controls !== 'buttons'}">Joystick</button><button data-action="controls" data-value="buttons" aria-pressed="${settings.controls === 'buttons'}">Buttons</button></div></div>
        <div class="setting"><span>Pokémon cries<small>Modern cries from the latest games, or retro ones from the original sound chip (Gen 1–5; newer Pokémon use modern)</small></span><div class="segmented">${(['modern', 'retro', 'off'] as const).map((style) => `<button data-action="cry-style" data-value="${style}" aria-pressed="${settings.cries === style}">${style[0].toUpperCase()}${style.slice(1)}</button>`).join('')}</div></div>
        <div class="setting"><span>Fishing<small>Normal: bites come in 2–8 s and you tap the ripples within 2 s. Simple: a bite in 2 s that reels itself in</small></span><div class="segmented"><button data-action="fishing-mode" data-value="normal" aria-pressed="${!settings.simpleFishing}">Normal</button><button data-action="fishing-mode" data-value="simple" aria-pressed="${settings.simpleFishing}">Simple</button></div></div>
        <div class="setting"><span>Camera zoom<small>How much of the world you can see</small></span><div class="stepper"><button class="icon-button" data-action="zoom-in" aria-label="Zoom in">+</button><strong>${settings.zoom}</strong><button class="icon-button" data-action="zoom-out" aria-label="Zoom out">−</button></div></div>
        ${toggle('reduced-motion', 'Reduced motion', 'Steady camera and fewer animations', settings.reducedMotion)}
        ${toggle('large-text', 'Large text', 'Bigger interface text', settings.largeText)}
        ${toggle('high-contrast', 'High contrast', 'Stronger outlines and text', settings.highContrast)}
        ${toggle('toggle-music', 'Music', 'A fresh melody for every biome', settings.music)}
        ${toggle('toggle-effects', 'Sound effects', 'Footsteps, battles and menus', settings.effects)}
        <div class="setting"><span>Volume<small>Music and effects</small></span><div class="stepper"><button class="icon-button" data-action="volume-down" aria-label="Lower volume">−</button><strong>${Math.round(settings.volume * 100)}%</strong><button class="icon-button" data-action="volume-up" aria-label="Raise volume">+</button></div></div>
        </div>
        <h3 style="margin-top:20px">Save slots</h3>
        <div class="slot-list">${Array.from({ length: SLOT_COUNT }, (_, i) => slotCard(i + 1)).join('')}</div>
        <h3 style="margin-top:20px">World</h3>
        <div class="setting world-setting"><span>World seed<small>The same seed always makes the same world</small></span>
          <div class="seed-row"><input id="settings-seed" maxlength="40" aria-label="World seed" value="${game.data.seed.replace(/"/g, '&quot;')}" /><button class="btn-small" data-action="new-world" title="Start a new adventure in this slot with this seed">New world</button></div></div>
        <div class="world-actions"><button class="btn-small btn-blue" data-action="save-now">Save now</button><button class="btn-small" data-action="export-save">Export save</button><button class="btn-small" data-action="import-save">Import save</button></div>
        <p class="hint-text">The game also saves automatically every few seconds. Export a save to move it to another device; importing replaces the game in this slot.</p>
        <h3 style="margin-top:20px">Developer tools</h3>
        ${devToolsMarkup()}
        <h3 style="margin-top:20px">Controls</h3>
        <p class="muted"><kbd>W</kbd>/<kbd>↑</kbd> forward · <kbd>S</kbd>/<kbd>↓</kbd> back · <kbd>A</kbd><kbd>D</kbd> steer · <kbd>Shift</kbd> run · <kbd>E</kbd> talk / interact · <kbd>F</kbd> fish · <kbd>Esc</kbd> close. In battle, <kbd>1</kbd>–<kbd>4</kbd> pick moves and <kbd>R</kbd> runs. Walk through a door to go inside; leave through the doorway at the bottom of the room.</p>` });
  } else if (panel === 'house' && activeBuilding) {
    const house = activeBuilding;
    const town = world.settlementNear(house.x, house.z)?.name ?? 'Local';
    const name = residentName(game.data.seed, house);
    const lines = [
      'It\'s good to meet another trainer! The wandering traders near the town centre sometimes have interesting Pokémon to offer.',
      'Tall grass is where wild Pokémon hide. The deeper you go into new biomes, the stranger the Pokémon become.',
      'With a raft you can cross the open sea. I\'ve heard of tiny islands out there where rare water Pokémon gather.',
      'A Pokémon Tracker from the Mart can point you to any species. Very handy for filling a Pokédex!',
      'Some Pokémon only evolve with an item or a trade. The Mart sells Evolution Items and Link Cables for exactly that.',
    ];
    const chat = lines[Math.abs(house.x * 7 + house.z * 13) % lines.length];
    // A parcel addressed to this house?
    const parcel = (game.data.quests ?? []).find((q) => q.kind === 'deliver' && q.target!.x === house.x && q.target!.z === house.z);
    const quest = questFor(game.data.seed, world, house);
    const active = quest ? game.activeQuest(quest.id) : undefined;
    const done = quest ? game.questDone(quest.id) : false;
    const rewardText = (q: Quest) => `Reward: ₽${q.reward.money.toLocaleString()} and ${q.reward.count} ${REWARD_NAMES[q.reward.item]}`;
    let body = '', footer: string | undefined;
    if (parcel) {
      body = `<div class="speech">A parcel from ${parcel.giver.name} in ${parcel.giver.town}? How lovely — thank you for bringing it all this way!</div>`;
      footer = `<button class="btn-primary" data-action="quest-complete" data-id="${parcel.id}">${icon('check')}Hand over the parcel</button>`;
    } else if (!quest) {
      body = `<div class="speech">${chat}</div>`;
    } else if (done) {
      body = `<div class="speech">Thank you again for your help! ${chat}</div>`;
    } else if (active) {
      const ready = active.kind === 'show' ? game.ownsType(active.type!) : active.kind === 'lost' ? !!active.found : false;
      const pet = active.speciesId ? displayName(species(active.speciesId).name) : '';
      const status = active.kind === 'show'
        ? (ready ? `Oh! Is that a ${displayName(active.type!)}-type Pokémon? Wonderful — let me have a look!` : `Still hoping to see a ${displayName(active.type!)}-type Pokémon. Catch one and come back!`)
        : active.kind === 'lost'
          ? (ready ? `${pet}! You found them! Come here, you rascal…` : `Any sign of my ${pet}? I've marked where I last saw them on your map.`)
          : `Have you taken my parcel to ${active.target!.name} in ${active.target!.town} yet? It's marked on your map.`;
      body = `<div class="speech">${status}</div><p class="muted">${rewardText(active)}</p>`;
      if (ready) footer = `<button class="btn-primary" data-action="quest-complete" data-id="${active.id}">${icon('check')}${active.kind === 'show' ? 'Show them' : 'Return their Pokémon'}</button>`;
    } else {
      const ask = quest.kind === 'show'
        ? `I've always wanted to see a ${displayName(quest.type!)}-type Pokémon up close. If you catch one, would you come and show me?`
        : quest.kind === 'deliver'
          ? `Could you do me a favour? I need this parcel taken to ${quest.target!.name} in ${quest.target!.town}. I'll mark the way on your map.`
          : `Oh, it's awful — my ${displayName(species(quest.speciesId!).name)} ran off into the countryside! Could you find them? I'll mark where I last saw them on your map.`;
      body = `<div class="speech">${ask}</div><p class="muted">${rewardText(quest)}</p>`;
      footer = `<button class="btn-primary" data-action="quest-accept">${icon('check')}${quest.kind === 'deliver' ? 'Take the parcel' : 'I\'ll help'}</button>`;
    }
    dialogElement.innerHTML = sheet({ theme: 'house', icon: 'home', title: name, subtitle: town, body, footer });
  } else if (panel === 'quests') {
    const quests = game.data.quests ?? [];
    const doneHere = (game.data.questsDone ?? []).filter((id) => id.startsWith(`${game.data.seed}|`)).length;
    dialogElement.innerHTML = sheet({ theme: 'quests', icon: 'map', title: 'Quests', subtitle: `${quests.length} of 3 in progress · ${doneHere} completed in this world`,
      body: quests.length ? `<div class="quest-list">${quests.map((q) => `<div class="quest-item"><span class="quest-kind">${q.kind === 'show' ? '👀' : q.kind === 'deliver' ? '✉️' : '🔍'}</span><div><strong>${q.kind === 'show' ? 'Show a Pokémon' : q.kind === 'deliver' ? 'Delivery' : 'Lost Pokémon'}</strong><p>${questSummary(q, displayName, (id) => displayName(species(id).name))}</p><small>Reward ₽${q.reward.money.toLocaleString()} + ${q.reward.count} ${REWARD_NAMES[q.reward.item]}</small></div></div>`).join('')}</div><p class="muted">Quest locations are marked on your map with purple diamonds.</p>`
        : '<div class="speech">No quests right now. Knock on doors in towns — lots of residents could use a hand.</div>',
      footer: `<button class="btn-small" data-action="open-map">${icon('map')}Open map</button>` });
  } else if (panel === 'keeper' && activeBuilding) {
    const lines = [
      'Welcome aboard, as I like to say! On stormy nights the Electric types flock to the light — I\'ve seen whole flights of them over the waves.',
      'The lamp\'s been lit every night for sixty years. Flying types use it to find their way home along the coast.',
      'Fancy a sail? A raft from the Mart and some bait over the side will turn up all sorts out at sea.',
      'They say something enormous sleeps far out in the ocean. On calm nights you can feel it stir…',
    ];
    dialogElement.innerHTML = sheet({ theme: 'house', icon: 'home', title: 'Lighthouse keeper', subtitle: 'The lighthouse', body: `<div class="speech">${lines[Math.abs(activeBuilding.x * 5 + activeBuilding.z * 3) % lines.length]}</div><p class="muted">Around the lighthouse, Electric, Flying and Water types are more common.</p>` });
  } else if (panel === 'church' && activeBuilding) {
    const lines = [
      'Welcome, traveller. Sit a while — the old stones keep this place cool even in summer.',
      'They say Ghost-type Pokémon like to wander churchyards after dark. Most are only lonely, not wicked.',
      'This church was built when the town was just a few cottages by the road. The bell still rings at noon.',
      'Every trainer needs a quiet moment now and then. Your Pokémon look like they\'re enjoying the stained glass.',
      'If you\'re heading into the wilds, mind the weather. A tent and a campfire make a long road feel shorter.',
    ];
    const line = lines[Math.abs(activeBuilding.x * 11 + activeBuilding.z * 5) % lines.length];
    dialogElement.innerHTML = sheet({ theme: 'house', icon: 'home', title: 'The vicar', subtitle: `${world.settlementNear(activeBuilding.x, activeBuilding.z)?.name ?? ''} Church`, body: `<div class="speech">${line}</div>` });
  } else if (panel === 'inn' && activeBuilding) {
    const hotel = !!activeBuilding.city, price = innPrice();
    const hurt = game.data.party.some((mon) => mon.hp < maxHp(mon) || mon.status);
    const hour = (game.data.time ?? 9) % 24;
    dialogElement.innerHTML = sheet({ theme: 'inn', icon: 'bed', title: hotel ? 'Grand Hotel' : 'Bed & Breakfast', subtitle: `${world.settlementNear(activeBuilding.x, activeBuilding.z)?.name ?? ''} · Reception`,
      body: `<div class="speech">${hotel ? 'Good evening and welcome to the Grand Hotel.' : 'Come in, come in! Kettle\'s on.'} A room for the night is ₽${price}. You'll wake at 7 o'clock${hurt ? ' and your Pokémon will be fully rested' : ''}.</div>
        <div class="party-heal-preview">${game.data.party.map((mon) => `<div class="mini-mon${mon.hp <= 0 ? ' fainted' : ''}">${portrait(mon.speciesId, 'mini', mon.shiny)}<small>Lv ${mon.level}</small>${health(mon)}</div>`).join('')}</div>
        <div class="heal-row"><button class="btn-primary" data-action="sleep" ${game.data.money < price ? 'disabled' : ''}>${icon('bed')}Sleep until morning · ₽${price}</button></div>
        <p class="muted">It's ${clockText(hour)} now. ${game.data.money < price ? 'You need a little more money for a room.' : 'Your room also has a laptop with access to your PC storage.'}</p>`,
      footer: `<span class="money-banner" style="margin-right:auto">${icon('coin')}₽${game.data.money.toLocaleString()}</span><button data-action="open-laptop">${icon('pc')}Use the room laptop</button>` });
  } else if (panel === 'campbed') {
    const hour = (game.data.time ?? 9) % 24;
    dialogElement.innerHTML = sheet({ theme: 'inn', icon: 'bed', title: 'Camp bed', subtitle: `It's ${clockText(hour)}`,
      body: `<div class="speech">A cosy camp bed. Sleeping passes the time, but it won't heal your Pokémon — rest them at the table for that.</div>
        <div class="sleep-options">
          <button class="btn-primary" data-action="camp-sleep" data-value="morning">${icon('sun')}Sleep until morning</button>
          <button data-action="camp-sleep" data-value="evening">${icon('moon')}Doze until evening</button>
          <button data-action="camp-sleep" data-value="1">Nap for an hour</button>
          <button data-action="camp-sleep" data-value="3">Nap for three hours</button>
        </div>` });
  } else if (panel === 'healtable') {
    const hurt = game.data.party.filter((mon) => mon.hp > 0 && mon.hp < maxHp(mon));
    const fainted = game.data.party.filter((mon) => mon.hp <= 0);
    dialogElement.innerHTML = sheet({ theme: 'centre', icon: 'heart', title: 'Rest table', subtitle: campResting ? `Resting · +1 HP every ${CAMP_HEAL_SECONDS} seconds` : 'A quiet spot to patch up your team',
      body: `<div class="speech">${campResting ? `Your Pokémon are resting. Each one recovers 1 HP every ${CAMP_HEAL_SECONDS} seconds while you stay in the tent with the game open.` : `Resting here slowly restores HP — 1 HP every ${CAMP_HEAL_SECONDS} seconds — while you stay in the tent with the game open. It can't revive fainted Pokémon.`}</div>
        <div class="party-heal-preview">${game.data.party.map((mon) => `<div class="mini-mon${mon.hp <= 0 ? ' fainted' : ''}">${portrait(mon.speciesId, 'mini', mon.shiny)}<small>${mon.hp}/${maxHp(mon)}</small>${health(mon)}</div>`).join('')}</div>
        <p class="muted">${hurt.length ? `${hurt.length} Pokémon can be rested.` : 'Nobody here needs resting right now.'}${fainted.length ? ` ${fainted.length} fainted Pokémon need a Pokémon Centre.` : ''}</p>`,
      footer: `<button class="${campResting ? '' : 'btn-primary'}" data-action="camp-rest" ${!campResting && !hurt.length ? 'disabled' : ''}>${icon('heart')}${campResting ? 'Stop resting' : 'Start resting'}</button>` });
  } else if (panel === 'camp') {
    dialogElement.innerHTML = sheet({ theme: 'inn', icon: 'tent', title: 'Your camp', subtitle: 'Tent · chair · table · campfire',
      body: `<div class="speech">Ready to move on? Everything — tent, chair, table and campfire — packs away into your backpack.</div>
        <p class="muted">You can wander up to ${CAMP_LEASH} steps from camp while it's pitched.</p>`,
      footer: `<button class="btn-primary" data-action="pack-tent">${icon('tent')}Pack up camp</button>` });
  } else if (panel === 'travel' && activeBuilding) {
    const from = activeBuilding;
    const current = world.settlementNear(from.x, from.z);
    const towns = discoveredTowns().filter((t) => t !== current && !(current && t.x === current.x && t.z === current.z))
      .sort((p, q) => Math.hypot(p.x - from.x, p.z - from.z) - Math.hypot(q.x - from.x, q.z - from.z));
    const ticket = (t: Settlement) => {
      const fare = fareTo(from, t);
      const biome = world.tile(t.x, t.z).biome;
      const distance = Math.round(Math.hypot(t.x - from.x, t.z - from.z));
      const gx = Math.round(t.x / REGION_SIZE), gz = Math.round(t.z / REGION_SIZE);
      return `<div class="ticket"><div class="ticket-icon" style="--hud-accent:${BIOME_ACCENTS[biome]}">${biomeIcon(biome)}</div>
        <div class="ticket-text"><strong>${t.name}</strong><small>${t.kind === 'city' ? 'City' : 'Town'} · ${BIOME_NAMES[biome]}</small><small>${distance.toLocaleString()} paces ${compassPoint(t.x - from.x, t.z - from.z)}</small></div>
        <button class="btn-primary btn-small" data-action="travel-go" data-gx="${gx}" data-gz="${gz}" ${game.data.money < fare ? 'disabled' : ''}>Go · ₽${fare.toLocaleString()}</button></div>`;
    };
    dialogElement.innerHTML = sheet({ theme: 'travel', icon: 'plane', title: 'Travel Agency', subtitle: `${current?.name ?? ''} · Departures`,
      body: `<div class="speech">Where to? We fly to any town or city you've discovered. The further it is, the more the ticket costs.</div>
        ${towns.length ? `<div class="ticket-list">${towns.map(ticket).join('')}</div>` : '<p class="muted">You haven\'t discovered any other towns yet. Explore, and every town you find will appear here.</p>'}
        <p class="muted">Towns appear here once they're on your map. You arrive outside the Pokémon Centre.</p>`,
      footer: `<span class="money-banner" style="margin-right:auto">${icon('coin')}₽${game.data.money.toLocaleString()}</span>` });
  } else if (panel === 'trade' && activeBuilding) {
    const trades = cityTrades(activeBuilding);
    const ids = trades.flatMap((trade) => [trade.request, trade.offer]);
    const missing = ids.filter((id) => !hasSpriteCode(id));
    if (missing.length) void loadSpriteCode(missing).then(() => { if (panel === 'trade') renderPanel(); });
    const done = trades.filter((trade) => game.data.trades.includes(trade.key)).length;
    const untilMidnight = 24 - ((game.data.time ?? 0) % 24);
    dialogElement.innerHTML = sheet({ theme: 'trade', icon: 'trade', title: 'Trade Centre', subtitle: `${world.settlementNear(activeBuilding.x, activeBuilding.z)?.name ?? ''} · ${10 - done} trades open`,
      body: `<div class="speech">Ten trainers are looking to swap today. Each will trade once — and at midnight a new crowd arrives with new offers.</div>
        <div class="trade-list">${trades.map((trade) => {
          const owned = ownedPokemon(trade.request).total;
          const traded = game.data.trades.includes(trade.key);
          return `<div class="trade-row${traded ? ' done' : ''}">
            <div class="trainer-badge" style="--badge:${trade.colour}">${trade.trainer[0]}</div>
            <div class="trade-who"><strong>${trade.trainer}</strong><small>${trade.title}</small></div>
            <div class="trade-mon"><span class="trade-role">Wants</span>${portrait(trade.request, 'mini')}<span>${displayName(species(trade.request).name)}<small class="${owned ? 'trade-owned' : 'trade-missing'}">You own ${owned}</small></span></div>
            <div class="trade-swap">${icon('trade')}</div>
            <div class="trade-mon"><span class="trade-role">Offers</span>${portrait(trade.offer, 'mini')}<span>${displayName(species(trade.offer).name)}<small>${game.data.caught.includes(trade.offer) ? 'Caught' : game.data.seen.includes(trade.offer) ? 'Seen' : 'New!'}</small></span></div>
            ${traded ? '<span class="trade-done">Traded ✓</span>' : `<button class="btn-small ${owned ? 'btn-primary' : ''}" data-action="city-trade" data-index="${trade.index}" ${owned ? '' : 'disabled'}>Trade</button>`}
          </div>`;
        }).join('')}</div>
        <p class="muted">You give your lowest-level non-shiny one, from storage first, and get the new Pokémon at the same level. Offers change at midnight (in ${formatGameCountdown(untilMidnight)} — about ${Math.max(1, Math.round(untilMidnight))} real minute${Math.round(untilMidnight) === 1 ? '' : 's'}).</p>` });
  } else if (panel === 'casino') {
    const tabs = `<div class="segmented casino-tabs"><button data-action="casino-tab" data-value="slots" aria-pressed="${casinoTab === 'slots'}">Slots</button><button data-action="casino-tab" data-value="blackjack" aria-pressed="${casinoTab === 'blackjack'}">Blackjack</button></div>`;
    let body = '';
    let footer = '';
    if (casinoTab === 'slots') {
      body = `<div class="slot-machine${slotWin ? ' win' : ''}"><div class="reels">${reels.map((symbol, i) => `<div class="reel" data-reel="${i}">${slotGlyph(symbol)}</div>`).join('')}</div><div class="slot-message">${slotMessage}</div></div>
        <div class="bet-row"><span>Bet</span>${SLOT_BETS.map((bet) => `<button class="btn-small" data-action="slot-bet" data-value="${bet}" aria-pressed="${bet === slotBet}">₽${bet}</button>`).join('')}</div>
        <div class="paytable">${SLOT_SYMBOLS.slice().reverse().map((s) => `<span>${slotGlyph(s.id)}${slotGlyph(s.id)}${slotGlyph(s.id)}<b>×${s.pays}</b></span>`).join('')}<span><em>Any two</em><b>×1.5</b></span></div>`;
      footer = `<button class="btn-primary" data-action="spin" ${game.data.money < slotBet ? 'disabled' : ''}>Spin · ₽${slotBet}</button>`;
    } else {
      const hand = blackjack;
      const hideHole = hand && !hand.done;
      body = `<div class="bj-table">
          <div class="bj-row"><span>Dealer${hand ? ` · ${hideHole ? '?' : handValue(hand.dealer)}` : ''}</span><div class="cards">${hand ? hand.dealer.map((card, i) => cardMarkup(card, !!hideHole && i === 1)).join('') : '<div class="card back"></div><div class="card back"></div>'}</div></div>
          <div class="bj-row"><span>${game.data.trainerName ?? 'You'}${hand ? ` · ${handValue(hand.player)}` : ''}</span><div class="cards">${hand ? hand.player.map((card) => cardMarkup(card, false)).join('') : ''}</div></div>
          <div class="slot-message ${hand?.outcome ?? ''}">${hand ? hand.message : 'Dealer stands on 17. Blackjack pays 3 to 2.'}</div>
        </div>
        ${!hand || hand.done ? `<div class="bet-row"><span>Bet</span>${BLACKJACK_BETS.map((bet) => `<button class="btn-small" data-action="bj-bet" data-value="${bet}" aria-pressed="${bet === blackjackBet}">₽${bet}</button>`).join('')}</div>` : ''}`;
      footer = !hand || hand.done
        ? `<button class="btn-primary" data-action="bj-deal" ${game.data.money < blackjackBet ? 'disabled' : ''}>Deal · ₽${blackjackBet}</button>`
        : `<button data-action="bj-hit">Hit</button><button class="btn-primary" data-action="bj-stand">Stand</button>`;
    }
    dialogElement.innerHTML = sheet({ theme: 'casino', icon: 'dice', title: 'Lucky Casino', subtitle: 'Play responsibly · ₽ only', body: tabs + body,
      footer: `<span class="money-banner" style="margin-right:auto">${icon('coin')}₽${game.data.money.toLocaleString()}</span>${footer}` });
  } else if (panel === 'trader' && activeTrader) {
    const trade = tradeOffer(activeTrader);
    const traded = game.data.trades.includes(trade.key);
    const missing = [trade.request, trade.offer].filter((id) => !hasSpriteCode(id));
    const traderKey = activeTrader.key;
    if (missing.length) void loadSpriteCode(missing).then(() => { if (panel === 'trader' && activeTrader?.key === traderKey) renderPanel(); });
    const requested = ownedPokemon(trade.request);
    dialogElement.innerHTML = sheet({ theme: 'trader', icon: 'trade', title: 'Wandering trader', subtitle: 'One trade per trainer',
      body: `<div class="speech">${traded ? 'Thanks again for the trade — take good care of it!' : `I'll trade my ${displayName(species(trade.offer).name)} for your ${displayName(species(trade.request).name)}. Deal?`}</div>
        <div class="trade-grid">${tradeCard(trade.request, 'They want')}<div class="trade-arrow">${icon('trade')}</div>${tradeCard(trade.offer, 'They offer')}</div>
        ${traded ? '<p class="trade-note">You have already made this trade.</p>' : `<p class="trade-note">${requested.total ? 'You have the Pokémon this trainer wants.' : `Catch or trade for ${displayName(species(trade.request).name)} first.`}</p>`}`,
      footer: traded ? undefined : `<button class="btn-primary" data-action="trade" ${requested.total ? '' : 'disabled'}>${icon('trade')}Trade Pokémon</button>` });
  }
  animateBars();
}

function nearbyBuilding(): Building | null {
  let nearest: Building | null = null;
  let distance = 3.5;
  for (let tz = Math.floor(game.data.z) - 3; tz <= Math.floor(game.data.z) + 3; tz++) {
    for (let tx = Math.floor(game.data.x) - 3; tx <= Math.floor(game.data.x) + 3; tx++) {
      const building = world.buildingAt(tx, tz);
      if (!building) continue;
      const front = doorstep(building, 1.0);
      const current = Math.hypot(game.data.x - front.x, game.data.z - front.z);
      if (current < distance) { nearest = building; distance = current; }
    }
  }
  return nearest;
}

function interact(): void {
  if (game.battle || panel) return;
  if (fishing) { if (fishing.bite !== null) hookFish(); return; }
  if (game.data.inside) {
    const inside = game.data.inside;
    const building = currentBuilding();
    const interaction = view.interiorInteractionAt(inside.px, inside.pz);
    if (building && interaction) {
      activeBuilding = building;
      activeTrader = null;
      if (interaction === 'oak') {
        if (!game.hasPokemon) {
          starterOffer = { lab: true, seed: game.data.seed, speciesId: null, generation: 1, shiny: Math.random() < 1 / SHINY_ODDS, replaceGame: true, name: game.data.trainerName ?? '', step: 'starter', slot: currentSlot };
          panel = 'starter';
          audio.play('menu');
          renderPanel();
        } else showMessage(`Oak: How is your Pokédex coming along, ${game.data.trainerName}? ${game.data.caught.length} caught — splendid! Remember, send me any Pokémon you don't need from a Pokémon Centre PC; I'll pay you for my research.`);
        return;
      }
      if (interaction === 'mum') {
        if (!game.hasPokemon) { showMessage(`Mum: Professor Oak was looking for you, ${game.data.trainerName}! His lab is just across town.`); return; }
        game.heal();
        audio.play('heal');
        showMessage(`Mum: You look tired, ${game.data.trainerName}! Have a rest. … Your Pokémon are fully healed.`);
        save();
        return;
      }
      if (interaction === 'statue' || interaction === 'crystal') { shrine(interaction === 'statue' ? 'ruins' : 'cave', `${building.kind}:${building.x},${building.z}`); return; }
      if (interaction === 'keeper' && weatherNow === 'storm' && weatherStrength > 0.4 && shrine('storm', `lighthouse:${building.x},${building.z}`, true)) return;
      if (interaction === 'gym-trainer-0' || interaction === 'gym-trainer-1' || interaction === 'gym-leader') { gymPick = interaction === 'gym-leader' ? 2 : Number(interaction.slice(-1)); panel = 'gym'; }
      else if (interaction === 'slots' || interaction === 'blackjack') { casinoTab = interaction; panel = 'casino'; }
      else panel = interaction === 'nurse' ? 'centre' : interaction;
      audio.play('menu');
      renderPanel();
    } else showMessage(building?.kind === 'centre' ? 'Walk up to the nurse or the PC.' : building?.kind === 'shop' ? 'Walk up to the shopkeeper at the counter.' : building?.kind === 'inn' ? 'Walk up to the reception desk, or use the laptop by the window.' : building?.kind === 'casino' ? 'Walk up to a slot machine or the blackjack table.' : building?.kind === 'travel' ? 'Walk up to the booking counter.' : building?.kind === 'trade' ? 'Walk up to the trade counter or a waiting trainer.' : building?.kind === 'tent' ? 'Use the camp bed to sleep, or the table on the right to rest your Pokémon.' : building?.kind === 'church' ? 'Walk up the aisle to talk to the vicar.' : 'Walk up to the resident to talk.');
    return;
  }
  if (view.sitting) { standUp(); return; }
  const camp = game.data.camp;
  if (camp && nearChair(camp, game.data.x, game.data.z)) { sitDown(camp); return; }
  if (camp && nearPack(camp, game.data.x, game.data.z)) { panel = 'camp'; audio.play('menu'); renderPanel(); return; }
  const summit = nearbySummit();
  if (summit) { shrine('summit', summit.key); return; }
  const item = nearbyItem();
  if (item) {
    const text = game.pickUp(item);
    view.hideGlint(item.key);
    audio.play('heal');
    showMessage(text);
    save();
    return;
  }
  const pet = nearbyPet();
  if (pet) {
    pet.found = true;
    audio.play('evolve');
    showMessage(`You found ${pet.giver.name}'s ${displayName(species(pet.speciesId!).name)}! It's following you now — take it home to ${pet.giver.town}.`);
    syncPets();
    save();
    return;
  }
  const routeSite = nearbyRouteTrainer();
  if (routeSite) { challengeRouteTrainer(routeSite); return; }
  const trader = view.nearbyTrader(game.data.x, game.data.z);
  if (trader) {
    activeTrader = trader;
    activeBuilding = null;
    panel = 'trader';
    audio.play('menu');
    renderPanel();
    return;
  }
  const bush = nearbyBush();
  if (bush) { pickBush(bush.x, bush.z); return; }
  const building = nearbyBuilding();
  showMessage(building ? 'Go inside and talk to the person there.' : 'There is no one to talk to here.');
}

function bushBare(x: number, z: number): boolean {
  const last = game.data.harvested?.[`${x},${z}`];
  return last !== undefined && (game.data.time ?? 0) - last < BERRY_REGROW_HOURS;
}

/** The closest berry bush within reach, ripe or not. */
function nearbyBush(): { x: number; z: number; ripe: boolean } | null {
  let best: { x: number; z: number; ripe: boolean } | null = null, bestDistance = 1.45;
  const px = game.data.x, pz = game.data.z;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const x = Math.floor(px) + dx, z = Math.floor(pz) + dz;
    if (world.tile(x, z).feature !== 'berry') continue;
    const distance = Math.hypot(x + 0.5 - px, z + 0.5 - pz);
    if (distance < bestDistance) { bestDistance = distance; best = { x, z, ripe: !bushBare(x, z) }; }
  }
  return best;
}

function pickBush(x: number, z: number): void {
  const count = game.harvest(`${x},${z}`, game.data.time ?? 0);
  if (!count) {
    const left = Math.ceil((BERRY_REGROW_HOURS - ((game.data.time ?? 0) - (game.data.harvested?.[`${x},${z}`] ?? 0))) / 24);
    showMessage(`This bush has been picked. It will fruit again in about ${left} day${left === 1 ? '' : 's'}.`);
    return;
  }
  audio.play('buy');
  view.refreshAt(x, z);
  showMessage(`You picked ${count} berr${count === 1 ? 'y' : 'ies'}! (${game.data.berries} in the bag)`);
  save();
}

let baitWaiting = false;
const onRaft = () => !game.data.inside && world.tile(Math.floor(game.data.x), Math.floor(game.data.z)).kind === 'water';

/** Dangle bait off the side of the raft: while it's out, paddling around draws wild Pokémon. Tap again to reel it in. */
function throwBait(): void {
  if (game.battle || panel || !onRaft()) return;
  setBait(!baitWaiting);
  if (baitWaiting) { audio.play('fish'); showMessage('You dangle some bait over the side. Paddle around to attract Pokémon!'); }
  else showMessage('You reel the bait back in.');
}

function setBait(on: boolean): void {
  baitWaiting = on;
  baitButton.classList.toggle('active', on);
  baitButton.querySelector('.hud-button-label')!.textContent = on ? 'Reel in' : 'Bait';
  view.setBait(on);
}

// ───────── Fishing ─────────
const FISH_BITE_WINDOW = 2;
const fishAlert = document.querySelector<HTMLButtonElement>('#fish-alert')!;
/** Line in the water: waiting for a bite, or a fish on the hook (tap within 2 s). */
let fishing: { spot: { x: number; z: number }; x: number; z: number; wait: number; bite: number | null } | null = null;

function castSpot() { return world.fishingSpot(game.data.x, game.data.z, game.data.heading); }

function fish(): void {
  if (game.battle || panel) return;
  if (onRaft()) { throwBait(); return; }
  if (fishing) { fishing.bite !== null ? hookFish() : reelIn('You reel your line back in.'); return; }
  if (game.data.inside) { showMessage('Go outside to fish.'); return; }
  if (!game.data.rod) { showMessage('Buy a fishing rod from a Poké Mart first.'); return; }
  const spot = castSpot();
  if (!spot) { showMessage('Get a little closer to the water to fish.'); return; }
  if (view.sitting) standUp();
  audio.play('fish');
  game.data.heading = Math.atan2(spot.x - game.data.x, spot.z - game.data.z);
  view.setFacing(game.data.heading);
  const wait = settings.simpleFishing ? 2 : 2 + Math.random() * 6;
  fishing = { spot, x: game.data.x, z: game.data.z, wait, bite: null };
  view.setFishing(spot);
  showMessage(settings.simpleFishing ? 'You cast your line…' : `You cast your line… ${touchMode ? 'tap' : 'click'} the ripples when a fish bites!`);
}

function reelIn(message?: string): void {
  if (!fishing) return;
  fishing = null;
  view.setFishing(null);
  fishAlert.hidden = true;
  if (message) showMessage(message);
}

function hookFish(): void {
  if (!fishing || fishing.bite === null) return;
  reelIn();
  if (game.hookFish()) { renderBattle(); save(); }
}

function updateFishing(dt: number): void {
  if (!fishing) { fishAlert.hidden = true; return; }
  // Walking off, opening a menu or a battle starting puts the rod away.
  if (game.battle || game.data.inside || Math.hypot(game.data.x - fishing.x, game.data.z - fishing.z) > 0.15) { reelIn(game.battle || game.data.inside ? undefined : 'You reel your line back in.'); return; }
  if (panel) { reelIn(); return; }
  if (fishing.bite === null) {
    fishing.wait -= dt;
    if (fishing.wait <= 0) {
      fishing.bite = 0;
      view.setFishing(fishing.spot, true);
      audio.play('fish');
      if (!settings.simpleFishing) showMessage(touchMode ? 'Something\'s biting! Tap the ripples!' : 'Something\'s biting! Click the ripples or press F!');
    }
  } else {
    fishing.bite += dt;
    // Simple mode reels itself in after a short moment so you can see the bite.
    if (settings.simpleFishing && fishing.bite > 0.6) { hookFish(); return; }
    if (fishing.bite > FISH_BITE_WINDOW) { reelIn('It got away…'); return; }
  }
  const showAlert = fishing.bite !== null;
  fishAlert.hidden = !showAlert;
  if (showAlert) {
    const p = view.project(fishing.spot.x, -0.2, fishing.spot.z);
    fishAlert.style.left = `${p.x}px`;
    fishAlert.style.top = `${p.y}px`;
  }
}

fishAlert.addEventListener('pointerdown', (event) => { event.preventDefault(); event.stopPropagation(); hookFish(); });
fishAlert.addEventListener('click', (event) => { event.stopPropagation(); hookFish(); });

// ───────── Camping ─────────
let campHealTimer = 0;
let campResting = false;
let leashWarned = 0;

function pitchTent(): void {
  if (!game.data.campKit) return;
  if (game.data.camp) { showMessage('Your tent is already pitched. Pack it up first.'); return; }
  if (game.data.inside || game.battle) { showMessage('Head outside to pitch your tent.'); return; }
  if (world.tile(Math.floor(game.data.x), Math.floor(game.data.z)).kind === 'water') { showMessage('You can\'t pitch a tent on a raft!'); return; }
  const site = findCampSite(world, game.data.x, game.data.z, game.data.heading);
  if (typeof site === 'string') { showMessage(site); return; }
  const camp = site;
  // Never pitch the tent on top of the trainer.
  game.data.camp = camp;
  view.setCamp(camp);
  panel = null;
  renderPanel();
  audio.play('door');
  showMessage('You pitched your tent! Step inside to rest, or sit by the campfire.');
  save();
}

function packUpTent(): void {
  const camp = game.data.camp;
  if (!camp) return;
  if (!nearPack(camp, game.data.x, game.data.z)) { showMessage('Walk back to the backpack by your tent to pack up.'); return; }
  if (view.sitting) standUp();
  game.data.camp = null;
  view.setCamp(null);
  campResting = false;
  panel = null;
  renderPanel();
  audio.play('menu');
  showMessage('You packed up your camp.');
  save();
}

function sitDown(camp: Camp): void {
  const [cx, cz] = toWorld(camp, CAMP_LAYOUT.chair[0], CAMP_LAYOUT.chair[1]);
  const [fx, fz] = toWorld(camp, CAMP_LAYOUT.fire[0], CAMP_LAYOUT.fire[1]);
  game.data.x = cx; game.data.z = cz;
  game.data.heading = Math.atan2(fx - cx, fz - cz);
  view.setFacing(game.data.heading, false);
  view.sitting = true;
  audio.play('menu');
  showMessage('You sit back by the campfire. Move or press E again to get up.');
}

function standUp(): void {
  if (!view.sitting) return;
  view.sitting = false;
  const camp = game.data.camp;
  if (camp) {
    // Step out in front of the chair so you aren't stuck inside it.
    const [sx, sz] = toWorld(camp, CAMP_LAYOUT.chair[0] + 0.1, CAMP_LAYOUT.chair[1] + 0.6);
    game.data.x = sx; game.data.z = sz;
  }
}

function sleepInTent(hours: number | 'morning' | 'evening'): void {
  const time = game.data.time ?? 9;
  const hour = time % 24;
  if (hours === 'morning') game.data.time = time - hour + (hour < 7 ? 7 : 31);
  else if (hours === 'evening') game.data.time = time - hour + (hour < 19 ? 19 : 43);
  else game.data.time = time + hours;
  panel = null;
  renderPanel();
  document.body.classList.add('sleeping');
  setTimeout(() => document.body.classList.remove('sleeping'), 1800);
  showMessage(hours === 'morning' ? 'You slept in your tent until morning.' : hours === 'evening' ? 'You dozed until evening.' : `You took a ${hours}-hour nap.`);
  save(true);
}

function canMoveTo(nx: number, nz: number): boolean {
  const camp = game.data.camp;
  if (camp && !game.data.inside) {
    if (campBlocks(camp, nx, nz) && !campBlocks(camp, game.data.x, game.data.z)) return false;
    const now = Math.hypot(game.data.x - camp.x, game.data.z - camp.z);
    const next = Math.hypot(nx - camp.x, nz - camp.z);
    if (next > CAMP_LEASH && next > now) {
      if (performance.now() - leashWarned > 4000) {
        leashWarned = performance.now();
        showMessage('You\'re walking too far from your tent. Go back and pack it up before travelling on.');
      }
      return false;
    }
  }
  for (const dx of [-0.25, 0.25]) {
    for (const dz of [-0.25, 0.25]) {
      const tx = Math.floor(nx + dx), tz = Math.floor(nz + dz);
      const tile = world.tile(tx, tz);
      // Never trap a trainer already overlapping an obstacle (e.g. from an older save).
      const alreadyHere = tx === Math.floor(game.data.x + dx) && tz === Math.floor(game.data.z + dz);
      if ((tile.kind === 'water' && !game.data.surf) || tile.building || (tile.obstacle && !alreadyHere) || (!game.data.inside && world.trainerAt(tx, tz))) return false;
    }
  }
  return true;
}

/** "Send to Oak" — tap twice to confirm, as you can't get the Pokémon back. */
let oakConfirm: string | null = null;
function oakButton(mon: Pokemon): string {
  const grant = researchGrant(mon).toLocaleString();
  return oakConfirm === mon.uid
    ? `<button class="btn-small btn-red" data-action="send-oak" data-uid="${mon.uid}">Send ${displayName(species(mon.speciesId).name)} for good?</button>`
    : `<button class="btn-small" data-action="send-oak" data-uid="${mon.uid}" title="Professor Oak pays ₽${grant} for his research">To Oak · ₽${grant}</button>`;
}

function sendToOak(uid: string): void {
  const partyIndex = game.data.party.findIndex((mon) => mon.uid === uid);
  const storageIndex = game.data.storage.findIndex((mon) => mon.uid === uid);
  const mon = partyIndex >= 0 ? game.data.party[partyIndex] : game.data.storage[storageIndex];
  if (!mon) return;
  if (partyIndex >= 0 && (game.data.party.length <= 1 || (mon.hp > 0 && game.data.party.filter((entry) => entry.hp > 0).length <= 1))) {
    showMessage('Keep at least one usable Pokémon in your party.');
    return;
  }
  if (oakConfirm !== uid) { oakConfirm = uid; return; }
  oakConfirm = null;
  const value = researchGrant(mon);
  if (partyIndex >= 0) game.data.party.splice(partyIndex, 1);
  else game.data.storage.splice(storageIndex, 1);
  game.data.money += value;
  if (mon.held) game.addHeld(mon.held);
  audio.play('buy');
  showMessage(`You sent ${monName(mon)} to Professor Oak. "Splendid — this will really help my research!" He sent ₽${value.toLocaleString()} as a research grant.${mon.held ? ' Its held item went back in your Bag.' : ''}`);
}

dialogElement.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'follow-oak') { followOak(); return; }
  if (action === 'forget-move') {
    const forget = target.dataset.forget === 'none' ? null : Number(target.dataset.forget);
    const text = game.resolveMove(dialogElement.dataset.learnUid ?? '', Number(dialogElement.dataset.learnMove), forget);
    panel = null;
    overlayElement.hidden = true;
    if (text) { showMessage(text); audio.play(forget === null ? 'menu' : 'heal'); }
    save();
    return;
  }
  if (action === 'oak-gift-done') { panel = null; overlayElement.hidden = true; showMessage('You got a Pokédex and a Town Map!'); return; }
  if (panel === 'starter' && starterOffer) {
    if (action === 'starter-generation') {
      const generation = Number(target.dataset.generation);
      if (!Number.isInteger(generation) || generation < 1 || generation > STARTER_IDS.length / 3) return;
      starterOffer.generation = generation;
      starterOffer.speciesId = null;
      audio.play('menu');
      renderPanel();
    } else if (action === 'select-starter') {
      const speciesId = Number(target.dataset.species);
      if (!STARTER_IDS.slice((starterOffer.generation - 1) * 3, starterOffer.generation * 3).includes(speciesId)) return;
      starterOffer.speciesId = speciesId;
      audio.play('menu');
      renderPanel();
    } else if (action === 'name-continue') {
      const input = dialogElement.querySelector<HTMLInputElement>('#trainer-name');
      const name = input?.value.trim().slice(0, 14) ?? '';
      if (!name) { input?.focus(); input?.classList.add('shake'); return; }
      starterOffer.name = name;
      const { seed, slot, replaceGame } = starterOffer;
      if (replaceGame) save();
      currentSlot = slot;
      starterOffer = null;
      const fresh = Game.fresh(seed, null, false, name).data;
      const home = homeBuilding(fresh.seed);
      if (home) {
        const step = doorstep(home);
        Object.assign(fresh, { x: step.x, z: step.z, heading: Math.PI, inside: { x: home.x, z: home.z, px: 0, pz: -0.3 } });
      }
      startSession(fresh);
      save();
      audio.play('menu');
      showMessage(`Home sweet home, ${game.data.trainerName}! Professor Oak is waiting at his lab across town.`);
    } else if (action === 'name-back') {
      starterOffer.step = 'name';
      renderPanel();
    } else if (action === 'cancel-starter' && starterOffer.replaceGame) closePanel();
    else if (action === 'accept-starter' && starterOffer.lab) {
      if (!starterOffer.speciesId) return;
      const { speciesId, shiny } = starterOffer;
      if (!game.chooseStarter(speciesId, shiny)) return;
      starterOffer = null;
      panel = null;
      overlayElement.hidden = true;
      const lab = currentBuilding();
      if (lab) { prepareBuilding(lab); view.enterBuilding(lab); }
      save();
      audio.play('catch');
      oakGift = `${shiny ? 'a shiny ' : ''}${displayName(species(speciesId).name)}`;
      panel = 'oakgift';
      renderPanel();
    }
    else if (action === 'accept-starter') {
      if (!starterOffer.speciesId) return;
      const { seed, speciesId, shiny, name, slot } = starterOffer;
      const chosenName = `${shiny ? 'Shiny ' : ''}${displayName(species(speciesId).name)}`;
      if (starterOffer.replaceGame) save();
      currentSlot = slot;
      starterOffer = null;
      startSession(Game.fresh(seed, speciesId, shiny, name).data);
      save();
      audio.play('catch');
      showMessage(`Professor Oak gave you ${chosenName}! Good luck, ${game.data.trainerName}!`);
    }
    return;
  }
  if (action === 'close') { closePanel(); return; }
  if (game.battle || battleBusy) {
    if (battleBusy || !game.battle || battleIntro?.phase !== 'ready') return;
    if (action === 'battle-tab') {
      const tab = target.dataset.tab;
      if (tab === 'fight' || tab === 'bag' || tab === 'party') { battleTab = tab; audio.play('menu'); renderBattle(); }
      return;
    }
    if (action === 'move-info') { const id = Number(target.dataset.move); battleMoveInfo = battleMoveInfo === id ? null : id; audio.play('menu'); renderBattle(); return; }
    battleMoveInfo = null;
    if (action === 'run') { runFromBattle(); return; }
    const wildBefore = game.battle.wild;
    const ballKind: BallKind = target.dataset.kind === 'great' || target.dataset.kind === 'ultra' ? target.dataset.kind : 'poke';
    let result = '';
    if (action === 'attack') result = game.attack(Number(target.dataset.move));
    if (action === 'ball') result = game.throwBall(ballKind);
    if (action === 'potion') result = game.potion();
    if (action === 'berry') result = game.berry();
    if (action === 'switch') result = game.switchTo(Number(target.dataset.index));
    if (action === 'attack') { audio.play('attack'); battleFx.allyLunge = true; }
    if (action === 'potion' || action === 'berry') audio.play('heal');
    if (action === 'switch') { audio.play('menu'); battleTab = 'fight'; }
    if (action === 'ball' && game.battle?.trainer) { game.battle.log = result; renderBattle(); return; }
    if (action === 'ball') {
      audio.play('ball');
      if (game.battle) game.battle.log = result;
      void playThrow(ballKind, result.startsWith('Caught '), result, wildBefore);
      save();
      return;
    }
    if (!game.battle) void endBattleSequence(result, wildBefore.hp <= 0);
    else { game.battle.log = result; if (action === 'potion' || action === 'berry') battleTab = 'fight'; renderBattle(); }
    save();
    return;
  }
  if (action === 'heal') {
    game.heal();
    audio.play('heal');
    // Remember this Centre: if your whole party faints, this is where you'll wake up.
    if (activeBuilding?.kind === 'centre') {
      const step = doorstep(activeBuilding);
      const town = world.settlementNear(activeBuilding.x, activeBuilding.z);
      game.data.lastCentre = { seed: game.data.seed, name: town?.name ?? 'town', x: activeBuilding.x, z: activeBuilding.z, doorX: step.x, doorZ: step.z, heading: step.heading };
    }
    showMessage('Your party is fully healed. We hope to see you again!');
  }
  if (action === 'feed-berry') { const text = game.feedBerry(target.dataset.uid ?? ''); if (text.includes('recovered')) audio.play('heal'); showMessage(text); renderPanel(); save(); return; }
  if (action === 'sleep') { sleepAtInn(); return; }
  if (action === 'travel-go') { travelToTown(Number(target.dataset.gx), Number(target.dataset.gz)); return; }
  if (action === 'city-trade' && activeBuilding) {
    const trade = cityTrades(activeBuilding).find((entry) => entry.index === Number(target.dataset.index));
    if (!trade || game.data.trades.includes(trade.key)) return;
    const given = takeForTrade(trade.request);
    if (!given) { showMessage(`You need ${displayName(species(trade.request).name)} for this trade.`); return; }
    const received = receiveFromTrade(trade.offer, given.level);
    // Forget finished trades from earlier days so saves stay small.
    game.data.trades = game.data.trades.filter((key) => !/\|day(\d+)\|/.test(key) || Number(key.match(/\|day(\d+)\|/)![1]) >= gameDay());
    game.data.trades.push(trade.key);
    audio.play('trade');
    showMessage(`${trade.trainer} traded you ${monName(received)} for ${monName(given)}!`);
    renderPanel();
    save();
    return;
  }
  if (action === 'open-laptop') { panel = 'pc'; audio.play('menu'); renderPanel(); return; }
  if (action === 'casino-tab') { casinoTab = target.dataset.value === 'blackjack' ? 'blackjack' : 'slots'; audio.play('menu'); renderPanel(); return; }
  if (action === 'slot-bet') { slotBet = Number(target.dataset.value); audio.play('menu'); renderPanel(); return; }
  if (action === 'spin') { void spinSlots(); return; }
  if (action === 'bj-bet') { blackjackBet = Number(target.dataset.value); audio.play('menu'); renderPanel(); return; }
  if (action === 'bj-deal') {
    if (game.data.money < blackjackBet) { showMessage('Not enough money for that bet.'); return; }
    game.data.money -= blackjackBet;
    blackjack = dealHand(blackjackBet);
    settleBlackjack();
    audio.play('menu'); renderPanel(); save(); return;
  }
  if (action === 'bj-hit' && blackjack) { hit(blackjack); settleBlackjack(); audio.play('step'); renderPanel(); save(); return; }
  if (action === 'bj-stand' && blackjack) { stand(blackjack); settleBlackjack(); audio.play('menu'); renderPanel(); save(); return; }
  const slot = Number(target.dataset.slot);
  if (action === 'save-now') save(true);
  if (action === 'export-save') { exportSave(); return; }
  if (action === 'import-save') { importFile.click(); return; }
  if (action === 'new-world') {
    const seed = dialogElement.querySelector<HTMLInputElement>('#settings-seed')?.value.trim().slice(0, 40) || randomSeed();
    beginNewGame(currentSlot, seed, game.data.trainerName ?? '');
    return;
  }
  if (action === 'slot-load' && slot >= 1 && slot <= SLOT_COUNT && slot !== currentSlot) {
    const data = readSlot(slot);
    if (data) { save(); currentSlot = slot; startSession(data); save(); showMessage(`Loaded slot ${slot}. Welcome back, ${game.data.trainerName}!`); }
    return;
  }
  if ((action === 'slot-new' || action === 'slot-delete') && slot >= 1 && slot <= SLOT_COUNT) {
    const key = `${action}:${slot}`;
    const occupied = Boolean(readSlot(slot));
    if (occupied && pendingSlotAction !== key) { pendingSlotAction = key; renderPanel(); return; }
    pendingSlotAction = null;
    if (action === 'slot-new') { beginNewGame(slot); return; }
    if (slot !== currentSlot) { try { localStorage.removeItem(slotKey(slot)); } catch { /* storage unavailable */ } showMessage(`Slot ${slot} deleted.`); }
  } else if (action !== 'slot-new' && action !== 'slot-delete') pendingSlotAction = null;
  if (action === 'controls') { settings.controls = target.dataset.value === 'buttons' ? 'buttons' : 'joystick'; joystickTurn = 0; joystickForward = 0; applySettings(); }
  if (action === 'quality' && (target.dataset.value === 'high' || target.dataset.value === 'low')) { settings.quality = target.dataset.value; applySettings(); }
  if (action === 'large-text') { settings.largeText = !settings.largeText; applySettings(); }
  if (action === 'high-contrast') { settings.highContrast = !settings.highContrast; applySettings(); }
  if (action === 'map-zoom-in') { mapView.zoomBy(1.5); return; }
  if (action === 'map-zoom-out') { mapView.zoomBy(1 / 1.5); return; }
  if (action === 'map-centre') { mapView.recentre(); return; }
  if (action === 'gym-battle' && activeBuilding) {
    const gym = gymAt(activeBuilding);
    const spec = gymTrainers(game.data.seed, gym, game.badgeCount, partyLevel())[gymPick];
    if (game.beat(spec.key) || (spec.kind === 'gym-leader' && (game.data.badges ?? []).some((b) => b.id === gym.badge.id && b.seed === game.data.seed))) return;
    startTrainerFight(spec);
    return;
  }
  if (action === 'badges') { panel = 'badges'; renderPanel(); return; }
  if (action === 'sell-nuggets') { const text = game.sellNuggets(target.dataset.item === 'bignugget' ? 'bignugget' : 'nugget'); if (text) { audio.play('buy'); showMessage(text); } renderPanel(); save(); return; }
  if (action === 'party-first' || action === 'party-up' || action === 'party-down') {
    const uid = target.dataset.uid ?? '';
    const index = game.data.party.findIndex((mon) => mon.uid === uid);
    if (game.movePartyMember(uid, action === 'party-first' ? 0 : action === 'party-up' ? index - 1 : index + 1)) { audio.play('menu'); save(); }
    renderPanel();
    return;
  }
  if (action === 'buy-held') { const text = game.buyHeld(target.dataset.item as HeldItemId); audio.play(text.includes('purchased') ? 'buy' : 'menu'); showMessage(text); renderPanel(); save(); return; }
  if (action === 'quests') { panel = 'quests'; renderPanel(); return; }
  if (action === 'open-map') { closePanel(); openMap(); return; }
  if (action === 'quest-accept' && activeBuilding) {
    const quest = questFor(game.data.seed, world, activeBuilding);
    if (quest) { showMessage(game.acceptQuest(quest)); audio.play('menu'); syncPets(); renderPanel(); save(); }
    return;
  }
  if (action === 'quest-complete') {
    const text = game.completeQuest(target.dataset.id ?? '');
    if (text) { audio.play('evolve'); showMessage(text); syncPets(); renderPanel(); save(); }
    return;
  }
  if (action === 'move-info') { const id = Number(target.dataset.move); battleMoveInfo = battleMoveInfo === id ? null : id; renderBattle(); return; }
  if (action === 'move-about') { const m = move(Number(target.dataset.move)); showMessage(`${displayName(m.name)}: ${m.text || ''} (${moveFacts(m).join(' · ')})`); return; }
  if (action === 'cry') { void audio.unlock().then(() => audio.cry(Number(target.dataset.species))); return; }
  if (action === 'cry-style') { settings.cries = (target.dataset.value as UiSettings['cries']) ?? 'modern'; applySettings(); renderPanel(); void audio.unlock().then(() => audio.cry(game.lead?.speciesId ?? 25)); return; }
  if (action === 'fishing-mode') { settings.simpleFishing = target.dataset.value === 'simple'; applySettings(); renderPanel(); return; }
  if (action === 'reduced-motion') { settings.reducedMotion = !settings.reducedMotion; applySettings(); }
  if (action === 'toggle-music') { settings.music = !settings.music; applySettings(); void audio.unlock(); }
  if (action === 'toggle-effects') { settings.effects = !settings.effects; applySettings(); void audio.unlock(); audio.play('menu'); }
  if (action === 'volume-down') { settings.volume = Math.max(0, Math.round(settings.volume * 10 - 1) / 10); applySettings(); audio.play('menu'); }
  if (action === 'volume-up') { settings.volume = Math.min(1, Math.round(settings.volume * 10 + 1) / 10); applySettings(); void audio.unlock(); audio.play('menu'); }
  if (action === 'zoom-out') { settings.zoom = Math.min(35, settings.zoom + 2); applySettings(); }
  if (action === 'zoom-in') { settings.zoom = Math.max(12, settings.zoom - 2); applySettings(); }
  if (action === 'track') {
    showMessage(game.trackSpecies(Number(target.dataset.species)));
  }
  if (action === 'dex-view') {
    const id = Number(target.dataset.species);
    if (id !== dexSelected) dexEntryIndex = 0;
    dexSelected = id;
    if (game.data.seen.includes(id)) void audio.cry(id);
  }
  if (action === 'dex-entry-next') { dexEntryIndex++; renderDexList(); return; }
  if (action === 'dex-prev') dexPage = Math.max(0, dexPage - 1);
  if (action === 'dex-next') dexPage++;
  if (action === 'evolve') { const result = game.evolve(target.dataset.uid!, Number(target.dataset.target)); if (result.includes(' evolved into ')) audio.play('evolve'); showMessage(result); }
  if (action === 'emergency-balls' && game.data.balls + game.data.greatBalls + game.data.ultraBalls === 0) { game.data.balls = 3; showMessage('The Centre supplied 3 Poké Balls.'); }
  if (action === 'storage-prev') storagePage = Math.max(0, storagePage - 1);
  if (action === 'storage-next') storagePage++;
  if (action?.startsWith('dev-')) { devAction(action, target); return; }
  if (action === 'buy-camp') { const result = game.buyCampKit(); if (result.includes('purchased')) audio.play('buy'); showMessage(result); }
  if (action === 'pitch-tent') { pitchTent(); return; }
  if (action === 'pack-tent') { packUpTent(); return; }
  if (action === 'camp-sleep') { const v = target.dataset.value; sleepInTent(v === 'morning' || v === 'evening' ? v : Number(v)); return; }
  if (action === 'camp-rest') { campResting = !campResting; campHealTimer = 0; audio.play(campResting ? 'heal' : 'menu'); showMessage(campResting ? 'Your Pokémon settle down to rest.' : 'You stop resting.'); renderPanel(); return; }
  if (action === 'buy-raft') { const result = game.buyRaft(); if (result.includes('purchased')) audio.play('buy'); showMessage(result); }
  if (action === 'buy-rod') { const result = game.buyRod(); if (result.includes('purchased')) audio.play('buy'); showMessage(result); }
  if (action === 'buy-ballreturn') { const result = game.buyBallReturn(); if (result.includes('purchased')) audio.play('buy'); showMessage(result); renderPanel(); save(); return; }
  if (action === 'buy-finder') { const result = game.buyItemFinder(); if (result.includes('purchased')) audio.play('buy'); showMessage(result); renderPanel(); save(); return; }
  if (action === 'buy-tracker') { const result = game.buyTracker(); if (result.includes('purchased')) audio.play('buy'); showMessage(result); }
  if (action === 'buy-ball') {
    const kind: BallKind = target.dataset.kind === 'great' || target.dataset.kind === 'ultra' ? target.dataset.kind : 'poke';
    const result = game.buyBall(kind);
    if (result.includes('purchased')) audio.play('buy');
    showMessage(result);
  }
  if (action === 'buy-potion' || action === 'buy-stone' || action === 'buy-cable') {
    const cost = action === 'buy-potion' ? 300 : 500;
    if (game.data.money < cost) showMessage('Not enough money.');
    else {
      game.data.money -= cost;
      if (action === 'buy-potion') game.data.potions++;
      if (action === 'buy-stone') game.data.stones++;
      if (action === 'buy-cable') game.data.linkCables++;
      audio.play('buy');
      showMessage('Purchase complete.');
    }
  }
  if (action === 'store') {
    if (game.data.party.length <= 1) showMessage('Keep at least one Pokémon in your party.');
    else {
      const index = game.data.party.findIndex((mon) => mon.uid === target.dataset.uid);
      if (index >= 0 && game.data.party[index].hp > 0 && game.data.party.filter((mon) => mon.hp > 0).length <= 1) showMessage('Keep at least one usable Pokémon in your party.');
      else if (index >= 0) game.data.storage.push(...game.data.party.splice(index, 1));
    }
  }
  if (action === 'withdraw') {
    if (game.data.party.length >= 6) showMessage('Your party is full.');
    else {
      const index = game.data.storage.findIndex((mon) => mon.uid === target.dataset.uid);
      if (index >= 0) game.data.party.push(...game.data.storage.splice(index, 1));
    }
  }
  if (action === 'send-oak') sendToOak(target.dataset.uid!);
  else if (action !== 'send-oak') oakConfirm = null;
  if (action === 'trade' && activeTrader) {
    const trade = tradeOffer(activeTrader);
    if (game.data.trades.includes(trade.key)) return;
    const given = takeForTrade(trade.request);
    if (!given) showMessage(`You need ${displayName(species(trade.request).name)} for this trade.`);
    else {
      const received = receiveFromTrade(trade.offer, given.level);
      game.data.trades.push(trade.key);
      audio.play('trade');
      showMessage(`Traded for ${monName(received)}!`);
    }
  }
  save();
  renderPanel();
});

dialogElement.addEventListener('input', (event) => {
  const target = event.target as HTMLInputElement;
  if (target.id === 'dex-search') { dexQuery = target.value; dexPage = 0; renderDexList(); }
});

document.querySelector<HTMLButtonElement>('#bag-button')!.addEventListener('click', () => { if (!game.battle && !starterOffer) { audio.play('menu'); panel = 'bag'; renderPanel(); } });
document.querySelector<HTMLButtonElement>('#dex-button')!.addEventListener('click', () => { if (!game.battle && !starterOffer && game.hasPokedex) { audio.play('menu'); panel = 'dex'; renderPanel(); } });
document.querySelector<HTMLButtonElement>('#settings-button')!.addEventListener('click', () => { if (!game.battle && !starterOffer) { audio.play('menu'); panel = 'settings'; renderPanel(); } });
document.querySelector<HTMLButtonElement>('#fish-button')!.addEventListener('click', fish);
document.querySelector<HTMLButtonElement>('#map-button')!.addEventListener('click', openMap);
document.querySelector<HTMLButtonElement>('#bait-button')!.addEventListener('click', throwBait);
for (const [selector, name] of [['#bag-button', 'bag'], ['#dex-button', 'dex'], ['#map-button', 'map'], ['#fish-button', 'fish'], ['#bait-button', 'bait'], ['#settings-button', 'settings']] as const) {
  document.querySelector(`${selector} .hud-button-icon`)!.innerHTML = icon(name);
}
// Party button: tap to fold the party list out (and back in); tap a Pokémon to open the Party screen.
const partyButton = document.querySelector<HTMLButtonElement>('#party-button')!;
const setPartyOpen = (open: boolean) => {
  partyStripElement.hidden = !open;
  partyButton.setAttribute('aria-expanded', String(open));
  partyButton.classList.toggle('open', open);
};
partyButton.addEventListener('click', (event) => {
  event.stopPropagation();
  if (game.battle || starterOffer) return;
  audio.play('menu');
  setPartyOpen(partyStripElement.hidden);
});
document.querySelector<HTMLDivElement>('#party-strip')!.addEventListener('click', (event) => {
  event.stopPropagation();
  if (game.battle || starterOffer) return;
  audio.play('menu');
  setPartyOpen(false);
  panel = 'party';
  renderPanel();
});
window.addEventListener('pointerdown', (event) => {
  if (!partyStripElement.hidden && !(event.target as HTMLElement).closest('#party-wrap')) setPartyOpen(false);
});
function exportSave(): void {
  save();
  const blob = new Blob([JSON.stringify(game.data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pokewrld-${(game.data.trainerName ?? 'trainer').replace(/[^a-z0-9_-]/gi, '_')}-${game.data.seed.replace(/[^a-z0-9_-]/gi, '_')}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showMessage('Save exported.');
}
const importFile = document.querySelector<HTMLInputElement>('#import-file')!;
// Held-item dropdowns on the Party screen.
dialogElement.addEventListener('change', (event) => {
  const select = event.target as HTMLSelectElement;
  if (select.dataset.action !== 'give-held') return;
  const text = game.giveItem(select.dataset.uid ?? '', (select.value || null) as HeldItemId | null);
  if (text) { showMessage(text); audio.play('menu'); }
  renderPanel();
  save();
});
importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  importFile.value = '';
  if (!file) return;
  try {
    const data = parseSave(await file.text());
    if (!data) { showMessage('This is not a compatible game save.'); return; }
    startSession(data);
    save();
    showMessage(`Save imported into slot ${currentSlot}.`);
  } catch { showMessage('Could not read that save file.'); }
});
window.addEventListener('beforeunload', () => save());
window.addEventListener('pointerdown', () => { void audio.unlock(); }, { passive: true });
document.addEventListener('visibilitychange', () => { void audio.setVisible(!document.hidden); });
window.addEventListener('keydown', (event) => {
  void audio.unlock();
  const focused = document.activeElement;
  if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement || (focused instanceof HTMLElement && focused.isContentEditable)) return;
  const key = event.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'e', 'f', 'escape'].includes(key) || (game.battle && ['r', '1', '2', '3', '4'].includes(key))) event.preventDefault();
  if (game.battle && ['1', '2', '3', '4'].includes(key)) {
    if (!event.repeat && battleIntro?.phase === 'ready') {
      const moveButton = dialogElement.querySelector<HTMLButtonElement>(`[data-move-slot="${key}"]`);
      if (moveButton && !moveButton.disabled) moveButton.click();
    }
    return;
  }
  if (key === 'r' && game.battle) {
    if (!event.repeat) runFromBattle();
    return;
  }
  keys.add(key);
  if (key === 'e' && !event.repeat) interact();
  if (key === 'f' && !event.repeat) fish();
  if (key === 'm' && !event.repeat) { if (panel === 'map') closePanel(); else openMap(); }
  if (key === 'escape' && !game.battle) closePanel();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
const joystickElement = document.querySelector<HTMLDivElement>('#joystick')!;
const joystickThumbElement = document.querySelector<HTMLDivElement>('#joystick-thumb')!;
let joystickTurn = 0;
let joystickForward = 0;
// Button control scheme: Walk on the left (slide up to run), turn buttons on the right.
let buttonForward = 0;
const turnHeld = new Map<number, number>();
/** Walk button locked into running (slide up, then pull left). Tap Walk again to stop. */
let walkLocked = false;
let unlockWalk = () => {};
{
  const walk = document.querySelector<HTMLDivElement>('#walk-button')!;
  const label = walk.querySelector<HTMLSpanElement>('.walk-label')!;
  let pointer: number | null = null, startY = 0, startX = 0, unlockTap = false;
  const setWalkLocked = (locked: boolean) => {
    walkLocked = locked;
    walk.classList.toggle('locked', locked);
    walk.setAttribute('aria-label', locked ? 'Running (locked): tap to stop' : 'Walk: hold to walk forward, slide up to run, then left to lock');
    if (locked) { buttonForward = 1; keys.add('runslide'); label.innerHTML = `${icon('lock')}Run`; label.style.transform = ''; }
    else { buttonForward = 0; keys.delete('runslide'); label.textContent = 'Walk'; walk.classList.remove('active', 'running'); }
  };
  unlockWalk = () => { if (walkLocked) setWalkLocked(false); };
  walk.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (pointer !== null) return;
    walk.setPointerCapture(event.pointerId);
    pointer = event.pointerId; startY = event.clientY; startX = event.clientX;
    // A tap while locked stops running.
    unlockTap = walkLocked;
    if (unlockTap) return;
    buttonForward = 1;
    walk.classList.add('active');
  });
  walk.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer || walkLocked) return;
    const up = Math.max(0, Math.min(56, startY - event.clientY));
    const left = Math.max(0, Math.min(60, startX - event.clientX));
    const run = up > 34;
    label.style.transform = `translate(${run ? -left : 0}px, ${-up}px)`;
    if (run !== walk.classList.contains('running')) { walk.classList.toggle('running', run); label.textContent = run ? 'Run' : 'Walk'; if (run) navigator.vibrate?.(10); }
    if (run) keys.add('runslide'); else keys.delete('runslide');
    // Running and pulled left: lock it on.
    if (run && left > 36) { navigator.vibrate?.(15); setWalkLocked(true); }
  });
  const end = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (unlockTap) { setWalkLocked(false); unlockTap = false; return; }
    if (walkLocked) return;
    buttonForward = 0;
    keys.delete('runslide');
    walk.classList.remove('active', 'running');
    label.textContent = 'Walk';
    label.style.transform = '';
  };
  walk.addEventListener('pointerup', end);
  walk.addEventListener('pointercancel', end);
  walk.addEventListener('lostpointercapture', end);
  for (const button of Array.from(document.querySelectorAll<HTMLDivElement>('.turn-button'))) {
    const direction = Number(button.dataset.turn);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      turnHeld.set(event.pointerId, direction);
      button.classList.add('active');
    });
    const release = (event: PointerEvent) => {
      if (!turnHeld.delete(event.pointerId)) return;
      if (![...turnHeld.values()].includes(direction)) button.classList.remove('active');
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }
}
const buttonTurn = () => { let turn = 0; for (const value of turnHeld.values()) turn += value; return Math.max(-1, Math.min(1, turn)); };
let joystickPointer: number | null = null;
const joystickDeadZone = 0.12;

function updateJoystick(event: PointerEvent): void {
  const rect = joystickElement.getBoundingClientRect();
  const radius = Math.min(rect.width, rect.height) * 0.32;
  let x = event.clientX - rect.left - rect.width / 2;
  let y = event.clientY - rect.top - rect.height / 2;
  const distance = Math.hypot(x, y);
  if (distance > radius) {
    x *= radius / distance;
    y *= radius / distance;
  }
  joystickThumbElement.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
  const axis = (value: number): number => Math.abs(value) <= joystickDeadZone ? 0 : Math.sign(value) * (Math.abs(value) - joystickDeadZone) / (1 - joystickDeadZone);
  joystickTurn = axis(x / radius);
  joystickForward = -axis(y / radius);
}

function resetJoystick(pointerId?: number): void {
  if (pointerId !== undefined && pointerId !== joystickPointer) return;
  joystickPointer = null;
  joystickTurn = 0;
  joystickForward = 0;
  joystickThumbElement.style.transform = 'translate(-50%, -50%)';
}

joystickElement.addEventListener('pointerdown', (event) => {
  if (joystickPointer !== null) return;
  event.preventDefault();
  joystickPointer = event.pointerId;
  joystickElement.setPointerCapture(event.pointerId);
  updateJoystick(event);
});
joystickElement.addEventListener('pointermove', (event) => {
  if (event.pointerId === joystickPointer) updateJoystick(event);
});
joystickElement.addEventListener('pointerup', (event) => resetJoystick(event.pointerId));
joystickElement.addEventListener('pointercancel', (event) => resetJoystick(event.pointerId));
joystickElement.addEventListener('lostpointercapture', (event) => resetJoystick(event.pointerId));
window.addEventListener('blur', () => {
  keys.clear();
  resetJoystick();
});
// Run slider: hold to run, slide right to lock running on, tap again to walk.
{
  const slider = document.querySelector<HTMLDivElement>('#run-slider')!;
  const thumb = slider.querySelector<HTMLSpanElement>('.run-thumb')!;
  slider.querySelector('.run-lock-icon')!.innerHTML = icon('lock');
  let pointer: number | null = null, startX = 0, wasLocked = false, moved = 0, holding = false;
  const travel = () => slider.clientWidth - thumb.offsetWidth - 8;
  const setLocked = (locked: boolean) => {
    runLocked = locked;
    slider.classList.toggle('locked', locked);
    slider.setAttribute('aria-checked', String(locked));
    thumb.innerHTML = locked ? `<span class="run-locked-label">${icon('lock')}Running</span>` : 'Run';
    thumb.style.transform = '';
  };
  const end = () => {
    if (pointer === null) return;
    pointer = null;
    if (wasLocked && moved < 8) setLocked(false);
    holding = false;
    slider.classList.remove('held');
    thumb.style.transform = '';
  };
  slider.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    slider.setPointerCapture(event.pointerId);
    pointer = event.pointerId; startX = event.clientX; moved = 0; wasLocked = runLocked;
    if (!runLocked) { holding = true; slider.classList.add('held'); }
  });
  slider.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    moved = Math.max(moved, Math.abs(event.clientX - startX));
    if (runLocked || !holding) return;
    const dx = Math.max(0, Math.min(travel(), event.clientX - startX));
    thumb.style.transform = `translateX(${dx}px)`;
    if (dx >= travel() * 0.85) { setLocked(true); navigator.vibrate?.(15); holding = false; slider.classList.remove('held'); }
  });
  slider.addEventListener('pointerup', end);
  slider.addEventListener('pointercancel', end);
  slider.addEventListener('lostpointercapture', end);
  // Holding (not locked) counts as running too.
  const holdLoop = () => { if (holding) keys.add('runhold'); else keys.delete('runhold'); requestAnimationFrame(holdLoop); };
  holdLoop();
}
interactionHintElement.addEventListener('pointerdown', (event) => event.stopPropagation());
interactionHintElement.addEventListener('click', (event) => { event.stopPropagation(); interact(); });

const BIOME_NAMES: Record<Biome, string> = {
  grassland: 'Grassland', meadow: 'Meadow', forest: 'Forest', jungle: 'Jungle', mountain: 'Mountains', desert: 'Desert',
  swamp: 'Swamp', tundra: 'Tundra', savanna: 'Savanna', river: 'River', coast: 'Coast', ocean: 'Open sea',
};
const BIOME_ACCENTS: Record<Biome, string> = {
  grassland: '#4caf50', meadow: '#7cbf3a', forest: '#2f7a45', jungle: '#2c8a5a', mountain: '#7d8a8f', desert: '#d9a23a',
  swamp: '#6a7f3f', tundra: '#6fa8c9', savanna: '#c9a23a', river: '#2f8fcf', coast: '#d9b45a', ocean: '#2f6fcf',
};
const placeIconElement = document.querySelector<HTMLDivElement>('#place-icon')!;
const placeSubElement = document.querySelector<HTMLDivElement>('#place-sub')!;

const walletElement = document.querySelector<HTMLDivElement>('#wallet')!;
const controlsHintElement = document.querySelector<HTMLDivElement>('#controls-hint')!;
const fishButton = document.querySelector<HTMLButtonElement>('#fish-button')!;
const baitButton = document.querySelector<HTMLButtonElement>('#bait-button')!;
let placeKey = '';
let stripKey = '';

const clockElement = document.querySelector<HTMLDivElement>('#clock')!;
const placeCardElement = document.querySelector<HTMLDivElement>('.place-card')!;
let weatherNow: Weather = 'clear';
let forcedWeather: Weather | null = null;
let weatherStrength = 0;
let clockKey = '';
const GAME_HOURS_PER_SECOND = 1 / 60;

function seedNumber(): number {
  let hash = 2166136261;
  for (const char of game.data.seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

/** Advance the clock and ease between weather fronts. */
function updateEnvironment(dt: number, biome: Biome): void {
  if (!starterOffer || starterOffer.replaceGame) game.data.time = (game.data.time ?? 9) + dt * GAME_HOURS_PER_SECOND;
  const time = game.data.time ?? 9;
  const target = forcedWeather ?? weatherFor(seedNumber(), Math.round(game.data.x / 96), Math.round(game.data.z / 96), Math.floor(time / 3), biome);
  if (target !== weatherNow) {
    weatherStrength -= dt / 12;
    if (weatherStrength <= 0) { weatherStrength = 0; weatherNow = target; }
  } else weatherStrength = Math.min(1, weatherStrength + dt / 18);
  if (!clockKey) weatherStrength = weatherNow === target ? 1 : weatherStrength;
  view.setEnvironment({ hour: time % 24, weather: weatherNow, strength: weatherStrength });
  audio.setWeather(game.data.inside ? 'clear' : weatherNow, weatherStrength);
  const h = time % 24;
  audio.setNight(game.data.inside || game.battle ? 0 : h < 5 || h > 20.5 ? 1 : h < 6.5 ? (6.5 - h) / 1.5 : h > 19 ? (h - 19) / 1.5 : 0);
  const hour = time % 24;
  const label = clockText(hour);
  const night = hour < 6 || hour >= 20;
  const glyph = weatherNow === 'clear' || weatherStrength < 0.5 ? (night ? 'moon' : 'sun') : weatherNow === 'cloudy' || weatherNow === 'fog' ? 'cloud' : weatherNow === 'snow' ? 'snow' : weatherNow === 'sandstorm' ? 'wind' : 'rain';
  const text = weatherStrength < 0.5 ? (night ? 'Night' : hour < 8 ? 'Dawn' : hour >= 18 ? 'Dusk' : 'Clear') : WEATHER_LABELS[weatherNow];
  const key = `${label}|${glyph}|${text}`;
  if (key !== clockKey) {
    clockKey = key;
    clockElement.innerHTML = `${icon(glyph)}<strong>${label}</strong><span>${text}</span>`;
    placeCardElement.classList.toggle('night', night);
  }
}

/** "Red discovered Ashford!" — shown the first time you walk into a town or city. */
const discoveryBanner = document.createElement('div');
discoveryBanner.id = 'discovery-banner';
discoveryBanner.setAttribute('role', 'status');
document.body.append(discoveryBanner);
let discoveryTimer = 0;
const htmlText = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
function discover(town: Settlement): void {
  if (!game.hasPokemon) return;
  // Saves from before this counted the towns already on your map.
  if (!game.data.towns?.[game.data.seed]) {
    (game.data.towns ??= {})[game.data.seed] = [];
    for (const known of discoveredTowns()) game.discoverTown(Math.round(known.x / REGION_SIZE), Math.round(known.z / REGION_SIZE));
  }
  const wasLocked = !game.wildStartersUnlocked;
  if (!game.discoverTown(Math.round(town.x / REGION_SIZE), Math.round(town.z / REGION_SIZE))) return;
  const unlocked = wasLocked && game.wildStartersUnlocked;
  discoveryBanner.innerHTML = `<small>${town.kind === 'city' ? 'New city' : 'New town'}</small><strong>${htmlText(game.data.trainerName ?? 'Trainer')} discovered ${htmlText(town.name)}!</strong>${unlocked ? '<em>Word is spreading… starter Pokémon have been spotted in the wild!</em>' : ''}`;
  discoveryBanner.classList.remove('show');
  void discoveryBanner.offsetWidth;
  discoveryBanner.classList.add('show');
  audio.play('reveal');
  window.clearTimeout(discoveryTimer);
  discoveryTimer = window.setTimeout(() => discoveryBanner.classList.remove('show'), unlocked ? 6000 : 4000);
  save();
}

function setPlace(name: string, sub: string, iconKey: Biome | 'town' | 'city' | 'inside' | 'centre' | 'shop' | 'inn' | 'casino' | 'travel' | 'trade' | 'tent', accent: string): void {
  const key = `${name}|${sub}|${iconKey}`;
  if (key === placeKey) return;
  placeKey = key;
  placeElement.textContent = name;
  placeSubElement.textContent = sub;
  placeIconElement.innerHTML = biomeIcon(iconKey);
  document.documentElement.style.setProperty('--hud-accent', accent);
}

function updatePartyStrip(): void {
  const key = game.data.party.map((mon) => `${mon.uid}:${mon.speciesId}:${mon.level}:${mon.hp}:${mon.shiny}`).join('|') + `|${game.data.money}|${game.data.balls}|${game.data.greatBalls}|${game.data.ultraBalls}|${game.data.caught.length}|${game.data.party.map((m) => hasSpriteCode(m.speciesId, m.shiny)).join('')}`;
  if (key === stripKey) return;
  stripKey = key;
  const missing = game.data.party.filter((mon) => !hasSpriteCode(mon.speciesId, mon.shiny));
  if (missing.length) void Promise.all([loadSpriteCode(missing.filter((m) => !m.shiny).map((m) => m.speciesId)), loadSpriteCode(missing.filter((m) => m.shiny).map((m) => m.speciesId), true)]).then(() => { stripKey = ''; });
  const lead = game.lead;
  const leadElement = document.querySelector<HTMLSpanElement>('#party-button .party-lead')!;
  leadElement.innerHTML = lead ? portrait(lead.speciesId, 'mini', lead.shiny) : icon('ball');
  document.querySelector<HTMLSpanElement>('#party-button .party-count')!.textContent = String(game.data.party.length);
  const hurt = game.data.party.some((mon) => mon.hp < maxHp(mon) * 0.35);
  document.querySelector('#party-button')!.classList.toggle('hurt', hurt);
  partyStripElement.innerHTML = game.data.party.map((mon) => `<div class="party-row${mon === lead ? ' lead' : ''}${mon.hp <= 0 ? ' fainted' : ''}" title="${monName(mon)} · Lv ${mon.level} · ${mon.hp}/${maxHp(mon)} HP">${mon.shiny ? icon('sparkle', 'shiny-dot') : ''}${portrait(mon.speciesId, 'mini', mon.shiny)}<div class="party-row-info"><span class="party-row-name">${displayName(species(mon.speciesId).name)}</span><small>Lv ${mon.level}</small>${health(mon)}</div></div>`).join('');
  const balls = game.data.balls + game.data.greatBalls + game.data.ultraBalls;
  walletElement.innerHTML = `<span class="wallet-chip dex">${icon('dex')}${game.data.caught.length}</span><span class="wallet-chip">${icon('ball')}${balls}</span><span class="wallet-chip">${icon('coin')}${game.data.money.toLocaleString()}</span>`;
}

const campMarker = document.querySelector<HTMLDivElement>('#camp-marker')!;
campMarker.querySelector('.camp-marker-icon')!.innerHTML = icon('tent');
const restPill = document.querySelector<HTMLDivElement>('#rest-pill')!;

/** Slow camp healing, and the HUD that points back to the tent. */
let campClock = performance.now();
function updateCamp(): void {
  // Real time between frames, capped so a paused or backgrounded game never catches up in a burst.
  const now = performance.now();
  const dt = Math.min(0.25, (now - campClock) / 1000);
  campClock = now;
  if (campResting) {
    if (!game.data.inside?.tent) campResting = false;
    // Only counts while the game is open and in focus; dt is capped, so time away never piles up.
    else if (document.visibilityState === 'visible' && document.hasFocus() && !game.battle) {
      campHealTimer += dt;
      if (campHealTimer >= CAMP_HEAL_SECONDS) {
        campHealTimer -= CAMP_HEAL_SECONDS;
        if (!game.campHealTick()) {
          campResting = false;
          audio.play('heal');
          showMessage('Your Pokémon are as rested as they can be here.');
        }
        if (panel === 'healtable' || panel === 'party') renderPanel();
      }
    }
  }
  restPill.hidden = !campResting;
  if (campResting) {
    const left = Math.max(0, Math.ceil(CAMP_HEAL_SECONDS - campHealTimer));
    const text = `Resting · +1 HP in ${left}s`;
    if (restPill.dataset.text !== text) { restPill.dataset.text = text; restPill.innerHTML = `${icon('heart')}${text}`; }
  }
  const camp = game.data.camp;
  if (!camp || game.data.inside || game.battle || panel) { campMarker.hidden = true; return; }
  const p = view.project(camp.x, 1, camp.z);
  const w = window.innerWidth, h = window.innerHeight, margin = 44;
  const onScreen = p.visible && !p.behind && p.x > margin && p.x < w - margin && p.y > margin + 60 && p.y < h - margin - 60;
  campMarker.hidden = onScreen;
  if (onScreen) return;
  let dx = p.x - w / 2, dy = p.y - h / 2;
  if (p.behind) { dx = -dx; dy = -dy; }
  const scale = Math.min((w / 2 - margin) / Math.max(1e-3, Math.abs(dx)), (h / 2 - margin - 50) / Math.max(1e-3, Math.abs(dy)));
  campMarker.style.left = `${w / 2 + dx * scale}px`;
  campMarker.style.top = `${h / 2 + dy * scale}px`;
  campMarker.style.setProperty('--angle', `${Math.atan2(dy, dx)}rad`);
  const distance = Math.round(Math.hypot(game.data.x - camp.x, game.data.z - camp.z));
  const label = `${distance}m`;
  const small = campMarker.querySelector('small')!;
  if (small.textContent !== label) small.textContent = label;
}

function frame(now: number): void {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const turnInput = Math.max(-1, Math.min(1, joystickTurn + buttonTurn() + Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'))));
  if (walkLocked && (game.battle || panel || settings.controls !== 'buttons')) unlockWalk();
  const forwardInput = Math.max(-1, Math.min(1, joystickForward + buttonForward + Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown'))));
  const motion = !game.battle && !panel ? steer(game.data.heading, turnInput, forwardInput, dt) : { heading: game.data.heading, x: 0, z: 0 };
  game.data.heading = motion.heading;
  const mx = motion.x, mz = motion.z;
  const oldX = game.data.x;
  const oldZ = game.data.z;
  let insideMovement = 0;
  if (!game.data.inside && lastEnteredDoor) {
    const step = doorstep(lastEnteredDoor, 2.25);
    if (Math.hypot(game.data.x - step.x, game.data.z - step.z) > 1.25) lastEnteredDoor = null;
  }
  if (!game.battle && !panel && (mx || mz)) {
    const speed = running() ? 8 : 4.5;
    if (game.data.inside) {
      const inside = game.data.inside;
      const oldInsideX = inside.px;
      const oldInsideZ = inside.pz;
      const nx = inside.px + mx * speed * dt;
      const nz = inside.pz + mz * speed * dt;
      if (view.canWalkInside(nx, inside.pz)) inside.px = nx;
      if (nz >= view.interiorExitZ && mz > 0 && Math.abs(inside.px) < 0.85) {
        const building = inside.tent ? null : world.buildingAt(inside.x, inside.z);
        view.exitBuilding();
        if (inside.tent) campResting = false;
        const out = inside.tent && game.data.camp ? tentDoorstep(game.data.camp) : building ? doorstep(building) : { x: inside.x + 0.5, z: inside.z + 3.25, heading: 0 };
        game.data.x = out.x;
        game.data.z = out.z;
        game.data.heading = out.heading;
        view.setFacing(out.heading, true);
        game.data.inside = undefined;
        audio.play('door');
        lastEnteredDoor = building;
        activeBuilding = null;
        save();
      } else if (view.canWalkInside(inside.px, nz)) inside.pz = nz;
      insideMovement = Math.hypot(inside.px - oldInsideX, inside.pz - oldInsideZ);
      // Caves and ruins are full of wild Pokémon.
      const here = game.data.inside ? currentBuilding() : null;
      if (here && (here.kind === 'cave' || here.kind === 'ruins') && insideMovement > 0 && !game.battle && !panel) {
        encounterDistance += insideMovement;
        if (encounterDistance >= 1) {
          encounterDistance = 0;
          if (!settings.noEncounters && Math.random() < 0.1 && game.beginEncounter(Math.round(here.x / 96), Math.round(here.z / 96), 'grass', world.tile(here.x + 4, here.z + 4).biome, isNight(), { place: here.kind, hour: (game.data.time ?? 9) % 24 })) { renderBattle(); save(); }
        }
      }
    } else {
      if (view.sitting) standUp();
      let nx = game.data.x + mx * speed * dt;
      let nz = game.data.z + mz * speed * dt;
      if (!game.hasPokemon) {
        const town = world.settlementAtGrid(0, 0);
        if (town && Math.hypot(nx - town.x, nz - town.z) > town.radius - 0.5 && Math.hypot(nx - town.x, nz - town.z) > Math.hypot(game.data.x - town.x, game.data.z - town.z)) {
          nx = game.data.x; nz = game.data.z;
          oakStops();
        }
      }
      const camp = game.data.camp;
      if (camp && entersTent(camp, game.data.x, game.data.z, nx, nz)) {
        const tent = tentBuilding(camp);
        game.data.inside = { x: tent.x, z: tent.z, px: 0, pz: 1.95, tent: true };
        view.enterBuilding(tent);
        game.data.inside.pz = view.interiorEntryZ;
        faceIntoRoom();
        audio.play('door');
        showMessage('Inside your tent. Sleep on the camp bed, or rest your Pokémon at the table.');
        save();
      }
      const door = game.data.inside ? null : world.buildingDoorAt(game.data.x, game.data.z, nx, nz);
      if (!door && !game.data.inside && canMoveTo(nx, game.data.z)) game.data.x = nx;
      if (door) {
        game.data.inside = { x: door.x, z: door.z, px: 0, pz: 2.7 };
        prepareBuilding(door);
        view.enterBuilding(door);
        faceIntoRoom();
        audio.play('door');
        showMessage(door.kind === 'centre' ? 'Visit the nurse to heal or use the PC on the right.' : door.kind === 'shop' ? 'Walk up to the shopkeeper at the counter.' : door.kind === 'church' ? 'A quiet little church. The vicar is by the altar.' : door.kind === 'gym' ? gymWelcome(door) : door.kind === 'cave' ? 'A dark, echoing cave. Wild Pokémon lurk in here — Rock, Ground, Poison, Dark and Steel types.' : door.kind === 'ruins' ? 'Ancient ruins. Strange Psychic, Ghost and Rock types haunt these halls.' : door.kind === 'lighthouse' ? 'The lighthouse. The keeper is at the desk by the window.' : door.kind === 'lab' ? (game.hasPokemon ? 'Professor Oak\'s lab.' : 'Professor Oak\'s lab. He\'s waiting at the table with three Poké Balls.') : door.home ? 'Home sweet home. Mum is in the kitchen.' : 'Walk up to the resident to talk.');
        encounterDistance = 0;
        save();
      } else if (!game.data.inside && canMoveTo(game.data.x, nz)) game.data.z = nz;
    }
  }
  const tile = world.tile(Math.floor(game.data.x), Math.floor(game.data.z));
  const travelled = Math.hypot(game.data.x - oldX, game.data.z - oldZ);
  if (!starterOffer || starterOffer.replaceGame) {
    game.data.distance = (game.data.distance ?? 0) + (travelled < 2 ? travelled : 0) + insideMovement;
    if (!document.hidden) game.data.playTime = (game.data.playTime ?? 0) + dt;
  }
  view.setFacing(game.data.heading);
  if (!game.battle && !panel && (travelled > 0.005 || insideMovement > 0.005)) audio.play(!game.data.inside && tile.kind === 'water' ? 'splash' : 'step');
  const musicScene: MusicScene = game.battle ? 'battle' : game.data.inside
    ? (currentBuilding()?.kind ?? 'house')
    : (tile.settlement?.kind ?? tile.biome);
  audio.setScene(musicScene);
  updateEnvironment(dt, tile.biome);
  updateCamp();
  updateFishing(dt);
  revealAround();
  syncUnlocks();
  // A Pokémon that wants a new move but has four already: ask once the battle's over.
  if (!panel && !game.battle && !battleBusy && overlayElement.hidden && game.data.pendingMoves?.length) { panel = 'learnmove'; audio.play('menu'); renderPanel(); }
  updateRouteTrainers(dt);
  if (!game.data.inside) churchyardLegend(tile);
  audio.update();
  // Wild Pokémon jump out of tall grass, or take the bait trailing off your raft.
  if (baitWaiting && (game.data.inside || tile.kind !== 'water')) setBait(false);
  // Special places: churchyards after dark and snowy peaks are wild even without tall grass.
  const place = game.data.inside ? null : specialPlace(tile);
  const wildGround = place === 'peak' || (place === 'churchyard' && isNight());
  if (!game.data.inside && !game.battle && !panel && ((tile.kind === 'grass' && !world.onPad(game.data.x, game.data.z)) || (tile.kind === 'water' && baitWaiting) || (wildGround && tile.kind !== 'water'))) {
    encounterDistance += travelled;
    if (encounterDistance >= 1) {
      encounterDistance = 0;
      const habitat = tile.kind === 'water' ? 'water' : 'grass';
      // Far out on the open sea at night, the bait might draw something legendary.
      if (tile.kind === 'water' && baitWaiting && tile.biome === 'ocean' && isNight() && Math.hypot(game.data.x, game.data.z) > 150 && Math.random() < 0.06) {
        if (shrine('ocean', `ocean:${Math.round(game.data.x / 480)},${Math.round(game.data.z / 480)}`, true)) { setBait(false); return; }
      }
      const chance = tile.kind === 'grass' || tile.kind === 'water' ? 0.12 : 0.07;
      if (!settings.noEncounters && Math.random() < chance && game.beginEncounter(Math.round(game.data.x / 96), Math.round(game.data.z / 96), habitat, tile.biome, isNight(), { weather: weatherStrength > 0.4 ? weatherNow : 'clear', hour: (game.data.time ?? 9) % 24, place })) {
        if (tile.kind === 'water') setBait(false); // The bait got taken.
        renderBattle();
        save();
      }
    }
  } else if (tile.kind !== 'grass' && !(tile.kind === 'water' && baitWaiting) && !wildGround) encounterDistance = 0;
  let hintLabel = '';
  if (game.data.inside) {
    const inside = game.data.inside;
    view.updateInterior(inside.px, inside.pz, dt);
    const insideBuilding = currentBuilding();
    const kind = insideBuilding?.kind;
    const town = kind === 'tent' ? '' : world.settlementNear(inside.x, inside.z)?.name ?? '';
    const roomName = kind === 'centre' ? 'Pokémon Centre' : kind === 'shop' ? 'Poké Mart' : kind === 'inn' ? (insideBuilding?.city ? 'Grand Hotel' : 'Bed & Breakfast') : kind === 'casino' ? 'Lucky Casino' : kind === 'travel' ? 'Travel Agency' : kind === 'trade' ? 'Trade Centre' : kind === 'church' ? 'Church' : kind === 'gym' ? 'Pokémon Gym' : kind === 'cave' ? 'Cave' : kind === 'ruins' ? 'Ancient Ruins' : kind === 'lighthouse' ? 'Lighthouse' : kind === 'tent' ? 'Your tent' : kind === 'lab' ? 'Professor Oak\'s Lab' : insideBuilding?.home ? 'Your house' : 'House';
    const roomIcon = kind === 'centre' || kind === 'shop' || kind === 'inn' || kind === 'casino' || kind === 'travel' || kind === 'trade' || kind === 'tent' ? kind : 'inside';
    setPlace(roomName, kind === 'tent' ? 'Camp · indoors' : town ? `${town} · indoors` : 'Indoors', roomIcon, kind === 'centre' ? '#e2463f' : kind === 'shop' ? '#2f6fcf' : kind === 'inn' ? '#5f7f3a' : kind === 'casino' ? '#9b3ab5' : kind === 'travel' ? '#2f8fb0' : kind === 'trade' ? '#2a6f8a' : kind === 'tent' ? '#e8823a' : '#8a6a4a');
    const interaction = view.interiorInteractionAt(inside.px, inside.pz);
    hintLabel = interaction === 'oak' ? (game.hasPokemon ? 'Talk to Professor Oak' : 'Choose a Pokémon') : interaction === 'mum' ? 'Talk to Mum' : interaction === 'nurse' ? 'Talk to the nurse' : interaction === 'pc' ? (kind === 'inn' ? 'Use the laptop' : 'Use the PC') : interaction === 'shop' ? 'Shop' : interaction === 'house' ? 'Chat' : interaction === 'church' ? 'Talk to the vicar' : interaction === 'inn' ? 'Book a room' : interaction === 'slots' ? 'Play slots' : interaction === 'blackjack' ? 'Play blackjack' : interaction === 'travel' ? 'Buy a ticket' : interaction === 'trade' ? 'See today\'s trades' : interaction === 'campbed' ? 'Use the camp bed' : interaction === 'healtable' ? (campResting ? 'Check on your resting Pokémon' : 'Rest your Pokémon') : '';
    fishButton.hidden = true;
    baitButton.hidden = true;
  } else {
    view.update(game.data.x, game.data.z, dt, running(), panel !== null);
    const biomeName = BIOME_NAMES[tile.biome];
    if (tile.settlement) setPlace(tile.settlement.name, `${tile.settlement.kind === 'city' ? 'City' : 'Town'} · ${biomeName}`, tile.settlement.kind, '#d08a3a');
    if (tile.settlement) discover(tile.settlement);
    else if (moodLabel(tile)) setPlace(biomeName, moodLabel(tile)!, tile.biome, BIOME_ACCENTS[tile.biome]);
    else setPlace(biomeName, tile.kind === 'grass' ? 'Tall grass — wild Pokémon!' : tile.kind === 'water' ? baitWaiting ? 'Rafting — bait out, paddle to attract Pokémon' : 'Rafting — dangle bait to find Pokémon' : tile.kind === 'road' ? 'Route' : tile.kind === 'bridge' ? 'Bridge' : 'Wilds', tile.biome, BIOME_ACCENTS[tile.biome]);
    const trader = view.nearbyTrader(game.data.x, game.data.z);
    const summitHere = trader ? null : nearbySummit();
    const itemHere = trader || summitHere ? null : nearbyItem();
    const petHere = trader || itemHere ? null : nearbyPet();
    const routeSite = trader || petHere ? null : nearbyRouteTrainer();
    const bush = trader || routeSite ? null : nearbyBush();
    const campHere = game.data.camp;
    const chair = campHere && !view.sitting && nearChair(campHere, game.data.x, game.data.z);
    const pack = campHere && !chair && nearPack(campHere, game.data.x, game.data.z);
    hintLabel = view.sitting ? 'Get up' : chair ? 'Sit in the camping chair' : pack ? 'Pack up camp' : trader ? 'Talk to the trader' : summitHere ? 'Approach the shimmer' : itemHere ? 'Pick up the item' : petHere ? `Pick up ${displayName(species(petHere.speciesId!).name)}` : routeSite ? (routeBeaten(routeSite) ? 'Chat' : 'Challenge the trainer') : bush ? (bush.ripe ? 'Pick berries' : 'Check the bush') : '';
    const sailing = tile.kind === 'water';
    if (baitButton.hidden === sailing) baitButton.hidden = !sailing;
    const byWater = !sailing && !game.data.inside && (fishing !== null || castSpot() !== null);
    if (fishButton.hidden === byWater) fishButton.hidden = !byWater;
    fishButton.classList.toggle('ready', byWater && game.data.rod);
    fishButton.classList.toggle('unavailable', byWater && !game.data.rod);
  }
  if (hintLabel && !panel && !game.battle) {
    const point = view.playerScreenPosition();
    interactionHintElement.style.left = `${point.x}px`;
    interactionHintElement.style.top = `${point.y - 8}px`;
    if (interactionHintElement.dataset.label !== hintLabel) {
      interactionHintElement.dataset.label = hintLabel;
      const action = hintLabel[0].toLowerCase() + hintLabel.slice(1);
      interactionHintElement.innerHTML = touchMode ? `<span class="hint-tap">${icon('tap')}</span>Tap to ${action}` : `Press <kbd>E</kbd> to ${action}`;
      interactionHintElement.setAttribute('aria-label', touchMode ? `Tap to ${action}` : `Press E to ${action}`);
    }
    interactionHintElement.classList.add('show');
  } else interactionHintElement.classList.remove('show');
  compassDialElement.style.transform = `rotate(${view.compassRotation()}rad)`;
  const positionText = `X ${Math.floor(game.data.x)} · Z ${Math.floor(game.data.z)} · Seed ${game.data.seed}`;
  if (positionElement.textContent !== positionText) positionElement.textContent = positionText;
  progressElement.textContent = `Pokédex ${game.data.caught.length}/${RELEASED_COUNT} · ₽${game.data.money} · ${game.data.balls + game.data.greatBalls + game.data.ultraBalls} balls`;
  updatePartyStrip();
  document.body.classList.toggle('pre-game', Boolean(starterOffer && !starterOffer.replaceGame));
  if (game.data.tracker && game.data.trackedSpeciesId) {
    const target = game.locationCoordinates(game.data.trackedSpeciesId);
    const dx = target.x - game.data.x;
    const dz = target.z - game.data.z;
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const bearing = Math.atan2(dx, -dz);
    const heading = directions[(Math.round(bearing / (Math.PI / 4)) + 8) % 8];
    const trackedEntry = species(game.data.trackedSpeciesId);
    const unlockLevel = Math.max(1, minimumWildLevel(trackedEntry) - 2);
    const highestLevel = Math.max(...game.data.party.map((mon) => mon.level));
    const text = `${displayName(trackedEntry.name)} · ${Math.round(Math.hypot(dx, dz))}m ${heading} · ${target.habitat}${highestLevel < unlockLevel ? ` · needs party Lv ${unlockLevel}` : ''}`;
    if (trackingElement.dataset.text !== text) {
      trackingElement.dataset.text = text;
      trackingElement.innerHTML = `<span class="arrow">↑</span>${icon('target')}<span>${text}</span>`;
    }
    trackingElement.querySelector<HTMLSpanElement>('.arrow')!.style.transform = `rotate(${bearing + view.compassRotation()}rad)`;
    trackingElement.hidden = false;
  } else trackingElement.hidden = true;
  if (!controlsHintElement.classList.contains('gone') && (travelled > 0.01 || now > 20000)) window.setTimeout(() => controlsHintElement.classList.add('gone'), 2500);
  if (messageTimer > 0) { messageTimer -= dt; if (messageTimer <= 0) messageElement.classList.remove('show'); }
  autosaveTimer += dt;
  if (autosaveTimer > 10) { autosaveTimer = 0; save(); }
  requestAnimationFrame(frame);
}
if (starterOffer) renderPanel();
requestAnimationFrame(frame);

// Development-only hooks for automated screenshots and testing.
if (import.meta.env.DEV) {
  (window as unknown as { __debug: unknown }).__debug = {
    game: () => game,
    world: () => world,
    view: () => view,
    /** Stand outside a house door whose front faces the given way (0–3), looking at the door. */
    goToDoor(this: { teleport(x: number, z: number, heading?: number): void }, facing: number) {
      for (let r = 0; r < 6; r++) for (let gz = -r; gz <= r; gz++) for (let gx = -r; gx <= r; gx++) {
        const town = world.settlementAtGrid(gx, gz);
        const b = town && world.buildings(town).find((entry) => entry.kind === 'house' && entry.facing === facing);
        if (b) { const step = doorstep(b); this.teleport(step.x, step.z, step.heading + Math.PI); return `${b.x},${b.z}`; }
      }
      return null;
    },
    /** Stand a few steps inside the starting town's edge, facing out along a clear line. */
    goToTownEdge(this: { teleport(x: number, z: number, heading?: number): void }) {
      for (let degrees = 0; degrees < 360; degrees += 3) {
        const angle = degrees * Math.PI / 180;
        let clear = true;
        for (let d = 15; d < 23 && clear; d += 0.5) {
          const t = world.tile(Math.floor(Math.sin(angle) * d), Math.floor(Math.cos(angle) * d));
          if (t.obstacle || t.tree || t.building || t.kind === 'water') clear = false;
        }
        if (clear) { this.teleport(Math.sin(angle) * 16, Math.cos(angle) * 16, angle); return degrees; }
      }
      return -1;
    },
    goToBush(this: { teleport(x: number, z: number, heading?: number): void }) {
      for (let r = 5, a = 0; r < 400; a++, r += 0.05) {
        const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
        const front = world.tile(x, z + 1);
        if (world.tile(x, z).feature === 'berry' && !front.obstacle && front.kind !== 'water' && !front.feature) {
          this.teleport(x + 0.5, z + 1.55, Math.PI);
          return `${x},${z}`;
        }
      }
      return 'none';
    },
    enterTent() {
      const camp = game.data.camp;
      if (!camp) return false;
      const tent = tentBuilding(camp);
      game.data.inside = { x: tent.x, z: tent.z, px: 0, pz: 1.95, tent: true };
      view.enterBuilding(tent);
      faceIntoRoom();
      return true;
    },
    /** Jump to the nearest town with a style or landmark: 'green', 'highstreet', 'stagger', 'crossroads', 'grid', 'square', 'church', 'river', 'windmill'. */
    goToTown(this: { teleport(x: number, z: number, heading?: number): void }, want: string, dx = 0, dz = 6, heading = Math.PI) {
      const gx0 = Math.round(game.data.x / 96), gz0 = Math.round(game.data.z / 96);
      for (let r = 1; r < 30; r++) for (let gz = gz0 - r; gz <= gz0 + r; gz++) for (let gx = gx0 - r; gx <= gx0 + r; gx++) {
        if (Math.max(Math.abs(gx - gx0), Math.abs(gz - gz0)) !== r) continue;
        const s = world.settlementAtGrid(gx, gz);
        if (!s) continue;
        const L = s.layout;
        const ok = want === 'city' ? s.kind === 'city' : want === 'church' ? world.buildings(s).some((b) => b.kind === 'church') : want === 'river' ? !!L.river : want === 'windmill' ? L.windmill : L.style === want;
        if (!ok) continue;
        if (want === 'church') { const c = world.buildings(s).find((b) => b.kind === 'church')!; const [fx, fz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][c.facing]; this.teleport(c.x + 0.5 + fx * 7, c.z + 0.5 + fz * 7, Math.atan2(-fx, -fz)); }
        else this.teleport(s.x + 0.5 + dx, s.z + 0.5 + dz, heading);
        return `${s.name} ${L.style} ${s.x},${s.z}`;
      }
      return 'none';
    },
    goToWindmill(this: { teleport(x: number, z: number, heading?: number): void; goToTown(want: string): string }) {
      this.goToTown('windmill');
      const s = world.settlementNear(game.data.x, game.data.z);
      const site = s && (world as unknown as { windmillSite(s: object): [number, number] | null }).windmillSite(s);
      if (!s || !site) return 'none';
      const l = Math.hypot(site[0], site[1]);
      this.teleport(s.x + site[0] + 0.5 - site[0] / l * 8, s.z + site[1] + 0.5 - site[1] / l * 8, Math.atan2(site[0], site[1]));
      return site.join();
    },
    /** Jump to the highest ground near the centre of the nearest region of a biome. */
    goToBiome(this: { teleport(x: number, z: number, heading?: number): void }, biome: string, offset = 0) {
      for (let r = 0; r < 12; r++) for (let gz = -r; gz <= r; gz++) for (let gx = -r; gx <= r; gx++) {
        if (Math.max(Math.abs(gx), Math.abs(gz)) !== r) continue;
        const cx = Math.round(game.data.x / 480) * 480 + gx * 480, cz = Math.round(game.data.z / 480) * 480 + gz * 480;
        if (world.landBiome(cx, cz) !== biome) continue;
        let best = [cx, cz, -1];
        for (let z = cz - 60; z <= cz + 60; z += 4) for (let x = cx - 60; x <= cx + 60; x += 4) { const e = world.elevation(x, z); if (e > best[2] && world.tile(x, z).kind !== 'water') best = [x, z, e]; }
        this.teleport(best[0] + 0.5 + offset, best[1] + 0.5 + offset, Math.PI);
        return best.join();
      }
      return 'none';
    },
    goToCampSpot(this: { teleport(x: number, z: number, heading?: number): void }, minSlope = 0) {
      game.data.campKit = true;
      const ox = Math.round(game.data.x), oz = Math.round(game.data.z);
      for (let r = 20; r < 600; r++) for (let a = 0; a < 48; a++) {
        const x = ox + Math.round(Math.cos(a / 7.6) * r) + 0.5, z = oz + Math.round(Math.sin(a / 7.6) * r) + 0.5;
        const camp = campInFront(x, z, Math.PI);
        if (minSlope < 0 && world.tile(Math.floor(camp.x), Math.floor(camp.z)).kind !== 'grass') continue;
        if (minSlope > 0 && Math.abs(world.naturalElevation(camp.x + 2, camp.z) - world.naturalElevation(camp.x - 2, camp.z)) + Math.abs(world.naturalElevation(camp.x, camp.z + 2) - world.naturalElevation(camp.x, camp.z - 2)) < minSlope) continue;
        if (!campSiteProblem(world, camp) && world.tile(Math.floor(x), Math.floor(z)).kind === 'ground') { this.teleport(x, z, Math.PI); return `${x},${z}`; }
      }
      return 'none';
    },
    goToWater(this: { teleport(x: number, z: number, heading?: number): void }) {
      game.data.surf = true;
      for (let r = 3; r < 300; r++) for (let a = 0; a < 64; a++) {
        const x = Math.round(Math.cos(a / 10) * r), z = Math.round(Math.sin(a / 10) * r);
        if ([[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]].every(([dx, dz]) => world.tile(x + dx, z + dz).kind === 'water')) { this.teleport(x + 0.5, z + 0.5); return `${x},${z}`; }
      }
      return 'none';
    },
    /** Open the nearest house whose resident has a quest of this kind. */
    questHouse(kind: string) {
      const gx0 = Math.round(game.data.x / 96), gz0 = Math.round(game.data.z / 96);
      for (let r = 0; r < 8; r++) for (let gz = gz0 - r; gz <= gz0 + r; gz++) for (let gx = gx0 - r; gx <= gx0 + r; gx++) {
        const s = world.settlementAtGrid(gx, gz);
        if (!s) continue;
        for (const b of world.buildings(s)) {
          const q = questFor(game.data.seed, world, b);
          if (q?.kind !== kind) continue;
          game.data.x = b.x + 0.5; game.data.z = b.z + 3.5;
          game.data.inside = { x: b.x, z: b.z, px: 1.5, pz: -0.3 };
          view.enterBuilding(b);
          faceIntoRoom();
          activeBuilding = b; panel = 'house'; renderPanel();
          return `${s.name} ${b.x},${b.z}`;
        }
      }
      return 'none';
    },
    goToLandmark(this: { teleport(x: number, z: number, heading?: number): void }, kind: string, enter = false) {
      const cx = Math.floor(game.data.x / 288), cz = Math.floor(game.data.z / 288);
      for (let r = 0; r < 12; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const l = world.landmark(cx + dx, cz + dz);
        if (!l || l.kind !== kind) continue;
        const [fx, fz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][l.facing];
        this.teleport(l.x + 0.5 + fx * 7, l.z + 0.5 + fz * 7, Math.atan2(-fx, -fz));
        if (enter) { game.data.inside = { x: l.x, z: l.z, px: 0, pz: 2.2 }; prepareBuilding(l); view.enterBuilding(l); faceIntoRoom(); }
        return `${kind} at ${l.x},${l.z}`;
      }
      return 'none';
    },
    goToSummit(this: { teleport(x: number, z: number, heading?: number): void }) {
      const cx = Math.floor(game.data.x / 32), cz = Math.floor(game.data.z / 32);
      for (let r = 1; r < 60; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const s = world.summitShrine(cx + dx, cz + dz);
        if (!s || !legendFor(game.data.seed, 'summit', `summit:${s.x},${s.z}`)) continue;
        this.teleport(s.x + 0.5, s.z + 4, Math.PI);
        return `summit ${s.x},${s.z} ${species(legendFor(game.data.seed, 'summit', `summit:${s.x},${s.z}`)!).name}`;
      }
      return 'none';
    },
    goToItem(this: { teleport(x: number, z: number, heading?: number): void }, minHeight = -1) {
      const cx = Math.floor(game.data.x / 32), cz = Math.floor(game.data.z / 32);
      for (let r = 1; r < 30; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const s = world.itemSite(cx + dx, cz + dz);
        if (!s || s.height < minHeight || game.itemFound(s.key)) continue;
        this.teleport(s.x + 0.5, s.z + 3, Math.PI);
        return `${s.kind} at ${s.x},${s.z} (h ${s.height.toFixed(1)})`;
      }
      return 'none';
    },
    goToRouteTrainer(this: { teleport(x: number, z: number, heading?: number): void }, distance = 4) {
      const cx = Math.floor(game.data.x / 48), cz = Math.floor(game.data.z / 48);
      for (let r = 0; r < 20; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const site = world.trainerSite(cx + dx, cz + dz);
        if (!site) continue;
        const f = trainerFacing(site, view.clock);
        this.teleport(site.x + 0.5 + Math.sin(f) * distance, site.z + 0.5 + Math.cos(f) * distance, f + Math.PI);
        return site.key;
      }
      return 'none';
    },
    goToShore(this: { teleport(x: number, z: number, heading?: number): void }) {
      game.data.rod = true;
      for (let r = 3; r < 300; r++) for (let a = 0; a < 64; a++) {
        const x = Math.round(Math.cos(a / 10) * r), z = Math.round(Math.sin(a / 10) * r);
        const t = world.tile(x, z).kind;
        if (t !== 'water' && t !== 'bridge' && world.tile(x + 2, z).kind === 'water' && world.tile(x + 3, z).kind === 'water' && world.tile(x + 1, z).kind !== 'water') { this.teleport(x + 0.5, z + 0.5, Math.PI / 2); return `${x},${z}`; }
      }
      return 'none';
    },
    fishState: () => fishing && { wait: fishing.wait, bite: fishing.bite },
    fishBite: () => { if (fishing) fishing.wait = 0; return !!fishing; },
    openBuilding(kind: string, panelName: Panel) {
      for (let r = 0; r < 40; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const b = world.buildingAt(Math.floor(game.data.x) + dx, Math.floor(game.data.z) + dz);
        if (b?.kind === kind) {
          if (!panelName) { game.data.inside = { x: b.x, z: b.z, px: 0, pz: 1.6 }; prepareBuilding(b); view.enterBuilding(b); faceIntoRoom(); return true; }
          activeBuilding = b; panel = panelName; renderPanel(); return true;
        }
      }
      return false;
    },
    teleport(x: number, z: number, heading = Math.PI) {
      view.exitBuilding();
      game.data.inside = undefined;
      game.data.x = x; game.data.z = z; game.data.heading = heading;
      view.setFacing(heading, true);
    },
    encounter(habitat: 'grass' | 'water' = 'grass') {
      const tile = world.tile(Math.floor(game.data.x), Math.floor(game.data.z));
      if (game.beginEncounter(Math.round(game.data.x / 96), Math.round(game.data.z / 96), habitat, tile.biome, isNight())) renderBattle();
    },
    panel(name: Panel) { panel = name; renderPanel(); },
    message: showMessage,
    time(hour: number) { game.data.time = Math.floor((game.data.time ?? 0) / 24) * 24 + hour; },
    weather(kind: Weather | null) { forcedWeather = kind; weatherNow = kind ?? weatherNow; weatherStrength = 1; },
  };
}

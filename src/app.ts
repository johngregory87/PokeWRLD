import './style.css';
import { BALLS, Game, makePokemon, maxHp, monName, RAFT_PRICE, ROD_PRICE, SHINY_ODDS, TRACKER_PRICE, xpProgress, type BallKind, type Battle, type Pokemon, type SaveData } from './game';
import { dexNumber, displayName, encounterPool, minimumWildLevel, rarityOf, ROSTER_VERSION, SPECIES, SPECIES_COUNT, species, STARTER_IDS } from './species';
import { World, type Building, type TraderSite } from './world';
import { WorldView } from './view';
import { hasSpriteCode, loadSpriteCode, portrait } from './portrait';
import { GameAudio, type MusicScene } from './audio';
import { itemArt, type ItemKind } from './items';
import { steer } from './controls';

const SAVE_KEY = 'pokewrld.game.v2';
const OLD_SAVE_KEY = 'pokewrld.exploration.v1';
const gameElement = document.querySelector<HTMLDivElement>('#game')!;
const seedElement = document.querySelector<HTMLInputElement>('#seed')!;
const placeElement = document.querySelector<HTMLDivElement>('#place')!;
const positionElement = document.querySelector<HTMLDivElement>('#position')!;
const progressElement = document.querySelector<HTMLDivElement>('#progress')!;
const trackingElement = document.querySelector<HTMLDivElement>('#tracking')!;
const compassDialElement = document.querySelector<SVGSVGElement>('#compass-dial')!;
const messageElement = document.querySelector<HTMLDivElement>('#message')!;
const interactionHintElement = document.querySelector<HTMLDivElement>('#interaction-hint')!;
const touchInteractButton = document.querySelector<HTMLButtonElement>('#touch-interact')!;
const overlayElement = document.querySelector<HTMLDivElement>('#overlay')!;
const dialogElement = document.querySelector<HTMLDivElement>('#dialog')!;
const keys = new Set<string>();

type Panel = 'starter' | 'party' | 'dex' | 'centre' | 'pc' | 'shop' | 'house' | 'trader' | 'settings' | null;
interface StarterOffer { seed: string; speciesId: number | null; generation: number; shiny: boolean; replaceGame: boolean }
interface UiSettings { largeText: boolean; highContrast: boolean; reducedMotion: boolean; zoom: number; music: boolean; effects: boolean; volume: number }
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
  const defaults = { largeText: false, highContrast: false, reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches, zoom: 23, music: true, effects: true, volume: 0.55 };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const value = JSON.parse(raw) as Partial<UiSettings>;
    return {
      largeText: typeof value.largeText === 'boolean' ? value.largeText : defaults.largeText,
      highContrast: typeof value.highContrast === 'boolean' ? value.highContrast : defaults.highContrast,
      reducedMotion: typeof value.reducedMotion === 'boolean' ? value.reducedMotion : defaults.reducedMotion,
      zoom: Number.isFinite(value.zoom) ? Math.max(16, Math.min(35, value.zoom!)) : defaults.zoom,
      music: typeof value.music === 'boolean' ? value.music : defaults.music,
      effects: typeof value.effects === 'boolean' ? value.effects : defaults.effects,
      volume: Number.isFinite(value.volume) ? Math.max(0, Math.min(1, value.volume!)) : defaults.volume,
    };
  } catch { return defaults; }
}

function parseSave(raw: string): SaveData | null {
  const data = JSON.parse(raw) as Partial<SaveData>;
  if (data.version !== 2 || typeof data.seed !== 'string' || data.seed.length > 80 || !Number.isFinite(data.x) || !Number.isFinite(data.z) || !Number.isFinite(data.money) || !Number.isFinite(data.balls) || !Number.isFinite(data.potions) || typeof data.surf !== 'boolean' || !Array.isArray(data.party) || !data.party.length || data.party.length > 6 || !Array.isArray(data.storage) || !Array.isArray(data.seen) || !Array.isArray(data.caught)) return null;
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
  if (data.inside && (!Number.isInteger(data.inside.x) || !Number.isInteger(data.inside.z) || !Number.isFinite(data.inside.px) || !Number.isFinite(data.inside.pz) || Math.abs(data.inside.px) > 4.5 || Math.abs(data.inside.pz) > 3.7)) data.inside = undefined;
  data.rosterVersion = ROSTER_VERSION;
  return data as SaveData;
}

function load(): Game | null {
  try {
    const saved = localStorage.getItem(SAVE_KEY);
    if (saved) {
      const data = parseSave(saved);
      if (data) return new Game(data);
    }
    const old = localStorage.getItem(OLD_SAVE_KEY);
    if (old) {
      const data = JSON.parse(old) as { seed?: string; x?: number; z?: number };
      if (typeof data.seed === 'string' && Number.isFinite(data.x) && Number.isFinite(data.z)) {
        const game = Game.fresh(data.seed);
        game.data.x = data.x!;
        game.data.z = data.z!;
        return game;
      }
    }
  } catch { /* invalid or inaccessible save */ }
  return null;
}

const loadedGame = load();
let game = loadedGame ?? Game.fresh(randomSeed());
if (!loadedGame) {
  starterOffer = { seed: game.data.seed, speciesId: null, generation: 1, shiny: Math.random() < 1 / SHINY_ODDS, replaceGame: false };
  panel = 'starter';
}
let world = new World(game.data.seed);
let view = new WorldView(gameElement, world);
view.setFacing(game.data.heading, true);
function restoreInterior(): void {
  const inside = game.data.inside;
  if (!inside) return;
  const building = world.buildingAt(inside.x, inside.z);
  if (building?.x === inside.x && building.z === inside.z) view.enterBuilding(building);
  else game.data.inside = undefined;
}
restoreInterior();
const settings = loadSettings();
const audio = new GameAudio();
seedElement.value = game.data.seed;

function applySettings(): void {
  document.body.classList.toggle('large-text', settings.largeText);
  document.body.classList.toggle('high-contrast', settings.highContrast);
  view.setReducedMotion(settings.reducedMotion);
  view.setZoom(settings.zoom);
  audio.setOptions(settings.music, settings.effects, settings.volume);
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
}
applySettings();

function showMessage(text: string): void {
  messageElement.textContent = text;
  messageTimer = 5;
}

function save(announce = false): void {
  if (starterOffer && !starterOffer.replaceGame) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(game.data));
    if (announce) showMessage('Game saved.');
  } catch { if (announce) showMessage('Could not save to this browser.'); }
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

function health(mon: Pokemon): string {
  return `<div class="meter"><span style="width:${Math.max(0, Math.min(100, mon.hp / maxHp(mon) * 100))}%"></span></div>`;
}

function experience(mon: Pokemon): string {
  const xp = xpProgress(mon);
  return `<small>XP ${xp.earned}/${xp.needed} to Lv ${mon.level + 1}</small><div class="meter xp-meter"><span style="width:${xp.percent}%"></span></div>`;
}

function closePanel(): void {
  if (game.battle) return;
  if (panel === 'starter' && starterOffer && !starterOffer.replaceGame) return;
  if (panel === 'starter') starterOffer = null;
  panel = null;
  activeBuilding = null;
  activeTrader = null;
  overlayElement.hidden = true;
}

function spiralPaths(): string {
  return Array.from({ length: 4 }, (_, arm) => {
    const points = Array.from({ length: 65 }, (_, step) => {
      const angle = step * 0.22 + arm * Math.PI / 2;
      const radius = 7 + step * 3.7;
      return `${step ? 'L' : 'M'}${(200 + Math.cos(angle) * radius).toFixed(1)} ${(200 + Math.sin(angle) * radius).toFixed(1)}`;
    }).join(' ');
    return `<path d="${points}"/>`;
  }).join('');
}
const encounterSpiral = spiralPaths();

function delay(ms: number): Promise<void> { return new Promise((resolve) => window.setTimeout(resolve, ms)); }

async function playBattleIntro(intro: NonNullable<typeof battleIntro>, lead: Pokemon, wild: Pokemon): Promise<void> {
  let spritesLoaded = true;
  try {
    await Promise.all([loadSpriteCode([lead.speciesId], lead.shiny), loadSpriteCode([wild.speciesId], wild.shiny), delay(settings.reducedMotion ? 0 : 900)]);
  } catch { spritesLoaded = false; }
  if (battleIntro !== intro || game.battle !== intro.battle) return;
  intro.phase = settings.reducedMotion || !spritesLoaded ? 'ready' : 'silhouette';
  renderBattle();
  if (intro.phase === 'ready') return;
  await delay(700);
  if (battleIntro !== intro || game.battle !== intro.battle) return;
  intro.phase = 'reveal';
  audio.play(intro.battle.wild.shiny ? 'shiny' : 'reveal');
  renderBattle();
  await delay(750);
  if (battleIntro !== intro || game.battle !== intro.battle) return;
  intro.phase = 'ready';
  renderBattle();
}

function renderBattle(): void {
  const battle = game.battle;
  if (!battle) { battleIntro = null; overlayElement.classList.remove('encounter-spiral-active'); overlayElement.hidden = true; return; }
  overlayElement.hidden = false;
  const lead = game.lead;
  const wild = battle.wild;
  if (battleIntro?.battle !== battle) {
    battleIntro = { battle, phase: 'spiral' };
    audio.play('encounter');
    void playBattleIntro(battleIntro, lead, wild);
  }
  overlayElement.classList.toggle('encounter-spiral-active', battleIntro.phase === 'spiral');
  if (battleIntro.phase === 'spiral') {
    dialogElement.innerHTML = `<div class="encounter-spiral" role="status" aria-label="A wild Pokémon is appearing"><svg viewBox="0 0 400 400" aria-hidden="true">${encounterSpiral}</svg><span>Something is stirring nearby...</span></div>`;
    return;
  }
  if (battleIntro.phase === 'silhouette' || battleIntro.phase === 'reveal') {
    const phase = battleIntro.phase;
    dialogElement.innerHTML = `<div class="encounter-stage${wild.shiny && phase === 'reveal' ? ' shiny-reveal' : ''}" role="status" aria-live="polite"><p>${phase === 'silhouette' ? 'A shape emerges...' : `${wild.shiny ? '✦ ' : ''}A wild ${monName(wild)} appeared!${wild.shiny ? ' ✦' : ''}`}</p><div class="encounter-portrait ${phase}" ${phase === 'silhouette' ? 'aria-hidden="true"' : ''}>${portrait(wild.speciesId, 'portrait', wild.shiny)}</div></div>`;
    return;
  }
  if (!hasSpriteCode(lead.speciesId, lead.shiny)) void loadSpriteCode([lead.speciesId], lead.shiny).then(() => { if (game.battle === battle) renderBattle(); });
  if (!hasSpriteCode(wild.speciesId, wild.shiny)) void loadSpriteCode([wild.speciesId], wild.shiny).then(() => { if (game.battle === battle) renderBattle(); });
  dialogElement.innerHTML = `<div class="arena"><div>${portrait(lead.speciesId, 'portrait', lead.shiny)}<small>Your ${monName(lead)}</small></div><div class="${wild.shiny ? 'shiny-art' : ''}">${portrait(wild.speciesId, 'portrait', wild.shiny)}<small>Wild ${monName(wild)}</small></div></div><h2>${wild.shiny ? '✦ ' : ''}Wild ${monName(wild)} · Lv ${wild.level}</h2>
    <div>HP ${wild.hp}/${maxHp(wild)}${wild.status ? ` · ${displayName(wild.status)}` : ''}</div>${health(wild)}
    <h3>${monName(lead)} · Lv ${lead.level}</h3><div>HP ${lead.hp}/${maxHp(lead)}${lead.status ? ` · ${displayName(lead.status)}` : ''}</div>${health(lead)}
    <p class="log">${battle.log}</p>
    <div class="actions">
      ${game.movesFor(lead).map((move, index) => `<button data-action="attack" data-move="${move.id}" data-move-slot="${index + 1}" aria-keyshortcuts="${index + 1}" ${game.ppFor(lead, move) <= 0 ? 'disabled' : ''}>${index + 1} · ${displayName(move.name)} · ${displayName(move.type)} · ${move.damageClass === 'status' ? 'Status' : move.power ? move.power : 'Varies'} · ${game.ppFor(lead, move)}/${move.pp} PP</button>`).join('')}
      ${(Object.keys(BALLS) as BallKind[]).map((kind) => `<button data-action="ball" data-kind="${kind}" ${game.data[BALLS[kind].inventory] <= 0 ? 'disabled' : ''}>${BALLS[kind].name} (${game.data[BALLS[kind].inventory]})</button>`).join('')}
      <button data-action="potion">Potion (${game.data.potions})</button>
      <button data-action="run">Run (R)</button>
    </div><h3>Switch Pokémon</h3><div class="actions">${game.data.party.map((mon, i) => `<button data-action="switch" data-index="${i}" ${mon.hp <= 0 || mon === lead ? 'disabled' : ''}>${monName(mon)} ${mon.hp}/${maxHp(mon)}</button>`).join('')}</div>`;
}

function runFromBattle(): void {
  if (!game.battle) return;
  const result = game.run();
  audio.play('run');
  renderBattle();
  showMessage(result);
  save();
}

function evolutionButtons(mon: Pokemon, availableOnly = false): string {
  const available = new Set(game.evolutionOptions(mon).map((entry) => entry.id));
  return game.evolutionCandidates(mon).filter((entry) => !availableOnly || available.has(entry.id)).map((entry) => `<button data-action="evolve" data-uid="${mon.uid}" data-target="${entry.id}" ${available.has(entry.id) ? '' : 'disabled'}>Evolve to ${displayName(entry.name)} · ${game.evolutionRequirement(mon, entry)}</button>`).join('');
}

function shopRow(kind: ItemKind, name: string, price: number, detail: string, action: string, stock?: number, owned = false): string {
  return `<div class="shop-item">${itemArt(kind)}<div class="shop-item-info"><strong>${name}</strong><span>₽${price}${stock === undefined ? '' : ` · In bag: ${stock}`}</span><small>${detail}</small></div>${owned ? '<strong class="shop-owned">Owned</strong>' : `<button data-action="${action}"${kind === 'poke' || kind === 'great' || kind === 'ultra' ? ` data-kind="${kind}"` : ''}>Buy one</button>`}</div>`;
}

function renderDexList(): void {
  const list = dialogElement.querySelector<HTMLDivElement>('#dex-list');
  if (!list) return;
  const query = dexQuery.toLowerCase().trim();
  const matches = SPECIES.filter((entry) => !query || entry.name.includes(query) || String(entry.id).includes(query));
  const pageCount = Math.max(1, Math.ceil(matches.length / 48));
  dexPage = Math.min(dexPage, pageCount - 1);
  const selected = species(dexSelected);
  const selectedShiny = game.data.shinyCaught.includes(selected.id);
  const visible = matches.slice(dexPage * 48, dexPage * 48 + 48);
  const portraitIds = [selected.id, ...visible.map((entry) => entry.id)];
  if (portraitIds.some((id) => !hasSpriteCode(id))) void loadSpriteCode(portraitIds).then(() => { if (panel === 'dex') renderDexList(); });
  if (selectedShiny && !hasSpriteCode(selected.id, true)) void loadSpriteCode([selected.id], true).then(() => { if (panel === 'dex') renderDexList(); });
  const preview = dialogElement.querySelector<HTMLDivElement>('#dex-preview');
  if (preview) preview.innerHTML = `<div class="dex-feature-art">${portrait(selected.id, 'portrait', selectedShiny)}</div><div><strong>${dexNumber(selected)} ${displayName(selected.name)}</strong>${selected.provisional ? ' · Preview species' : ''}<br><small>${selected.types.map(displayName).join(' / ')} · ${displayName(rarityOf(selected))} · ${game.data.caught.includes(selected.id) ? 'Caught' : game.data.seen.includes(selected.id) ? 'Seen' : 'Not caught'}${selectedShiny ? ' · ✦ Shiny caught' : game.data.shinySeen.includes(selected.id) ? ' · ✦ Shiny seen' : ''}</small><br><small>HP ${selected.stats[0]} · Atk ${selected.stats[1]} · Def ${selected.stats[2]} · SpA ${selected.stats[3]} · SpD ${selected.stats[4]} · Spe ${selected.stats[5]}</small><br><small>${game.data.trackedSpeciesId === selected.id ? game.locationHint(selected.id) : game.data.tracker ? 'Track this Pokémon to find its location' : 'Buy a tracker at a Poké Mart to find its location'}</small>${minimumWildLevel(selected) > 1 ? `<br><small>Wild Lv ${minimumWildLevel(selected)}+ · appears from party Lv ${Math.max(1, minimumWildLevel(selected) - 2)}</small>` : ''}</div>`;
  list.innerHTML = visible.map((entry) => {
    const caught = game.data.caught.includes(entry.id);
    const seen = game.data.seen.includes(entry.id);
    return `<div class="dex-card">${portrait(entry.id, 'dex-thumb')}<strong>${dexNumber(entry)} ${displayName(entry.name)}</strong><small>${displayName(rarityOf(entry))} · ${caught ? 'Caught' : seen ? 'Seen' : 'Not caught'}${game.data.shinyCaught.includes(entry.id) ? ' · ✦ Shiny' : game.data.shinySeen.includes(entry.id) ? ' · ✦ Shiny seen' : ''}${entry.provisional ? ' · Preview' : ''}</small><div class="dex-card-actions"><button data-action="dex-view" data-species="${entry.id}">View</button><button data-action="track" data-species="${entry.id}" ${game.data.tracker ? '' : 'disabled title="Buy a tracker at a Poké Mart"'}>${game.data.trackedSpeciesId === entry.id ? 'Untrack' : 'Track'}</button></div></div>`;
  }).join('') || '<p>No species found.</p>';
  const paging = dialogElement.querySelector<HTMLDivElement>('#dex-paging');
  if (paging) paging.innerHTML = `<button data-action="dex-prev" ${dexPage === 0 ? 'disabled' : ''}>Previous</button><span>Page ${dexPage + 1}/${pageCount} · ${matches.length} species</span><button data-action="dex-next" ${dexPage + 1 >= pageCount ? 'disabled' : ''}>Next</button>`;
}

function tradeOffer(trader: TraderSite): { request: number; offer: number; key: string } {
  const rx = Math.round(trader.x / 96);
  const rz = Math.round(trader.z / 96);
  const pool = encounterPool(rx, rz, 'grass');
  let hash = 2166136261;
  for (const char of `${game.data.seed}:${trader.key}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const request = pool.length ? pool[(hash >>> 0) % pool.length].id : (hash >>> 0) % SPECIES_COUNT + 1;
  const offer = ((request + 199 + ((hash >>> 8) % 500)) % SPECIES_COUNT) + 1;
  return { request, offer, key: trader.key };
}

function ownedPokemon(speciesId: number): { party: number; storage: number; shiny: number; total: number } {
  const party = game.data.party.filter((mon) => mon.speciesId === speciesId);
  const storage = game.data.storage.filter((mon) => mon.speciesId === speciesId);
  return { party: party.length, storage: storage.length, shiny: [...party, ...storage].filter((mon) => mon.shiny).length, total: party.length + storage.length };
}

function tradeCard(speciesId: number, heading: string): string {
  const entry = species(speciesId);
  const owned = ownedPokemon(speciesId);
  return `<div class="trade-card"><span class="trade-role">${heading}</span><div class="trade-art">${portrait(speciesId)}</div><strong>${displayName(entry.name)}</strong><p class="trade-count ${owned.total ? 'trade-owned' : 'trade-missing'}">You own ${owned.total}</p><small>${owned.party} in party · ${owned.storage} in storage${owned.shiny ? ` · ✦ ${owned.shiny} shiny` : ''}</small></div>`;
}

function renderPanel(): void {
  if (game.battle) { renderBattle(); return; }
  overlayElement.classList.remove('encounter-spiral-active');
  if (!panel) { overlayElement.hidden = true; return; }
  overlayElement.hidden = false;
  const close = '<button data-action="close">Close (Esc)</button>';
  if (panel === 'starter' && starterOffer) {
    const choices = STARTER_IDS.slice((starterOffer.generation - 1) * 3, starterOffer.generation * 3).map(species);
    const selected = starterOffer.speciesId ? species(starterOffer.speciesId) : null;
    const missing = choices.filter((entry) => !hasSpriteCode(entry.id)).map((entry) => entry.id);
    if (missing.length) void loadSpriteCode(missing).then(() => { if (panel === 'starter') renderPanel(); });
    if (selected && !hasSpriteCode(selected.id, starterOffer.shiny)) void loadSpriteCode([selected.id], starterOffer.shiny).then(() => { if (panel === 'starter' && starterOffer?.speciesId === selected.id) renderPanel(); });
    dialogElement.innerHTML = `<h2>Professor Oak</h2><p>Choose your first Pokémon. Pick a generation, then choose one of its three starters.</p>
      <div class="starter-generation-tabs" role="group" aria-label="Choose a Pokémon generation">${Array.from({ length: STARTER_IDS.length / 3 }, (_, i) => `<button data-action="starter-generation" data-generation="${i + 1}" aria-pressed="${starterOffer!.generation === i + 1}">Gen ${i + 1}</button>`).join('')}</div>
      <h3>Generation ${starterOffer.generation}${starterOffer.generation === 10 ? ' · Preview' : ''}</h3>
      <div class="starter-options">${choices.map((entry) => `<button class="starter-option" data-action="select-starter" data-species="${entry.id}" aria-pressed="${starterOffer!.speciesId === entry.id}">${portrait(entry.id, 'starter-option-art')}<strong>${displayName(entry.name)}</strong><small>${entry.types.map(displayName).join(' / ')}</small></button>`).join('')}</div>
      <div class="starter-card">${selected ? `${portrait(selected.id, 'portrait', starterOffer.shiny)}<div><strong>${starterOffer.shiny ? '✦ Shiny ' : ''}${displayName(selected.name)}</strong><small>Generation ${starterOffer.generation} · ${selected.types.map(displayName).join(' / ')} · Lv 5</small></div>` : '<p>Select a starter to see it here.</p>'}</div>
      <div class="starter-actions"><button data-action="accept-starter" ${selected ? '' : 'disabled'}>${selected ? `Start with ${starterOffer.shiny ? 'Shiny ' : ''}${displayName(selected.name)}` : 'Choose a starter'}</button>${starterOffer.replaceGame ? '<button data-action="cancel-starter">Keep current game</button>' : ''}</div>`;
  } else if (panel === 'party') {
    dialogElement.innerHTML = `<h2>Your party</h2><p>Money: ₽${game.data.money} · Poké Balls: ${game.data.balls} · Great Balls: ${game.data.greatBalls} · Ultra Balls: ${game.data.ultraBalls} · Potions: ${game.data.potions} · Evolution Items: ${game.data.stones} · Link Cables: ${game.data.linkCables} · ${game.data.rod ? 'Fishing rod owned' : 'No fishing rod'}</p>
      ${game.data.party.map((mon) => `<div class="row"><div class="party-status"><strong>${monName(mon)} · Lv ${mon.level}</strong><br><small>HP ${mon.hp}/${maxHp(mon)} · ${species(mon.speciesId).types.join(' / ')}${mon.status ? ` · ${displayName(mon.status)}` : ''}</small>${health(mon)}${experience(mon)}<small>${game.movesFor(mon).map((entry) => `${displayName(entry.name)} ${game.ppFor(mon, entry)}/${entry.pp}`).join(' · ')}</small></div><div class="actions">${evolutionButtons(mon, true)}</div></div>`).join('')}
      <p class="muted">Defeat wild Pokémon for XP. Evolve eligible Pokémon here; visit a Centre to change your party. Storage: ${game.data.storage.length} Pokémon.</p>${close}`;
  } else if (panel === 'dex') {
    dialogElement.innerHTML = `<h2>Pokédex</h2><p>${game.data.caught.length}/${SPECIES_COUNT} caught · ${game.data.seen.length} seen · ✦ ${game.data.shinyCaught.length} shiny species caught · Roster ${ROSTER_VERSION}${game.data.tracker ? '' : ' · Buy a tracker at a Poké Mart to track Pokémon'}</p>
      ${game.data.caught.length === SPECIES_COUNT ? '<p class="victory">Pokédex complete! You caught every species in this roster.</p>' : ''}
      <input id="dex-search" aria-label="Search Pokédex" placeholder="Search name or number" style="width:100%;margin:0 0 12px" />
      <div id="dex-preview" class="dex-preview"></div><div id="dex-list" class="dex-list"></div><div id="dex-paging" class="dex-paging"></div>${close}`;
    dialogElement.querySelector<HTMLInputElement>('#dex-search')!.value = dexQuery;
    renderDexList();
  } else if (panel === 'centre') {
    dialogElement.innerHTML = `<h2>Pokémon Centre · Nurse</h2><p>Welcome! I can heal your party.</p>
      <div class="actions"><button data-action="heal">Heal party</button>${game.data.balls + game.data.greatBalls + game.data.ultraBalls === 0 ? '<button data-action="emergency-balls">Collect 3 basic balls</button>' : ''}</div>
      <p class="muted">Use the PC on the right to arrange your party, access storage, or sell Pokémon.</p>${close}`;
  } else if (panel === 'pc') {
    const pageCount = Math.max(1, Math.ceil(game.data.storage.length / 30));
    storagePage = Math.min(storagePage, pageCount - 1);
    dialogElement.innerHTML = `<h2>Pokémon Centre · PC</h2><p>Arrange your party, access storage, or sell Pokémon.</p>
      <h3>Party (${game.data.party.length}/6)</h3>
      ${game.data.party.map((mon) => `<div class="row"><div class="party-status">${monName(mon)} · Lv ${mon.level}<br><small>HP ${mon.hp}/${maxHp(mon)}</small>${experience(mon)}</div><div class="actions">${evolutionButtons(mon)}<button data-action="store" data-uid="${mon.uid}">Store</button><button data-action="sell" data-uid="${mon.uid}">Sell</button></div></div>`).join('')}
      <h3>Storage (${game.data.storage.length})</h3>
      ${game.data.storage.slice(storagePage * 30, storagePage * 30 + 30).map((mon) => `<div class="row"><div>${monName(mon)} · Lv ${mon.level}</div><div class="actions">${evolutionButtons(mon)}<button data-action="withdraw" data-uid="${mon.uid}">Add to party</button><button data-action="sell" data-uid="${mon.uid}">Sell</button></div></div>`).join('') || '<p class="muted">No stored Pokémon.</p>'}
      <div class="actions"><button data-action="storage-prev" ${storagePage === 0 ? 'disabled' : ''}>Previous</button><span>Page ${storagePage + 1}/${pageCount}</span><button data-action="storage-next" ${storagePage + 1 >= pageCount ? 'disabled' : ''}>Next</button></div>${close}`;
  } else if (panel === 'shop') {
    dialogElement.innerHTML = `<h2>Poké Mart</h2><p>Money: ₽${game.data.money}</p>
      ${shopRow('poke', BALLS.poke.name, BALLS.poke.price, 'Standard catch chance', 'buy-ball', game.data.balls)}
      ${shopRow('great', BALLS.great.name, BALLS.great.price, '1.5× catch chance', 'buy-ball', game.data.greatBalls)}
      ${shopRow('ultra', BALLS.ultra.name, BALLS.ultra.price, '2× catch chance', 'buy-ball', game.data.ultraBalls)}
      ${shopRow('potion', 'Potion', 300, 'Restore 20 HP in battle', 'buy-potion', game.data.potions)}
      ${shopRow('stone', 'Evolution Item', 500, 'Evolve eligible Pokémon', 'buy-stone', game.data.stones)}
      ${shopRow('cable', 'Link Cable', 500, 'Evolve Pokémon that need a trade', 'buy-cable', game.data.linkCables)}
      ${shopRow('rod', 'Fishing Rod', ROD_PRICE, 'Fish from shore for common water Pokémon', 'buy-rod', undefined, game.data.rod)}
      ${shopRow('tracker', 'Pokémon Tracker', TRACKER_PRICE, 'Locate a species from the Pokédex', 'buy-tracker', undefined, game.data.tracker)}
      ${shopRow('raft', 'Raft', RAFT_PRICE, 'Travel across rivers and oceans', 'buy-raft', undefined, game.data.surf)}${close}`;
  } else if (panel === 'settings') {
    dialogElement.innerHTML = `<h2>Settings</h2><p>Adjust the view and interface.</p>
      <div class="row"><span>Large text</span><button data-action="large-text">${settings.largeText ? 'On' : 'Off'}</button></div>
      <div class="row"><span>High contrast interface</span><button data-action="high-contrast">${settings.highContrast ? 'On' : 'Off'}</button></div>
      <div class="row"><span>Reduced camera motion</span><button data-action="reduced-motion">${settings.reducedMotion ? 'On' : 'Off'}</button></div>
      <div class="row"><span>Biome music</span><button data-action="toggle-music">${settings.music ? 'On' : 'Off'}</button></div>
      <div class="row"><span>Sound effects</span><button data-action="toggle-effects">${settings.effects ? 'On' : 'Off'}</button></div>
      <div class="row"><span>Audio volume</span><div class="actions"><button data-action="volume-down" aria-label="Lower audio volume">−</button><strong>${Math.round(settings.volume * 100)}%</strong><button data-action="volume-up" aria-label="Raise audio volume">+</button></div></div>
      <div class="row"><span>Camera zoom</span><div class="actions"><button data-action="zoom-out">−</button><strong>${settings.zoom}</strong><button data-action="zoom-in">+</button></div></div>
      <p class="muted">Audio begins after your first tap or key press. Each biome creates a fresh melody as you explore.</p>
      <p class="muted">Up/W moves forward, Down/S backs up, and Left/Right or A/D steers. Hold Shift to run. In battle, keys 1–4 choose the matching move and R escapes. Talk to walking traders in towns to see their offers. Walk into a building door, then approach the shopkeeper or Centre nurse and press E or tap Talk. Use the Centre PC for storage and sales. Leave through the south doorway. Esc closes a panel.</p>${close}`;
  } else if (panel === 'house' && activeBuilding) {
    dialogElement.innerHTML = `<h2>Resident</h2><p>It's good to meet another trainer. The wandering traders near the town centre sometimes have interesting Pokémon to offer.</p>${close}`;
  } else if (panel === 'trader' && activeTrader) {
    const trade = tradeOffer(activeTrader);
    const traded = game.data.trades.includes(trade.key);
    const missing = [trade.request, trade.offer].filter((id) => !hasSpriteCode(id));
    if (missing.length) void loadSpriteCode(missing).then(() => { if (panel === 'trader' && activeTrader?.key === trade.key) renderPanel(); });
    const requested = ownedPokemon(trade.request);
    dialogElement.innerHTML = `<h2>Wandering trader</h2><p>${traded ? 'Thanks for the trade!' : `I'll trade my ${displayName(species(trade.offer).name)} for your ${displayName(species(trade.request).name)}.`}</p>
      <div class="trade-grid">${tradeCard(trade.request, 'They want')}${tradeCard(trade.offer, 'They offer')}</div>
      ${traded ? '<p class="trade-note">You have already made this trade.</p>' : `<p class="trade-note">${requested.total ? 'You have the Pokémon this trainer wants.' : `Catch or trade for ${displayName(species(trade.request).name)} first.`}</p><button data-action="trade" ${requested.total ? '' : 'disabled'}>Trade Pokémon</button>`} ${close}`;
  }
}

function nearbyBuilding(): Building | null {
  let nearest: Building | null = null;
  let distance = 3.5;
  for (let tz = Math.floor(game.data.z) - 3; tz <= Math.floor(game.data.z) + 3; tz++) {
    for (let tx = Math.floor(game.data.x) - 3; tx <= Math.floor(game.data.x) + 3; tx++) {
      const building = world.buildingAt(tx, tz);
      if (!building) continue;
      const current = Math.hypot(game.data.x - (building.x + 0.5), game.data.z - (building.z + 1.5));
      if (current < distance) { nearest = building; distance = current; }
    }
  }
  return nearest;
}

function interact(): void {
  if (game.battle || panel) return;
  if (game.data.inside) {
    const inside = game.data.inside;
    const building = world.buildingAt(inside.x, inside.z);
    const interaction = view.interiorInteractionAt(inside.px, inside.pz);
    if (building && interaction) {
      activeBuilding = building;
      activeTrader = null;
      panel = interaction === 'nurse' ? 'centre' : interaction;
      audio.play('menu');
      renderPanel();
    } else showMessage(building?.kind === 'centre' ? 'Walk up to the nurse or the PC.' : building?.kind === 'shop' ? 'Walk up to the shopkeeper at the counter.' : 'Walk up to the resident to talk.');
    return;
  }
  const trader = view.nearbyTrader(game.data.x, game.data.z);
  if (trader) {
    activeTrader = trader;
    activeBuilding = null;
    panel = 'trader';
    audio.play('menu');
    renderPanel();
    return;
  }
  const building = nearbyBuilding();
  showMessage(building ? 'Go inside and talk to the person there.' : 'There is no one to talk to here.');
}

function fish(): void {
  if (game.battle || panel) return;
  if (game.data.inside) { showMessage('Go outside to fish.'); return; }
  if (!game.data.rod) { showMessage('Buy a fishing rod from a Poké Mart first.'); return; }
  if (!world.isWaterEdge(game.data.x, game.data.z)) { showMessage('Stand on land beside water to fish.'); return; }
  audio.play('fish');
  const result = game.castRod();
  if (result === 'encounter') { renderBattle(); save(); }
  else showMessage('Nothing bit the line. Try again.');
}

function canMoveTo(nx: number, nz: number): boolean {
  for (const dx of [-0.25, 0.25]) {
    for (const dz of [-0.25, 0.25]) {
      const tile = world.tile(Math.floor(nx + dx), Math.floor(nz + dz));
      if ((tile.kind === 'water' && !game.data.surf) || tile.building) return false;
    }
  }
  return true;
}

function sell(uid: string): void {
  const partyIndex = game.data.party.findIndex((mon) => mon.uid === uid);
  const storageIndex = game.data.storage.findIndex((mon) => mon.uid === uid);
  const mon = partyIndex >= 0 ? game.data.party[partyIndex] : game.data.storage[storageIndex];
  if (!mon) return;
  if (partyIndex >= 0 && (game.data.party.length <= 1 || (mon.hp > 0 && game.data.party.filter((entry) => entry.hp > 0).length <= 1))) {
    showMessage('Keep at least one usable Pokémon in your party.');
    return;
  }
  const value = Math.max(50, Math.floor(mon.level * 20 + species(mon.speciesId).stats.reduce((a, b) => a + b, 0) / 12));
  if (partyIndex >= 0) game.data.party.splice(partyIndex, 1);
  else game.data.storage.splice(storageIndex, 1);
  game.data.money += value;
  showMessage(`Sold ${monName(mon)} for ₽${value}.`);
}

dialogElement.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
  if (!target) return;
  const action = target.dataset.action;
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
      if (!STARTER_IDS.slice((starterOffer.generation - 1) * 3, starterOffer.generation * 3).includes(speciesId as typeof STARTER_IDS[number])) return;
      starterOffer.speciesId = speciesId;
      audio.play('menu');
      renderPanel();
    } else if (action === 'cancel-starter' && starterOffer.replaceGame) closePanel();
    else if (action === 'accept-starter') {
      if (!starterOffer.speciesId) return;
      const { seed, speciesId, shiny } = starterOffer;
      const chosenName = `${shiny ? 'Shiny ' : ''}${displayName(species(speciesId).name)}`;
      view.dispose();
      game = Game.fresh(seed, speciesId, shiny);
      world = new World(seed);
      view = new WorldView(gameElement, world);
      view.setFacing(game.data.heading, true);
      restoreInterior();
      applySettings();
      seedElement.value = seed;
      starterOffer = null;
      panel = null;
      overlayElement.hidden = true;
      encounterDistance = 0;
      lastEnteredDoor = null;
      save();
      audio.play('catch');
      showMessage(`Professor Oak gave you ${chosenName}!`);
    }
    return;
  }
  if (action === 'close') { closePanel(); return; }
  if (game.battle) {
    if (battleIntro?.phase !== 'ready') return;
    if (action === 'run') { runFromBattle(); return; }
    let result = '';
    if (action === 'attack') result = game.attack(Number(target.dataset.move));
    if (action === 'ball') result = game.throwBall(target.dataset.kind === 'great' || target.dataset.kind === 'ultra' ? target.dataset.kind : 'poke');
    if (action === 'potion') result = game.potion();
    if (action === 'switch') result = game.switchTo(Number(target.dataset.index));
    if (action === 'attack') audio.play('attack');
    if (action === 'ball') audio.play(result.startsWith('Caught ') ? 'catch' : 'ball');
    if (action === 'potion') audio.play('heal');
    if (action === 'switch') audio.play('menu');
    if (!game.battle) { overlayElement.classList.remove('encounter-spiral-active'); overlayElement.hidden = true; showMessage(result); }
    else { game.battle.log = result; renderBattle(); }
    save();
    return;
  }
  if (action === 'heal') { game.heal(); audio.play('heal'); showMessage('Your party is fully healed.'); }
  if (action === 'large-text') { settings.largeText = !settings.largeText; applySettings(); }
  if (action === 'high-contrast') { settings.highContrast = !settings.highContrast; applySettings(); }
  if (action === 'reduced-motion') { settings.reducedMotion = !settings.reducedMotion; applySettings(); }
  if (action === 'toggle-music') { settings.music = !settings.music; applySettings(); void audio.unlock(); }
  if (action === 'toggle-effects') { settings.effects = !settings.effects; applySettings(); void audio.unlock(); audio.play('menu'); }
  if (action === 'volume-down') { settings.volume = Math.max(0, Math.round(settings.volume * 10 - 1) / 10); applySettings(); audio.play('menu'); }
  if (action === 'volume-up') { settings.volume = Math.min(1, Math.round(settings.volume * 10 + 1) / 10); applySettings(); void audio.unlock(); audio.play('menu'); }
  if (action === 'zoom-out') { settings.zoom = Math.min(35, settings.zoom + 2); applySettings(); }
  if (action === 'zoom-in') { settings.zoom = Math.max(16, settings.zoom - 2); applySettings(); }
  if (action === 'track') {
    showMessage(game.trackSpecies(Number(target.dataset.species)));
  }
  if (action === 'dex-view') dexSelected = Number(target.dataset.species);
  if (action === 'dex-prev') dexPage = Math.max(0, dexPage - 1);
  if (action === 'dex-next') dexPage++;
  if (action === 'evolve') { const result = game.evolve(target.dataset.uid!, Number(target.dataset.target)); if (result.includes(' evolved into ')) audio.play('evolve'); showMessage(result); }
  if (action === 'emergency-balls' && game.data.balls + game.data.greatBalls + game.data.ultraBalls === 0) { game.data.balls = 3; showMessage('The Centre supplied 3 Poké Balls.'); }
  if (action === 'storage-prev') storagePage = Math.max(0, storagePage - 1);
  if (action === 'storage-next') storagePage++;
  if (action === 'buy-raft') { const result = game.buyRaft(); if (result.includes('purchased')) audio.play('buy'); showMessage(result); }
  if (action === 'buy-rod') { const result = game.buyRod(); if (result.includes('purchased')) audio.play('buy'); showMessage(result); }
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
  if (action === 'sell') sell(target.dataset.uid!);
  if (action === 'trade' && activeTrader) {
    const trade = tradeOffer(activeTrader);
    if (game.data.trades.includes(trade.key)) return;
    const partyIndex = game.data.party.findIndex((mon) => mon.speciesId === trade.request);
    const storageIndex = game.data.storage.findIndex((mon) => mon.speciesId === trade.request);
    if (partyIndex < 0 && storageIndex < 0) showMessage(`You need ${displayName(species(trade.request).name)} for this trade.`);
    else {
      const given = partyIndex >= 0 ? game.data.party.splice(partyIndex, 1)[0] : game.data.storage.splice(storageIndex, 1)[0];
      const received = makePokemon(trade.offer, given.level);
      if (game.data.party.length < 6) game.data.party.push(received);
      else game.data.storage.push(received);
      if (!game.data.caught.includes(trade.offer)) game.data.caught.push(trade.offer);
      if (!game.data.seen.includes(trade.offer)) game.data.seen.push(trade.offer);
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

document.querySelector<HTMLButtonElement>('#party-button')!.addEventListener('click', () => { if (!game.battle && !starterOffer) { audio.play('menu'); panel = 'party'; renderPanel(); } });
document.querySelector<HTMLButtonElement>('#dex-button')!.addEventListener('click', () => { if (!game.battle && !starterOffer) { audio.play('menu'); panel = 'dex'; renderPanel(); } });
document.querySelector<HTMLButtonElement>('#settings-button')!.addEventListener('click', () => { if (!game.battle && !starterOffer) { audio.play('menu'); panel = 'settings'; renderPanel(); } });
document.querySelector<HTMLButtonElement>('#fish-button')!.addEventListener('click', fish);
document.querySelector<HTMLButtonElement>('#save')!.addEventListener('click', () => save(true));
document.querySelector<HTMLButtonElement>('#export-save')!.addEventListener('click', () => {
  save();
  const blob = new Blob([JSON.stringify(game.data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pokewrld-${game.data.seed.replace(/[^a-z0-9_-]/gi, '_')}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showMessage('Save exported.');
});
const importFile = document.querySelector<HTMLInputElement>('#import-file')!;
document.querySelector<HTMLButtonElement>('#import-save')!.addEventListener('click', () => importFile.click());
importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  importFile.value = '';
  if (!file) return;
  try {
    const data = parseSave(await file.text());
    if (!data) { showMessage('This is not a compatible game save.'); return; }
    const sameWorld = data.seed === game.data.seed;
    if (!sameWorld) view.dispose();
    game = new Game(data);
    if (!sameWorld) {
      world = new World(data.seed);
      view = new WorldView(gameElement, world);
      applySettings();
    } else view.exitBuilding();
    view.setFacing(game.data.heading, true);
    restoreInterior();
    seedElement.value = data.seed;
    panel = null;
    activeTrader = null;
    overlayElement.hidden = true;
    encounterDistance = 0;
    lastEnteredDoor = null;
    save();
    showMessage('Save imported.');
  } catch { showMessage('Could not read that save file.'); }
});
document.querySelector<HTMLButtonElement>('#new-world')!.addEventListener('click', () => {
  const seed = seedElement.value.trim() || randomSeed();
  audio.play('menu');
  starterOffer = { seed, speciesId: null, generation: 1, shiny: Math.random() < 1 / SHINY_ODDS, replaceGame: true };
  panel = 'starter';
  renderPanel();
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
  if (key === 'escape' && !game.battle) closePanel();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
const joystickElement = document.querySelector<HTMLDivElement>('#joystick')!;
const joystickThumbElement = document.querySelector<HTMLDivElement>('#joystick-thumb')!;
let joystickTurn = 0;
let joystickForward = 0;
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
for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-touch-key]'))) {
  const key = button.dataset.touchKey!;
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    keys.add(key);
  });
  const release = () => keys.delete(key);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}
touchInteractButton.addEventListener('click', interact);

function frame(now: number): void {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const turnInput = Math.max(-1, Math.min(1, joystickTurn + Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'))));
  const forwardInput = Math.max(-1, Math.min(1, joystickForward + Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown'))));
  const motion = !game.battle && !panel ? steer(game.data.heading, turnInput, forwardInput, dt) : { heading: game.data.heading, x: 0, z: 0 };
  game.data.heading = motion.heading;
  const mx = motion.x, mz = motion.z;
  const oldX = game.data.x;
  const oldZ = game.data.z;
  let insideMovement = 0;
  if (!game.data.inside && lastEnteredDoor && Math.hypot(game.data.x - (lastEnteredDoor.x + 0.5), game.data.z - (lastEnteredDoor.z + 2.25)) > 1.25) lastEnteredDoor = null;
  if (!game.battle && !panel && (mx || mz)) {
    const speed = keys.has('shift') ? 8 : 4.5;
    if (game.data.inside) {
      const inside = game.data.inside;
      const oldInsideX = inside.px;
      const oldInsideZ = inside.pz;
      const nx = inside.px + mx * speed * dt;
      const nz = inside.pz + mz * speed * dt;
      if (view.canWalkInside(nx, inside.pz)) inside.px = nx;
      if (nz >= 3.55 && mz > 0 && Math.abs(inside.px) < 0.85) {
        const building = world.buildingAt(inside.x, inside.z);
        view.exitBuilding();
        game.data.x = inside.x + 0.5;
        game.data.z = inside.z + 3.25;
        game.data.inside = undefined;
        audio.play('door');
        lastEnteredDoor = building;
        activeBuilding = null;
        save();
      } else if (view.canWalkInside(inside.px, nz)) inside.pz = nz;
      insideMovement = Math.hypot(inside.px - oldInsideX, inside.pz - oldInsideZ);
    } else {
      const nx = game.data.x + mx * speed * dt;
      const nz = game.data.z + mz * speed * dt;
      if (canMoveTo(nx, game.data.z)) game.data.x = nx;
      const door = world.buildingDoorAt(game.data.x, game.data.z, nz);
      if (door) {
        game.data.inside = { x: door.x, z: door.z, px: 0, pz: 2.7 };
        view.enterBuilding(door);
        audio.play('door');
        showMessage(door.kind === 'centre' ? 'Visit the nurse to heal or use the PC on the right.' : door.kind === 'shop' ? 'Walk up to the shopkeeper at the counter.' : 'Walk up to the resident to talk.');
        encounterDistance = 0;
        save();
      } else if (canMoveTo(game.data.x, nz)) game.data.z = nz;
    }
  }
  const tile = world.tile(Math.floor(game.data.x), Math.floor(game.data.z));
  const travelled = Math.hypot(game.data.x - oldX, game.data.z - oldZ);
  view.setFacing(game.data.heading);
  if (!game.battle && !panel && (travelled > 0.005 || insideMovement > 0.005)) audio.play(!game.data.inside && tile.kind === 'water' ? 'splash' : 'step');
  const musicScene: MusicScene = game.battle ? 'battle' : game.data.inside
    ? (world.buildingAt(game.data.inside.x, game.data.inside.z)?.kind ?? 'house')
    : (tile.settlement?.kind ?? tile.biome);
  audio.setScene(musicScene);
  audio.update();
  if (!game.data.inside && !game.battle && !panel && (tile.kind === 'grass' || tile.kind === 'water')) {
    encounterDistance += travelled;
    if (encounterDistance >= 1) {
      encounterDistance = 0;
      if (Math.random() < 0.12 && game.beginEncounter(Math.round(game.data.x / 96), Math.round(game.data.z / 96), tile.kind, tile.biome)) {
        renderBattle();
        save();
      }
    }
  } else if (tile.kind !== 'grass' && tile.kind !== 'water') encounterDistance = 0;
  if (game.data.inside) {
    const inside = game.data.inside;
    view.updateInterior(inside.px, inside.pz, dt);
    const kind = world.buildingAt(inside.x, inside.z)?.kind;
    placeElement.textContent = kind === 'centre' ? 'Pokémon Centre · inside' : kind === 'shop' ? 'Poké Mart · inside' : 'House · inside';
    const interaction = view.interiorInteractionAt(inside.px, inside.pz);
    const label = interaction === 'nurse' ? 'Nurse' : interaction === 'pc' ? 'PC' : interaction === 'shop' ? 'Shopkeeper' : interaction === 'house' ? 'Resident' : '';
    interactionHintElement.textContent = label ? `Press E or tap Talk · ${label}` : '';
    touchInteractButton.textContent = interaction === 'pc' ? 'Use PC' : interaction === 'nurse' ? 'Talk to nurse' : interaction === 'shop' ? 'Shop' : 'Talk';
  } else {
    view.update(game.data.x, game.data.z, dt, keys.has('shift'), panel !== null);
    placeElement.textContent = tile.settlement ? `${tile.settlement.name} · ${tile.settlement.kind}` : tile.kind === 'grass' ? `Tall grass · ${tile.biome}` : tile.kind === 'water' ? `Rafting · ${tile.biome}` : tile.biome[0].toUpperCase() + tile.biome.slice(1);
    const trader = view.nearbyTrader(game.data.x, game.data.z);
    interactionHintElement.textContent = trader ? 'Press E or tap Talk · Wandering trader' : '';
    touchInteractButton.textContent = trader ? 'Talk to trader' : 'Talk / Enter';
  }
  compassDialElement.style.transform = `rotate(${view.compassRotation()}rad)`;
  positionElement.textContent = `X ${Math.floor(game.data.x)} · Z ${Math.floor(game.data.z)} · Seed ${game.data.seed}`;
  progressElement.textContent = `Pokédex ${game.data.caught.length}/${SPECIES_COUNT} · ₽${game.data.money} · ${game.data.balls + game.data.greatBalls + game.data.ultraBalls} balls`;
  if (game.data.tracker && game.data.trackedSpeciesId) {
    const target = game.locationCoordinates(game.data.trackedSpeciesId);
    const dx = target.x - game.data.x;
    const dz = target.z - game.data.z;
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const heading = directions[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
    const trackedEntry = species(game.data.trackedSpeciesId);
    const unlockLevel = Math.max(1, minimumWildLevel(trackedEntry) - 2);
    const highestLevel = Math.max(...game.data.party.map((mon) => mon.level));
    trackingElement.textContent = `Tracking ${dexNumber(trackedEntry)} · ${Math.round(Math.hypot(dx, dz))}m ${heading} · ${target.habitat}${highestLevel < unlockLevel ? ` · Needs party Lv ${unlockLevel}` : ''}`;
  } else trackingElement.textContent = '';
  if (messageTimer > 0) { messageTimer -= dt; if (messageTimer <= 0) messageElement.textContent = ''; }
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
    teleport(x: number, z: number, heading = Math.PI) {
      view.exitBuilding();
      game.data.inside = undefined;
      game.data.x = x; game.data.z = z; game.data.heading = heading;
      view.setFacing(heading, true);
    },
    encounter(habitat: 'grass' | 'water' = 'grass') {
      const tile = world.tile(Math.floor(game.data.x), Math.floor(game.data.z));
      if (game.beginEncounter(Math.round(game.data.x / 96), Math.round(game.data.z / 96), habitat, tile.biome)) renderBattle();
    },
    panel(name: Panel) { panel = name; renderPanel(); },
    message: showMessage,
  };
}

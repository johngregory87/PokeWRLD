import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

async function importSource(entry) {
  const result = await build({ entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'esm' });
  const encoded = Buffer.from(result.outputFiles[0].contents).toString('base64');
  return import(`data:text/javascript;base64,${encoded}`);
}

const { World, traderPosition } = await importSource('src/world.ts');
const { InteriorScene } = await importSource('src/interior.ts');
const { CharacterFactory } = await importSource('src/characters.ts');
const { findCampSite, toWorld } = await importSource('src/camp.ts');
const { SPECIES, SPECIES_COUNT, homeRegion, habitat, encounterPool, availableMoves, isReleased } = await importSource('src/species.ts');
assert.equal(SPECIES_COUNT, 1028);
assert.equal(SPECIES[0].id, 1);
assert.equal(SPECIES.at(-1).id, SPECIES_COUNT);
assert.deepEqual(SPECIES.slice(-3).map((entry) => entry.name), ['browt', 'pombon', 'gecqua']);
assert.ok(SPECIES.slice(-3).every((entry) => entry.provisional));
const artPages = new Map();
const shinyArtPages = new Map();

const world = new World('validation-seed');
const twin = new World('validation-seed');
const characters = new CharacterFactory();
for (const [kind, targets] of [['shop', ['shop']], ['centre', ['nurse', 'pc']], ['house', ['house']], ['inn', ['inn', 'pc']], ['casino', ['slots', 'blackjack']], ['travel', ['travel']], ['trade', ['trade']], ['tent', ['campbed', 'healtable']], ['church', ['church']], ['gym', ['gym-trainer-0', 'gym-trainer-1', 'gym-leader']], ['lighthouse', ['keeper']], ['cave', []], ['ruins', []]]) {
  const room = new InteriorScene({ x: 0, z: 0, width: 3, depth: 3, kind }, characters);
  assert.equal(room.interactionAt(0, 2.75), null, `${kind} opened at the entrance`);
  const seen = new Set(['0,11']);
  const queue = [[0, 11]];
  const reached = new Set();
  for (let i = 0; i < queue.length; i++) {
    const [gx, gz] = queue[i];
    const x = gx / 4, z = gz / 4;
    const target = room.interactionAt(x, z);
    if (target) reached.add(target);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = gx + dx, nz = gz + dz, key = `${nx},${nz}`;
      if (!seen.has(key) && room.canWalk(nx / 4, nz / 4)) { seen.add(key); queue.push([nx, nz]); }
    }
  }
  for (const target of targets) assert.ok(reached.has(target), `Cannot reach ${target} from the ${kind} entrance`);
  room.dispose();
}
characters.dispose();
for (const [x, z] of [[0, 0], [23, -19], [-49, 72], [240, -180], [-1000, 431]]) {
  assert.deepEqual(world.tile(x, z), twin.tile(x, z), `World differs at ${x},${z}`);
}

for (const entry of SPECIES) {
  if (!entry.provisional) {
    const page = Math.floor((entry.id - 1) / 48);
    if (!artPages.has(page)) artPages.set(page, JSON.parse(await readFile(`src/data/sprite-code/${String(page).padStart(2, '0')}.json`, 'utf8')));
    const data = artPages.get(page);
    const art = data.sprites[entry.id - data.start];
    assert.ok(art && art[0] > 0 && art[1] > 0 && art[2].length > 0 && art[5] > 0 && art[6] > 0, `Missing converted sprite for ${entry.name}`);
    assert.ok(art[2].every(([colour, path]) => /^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(colour) && /^[-M0-9 hvz]+$/.test(path)), `Invalid sprite code for ${entry.name}`);
    if (!shinyArtPages.has(page)) shinyArtPages.set(page, JSON.parse(await readFile(`src/data/sprite-code-shiny/${String(page).padStart(2, '0')}.json`, 'utf8')));
    const shinyArt = shinyArtPages.get(page).sprites[entry.id - data.start];
    assert.ok(shinyArt && shinyArt[2].length > 0, `Missing shiny sprite for ${entry.name}`);
    assert.ok(shinyArt[2].every(([colour, path]) => /^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(colour) && /^[-M0-9 hvz]+$/.test(path)), `Invalid shiny sprite code for ${entry.name}`);
  }
  const [rx, rz] = homeRegion(entry.id);
  // Species without sprites yet (newer than #1025) are deliberately kept out of the wild.
  assert.equal(encounterPool(rx, rz, habitat(entry.id)).some((candidate) => candidate.id === entry.id), isReleased(entry.id), `Encounter route mismatch for ${entry.name}`);
  assert.ok(availableMoves(entry.id, 5).length > 0, `Missing battle move for ${entry.name}`);
  assert.equal(world.tile(rx * 96 - 23, rz * 96 - 17).kind, 'grass', `Missing meadow in ${rx},${rz}`);
  assert.equal(world.tile(rx * 96 + 33, rz * 96 + 13).kind, 'water', `Missing water in ${rx},${rz}`);
}

let towns = 0;
let cities = 0;
for (let rz = -20; rz <= 20; rz++) {
  for (let rx = -20; rx <= 20; rx++) {
    const settlement = world.settlementNear(rx * 96, rz * 96);
    if (settlement?.kind === 'town') towns++;
    if (settlement?.kind === 'city') cities++;
    if (settlement) {
      const buildings = world.buildings(settlement);
      const traders = world.traders(settlement);
      assert.equal(traders.length, settlement.kind === 'city' ? 3 : 2, `Wrong number of traders in ${settlement.name}`);
      assert.equal(new Set(traders.map((trader) => trader.key)).size, traders.length, `Duplicate traders in ${settlement.name}`);
      for (const trader of traders) {
        const walking = traderPosition(trader, 1);
        const stopped = traderPosition(trader, 5);
        const stillStopped = traderPosition(trader, 6);
        assert.ok(world.settlementNear(walking.x, walking.z), `Trader left ${settlement.name}`);
        assert.equal(world.buildingAt(walking.x, walking.z), null, `Trader walked through a building in ${settlement.name}`);
        if (trader.index === 0) {
          assert.equal(walking.walking, true);
          assert.equal(stopped.walking, false);
          assert.deepEqual([stopped.x, stopped.z], [stillStopped.x, stillStopped.z], 'Trader did not pause long enough to talk');
        }
      }
      assert.ok(buildings.some((entry) => entry.kind === 'centre'), `No Centre in ${settlement.name}`);
      assert.ok(buildings.some((entry) => entry.kind === 'shop'), `No shop in ${settlement.name}`);
      assert.ok(buildings.some((entry) => entry.kind === 'inn'), `No inn in ${settlement.name}`);
      if (settlement.kind === 'city') for (const kind of ['casino', 'travel', 'trade']) assert.ok(buildings.some((entry) => entry.kind === kind), `No ${kind} in ${settlement.name}`);
      for (let i = 0; i < buildings.length; i++) for (let j = i + 1; j < buildings.length; j++) {
        assert.ok(Math.hypot(buildings[i].x - buildings[j].x, buildings[i].z - buildings[j].z) >= 8, `Buildings crowd each other in ${settlement.name}`);
      }
      assert.equal(world.tile(settlement.x, settlement.z).kind, 'plaza', `Blocked settlement centre at ${settlement.x},${settlement.z}`);
      for (const building of buildings) {
        const [fx, fz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][building.facing];
        const cx = building.x + 0.5, cz = building.z + 0.5;
        const doorX = cx + fx * 1.8, doorZ = cz + fz * 1.8;
        const inX = doorX - fx * 0.1, inZ = doorZ - fz * 0.1;
        assert.deepEqual(world.buildingDoorAt(doorX, doorZ, inX, inZ), building, `Door did not open ${building.kind} in ${settlement.name}`);
        assert.equal(world.buildingDoorAt(doorX + fz * 1.0, doorZ + fx * 1.0, inX + fz * 1.0, inZ + fx * 1.0), null, `Side wall opened ${building.kind}`);
        assert.equal(world.buildingDoorAt(doorX, doorZ, doorX + fx * 0.1, doorZ + fz * 0.1), null, `Walking away opened ${building.kind}`);
        if (building.kind === 'house') assert.equal(world.serviceDoorAt(doorX, doorZ, inX, inZ), null, 'House opened like a service');
        // Every front door looks onto a street: walk out from the door and reach paving within a few tiles.
        let reached = false;
        for (let k = 2; k <= 8 && !reached; k++) reached = world.tile(building.x + fx * k, building.z + fz * k).kind === 'plaza';
        assert.ok(reached || building.city, `${building.kind} at ${building.x},${building.z} does not face a street`);
        assert.ok(!world.buildingAt(building.x + fx * 2, building.z + fz * 2), `Something blocks the door of ${building.kind}`);
      }
      if (settlement.kind === 'city') assert.ok(buildings.length >= 12, `City ${settlement.name} has too few buildings`);
    }
  }
}
assert.ok(towns > 0 && cities > 0 && cities < towns / 4, `Unexpected settlement ratio: ${towns} towns, ${cities} cities`);
// Landmarks: caves, ruins and lighthouses on dry, level ground with a clear path to the door.
{
  const kinds = { cave: 0, ruins: 0, lighthouse: 0 };
  for (let cz = -6; cz <= 6; cz++) for (let cx = -6; cx <= 6; cx++) {
    const l = world.landmark(cx, cz);
    if (!l) continue;
    kinds[l.kind]++;
    assert.equal(world.tile(l.x, l.z).building, l, `Landmark tile at ${l.x},${l.z} isn't the landmark`);
    const [fx, fz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][l.facing];
    for (const step of [2, 3]) {
      const t = world.tile(l.x + fx * step, l.z + fz * step);
      assert.ok(!t.building && !t.obstacle && !t.tree && t.kind !== 'water', `Landmark door blocked at ${l.x},${l.z}`);
    }
    // Walking up to the door goes inside.
    const cx0 = l.x + 0.5, cz0 = l.z + 0.5;
    assert.equal(world.buildingDoorAt(cx0 + fx * 2.3, cz0 + fz * 2.3, cx0 + fx * 1.6, cz0 + fz * 1.6), l, 'Landmark door does not open');
    // Level ground under it.
    const e = world.elevation(cx0, cz0);
    for (const [dx, dz] of [[-1.4, -1.4], [1.4, 1.4], [1.4, -1.4], [-1.4, 1.4]]) assert.ok(Math.abs(world.elevation(cx0 + dx, cz0 + dz) - e) < 0.35, 'Landmark on a slope');
  }
  assert.ok(kinds.cave > 0 && kinds.ruins > 0 && kinds.lighthouse > 0, `Landmarks missing: ${JSON.stringify(kinds)}`);
}
// Hidden items lie on open ground outside towns, with better finds up high.
{
  let items = 0, high = 0, good = 0;
  for (let cz = -15; cz <= 15; cz++) for (let cx = -15; cx <= 15; cx++) {
    const item = world.itemSite(cx, cz);
    if (!item) continue;
    items++;
    const t = world.tile(item.x, item.z);
    assert.ok((t.kind === 'ground' || t.kind === 'grass') && !t.tree && !t.building && !t.settlement && !t.obstacle, `Hidden item on bad ground at ${item.x},${item.z}`);
    if (item.height > 9) { high++; if (['ultra', 'stone', 'bignugget', 'nugget', 'great', 'rareheld'].includes(item.kind)) good++; }
  }
  assert.ok(items > 250, `Too few hidden items: ${items}`);
  assert.equal(good, high, 'Mountain-top items should be the good ones');
}
// Townsfolk quests: about three in five houses; parcels go to real houses elsewhere, lost Pokémon hide on open ground.
{
  const { questFor } = await importSource('src/quests.ts');
  const kinds = { show: 0, deliver: 0, lost: 0 };
  let houses = 0;
  for (let rz = -6; rz <= 6; rz++) for (let rx = -6; rx <= 6; rx++) {
    const s = world.settlementAtGrid(rx, rz);
    if (!s) continue;
    for (const b of world.buildings(s).filter((b) => b.kind === 'house')) {
      houses++;
      const q = questFor('validation-seed', world, b);
      if (!q) continue;
      kinds[q.kind]++;
      assert.deepEqual(q, questFor('validation-seed', world, b), 'Quests must be deterministic');
      if (q.kind === 'deliver') {
        const to = world.buildingAt(q.target.x, q.target.z);
        assert.ok(to && to.kind === 'house' && world.settlementNear(to.x, to.z) !== s, 'Parcel must go to a house in another settlement');
      }
      if (q.kind === 'lost') {
        const t = world.tile(q.spot.x, q.spot.z);
        assert.ok((t.kind === 'ground' || t.kind === 'grass') && !t.settlement && !t.tree && !t.building, 'Lost Pokémon must be reachable');
      }
    }
  }
  assert.ok(kinds.show > 0 && kinds.deliver > 0 && kinds.lost > 0, `Quest kinds missing: ${JSON.stringify(kinds)} of ${houses} houses`);
}
// Route trainers stand on open ground outside towns, and their tile blocks walking.
{
  let sites = 0;
  for (let cz = -12; cz <= 12; cz++) for (let cx = -12; cx <= 12; cx++) {
    const site = world.trainerSite(cx, cz);
    if (!site) continue;
    sites++;
    const t = world.tile(site.x, site.z);
    assert.ok(t.kind === 'ground' && !t.tree && !t.building && !t.feature && !t.settlement, `Route trainer on bad ground at ${site.x},${site.z}`);
    assert.deepEqual(world.trainerAt(site.x + 0.4, site.z + 0.6), site);
  }
  assert.ok(sites > 80, `Too few route trainers: ${sites}`);
}
// Town variety: several street plans, streams with bridges, churches with graves, windmills.
{
  const styles = new Set();
  let churches = 0, graves = 0, streamBridges = 0, mills = 0;
  for (let rz = -12; rz <= 12; rz++) for (let rx = -12; rx <= 12; rx++) {
    const s = world.settlementAtGrid(rx, rz);
    if (!s) continue;
    styles.add(s.layout.style);
    if (world.buildings(s).some((b) => b.kind === 'church')) churches++;
    for (let dz = -s.radius; dz <= s.radius; dz++) for (let dx = -s.radius; dx <= s.radius; dx++) {
      const t = world.tile(s.x + dx, s.z + dz);
      if (t.feature === 'grave') graves++;
      if (t.settlement && t.kind === 'bridge') streamBridges++;
    }
    if (s.layout.windmill) {
      const site = world.windmillSite(s);
      if (site) {
        const t = world.tile(s.x + site[0], s.z + site[1]);
        assert.equal(t.feature, 'windmill', `Windmill missing outside ${s.name}`);
        assert.ok(t.obstacle && world.tile(s.x + site[0] + 1, s.z + site[1]).obstacle, 'Windmill should block walking');
        mills++;
      }
    }
  }
  assert.ok(styles.size >= 5, `Too few town layouts: ${[...styles]}`);
  assert.ok(churches > 0 && graves >= churches * 4, `Churchyards missing: ${churches} churches, ${graves} graves`);
  assert.ok(streamBridges > 0, 'No bridges over town streams');
  assert.ok(mills > 0, 'No windmills generated');
}
const landBiomes = ['grassland', 'meadow', 'forest', 'jungle', 'mountain', 'desert', 'swamp', 'tundra', 'savanna'];
const biomeCounts = new Map(landBiomes.map((biome) => [biome, 0]));
for (let z = -8; z <= 8; z++) for (let x = -8; x <= 8; x++) {
  const biome = world.landBiome(x * 480, z * 480);
  biomeCounts.set(biome, (biomeCounts.get(biome) ?? 0) + 1);
}
for (const [biome, count] of biomeCounts) assert.ok(count >= 4, `Biome ${biome} is missing or too rare: ${count}`);
assert.equal(world.landBiome(0, 0), 'grassland', 'Starting region changed');
let bridges = 0;
let ocean = 0;
let islands = 0;
for (let z = -200; z <= 200; z += 2) {
  for (let x = -200; x <= 200; x += 2) {
    const tile = world.tile(x, z);
    if (tile.kind === 'bridge') bridges++;
    if (tile.kind === 'water' && tile.biome === 'ocean') ocean++;
    if (tile.island) {
      islands++;
      assert.equal(tile.biome, 'coast');
      assert.notEqual(tile.kind, 'water');
    }
    assert.ok(!(tile.kind === 'bridge' && tile.biome === 'ocean'), `Ocean bridge at ${x},${z}`);
  }
}
assert.ok(bridges > 0, 'No road bridges generated');
assert.ok(ocean > 0, 'No ocean generated');
assert.ok(islands > 0, 'No small ocean islands generated');
let boats = 0;
for (let cz = -12; cz <= 12; cz++) for (let cx = -12; cx <= 12; cx++) {
  const boat = world.boatInChunk(cx, cz);
  assert.deepEqual(boat, twin.boatInChunk(cx, cz), 'NPC boat position changed for the same seed');
  if (boat) {
    boats++;
    assert.equal(world.tile(Math.floor(boat.x), Math.floor(boat.z)).biome, 'ocean');
  }
}
assert.ok(boats > 0, 'No NPC boats generated');
assert.equal(world.isWaterEdge(33, 13), false, 'Fishing allowed from inside the lake');
assert.equal(world.isWaterEdge(1.5, 1.5), false, 'Fishing allowed away from water');
let fishableShore = 0;
for (let z = 2; z <= 24; z++) for (let x = 22; x <= 44; x++) if (world.isWaterEdge(x, z)) fishableShore++;
assert.ok(fishableShore > 0, 'The starter region has no fishable shoreline');
const originalHome = world.tile(0, 0);
for (let step = 0; step < 5000; step++) world.tile(step * 24, (step % 17) * 96);
assert.ok(world.settlementCache.size <= 512, 'Settlement cache grew without bound');
assert.ok(world.planCache.size <= 128, 'Building cache grew without bound');
assert.ok(world.biomeCache.size <= 256, 'Biome cache grew without bound');
assert.deepEqual(world.tile(0, 0), originalHome, 'Revisiting an evicted region changed it');
for (const seed of ['pallet-check', 'a', 'b', 'c', 'd', 'e', 'f', 'g']) {
  const w = new World(seed);
  const spawn = w.buildings(w.settlementAtGrid(0, 0));
  assert.equal(spawn.filter((b) => b.kind === 'lab').length, 1, `${seed}: the starting town has Professor Oak's lab`);
  assert.equal(spawn.filter((b) => b.home).length, 1, `${seed}: the starting town has your house`);
}
{
  // Town names: plenty of variety, and never the same name within a few regions of each other.
  const w = new World('names-check');
  const names = new Map();
  let count = 0;
  for (let gz = -14; gz <= 14; gz++) for (let gx = -14; gx <= 14; gx++) {
    const s = w.settlementAtGrid(gx, gz);
    if (!s) continue;
    count++;
    for (const [other, [ox, oz]] of names) if (other === s.name) assert.ok(Math.max(Math.abs(ox - gx), Math.abs(oz - gz)) > 3, `${s.name} repeats nearby`);
    names.set(s.name, [gx, gz]);
  }
  assert.ok(names.size > count * 0.9, `Only ${names.size} distinct names for ${count} settlements`);
}
console.log(`Checked ${SPECIES_COUNT} species routes and habitats; ${towns} towns, ${cities} cities, ${islands} island tiles, ${boats} boats in samples.`);

// Camping: a tent is only ever allowed on plain open ground outside settlements.
{
  const world = new World('camp-check');
  let allowed = 0, refused = 0;
  for (let i = 0; i < 400; i++) {
    const x = (i * 37) % 600 - 300 + 0.5, z = Math.floor(i / 20) * 31 - 300 + 0.5;
    const camp = findCampSite(world, x, z, (i % 4) * Math.PI / 2);
    if (typeof camp === 'string') { refused++; continue; }
    allowed++;
    assert.ok(Math.hypot(camp.x - x, camp.z - z) >= 4.5, 'Tent pitched on top of the trainer');
    for (let lx = -1.35; lx <= 1.36; lx += 0.45) for (let lz = -1.5; lz <= 2.41; lz += 0.45) {
      const [wx, wz] = toWorld(camp, lx, lz);
      const tile = world.tile(Math.floor(wx), Math.floor(wz));
      assert.ok(!tile.settlement && (tile.kind === 'ground' || tile.kind === 'grass') && !tile.tree && !tile.obstacle, `Tent allowed on ${tile.kind} at ${wx},${wz}`);
    }
  }
  assert.ok(allowed > 10 && refused > 10, `Camp siting looks wrong: ${allowed} allowed, ${refused} refused`);
}

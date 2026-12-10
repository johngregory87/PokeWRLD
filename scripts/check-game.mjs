import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({ entryPoints: ['src/game.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const encoded = Buffer.from(result.outputFiles[0].contents).toString('base64');
const { BALLS, Game, makePokemon, researchGrant, maxHp, NATURES, stat, experienceFor, gainEffort, xpForLevel, RAFT_PRICE, ROD_PRICE, SHINY_ODDS, TRACKER_PRICE, FISHING_SPECIES_IDS, xpProgress } = await import(`data:text/javascript;base64,${encoded}`);
const controlsBuild = await build({ entryPoints: ['src/controls.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const controlsEncoded = Buffer.from(controlsBuild.outputFiles[0].contents).toString('base64');
// Sell prices: rarer, stronger, higher-level and shiny Pokémon are worth more.
const priceOf = (id, level, shiny = false) => researchGrant({ speciesId: id, level, shiny });
assert.ok(priceOf(149, 50) > priceOf(16, 50), 'Oak should pay more for Dragonite than Pidgey');
assert.ok(priceOf(16, 40) > priceOf(16, 5), 'Higher levels should earn a bigger grant');
assert.ok(priceOf(16, 5, true) >= priceOf(16, 5) * 4.5, 'Shinies should earn about five times as much');
assert.ok(priceOf(150, 70) > priceOf(149, 70), 'Legendaries should be worth the most');
const { steer, TURN_RATE } = await import(`data:text/javascript;base64,${controlsEncoded}`);
const speciesBuild = await build({ entryPoints: ['src/species.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const speciesEncoded = Buffer.from(speciesBuild.outputFiles[0].contents).toString('base64');
const { STARTER_IDS, isReleased, randomStarter, rarityOf, RARITY_WEIGHT, species, SPECIES, minimumWildLevel, homeRegion, habitat, availableEncounterPool, availableMoves, move, typeEffectiveness } = await import(`data:text/javascript;base64,${speciesEncoded}`);

const originalRandom = Math.random;
Math.random = () => 0;
try {
  const turnedRight = steer(Math.PI, 1, 0, Math.PI / (2 * TURN_RATE));
  assert.ok(Math.abs(turnedRight.heading - Math.PI / 2) < 1e-9, 'Right should turn east');
  assert.equal(turnedRight.x, 0, 'Steering alone moved the player');
  assert.equal(turnedRight.z, 0, 'Steering alone moved the player');
  const forward = steer(turnedRight.heading, 0, 1, 0.1);
  const backward = steer(turnedRight.heading, 0, -1, 0.1);
  assert.ok(forward.x > 0.99 && Math.abs(forward.z) < 1e-9, 'Forward did not follow facing');
  assert.ok(backward.x < -0.99 && Math.abs(backward.z) < 1e-9 && backward.heading === forward.heading, 'Backing up changed facing');
  const curve = steer(Math.PI, 1, 1, 0.2);
  assert.ok(curve.x > 0 && curve.z < 0, 'Turning while moving did not make a curved path');
  assert.equal(Game.fresh('facing-check', 7).data.heading, Math.PI, 'New games should face north');
  // Gen 10 joins only once its sprites are imported.
  const generations = isReleased(1026) && isReleased(1027) && isReleased(1028) ? 10 : 9;
  assert.equal(STARTER_IDS.length, generations * 3);
  assert.equal(new Set(STARTER_IDS).size, generations * 3);
  assert.ok(STARTER_IDS.every((id) => species(id).evolvesFrom === null && isReleased(id)));
  for (let generation = 0; generation < generations; generation++) {
    assert.deepEqual(STARTER_IDS.slice(generation * 3, generation * 3 + 3).map((id) => species(id).types[0]), ['grass', 'fire', 'water'], `Generation ${generation + 1} starter group is incomplete`);
  }
  assert.equal(randomStarter(), STARTER_IDS[0]);
  assert.equal(randomStarter(STARTER_IDS[0]), STARTER_IDS[1], 'Reroll repeated the same starter');
  assert.ok(SPECIES.every((entry) => entry.stats.length === 6 && entry.stats.every((stat) => stat > 0) && entry.weight > 0));
  assert.ok(SPECIES.every((entry) => entry.learnset.every(([, id]) => move(id).id === id)));
  assert.equal(move(45).damageClass, 'status');
  assert.equal(move(45).statChanges[0][1], -1);
  assert.equal(move(53).ailment, 'burn');
  assert.equal(typeEffectiveness('electric', ['ground']), 0);
  assert.equal(typeEffectiveness('fire', ['grass', 'steel']), 4);
  assert.equal(typeEffectiveness('water', ['water', 'dragon']), 0.25);
  assert.ok(availableMoves(1, 5).some((entry) => entry.damageClass === 'status'));
  assert.equal(Game.fresh('starter-check', 906).data.party[0].speciesId, 906);
  assert.equal(SHINY_ODDS, 4096);
  const shinyStarter = Game.fresh('shiny-starter-check', 1, true);
  assert.equal(shinyStarter.lead.shiny, true);
  assert.deepEqual(shinyStarter.data.shinyCaught, [1]);
  const sailor = Game.fresh('raft-check', 7);
  assert.equal(RAFT_PRICE, 1000);
  assert.equal(sailor.data.surf, false);
  assert.match(sailor.buyRaft(), /costs ₽1000/);
  assert.equal(sailor.data.money, 500);
  assert.equal(sailor.data.surf, false);
  sailor.data.money = 1200;
  assert.match(sailor.buyRaft(), /Raft purchased/);
  assert.equal(sailor.data.money, 200);
  assert.equal(sailor.data.surf, true);
  assert.match(sailor.buyRaft(), /already own/);
  assert.equal(sailor.data.money, 200);
  const fisher = Game.fresh('fishing-check', 7);
  assert.equal(ROD_PRICE, 300);
  assert.equal(fisher.castRod(), 'no-rod');
  assert.equal(FISHING_SPECIES_IDS.length, 6);
  assert.ok(FISHING_SPECIES_IDS.every((id) => rarityOf(species(id)) === 'common' && species(id).types.includes('water') && species(id).evolvesFrom === null));
  fisher.data.money = 299;
  assert.match(fisher.buyRod(), /costs ₽300/);
  assert.equal(fisher.data.rod, false);
  fisher.data.money = 500;
  assert.match(fisher.buyRod(), /purchased/);
  assert.equal(fisher.data.money, 200);
  const buyer = Game.fresh('tracker-purchase-check', 7);
  assert.equal(TRACKER_PRICE, 5000);
  assert.match(buyer.trackSpecies(20), /Buy a tracker/);
  assert.equal(buyer.data.trackedSpeciesId, null);
  assert.match(buyer.buyTracker(), /costs ₽5,000/);
  buyer.data.money = 5250;
  assert.match(buyer.buyTracker(), /purchased/);
  assert.equal(buyer.data.money, 250);
  assert.match(buyer.buyTracker(), /already own/);
  assert.match(buyer.trackSpecies(20), /Tracking Raticate/);
  assert.equal(buyer.data.trackedSpeciesId, 20);
  assert.equal(fisher.data.rod, true);
  assert.match(fisher.buyRod(), /already own/);
  assert.equal(fisher.data.money, 200);
  Math.random = () => 0.7;
  assert.equal(fisher.castRod(), 'no-bite', 'Fishing bite chance exceeded 70%');
  assert.equal(fisher.battle, null);
  Math.random = () => 0.699999;
  assert.equal(fisher.castRod(), 'encounter');
  assert.ok(FISHING_SPECIES_IDS.includes(fisher.battle.wild.speciesId));
  assert.ok(fisher.battle.wild.level >= 3 && fisher.battle.wild.level <= 7);
  assert.ok(fisher.data.seen.includes(fisher.battle.wild.speciesId));
  const hpBeforeRun = fisher.data.party[0].hp;
  Math.random = () => 0.999999;
  assert.equal(fisher.run(), 'Got away safely.');
  assert.equal(fisher.battle, null, 'Run did not end the wild encounter');
  assert.equal(fisher.data.party[0].hp, hpBeforeRun, 'Wild Pokémon attacked after running');
  Math.random = () => 0;
  assert.equal(fisher.castRod(), 'encounter');
  assert.equal(fisher.battle.wild.shiny, true, 'Fishing did not allow a shiny encounter');
  fisher.run();
  Math.random = () => 1 / SHINY_ODDS;
  const shinyHunter = Game.fresh('shiny-check', 1);
  assert.ok(shinyHunter.beginEncounter(0, 0, 'grass'));
  assert.equal(shinyHunter.battle.wild.shiny, false, 'Shiny roll included the upper boundary');
  shinyHunter.run();
  Math.random = () => 0;
  assert.ok(shinyHunter.beginEncounter(0, 0, 'grass'));
  const shinyWild = shinyHunter.battle.wild;
  assert.equal(shinyWild.shiny, true);
  assert.ok(shinyHunter.data.shinySeen.includes(shinyWild.speciesId));
  assert.match(shinyHunter.throwBall(), /Caught Shiny/);
  assert.equal(shinyHunter.battle, null);
  assert.equal(shinyHunter.data.party[1].shiny, true);
  assert.ok(shinyHunter.data.shinyCaught.includes(shinyWild.speciesId));
  assert.equal(JSON.parse(JSON.stringify(shinyHunter.data)).party[1].shiny, true, 'Save lost shiny state');
  const shinyEvolver = makePokemon(1, 16, true);
  shinyHunter.data.storage.push(shinyEvolver);
  assert.match(shinyHunter.evolve(shinyEvolver.uid, 2), /Shiny Ivysaur/);
  assert.equal(shinyEvolver.shiny, true);
  assert.ok(shinyHunter.data.shinyCaught.includes(2));
  Math.random = () => 0;
  assert.equal(rarityOf(species(10)), 'common');
  assert.equal(rarityOf(species(1)), 'rare');
  assert.equal(rarityOf(species(150)), 'legendary');
  assert.equal(rarityOf(species(151)), 'mythical');
  assert.equal(minimumWildLevel(species(2)), 16);
  assert.equal(minimumWildLevel(species(3)), 32);
  assert.equal(minimumWildLevel(species(20)), 20);
  assert.ok(minimumWildLevel(species(65)) >= 16, 'Trade evolution lost its parent level requirement');
  assert.ok(minimumWildLevel(species(142)) >= 25 && minimumWildLevel(species(430)) >= 25, 'Strong Pokémon (Aerodactyl, Honchkrow) should not appear at low levels');
  assert.ok(SPECIES.every((entry) => minimumWildLevel(entry) >= 1));
  const [nidoranRegionX, nidoranRegionZ] = homeRegion(32);
  const lowLevelPool = availableEncounterPool(nidoranRegionX, nidoranRegionZ, 'grass', 7);
  assert.ok(lowLevelPool.length >= 4, 'Low-level Nidoran region has too few encounter choices');
  assert.ok(lowLevelPool.some((entry) => entry.id === 32), 'Nidoran should still appear in its home region');
  assert.ok(lowLevelPool.every((entry) => habitat(entry.id) === 'grass' && minimumWildLevel(entry) <= 7), 'Encounter pool included an ineligible species');
  for (const entry of SPECIES) {
    const minimum = minimumWildLevel(entry);
    const partyLevel = Math.max(3, minimum + 1); // wild Pokémon are 1–3 levels below your strongest
    const [rx, rz] = homeRegion(entry.id);
    const route = Game.fresh('species-unlock-check', 1);
    for (let i = 1; i <= 5; i++) route.discoverTown(i, 0);
    route.data.tracker = true;
    route.data.party[0].level = partyLevel;
    route.data.trackedSpeciesId = entry.id;
    route.data.trackedMisses = 12;
    assert.ok(route.beginEncounter(rx, rz, habitat(entry.id)), `${entry.name} has no reachable home encounter`);
    assert.equal(route.battle.wild.speciesId, entry.id, `${entry.name} failed to appear at its unlock level`);
    assert.ok(route.battle.wild.level >= Math.max(2, minimum) && route.battle.wild.level <= partyLevel - 1, `${entry.name} appeared at an invalid level`);
  }
  assert.ok(RARITY_WEIGHT.common > RARITY_WEIGHT.uncommon && RARITY_WEIGHT.uncommon > RARITY_WEIGHT.rare && RARITY_WEIGHT.rare > RARITY_WEIGHT['very rare'] && RARITY_WEIGHT['very rare'] > RARITY_WEIGHT.legendary && RARITY_WEIGHT.legendary > RARITY_WEIGHT.mythical);
  const trainee = Game.fresh('xp-check', 1);
  trainee.data.party[0] = makePokemon(1, 15);
  // Bulbasaur is Medium Slow: 2,035 XP at level 15, 2,535 at level 16.
  assert.equal(trainee.lead.xp, 2035);
  trainee.lead.xp = 2535 - 1;
  assert.deepEqual(xpProgress(trainee.lead), { earned: 499, needed: 500, percent: 499 / 500 * 100 });
  assert.ok(trainee.beginEncounter(0, 0, 'grass'));
  trainee.battle.wild.hp = 1;
  const winLog = trainee.attack(trainee.movesFor(trainee.lead).find((entry) => entry.power > 0).id);
  assert.match(winLog, /Gained \d+ XP/);
  assert.match(winLog, /reached level 16/);
  assert.match(winLog, /Ready to evolve in Party/);
  assert.equal(trainee.lead.level, 16);
  assert.ok(trainee.lead.xp >= 2535);
  assert.ok(trainee.evolutionOptions(trainee.lead).some((entry) => entry.id === 2));
  assert.match(trainee.evolve(trainee.lead.uid, 2), /evolved into Ivysaur/);
  const leveled = Game.fresh('level-check', 4);
  leveled.data.party.push(makePokemon(7, 30));
  assert.ok(leveled.beginEncounter(0, 0, 'grass'));
  assert.equal(leveled.battle.wild.level, 27, 'Wild Pokémon should be 1–3 levels below your strongest');
  leveled.run();
  Math.random = () => 0.999999;
  assert.ok(leveled.beginEncounter(0, 0, 'grass'));
  assert.equal(leveled.battle.wild.level, 29);
  Math.random = () => 0;
  const evolutionGate = Game.fresh('evolution-gate', 1);
  for (let i = 1; i <= 5; i++) evolutionGate.discoverTown(i, 0);
  evolutionGate.data.tracker = true;
  evolutionGate.data.trackedSpeciesId = 3;
  evolutionGate.data.trackedMisses = 12;
  evolutionGate.data.party[0].level = 32;
  assert.ok(evolutionGate.beginEncounter(0, 0, 'grass'));
  assert.notEqual(evolutionGate.battle.wild.speciesId, 3, 'Venusaur appeared before level 32 was reachable');
  assert.equal(evolutionGate.data.trackedMisses, 12, 'Ineligible tracking advanced its guarantee');
  evolutionGate.run();
  evolutionGate.data.party[0].level = 33;
  assert.ok(evolutionGate.beginEncounter(0, 0, 'grass'));
  assert.equal(evolutionGate.battle.wild.speciesId, 3);
  assert.equal(evolutionGate.battle.wild.level, 32, 'Venusaur appeared below its evolution level');
  evolutionGate.run();
  const raticateGate = Game.fresh('raticate-gate', 1);
  raticateGate.data.tracker = true;
  raticateGate.data.trackedSpeciesId = 20;
  raticateGate.data.trackedMisses = 12;
  raticateGate.data.party[0].level = 20;
  assert.ok(raticateGate.beginEncounter(1, 0, 'grass'));
  assert.notEqual(raticateGate.battle.wild.speciesId, 20);
  raticateGate.run();
  raticateGate.data.party[0].level = 21;
  assert.ok(raticateGate.beginEncounter(1, 0, 'grass'));
  assert.equal(raticateGate.battle.wild.speciesId, 20);
  assert.equal(raticateGate.battle.wild.level, 20);
  raticateGate.run();
  const game = Game.fresh('capture-check');
  assert.equal(game.data.party.length, 1);
  assert.ok(game.beginEncounter(1, 0, 'grass'));
  const first = game.battle.wild.speciesId;
  assert.ok(first > 0, `unexpected ${first}`);
  assert.ok(game.data.seen.includes(first));
  assert.match(game.throwBall(), /Caught/);
  assert.equal(game.data.party.length, 2);
  assert.ok(game.data.caught.includes(first));
  assert.equal(game.data.balls, 7);
  assert.equal(game.battle, null);

  const ballBuyer = Game.fresh('ball-shop-check', 7);
  ballBuyer.data.money = 2500;
  assert.equal(BALLS.great.multiplier, 1.5);
  assert.equal(BALLS.ultra.multiplier, 2);
  assert.match(ballBuyer.buyBall('great'), /purchased/);
  assert.match(ballBuyer.buyBall('ultra'), /purchased/);
  assert.equal(ballBuyer.data.money, 700);
  assert.equal(ballBuyer.data.greatBalls, 1);
  assert.equal(ballBuyer.data.ultraBalls, 1);
  assert.match(ballBuyer.buyBall('ultra'), /costs/);
  assert.equal(ballBuyer.data.money, 700);

  const ballHunter = Game.fresh('ball-catch-check', 7);
  assert.ok(ballHunter.beginEncounter(1, 0, 'grass'));
  ballHunter.battle.wild = makePokemon(4, 5);
  ballHunter.data.greatBalls = 1;
  ballHunter.data.ultraBalls = 1;
  Math.random = () => 0.1;
  assert.match(ballHunter.throwBall('poke'), /broke free/);
  assert.equal(ballHunter.data.balls, 7);
  assert.match(ballHunter.throwBall('ultra'), /Caught/);
  assert.equal(ballHunter.data.ultraBalls, 0);
  assert.equal(ballHunter.data.greatBalls, 1);
  Math.random = () => 0;

  game.data.party.push(makePokemon(2, 5), makePokemon(3, 5), makePokemon(4, 5), makePokemon(5, 5));
  assert.equal(game.data.party.length, 6);
  assert.ok(game.beginEncounter(0, 0, 'water'));
  assert.match(game.throwBall(), /Caught/);
  assert.equal(game.data.party.length, 6);
  assert.equal(game.data.storage.length, 1);
  assert.match(game.locationHint(7), /Water near X 33, Z 13/);
  assert.match(game.locationHint(11), /Tall grass near X 73, Z -17/);

  const evolving = makePokemon(1, 16);
  game.data.storage.push(evolving);
  assert.ok(game.evolutionOptions(evolving).some((entry) => entry.id === 2));
  assert.match(game.evolve(evolving.uid, 2), /evolved into Ivysaur/);
  assert.ok(game.data.caught.includes(2));
  const eevee = makePokemon(133, 5);
  game.data.storage.push(eevee);
  assert.equal(game.evolutionOptions(eevee).length, 0);
  game.data.stones = 1;
  assert.ok(game.evolutionOptions(eevee).some((entry) => entry.id === 134));
  assert.match(game.evolve(eevee.uid, 134), /Vaporeon/);
  assert.equal(game.data.stones, 0);
  const kadabra = makePokemon(64, 5);
  game.data.storage.push(kadabra);
  game.data.linkCables = 1;
  assert.ok(game.evolutionOptions(kadabra).some((entry) => entry.id === 65));
  assert.match(game.evolve(kadabra.uid, 65), /Alakazam/);
  assert.equal(game.data.linkCables, 0);

  const hunter = Game.fresh('tracking-check');
  hunter.data.tracker = true;
  hunter.data.party[0].level = 21;
  hunter.data.trackedSpeciesId = 20;
  let attempts = 0;
  while (attempts < 13) {
    assert.ok(hunter.beginEncounter(1, 0, 'grass'));
    attempts++;
    if (hunter.battle.wild.speciesId === 20) break;
    hunter.run();
  }
  assert.equal(hunter.battle.wild.speciesId, 20, 'Tracked species did not appear by the thirteenth encounter');
  const firstLocation = hunter.locationCoordinates(20);
  assert.notEqual(hunter.data.trackedLocationIndex, 0, 'Tracker did not reset after the species appeared');
  assert.equal(hunter.data.trackedMisses, 0);
  hunter.run();
  assert.equal(hunter.data.trackedSpeciesId, 20, 'Running should preserve tracking');
  hunter.data.trackedMisses = 12;
  const [nextRx, nextRz] = [Math.round(firstLocation.x / 96), Math.round(firstLocation.z / 96)];
  assert.ok(hunter.beginEncounter(nextRx, nextRz, 'grass'));
  assert.equal(hunter.battle.wild.speciesId, 20, 'Tracked species was unavailable in the new location');
  assert.notDeepEqual(hunter.locationCoordinates(20), firstLocation, 'Tracker did not find another location on the next appearance');
  assert.equal(hunter.data.trackedMisses, 0);
  assert.match(hunter.throwBall(), /Caught/);
  assert.equal(hunter.data.trackedSpeciesId, null, 'Catching should turn tracking off');
  assert.equal(hunter.data.tracker, true, 'Catching should not remove the purchased tracker');

  const tactical = Game.fresh('battle-check');
  assert.ok(tactical.beginEncounter(0, 0, 'grass'));
  const hpBefore = tactical.lead.hp;
  tactical.attack(tactical.movesFor(tactical.lead).find((entry) => entry.power > 0).id);
  assert.ok(tactical.lead.hp <= hpBefore);

  const statusBattle = Game.fresh('status-check', 1);
  assert.ok(statusBattle.beginEncounter(0, 0, 'grass'));
  statusBattle.battle.wild = makePokemon(10, 5);
  const growlPp = statusBattle.ppFor(statusBattle.lead, move(45));
  statusBattle.attack(45);
  assert.equal(statusBattle.battle.wildStages[2], -1, 'Growl did not lower Attack');
  assert.equal(statusBattle.ppFor(statusBattle.lead, move(45)), growlPp - 1, 'Growl did not use PP');
  statusBattle.heal();
  assert.equal(statusBattle.ppFor(statusBattle.lead, move(45)), growlPp, 'Centre healing did not restore PP');
  const paralysisBattle = Game.fresh('paralysis-check', 1);
  paralysisBattle.data.party[0] = makePokemon(25, 5);
  assert.ok(paralysisBattle.beginEncounter(0, 0, 'grass'));
  paralysisBattle.battle.wild = makePokemon(10, 5);
  paralysisBattle.attack(86);
  assert.equal(paralysisBattle.battle.wild.status, 'paralysis', 'Thunder Wave did not paralyze');
  const speedBattle = Game.fresh('speed-check', 1);
  assert.ok(speedBattle.beginEncounter(0, 0, 'grass'));
  speedBattle.battle.wild = makePokemon(25, 5);
  assert.match(speedBattle.attack(33), /^Pikachu used/, 'Speed did not control move order');

  game.data.party[0].hp = 1;
  game.data.party.splice(1);
  game.data.x = 29;
  game.data.z = 22;
  assert.ok(game.beginEncounter(0, 0, 'grass'));
  game.attack(game.movesFor(game.lead).find((entry) => entry.power > 0).id);
  assert.equal(game.battle, null);
  assert.equal(game.data.x, 1.5);
  assert.equal(game.data.z, 1.5);
  assert.equal(game.data.party[0].hp, maxHp(game.data.party[0]));
  // With a tent pitched, a whiteout wakes you inside it with half HP.
  game.data.camp = { x: 40.5, z: 60.5, heading: 0 };
  game.data.party[0].hp = 1;
  assert.ok(game.beginEncounter(0, 0, 'grass'));
  game.battle.wild.level = 100;
  game.battle.wild.hp = 9999;
  for (let i = 0; i < 40 && game.battle; i++) game.attack(game.movesFor(game.lead).find((entry) => entry.power > 0).id);
  assert.equal(game.battle, null);
  assert.ok(game.data.inside?.tent, 'Did not wake inside the tent');
  assert.equal(game.data.party[0].hp, Math.ceil(maxHp(game.data.party[0]) / 2));
  game.data.camp = undefined;
  game.data.inside = undefined;
  // Trainer battles: no catching or running, the whole team must be beaten, prize money and badges are awarded.
  {
    const trainersResult = await build({ entryPoints: ['src/trainers.ts'], bundle: true, write: false, platform: 'node', format: 'esm', loader: { '.json': 'json' } });
    const { gymFor, gymTrainers, routeTrainer } = await import(`data:text/javascript;base64,${Buffer.from(trainersResult.outputFiles[0].contents).toString('base64')}`);
    const gym = gymFor('seed-a', { x: 96, z: 0, name: 'Testopolis' });
    assert.equal(gym.key, gymFor('seed-a', { x: 96, z: 0, name: 'Testopolis' }).key);
    const [t1, t2, leader] = gymTrainers('seed-a', gym, 0, 12);
    assert.equal(leader.kind, 'gym-leader');
    assert.ok(leader.badge && leader.team.length >= 3 && t1.team.length >= 2 && t2.kind === 'gym-trainer');
    for (const [id] of leader.team) assert.ok(species(id).types.includes(gym.type), `Gym ${gym.type} has off-type ${species(id).name}`);
    assert.ok(gymTrainers('seed-a', gym, 6, 12)[2].team.length > leader.team.length, 'Leaders bring more Pokémon as badges add up');
    // Trainer levels follow the wild system: within two of your strongest Pokémon, and only species legal at that level.
    for (const level of [5, 12, 30, 60]) for (let i = 0; i < 25; i++) {
      const teams = [...gymTrainers(`lv-${i}`, gymFor(`lv-${i}`, { x: 96 * i, z: 0, name: 'T' }), i % 8, level), routeTrainer(`lv-${i}`, i * 48, 7, level, 'grass')];
      for (const spec of teams) for (const [id, lv] of spec.team) {
        assert.ok(lv >= Math.max(2, level - 2) && lv <= level + 2, `${spec.title} Lv ${lv} outside ${level}±2`);
        assert.ok(minimumWildLevel(species(id)) <= lv, `${spec.title} has ${species(id).name} at Lv ${lv}`);
      }
    }
    const route = routeTrainer('seed-a', 10, 20, 15, 'grass');
    assert.ok(route.team.length >= 1 && route.prize > 0);
    const champ = Game.fresh('trainer-test', 4);
    champ.data.party[0] = makePokemon(4, 100);
    const weak = { ...leader, team: leader.team.map(([id]) => [id, 2]) };
    assert.ok(champ.startTrainerBattle(weak));
    assert.match(champ.throwBall('poke'), /can't catch/);
    assert.match(champ.run(), /no running/);
    assert.ok(champ.battle, 'Trainer battle ended early');
    const money = champ.data.money;
    for (let i = 0; i < 80 && champ.battle; i++) champ.attack(champ.movesFor(champ.lead).find((entry) => entry.power > 0).id);
    assert.equal(champ.battle, null, 'Did not finish the trainer battle');
    assert.ok(champ.data.money > money, 'No prize money');
    assert.ok(champ.beat(leader.key));
    assert.equal(champ.badgeCount, 1);
    assert.ok(!champ.beat(leader.key.replace('leader', 'trainer:0')));
  }
  // Legendaries: each shrine kind has candidates; caught ones are gone, beaten ones return the next day.
  {
    const legendsBuild = await build({ entryPoints: ['src/legends.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
    const { legendFor } = await import(`data:text/javascript;base64,${Buffer.from(legendsBuild.outputFiles[0].contents).toString('base64')}`);
    for (const kind of ['ruins', 'cave', 'storm', 'churchyard', 'summit', 'ocean']) {
      let found = 0;
      for (let i = 0; i < 40; i++) { const id = legendFor('seed-l', kind, `k${i}`); if (id) { found++; assert.ok(species(id).legendary || species(id).mythical, `${species(id).name} is not legendary`); } }
      assert.ok(found > 0, `No legendaries for ${kind}`);
      assert.equal(legendFor('seed-l', kind, 'same'), legendFor('seed-l', kind, 'same'));
    }
    const hero = Game.fresh('legend-test', 4);
    hero.data.party[0] = makePokemon(150, 100);
    hero.data.time = 30;
    assert.ok(hero.legendHere('summit:1,1'));
    assert.ok(hero.startLegendBattle(144, 'summit:1,1'));
    assert.ok(hero.battle.wild.level >= 35 && hero.battle.legend === 'summit:1,1');
    hero.battle.wild.hp = 1;
    for (let i = 0; i < 80 && hero.battle; i++) hero.attack(hero.movesFor(hero.lead).find((entry) => entry.power > 0).id);
    assert.equal(hero.battle, null);
    assert.ok(!hero.legendHere('summit:1,1'), 'A beaten legendary should flee for the day');
    hero.data.time = 30 + 24;
    assert.ok(hero.legendHere('summit:1,1'), 'It should be back the next day');
    hero.data.legends['legend-test|summit:1,1'] = 'caught';
    assert.ok(!hero.legendHere('summit:1,1'));
  }
  // New games: no Pokémon until Professor Oak hands one over.
  {
    const g = Game.fresh('oak-test', null, false, 'Ash');
    assert.equal(g.data.party.length, 0);
    assert.equal(g.hasPokemon, false);
    assert.equal(g.hasPokedex, false);
    assert.equal(g.beginEncounter(0, 0, 'grass'), false, 'no wild battles without a Pokémon');
    assert.equal(g.chooseStarter(150), false, 'only real starters');
    assert.ok(g.chooseStarter(4, true));
    assert.equal(g.data.party[0].speciesId, 4);
    assert.equal(g.data.party[0].level, 5);
    assert.ok(g.hasPokedex && g.data.caught.includes(4) && g.data.shinyCaught.includes(4));
    assert.equal(g.chooseStarter(7), false, 'only one starter');
    assert.equal(Game.fresh('old', 1).hasPokedex, true, 'older saves keep their Pokédex');
  }
  // Battle mechanics match the main games.
  {
    Math.random = originalRandom;
    const setup = (mine, theirs, level = 50) => {
      const g = Game.fresh('mechanics', 4);
      g.data.party[0] = makePokemon(mine, level);
      g.startWildBattle(species(theirs));
      g.battle.wild = makePokemon(theirs, level);
      for (const mon of [g.data.party[0], g.battle.wild]) { mon.ivs = [31, 31, 31, 31, 31, 31]; mon.nature = 0; mon.hp = maxHp(mon); }
      return g;
    };
    // Stats use the real formula: a level-50 Charizard with perfect IVs has 153 HP.
    const zard = makePokemon(6, 50); zard.ivs = [31, 31, 31, 31, 31, 31]; zard.nature = 0;
    assert.equal(maxHp(zard), 153);
    assert.equal(makePokemon(25, 10).ivs.length, 6);
    // Damage: Water Gun on Charmander (super effective) vs on Bulbasaur (resisted).
    const average = (attacker, defender, moveId) => { let sum = 0; for (let i = 0; i < 400; i++) { const g = setup(attacker, defender); sum += g.attackDamage(g.data.party[0], g.battle.wild, move(moveId), true, move(moveId).power); } return sum / 400; };
    const strong = average(7, 4, 55), weak = average(7, 1, 55);
    assert.ok(strong > weak * 3, `Super effective should be ~4× a resisted hit: ${strong} vs ${weak}`);
    // The messages say so.
    {
      const g = setup(7, 4);
      assert.match(g.useMove(g.data.party[0], g.battle.wild, move(55), true), /super effective|missed/);
      const h = setup(7, 1);
      assert.match(h.useMove(h.data.party[0], h.battle.wild, move(55), true), /not very effective|missed/);
      const ghost = setup(19, 92);
      assert.match(ghost.useMove(ghost.data.party[0], ghost.battle.wild, move(33), true), /no effect/);
    }
    // Solar Beam charges for a turn first; Hyper Beam needs a recharge; Explosion knocks out the user.
    {
      const g = setup(3, 143, 60);
      const solar = move(76);
      assert.match(g.useMove(g.data.party[0], g.battle.wild, solar, true), /absorbed light/);
      assert.equal(g.battle.wild.hp, maxHp(g.battle.wild), 'Solar Beam hit on the charging turn');
      assert.equal(g.battle.playerCharge, 76);
      g.useMove(g.data.party[0], g.battle.wild, solar, true);
      assert.equal(g.battle.playerCharge, undefined);
      const h = setup(143, 3, 60);
      h.data.party[0].hp = 999;
      let recharging = false;
      for (let i = 0; i < 20 && !recharging; i++) { h.battle.wild.hp = maxHp(h.battle.wild); h.useMove(h.data.party[0], h.battle.wild, move(63), true); recharging = !!h.battle.playerRecharge; }
      assert.ok(recharging, 'Hyper Beam should need a recharge');
      assert.match(h.useMove(h.data.party[0], h.battle.wild, move(63), true), /must recharge/);
      const boom = setup(76, 143, 60);
      boom.useMove(boom.data.party[0], boom.battle.wild, move(153), true);
      assert.equal(boom.data.party[0].hp, 0, 'Explosion should knock out the user');
    }
    // Same-level battles shouldn't be decided in one neutral hit: a level-20 Rattata's Tackle on a Pidgey.
    {
      let worst = 0;
      for (let i = 0; i < 200; i++) { const g = setup(19, 16, 20); worst = Math.max(worst, g.attackDamage(g.data.party[0], g.battle.wild, move(33), true, 40) / maxHp(g.battle.wild)); }
      assert.ok(worst < 0.7, `Tackle did ${Math.round(worst * 100)}% to a same-level Pidgey`);
    }
    Math.random = () => 0;
  }
  // Natures, effort values, experience and trainer AI.
  {
    const adamant = makePokemon(6, 50); adamant.ivs = [31, 31, 31, 31, 31, 31]; adamant.nature = NATURES.indexOf('Adamant');
    const hardy = { ...adamant, nature: NATURES.indexOf('Hardy') };
    assert.equal(stat(hardy, 1), 104, 'Level-50 Charizard Attack (31 IV, neutral)');
    assert.equal(stat(adamant, 1), 114, 'Adamant raises Attack by 10%');
    assert.equal(stat(adamant, 3), Math.floor(stat(hardy, 3) * 0.9), 'Adamant lowers Sp. Atk');
    // EVs: Pidgey gives 1 Speed EV; totals cap at 252 per stat and 510 overall.
    const trainee = makePokemon(25, 20);
    gainEffort(trainee, makePokemon(16, 5));
    assert.deepEqual(trainee.evs, [0, 0, 0, 0, 0, 1]);
    trainee.evs = [0, 0, 0, 0, 0, 252];
    gainEffort(trainee, makePokemon(16, 5));
    assert.equal(trainee.evs[5], 252);
    trainee.evs = [252, 252, 0, 0, 0, 5];
    gainEffort(trainee, makePokemon(16, 5));
    assert.equal(trainee.evs.reduce((a, b) => a + b, 0), 510);
    const strong = makePokemon(25, 50); strong.ivs = [31, 31, 31, 31, 31, 31]; strong.nature = 0;
    const before = stat(strong, 5);
    strong.evs = [0, 0, 0, 0, 0, 252];
    assert.equal(stat(strong, 5), 142, 'Pikachu with 31 IV and 252 EVs has 142 Speed at level 50');
    assert.equal(before, 110);
    // Gen 5 experience: a level-10 Pidgey beaten by a level-10 Pokémon gives 101 XP; more from a trainer, less when you outlevel it.
    assert.equal(experienceFor(makePokemon(16, 10), makePokemon(25, 10), false), 101);
    assert.ok(experienceFor(makePokemon(16, 10), makePokemon(25, 10), true) > 140);
    assert.ok(experienceFor(makePokemon(16, 10), makePokemon(25, 40), false) < 40);
    assert.equal(xpForLevel(1, 100), 1059860, 'Medium Slow total at 100');
    assert.equal(xpForLevel(129, 100), 1250000, 'Magikarp is Slow');
    // Trainers pick the super-effective knockout over a weak move.
    Math.random = originalRandom;
    let smart = 0;
    for (let i = 0; i < 20; i++) {
      const g = Game.fresh('ai', 4);
      g.data.party[0] = makePokemon(4, 20);
      assert.ok(g.startTrainerBattle({ key: 'ai', name: 'Misty', title: 'Gym Leader', outfit: 8, team: [[121, 30]], prize: 1, kind: 'gym-leader', intro: '', defeat: '' }));
      const pick = g.chooseEnemyMove();
      if (pick.type === 'water' || pick.type === 'psychic') smart++;
    }
    assert.ok(smart >= 18, `Starmie should go for Water/Psychic moves against Charmander: ${smart}/20`);
    Math.random = () => 0;
  }
  // Water-only Pokémon stay in the water; amphibious Water types can be met in grass too.
  {
    const { livesIn } = await import(`data:text/javascript;base64,${Buffer.from((await build({ entryPoints: ['src/species.ts'], bundle: true, write: false, platform: 'node', format: 'esm' })).outputFiles[0].contents).toString('base64')}`);
    for (const id of [129, 118, 72, 90, 98, 320, 349]) assert.equal(livesIn(id, 'grass'), false, `${species(id).name} shouldn't be in grass`);
    for (const id of [7, 54, 55, 60, 258, 183]) assert.ok(livesIn(id, 'grass') && livesIn(id, 'water'), `${species(id).name} lives on land and in water`);
    assert.ok(!livesIn(25, 'water'), 'Pikachu stays out of the water');
    Math.random = originalRandom;
    for (const weather of ['rain', 'storm']) for (let i = 0; i < 150; i++) {
      const g = Game.fresh(`rainy-${i}`, 4);
      g.data.party[0].level = 30;
      if (g.beginEncounter(i, -i, 'grass', 'grassland', false, { weather })) {
        assert.ok(livesIn(g.battle.wild.speciesId, 'grass'), `${species(g.battle.wild.speciesId).name} turned up in grass`);
        assert.equal(g.battle.habitat, 'grass');
      }
    }
    const f = Game.fresh('fish', 4); f.data.rod = true;
    assert.ok(f.hookFish());
    assert.equal(f.battle.habitat, 'water');
    Math.random = () => 0;
  }
  // Party order, and encounter levels follow your strongest Pokémon that can still battle.
  {
    const g = Game.fresh('order', 4);
    g.data.party.push(makePokemon(16, 5), makePokemon(19, 5));
    g.data.party[0].level = 20;
    const [a, b, c] = g.data.party;
    assert.ok(g.movePartyMember(c.uid, 0));
    assert.deepEqual(g.data.party.map((m) => m.uid), [c.uid, a.uid, b.uid]);
    assert.equal(g.lead, c);
    assert.ok(!g.movePartyMember(c.uid, 0), 'already first');
    assert.ok(g.movePartyMember(a.uid, 2));
    assert.equal(g.levelBasis, 20);
    a.hp = 0;
    assert.equal(g.levelBasis, 5, 'a fainted Pokémon no longer sets the level');
    Math.random = originalRandom;
    for (let i = 0; i < 40; i++) { if (g.beginEncounter(i, 2, 'grass')) { assert.ok(g.battle.wild.level <= 7); g.battle = null; } }
    Math.random = () => 0;
  }
  // Starter Pokémon stay out of the wild until you've discovered 5 towns beyond the first.
  {
    const { isStarterFamily } = await import(`data:text/javascript;base64,${Buffer.from((await build({ entryPoints: ['src/species.ts'], bundle: true, write: false, platform: 'node', format: 'esm' })).outputFiles[0].contents).toString('base64')}`);
    assert.ok(isStarterFamily(1) && isStarterFamily(3) && isStarterFamily(6) && isStarterFamily(260) && !isStarterFamily(16));
    const g = Game.fresh('starters', 4);
    assert.equal(g.discoverTown(0, 0), false, 'the starting town does not count');
    assert.ok(g.discoverTown(1, 0));
    assert.equal(g.discoverTown(1, 0), false, 'each town counts once');
    assert.ok(!g.wildStartersUnlocked);
    Math.random = originalRandom;
    const met = (game) => { const seen = new Set(); for (let rx = -30; rx < 30; rx++) for (let rz = -6; rz < 6; rz++) { game.data.party[0].level = 40; game.data.party[0].hp = 999; if (game.beginEncounter(rx, rz, 'grass')) { seen.add(game.battle.wild.speciesId); game.battle = null; } } return [...seen]; };
    { const early = met(g).filter(isStarterFamily); assert.ok(!early.length, `starters appeared before the milestone: ${early}`); }
    for (let i = 2; i <= 5; i++) g.discoverTown(i, 0);
    assert.ok(g.wildStartersUnlocked);
    assert.ok(met(g).some(isStarterFamily), 'starters should appear after 5 towns');
    Math.random = () => 0;
  }
  // The Itemfinder is bought once.
  {
    const g = Game.fresh('finder', 4);
    g.data.money = 500;
    assert.match(g.buyItemFinder(), /costs/);
    g.data.money = 1000;
    assert.match(g.buyItemFinder(), /purchased/);
    assert.equal(g.data.money, 250);
    assert.equal(g.data.itemFinder, true);
    assert.match(g.buyItemFinder(), /already/);
  }
  // Real ability effects.
  {
    Math.random = originalRandom;
    const duel = (mine, mySlot, theirs, theirSlot, level = 40) => {
      const g = Game.fresh('ability-duel', 4);
      g.data.party[0] = makePokemon(mine, level); g.data.party[0].abilitySlot = mySlot;
      g.startWildBattle(species(theirs));
      g.battle.wild = makePokemon(theirs, level); g.battle.wild.abilitySlot = theirSlot;
      return g;
    };
    const moveTable = JSON.parse(await (await import('node:fs/promises')).readFile('src/data/species.json', 'utf8')).moves;
    const named = (name) => move(Object.values(moveTable).find((m) => m.name === name).id);
    // Volt Absorb (Lanturn) heals instead of taking an Electric hit.
    const volt = duel(25, 0, 171, 0); volt.battle.wild.hp = 10;
    assert.match(volt.useMove(volt.data.party[0], volt.battle.wild, named('thunderbolt'), true), /Volt Absorb restored/);
    assert.ok(volt.battle.wild.hp > 10);
    // Flash Fire (Growlithe) takes the flames and powers up.
    const fire = duel(4, 0, 58, 1);
    assert.match(fire.useMove(fire.data.party[0], fire.battle.wild, named('ember'), true), /Flash Fire/);
    assert.ok(fire.battle.wildFlashFire);
    // Wonder Guard (Shedinja): only super-effective hits land.
    const ghost = duel(19, 0, 292, 0);
    assert.match(ghost.useMove(ghost.data.party[0], ghost.battle.wild, named('bite'), true), /fainted|damage|missed/);
    const guarded = duel(1, 0, 292, 0);
    assert.match(guarded.useMove(guarded.data.party[0], guarded.battle.wild, named('vine-whip'), true), /Wonder Guard|missed/);
    // Intimidate into Defiant (Mankey): Attack falls, then sharply rises.
    const angry = duel(56, 2, 58, 0);
    angry.battle.playerStages = {};
    const entry = angry.entered(angry.battle.wild, false);
    assert.match(entry, /Defiant/);
    assert.equal(angry.battle.playerStages[2], 1);
    // Insomnia (Hypno) can't be put to sleep.
    const awake = duel(1, 0, 97, 0);
    assert.match(awake.inflictAilment(awake.battle.wild, 'sleep', false), /Insomnia/);
    assert.equal(awake.battle.wild.status, null);
    // Technician (Scyther) powers up weak moves.
    const tech = duel(123, 1, 143, 0, 50), plain = duel(123, 0, 143, 0, 50);
    plain.data.party[0] = { ...tech.data.party[0], abilitySlot: 0 }; plain.battle.wild = { ...tech.battle.wild };
    let a = 0, b = 0;
    for (let i = 0; i < 200; i++) { a += tech.attackDamage(tech.data.party[0], tech.battle.wild, named('quick-attack'), true, 40); b += plain.attackDamage(plain.data.party[0], plain.battle.wild, named('quick-attack'), true, 40); }
    assert.ok(a > b * 1.4, `Technician should be ~1.5×: ${a} vs ${b}`);
    // Flinching: Fake Out always flinches a target that hasn't moved yet; Inner Focus stops it.
    const flinch = duel(52, 0, 16, 0);
    flinch.useMove(flinch.data.party[0], flinch.battle.wild, named('fake-out'), true);
    assert.equal(flinch.battle.wildFlinch, true);
    assert.match(flinch.canAct(flinch.battle.wild, false), /flinched/);
    const focused = duel(52, 0, 63, 1);
    focused.useMove(focused.data.party[0], focused.battle.wild, named('fake-out'), true);
    assert.ok(!focused.battle.wildFlinch, 'Inner Focus (Abra) prevents flinching');
    assert.match(named('thunderbolt').text, /paralyzed/);
    // Prankster status moves go first.
    const prank = duel(302, 2, 16, 0);
    assert.equal(prank.movePriority(prank.data.party[0], named('confuse-ray')), 1);
    Math.random = () => 0;
  }
  // Ball Return: sometimes gives back a ball that a Pokémon broke free from.
  {
    Math.random = originalRandom;
    let back = 0, thrown = 0;
    for (let i = 0; i < 600; i++) {
      const g = Game.fresh('ball-return', 4);
      g.data.ballReturn = true; g.data.balls = 1;
      g.startWildBattle(species(150)); // Mewtwo: almost never caught
      g.battle.wild.hp = maxHp(g.battle.wild);
      g.throwBall('poke');
      if (g.battle) { thrown++; if (g.data.balls === 1) back++; }
    }
    assert.ok(back / thrown > 0.13 && back / thrown < 0.27, `Poké Balls should come back about 1 in 5: ${back}/${thrown}`);
    const none = Game.fresh('no-return', 4); none.data.balls = 1; none.startWildBattle(species(150)); none.throwBall('poke');
    assert.equal(none.data.balls, 0);
    const shop = Game.fresh('buy-return', 4); shop.data.money = 1000;
    assert.match(shop.buyBallReturn(), /purchased/);
    assert.equal(shop.data.money, 200);
    Math.random = () => 0;
  }
  // Damage comes off once: the HP lost matches the number in the message.
  {
    Math.random = originalRandom;
    for (let i = 0; i < 50; i++) {
      const g = Game.fresh('once', 4);
      g.data.party[0] = makePokemon(16, 30);
      g.startWildBattle(species(20)); g.battle.wild = makePokemon(20, 30);
      const me = g.data.party[0], before = me.hp;
      const tackle = move(33);
      const log = g.useMove(g.battle.wild, me, tackle, false);
      const shown = Number(/(\d+) damage/.exec(log)?.[1] ?? 0);
      assert.equal(before - me.hp, shown, `HP lost (${before - me.hp}) should match the message (${log})`);
    }
    Math.random = () => 0;
  }
  // Learning moves: a free slot learns straight away; with four moves you choose one to forget, or skip.
  {
    const g = Game.fresh('learning', 4);
    const mon = makePokemon(4, 30); // Charmander
    g.data.party[0] = mon;
    const known = g.knownMoves(mon);
    assert.equal(known.length, 4);
    const next = species(4).learnset.find(([level, id]) => level > 30 && !known.includes(id));
    mon.level = next[0];
    const log = g.learnNewMoves(mon, 30);
    assert.match(log, /wants to learn/);
    assert.equal(g.data.pendingMoves.length, 1);
    assert.match(g.resolveMove(mon.uid, next[1], null), /did not learn/);
    assert.ok(!mon.moves.includes(next[1]));
    g.learnNewMoves(mon, 30);
    const forget = mon.moves[0];
    assert.match(g.resolveMove(mon.uid, next[1], forget), /forgot .* and learned/);
    assert.ok(mon.moves.includes(next[1]) && !mon.moves.includes(forget));
    assert.equal(g.movesFor(mon).length, 4);
    // A Pokémon with a free slot just learns it.
    const young = makePokemon(4, 1);
    g.data.party.push(young);
    g.knownMoves(young);
    const firstNew = species(4).learnset.find(([level, id]) => level > 1 && !young.moves.includes(id));
    young.level = firstNew[0];
    assert.match(g.learnNewMoves(young, 1), /learned/);
  }
  // Whiting out sends you to the last Pokémon Centre you used.
  {
    const g = Game.fresh('whiteout', 4);
    g.data.lastCentre = { seed: g.data.seed, name: 'Ashford', x: 96, z: 0, doorX: 97.5, doorZ: 4.5, heading: 0 };
    g.data.party[0].hp = 1;
    g.startWildBattle(species(150));
    g.battle.wild = makePokemon(150, 100);
    Math.random = originalRandom;
    let log = '';
    for (let i = 0; i < 20 && g.battle; i++) log = g.attack(g.movesFor(g.lead)[0].id);
    Math.random = () => 0;
    assert.match(log, /Pokémon Centre in Ashford/);
    assert.deepEqual(g.data.inside, { x: 96, z: 0, px: 0, pz: 0.6 });
    assert.equal(g.lead.hp, maxHp(g.lead));
  }
  // Nuggets go in the bag and are sold at a Poké Mart.
  {
    const g = Game.fresh('nugget-test', 4);
    const money = g.data.money;
    assert.match(g.pickUp({ key: 'item:1,1', kind: 'nugget' }), /Nugget/);
    assert.match(g.pickUp({ key: 'item:2,2', kind: 'bignugget' }), /Big Nugget/);
    assert.equal(g.data.money, money, 'nuggets are not cash until sold');
    assert.equal(g.data.nuggets, 1);
    assert.match(g.sellNuggets('nugget'), /5,000/);
    assert.match(g.sellNuggets('bignugget'), /20,000/);
    assert.equal(g.data.money, money + 25000);
    assert.equal(g.sellNuggets('nugget'), '');
  }
  // Abilities and held items.
  {
    const abilitiesBuild = await build({ entryPoints: ['src/abilities.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
    const { abilityOf } = await import(`data:text/javascript;base64,${Buffer.from(abilitiesBuild.outputFiles[0].contents).toString('base64')}`);
    const { speciesAbilities, rollAbilitySlot } = await import(`data:text/javascript;base64,${Buffer.from(abilitiesBuild.outputFiles[0].contents).toString('base64')}`);
    // Real abilities from PokeAPI: [first, second, hidden].
    assert.deepEqual(speciesAbilities(25), ['static', null, 'lightning-rod']);
    assert.deepEqual(speciesAbilities(74), ['rock-head', 'sturdy', 'sand-veil']);
    assert.equal(abilityOf({ speciesId: 4 }), 'blaze');
    assert.equal(abilityOf({ speciesId: 25, abilitySlot: 2 }), 'lightning-rod');
    assert.equal(abilityOf({ speciesId: 4, abilitySlot: 2 }), 'solar-power');
    assert.equal(abilityOf({ speciesId: 6, abilitySlot: 2 }), 'solar-power', 'evolving keeps the slot');
    assert.equal(abilityOf({ speciesId: 25, abilitySlot: 1 }), 'static', 'no second ability falls back to the first');
    assert.equal(rollAbilitySlot(25, () => 0.01), 2, 'a low roll gives the hidden ability');
    assert.equal(rollAbilitySlot(74, () => 0.4), 1);
    const t = Game.fresh('held-test', 4);
    t.addHeld('leftovers');
    const mon = t.data.party[0];
    assert.match(t.giveItem(mon.uid, 'leftovers'), /holding/);
    assert.equal(mon.held, 'leftovers');
    assert.equal(t.data.heldItems.leftovers, 0);
    assert.match(t.giveItem(mon.uid, null), /took/);
    assert.equal(t.data.heldItems.leftovers, 1);
    // Sturdy: a full-HP Geodude survives a huge hit.
    const stubbed = Math.random;
    Math.random = originalRandom;
    let survived = 0;
    for (let i = 0; i < 20; i++) {
      const g = Game.fresh('sturdy-test', 4);
      g.data.party[0] = makePokemon(150, 100);
      assert.ok(g.startTrainerBattle({ key: 'x', name: 'T', title: 'Hiker', outfit: 0, team: [[74, 5]], prize: 1, kind: 'route', intro: '', defeat: '' }));
      g.battle.wild.abilitySlot = 1; // Sturdy
      g.attack(g.movesFor(g.lead).find((entry) => entry.power > 0 && entry.type !== 'ground').id);
      if (g.battle && g.battle.wild.hp >= 1) survived++;
      if (i === 0) assert.equal(g.battle?.wild.abilitySlot ?? 1, 1);
    }
    Math.random = stubbed;
    assert.ok(survived > 10, `Sturdy should usually hold on: ${survived}/20`);
  }
  // Hidden items: picked up once per world.
  {
    const finder = Game.fresh('item-test', 4);
    const balls = finder.data.balls;
    assert.match(finder.pickUp({ key: 'item:5,5', kind: 'poke' }), /Poké Balls/);
    assert.equal(finder.data.balls, balls + 2);
    assert.equal(finder.pickUp({ key: 'item:5,5', kind: 'poke' }), '');
    assert.ok(finder.itemFound('item:5,5'));
  }
  // Quests: accept up to three, complete for money and items.
  {
    const q = Game.fresh('quest-test', 4);
    const quest = { id: 'quest-test|1,1', kind: 'show', type: 'fire', giver: { x: 1, z: 1, town: 'T', name: 'N' }, reward: { money: 350, item: 'berries', count: 5 } };
    assert.match(q.acceptQuest(quest), /accepted/);
    for (let i = 2; i <= 3; i++) q.acceptQuest({ ...quest, id: `quest-test|${i},1` });
    assert.match(q.acceptQuest({ ...quest, id: 'quest-test|9,9' }), /three/);
    assert.ok(q.ownsType('fire'), 'Charmander is a Fire type');
    const money = q.data.money;
    assert.match(q.completeQuest(quest.id), /complete/);
    assert.equal(q.data.money, money + 350);
    assert.equal(q.data.berries, 5);
    assert.ok(q.questDone(quest.id) && !q.activeQuest(quest.id));
  }
  // Weather, hour and place change who turns up.
  {
    const { encounterMood } = await import(`data:text/javascript;base64,${encoded}`);
    assert.deepEqual(encounterMood({ weather: 'rain', hour: 12 }, false).types, ['water']);
    assert.deepEqual(encounterMood({ place: 'churchyard', hour: 23 }, true).types, ['ghost']);
    assert.ok(encounterMood({ weather: 'clear', hour: 6 }, false).rareVisitors);
    const stubbed = Math.random;
    Math.random = originalRandom;
    const counts = { water: 0, ghost: 0 };
    for (let i = 0; i < 300; i++) {
      const rainy = Game.fresh('mood-test', 4);
      rainy.data.party[0].level = 40;
      assert.ok(rainy.beginEncounter(3, 3, 'grass', 'grassland', false, { weather: 'rain', hour: 12 }));
      if (species(rainy.battle.wild.speciesId).types.includes('water')) counts.water++;
      const spooky = Game.fresh('mood-test', 4);
      spooky.data.party[0].level = 40;
      assert.ok(spooky.beginEncounter(3, 3, 'grass', 'grassland', true, { hour: 23, place: 'churchyard' }));
      if (species(spooky.battle.wild.speciesId).types.includes('ghost')) counts.ghost++;
    }
    assert.ok(counts.water > 40, `Rain brought too few Water types: ${counts.water}/300`);
    assert.equal(counts.ghost, 300, 'Churchyards at night should be all ghosts');
    Math.random = stubbed;
  }
  console.log('Checked steering, fishing rod purchase and 70% bite, raft, XP and evolution, rarity, capture, tracking, battles, trainer battles and badges, and faint recovery.');
} finally {
  Math.random = originalRandom;
}

import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({ entryPoints: ['src/game.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const encoded = Buffer.from(result.outputFiles[0].contents).toString('base64');
const { Game, makePokemon, maxHp } = await import(`data:text/javascript;base64,${encoded}`);
const speciesBuild = await build({ entryPoints: ['src/species.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const speciesEncoded = Buffer.from(speciesBuild.outputFiles[0].contents).toString('base64');
const { STARTER_IDS, randomStarter, rarityOf, RARITY_WEIGHT, species } = await import(`data:text/javascript;base64,${speciesEncoded}`);

const originalRandom = Math.random;
Math.random = () => 0;
try {
  assert.equal(STARTER_IDS.length, 30);
  assert.equal(new Set(STARTER_IDS).size, 30);
  assert.ok(STARTER_IDS.every((id) => species(id).evolvesFrom === null));
  assert.equal(randomStarter(), STARTER_IDS[0]);
  assert.equal(randomStarter(STARTER_IDS[0]), STARTER_IDS[1], 'Reroll repeated the same starter');
  assert.equal(Game.fresh('starter-check', 906).data.party[0].speciesId, 906);
  assert.equal(rarityOf(species(10)), 'common');
  assert.equal(rarityOf(species(1)), 'rare');
  assert.equal(rarityOf(species(150)), 'legendary');
  assert.equal(rarityOf(species(151)), 'mythical');
  assert.ok(RARITY_WEIGHT.common > RARITY_WEIGHT.uncommon && RARITY_WEIGHT.uncommon > RARITY_WEIGHT.rare && RARITY_WEIGHT.rare > RARITY_WEIGHT['very rare'] && RARITY_WEIGHT['very rare'] > RARITY_WEIGHT.legendary && RARITY_WEIGHT.legendary > RARITY_WEIGHT.mythical);
  const leveled = Game.fresh('level-check', 4);
  leveled.data.party.push(makePokemon(7, 30));
  assert.ok(leveled.beginEncounter(0, 0, 'grass'));
  assert.equal(leveled.battle.wild.level, 28, 'Wild level ignored highest party member');
  leveled.run();
  Math.random = () => 0.999999;
  assert.ok(leveled.beginEncounter(0, 0, 'grass'));
  assert.equal(leveled.battle.wild.level, 32);
  Math.random = () => 0;
  const game = Game.fresh('capture-check');
  assert.equal(game.data.party.length, 1);
  assert.ok(game.beginEncounter(1, 0, 'grass'));
  const first = game.battle.wild.speciesId;
  assert.ok(first >= 11 && first <= 20);
  assert.ok(game.data.seen.includes(first));
  assert.match(game.throwBall(), /Caught/);
  assert.equal(game.data.party.length, 2);
  assert.ok(game.data.caught.includes(first));
  assert.equal(game.data.balls, 7);
  assert.equal(game.battle, null);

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
  hunter.data.trackedSpeciesId = 20;
  let attempts = 0;
  while (attempts < 13) {
    assert.ok(hunter.beginEncounter(1, 0, 'grass'));
    attempts++;
    if (hunter.battle.wild.speciesId === 20) break;
    hunter.run();
  }
  assert.equal(hunter.battle.wild.speciesId, 20, 'Tracked species did not appear by the thirteenth encounter');
  assert.match(hunter.throwBall(), /Caught/);
  assert.equal(hunter.data.trackedSpeciesId, null);

  const tactical = Game.fresh('battle-check');
  assert.ok(tactical.beginEncounter(0, 0, 'grass'));
  const hpBefore = tactical.lead.hp;
  assert.match(tactical.daze(), /dazed and misses/);
  assert.equal(tactical.lead.hp, hpBefore);
  assert.match(tactical.guard(), /braced/);
  assert.equal(tactical.lead.hp, hpBefore);
  tactical.attack(tactical.movesFor(tactical.lead)[0].id);
  assert.ok(tactical.lead.hp <= hpBefore);

  game.data.party[0].hp = 1;
  game.data.party.splice(1);
  game.data.x = 29;
  game.data.z = 22;
  assert.ok(game.beginEncounter(0, 0, 'grass'));
  game.attack(game.movesFor(game.lead)[0].id);
  assert.equal(game.battle, null);
  assert.equal(game.data.x, 1.5);
  assert.equal(game.data.z, 1.5);
  assert.equal(game.data.party[0].hp, maxHp(game.data.party[0]));
  console.log('Checked starter pool and reroll, rarity weights, wild level scaling, capture, party overflow, tracking guarantee, habitat hints, evolution, battle tactics, and faint recovery.');
} finally {
  Math.random = originalRandom;
}

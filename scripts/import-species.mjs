import { mkdir, readFile, writeFile } from 'node:fs/promises';

// Change this commit deliberately when adopting a new roster version.
const SOURCE_COMMIT = 'a0bad27a1c9d97667a3e7f863f55a6a557b1d6cb';
const BASE = `https://raw.githubusercontent.com/PokeAPI/pokeapi/${SOURCE_COMMIT}/data/v2/csv`;

async function rows(file) {
  const response = await fetch(`${BASE}/${file}.csv`);
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  const text = await response.text();
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const columns = header.split(',');
  return lines.map((line) => Object.fromEntries(line.split(',').map((value, index) => [columns[index], value])));
}

const [speciesRows, pokemonRows, statRows, typeRows, typesRows, moveRows, learnRows, versionRows, evolutionRows, triggerRows, itemRows, moveMetaRows, ailmentRows, categoryRows, moveStatRows, efficacyRows] = await Promise.all([
  rows('pokemon_species'), rows('pokemon'), rows('pokemon_stats'), rows('pokemon_types'), rows('types'),
  rows('moves'), rows('pokemon_moves'), rows('version_groups'), rows('pokemon_evolution'), rows('evolution_triggers'), rows('items'),
  rows('move_meta'), rows('move_meta_ailments'), rows('move_meta_categories'), rows('move_meta_stat_changes'), rows('type_efficacy'),
]);
const defaultForms = new Map(pokemonRows.filter((row) => row.is_default === '1').map((row) => [Number(row.species_id), Number(row.id)]));
const weightsByForm = new Map(pokemonRows.map((row) => [Number(row.id), Number(row.weight) / 10]));
const typeNames = new Map(typesRows.map((row) => [Number(row.id), row.identifier]));
const statsByForm = new Map();
for (const row of statRows) {
  const id = Number(row.pokemon_id);
  if (!statsByForm.has(id)) statsByForm.set(id, []);
  statsByForm.get(id)[Number(row.stat_id) - 1] = Number(row.base_stat);
}
const baseExpByForm = new Map(pokemonRows.map((row) => [Number(row.id), Number(row.base_experience) || 0]));
const effortByForm = new Map();
for (const row of statRows) {
  const id = Number(row.pokemon_id);
  if (!effortByForm.has(id)) effortByForm.set(id, [0, 0, 0, 0, 0, 0]);
  effortByForm.get(id)[Number(row.stat_id) - 1] = Number(row.effort);
}
const previousAquatic = new Map((JSON.parse(await readFile('src/data/species.json', 'utf8').catch(() => '{"species":[]}')).species ?? []).map((entry) => [entry.id, !!entry.aquatic]));
const typesByForm = new Map();
for (const row of typeRows) {
  const id = Number(row.pokemon_id);
  if (!typesByForm.has(id)) typesByForm.set(id, []);
  typesByForm.get(id)[Number(row.slot) - 1] = typeNames.get(Number(row.type_id));
}
const versionOrder = new Map(versionRows.map((row) => [Number(row.id), Number(row.order)]));
const ailments = new Map(ailmentRows.map((row) => [Number(row.id), row.identifier]));
const categories = new Map(categoryRows.map((row) => [Number(row.id), row.identifier]));
const moveMeta = new Map(moveMetaRows.map((row) => [Number(row.move_id), row]));
const statChanges = new Map();
for (const row of moveStatRows) {
  const id = Number(row.move_id);
  if (!statChanges.has(id)) statChanges.set(id, []);
  statChanges.get(id).push([Number(row.stat_id), Number(row.change)]);
}
const moves = new Map(moveRows.filter((row) => ['1', '2', '3'].includes(row.damage_class_id)).map((row) => {
  const id = Number(row.id);
  const meta = moveMeta.get(id);
  return [id, {
    id, name: row.identifier, type: typeNames.get(Number(row.type_id)), power: row.power ? Number(row.power) : 0,
    pp: row.pp ? Number(row.pp) : 5, accuracy: row.accuracy ? Number(row.accuracy) : null,
    priority: Number(row.priority) || 0, target: Number(row.target_id), effectId: Number(row.effect_id) || 0,
    effectChance: Number(row.effect_chance) || 0,
    damageClass: Number(row.damage_class_id) === 1 ? 'status' : Number(row.damage_class_id) === 2 ? 'physical' : 'special',
    category: categories.get(Number(meta?.meta_category_id)) ?? 'damage',
    ailment: ailments.get(Number(meta?.meta_ailment_id)) ?? 'none',
    ailmentChance: Number(meta?.ailment_chance) || 0, flinchChance: Number(meta?.flinch_chance) || 0,
    statChance: Number(meta?.stat_chance) || 0, minHits: Number(meta?.min_hits) || 1, maxHits: Number(meta?.max_hits) || 1,
    drain: Number(meta?.drain) || 0, healing: Number(meta?.healing) || 0, critRate: Number(meta?.crit_rate) || 0,
    statChanges: statChanges.get(id) ?? [],
  }];
}));
const learnByForm = new Map();
for (const row of learnRows) {
  if (row.pokemon_move_method_id !== '1' || !moves.has(Number(row.move_id))) continue;
  const form = Number(row.pokemon_id);
  const version = Number(row.version_group_id);
  if (!learnByForm.has(form)) learnByForm.set(form, new Map());
  const byVersion = learnByForm.get(form);
  if (!byVersion.has(version)) byVersion.set(version, []);
  byVersion.get(version).push([Number(row.level), Number(row.move_id), Number(row.order) || 0]);
}
const triggerNames = new Map(triggerRows.map((row) => [Number(row.id), row.identifier]));
const itemNames = new Map(itemRows.map((row) => [Number(row.id), row.identifier]));
const evolutionByTarget = new Map();
for (const row of evolutionRows) {
  if (row.is_default !== '1') continue;
  const target = Number(row.evolved_species_id);
  if (evolutionByTarget.has(target)) continue;
  evolutionByTarget.set(target, {
    trigger: triggerNames.get(Number(row.evolution_trigger_id)) ?? 'other',
    level: row.minimum_level ? Number(row.minimum_level) : null,
    item: row.trigger_item_id ? itemNames.get(Number(row.trigger_item_id)) ?? null : null,
    heldItem: row.held_item_id ? itemNames.get(Number(row.held_item_id)) ?? null : null,
    timeOfDay: row.time_of_day || null,
  });
}

const species = speciesRows.map((row) => {
  const id = Number(row.id);
  const form = defaultForms.get(id);
  const stats = statsByForm.get(form);
  const types = typesByForm.get(form);
  const byVersion = learnByForm.get(form);
  const latestVersion = byVersion ? [...byVersion.keys()].sort((a, b) => (versionOrder.get(b) ?? 0) - (versionOrder.get(a) ?? 0))[0] : null;
  const learnset = latestVersion ? byVersion.get(latestVersion).sort((a, b) => a[0] - b[0] || a[2] - b[2]).map(([level, move]) => [level, move]) : [];
  if (!form || !stats || stats.length !== 6 || !types?.[0]) throw new Error(`Incomplete species ${id}`);
  return {
    id,
    name: row.identifier,
    types: types.filter(Boolean),
    stats,
    weight: weightsByForm.get(form),
    captureRate: Number(row.capture_rate),
    // Lives only in water (fish, shellfish, jellyfish…): from water2/water3 egg groups plus hand-checked fixes. Kept from the previous data file.
    aquatic: previousAquatic.get(id) ?? false,
    growthRate: Number(row.growth_rate_id) || 2,
    baseExp: baseExpByForm.get(form) || Math.round(stats.reduce((sum, value) => sum + value, 0) * 0.35),
    evYield: effortByForm.get(form) ?? [0, 0, 0, 0, 0, 0],
    evolvesFrom: row.evolves_from_species_id ? Number(row.evolves_from_species_id) : null,
    legendary: row.is_legendary === '1',
    mythical: row.is_mythical === '1',
    learnset,
    evolution: evolutionByTarget.get(id) ?? null,
  };
}).sort((a, b) => a.id - b.id);

if (species.length < 1000 || species.some((entry, i) => entry.id !== i + 1)) throw new Error('Roster is incomplete or IDs are not contiguous');
// Officially announced for Winds and Waves, but not yet assigned National Pokédex numbers
// or published battle stats: https://windswaves.pokemon.com/en-us/
for (const [name, type] of [['browt', 'grass'], ['pombon', 'fire'], ['gecqua', 'water']]) {
  species.push({
    id: species.length + 1,
    name,
    types: [type],
    stats: [45, 50, 50, 50, 50, 50], // clearly marked temporary game balance values
    weight: 10,
    captureRate: 45,
    growthRate: 4,
    baseExp: 64,
    evYield: [0, 0, 0, 0, 0, 1],
    evolvesFrom: null,
    legendary: false,
    mythical: false,
    learnset: [],
    evolution: null,
    provisional: true,
  });
}
const typeChart = Object.fromEntries(efficacyRows.filter((row) => Number(row.damage_factor) !== 100).map((row) => [`${typeNames.get(Number(row.damage_type_id))}:${typeNames.get(Number(row.target_type_id))}`, Number(row.damage_factor) / 100]));
const manifest = { version: `pokeapi-${SOURCE_COMMIT.slice(0, 12)}-preview-2026`, sourceCommit: SOURCE_COMMIT, previewSource: 'https://windswaves.pokemon.com/en-us/', moves: Object.fromEntries(moves), typeChart, species };
await mkdir('src/data', { recursive: true });
await writeFile('src/data/species.json', JSON.stringify(manifest));
console.log(`Imported ${species.length} species from ${SOURCE_COMMIT}`);

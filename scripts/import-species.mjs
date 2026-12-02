import { mkdir, writeFile } from 'node:fs/promises';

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

const [speciesRows, pokemonRows, statRows, typeRows, typesRows, moveRows, learnRows, versionRows, evolutionRows, triggerRows, itemRows] = await Promise.all([
  rows('pokemon_species'), rows('pokemon'), rows('pokemon_stats'), rows('pokemon_types'), rows('types'),
  rows('moves'), rows('pokemon_moves'), rows('version_groups'), rows('pokemon_evolution'), rows('evolution_triggers'), rows('items'),
]);
const defaultForms = new Map(pokemonRows.filter((row) => row.is_default === '1').map((row) => [Number(row.species_id), Number(row.id)]));
const typeNames = new Map(typesRows.map((row) => [Number(row.id), row.identifier]));
const statsByForm = new Map();
for (const row of statRows) {
  const id = Number(row.pokemon_id);
  if (!statsByForm.has(id)) statsByForm.set(id, []);
  statsByForm.get(id)[Number(row.stat_id) - 1] = Number(row.base_stat);
}
const typesByForm = new Map();
for (const row of typeRows) {
  const id = Number(row.pokemon_id);
  if (!typesByForm.has(id)) typesByForm.set(id, []);
  typesByForm.get(id)[Number(row.slot) - 1] = typeNames.get(Number(row.type_id));
}
const versionOrder = new Map(versionRows.map((row) => [Number(row.id), Number(row.order)]));
const moves = new Map(moveRows.filter((row) => Number(row.power) > 0 && ['2', '3'].includes(row.damage_class_id)).map((row) => [Number(row.id), {
  id: Number(row.id), name: row.identifier, type: typeNames.get(Number(row.type_id)), power: Number(row.power),
  accuracy: row.accuracy ? Number(row.accuracy) : 100, damageClass: Number(row.damage_class_id) === 2 ? 'physical' : 'special',
}]));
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
    captureRate: Number(row.capture_rate),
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
    captureRate: 45,
    evolvesFrom: null,
    legendary: false,
    mythical: false,
    learnset: [],
    evolution: null,
    provisional: true,
  });
}
const usedMoves = new Set(species.flatMap((entry) => entry.learnset.map(([, move]) => move)));
const manifest = { version: `pokeapi-${SOURCE_COMMIT.slice(0, 12)}-preview-2026`, sourceCommit: SOURCE_COMMIT, previewSource: 'https://windswaves.pokemon.com/en-us/', moves: Object.fromEntries([...usedMoves].map((id) => [id, moves.get(id)])), species };
await mkdir('src/data', { recursive: true });
await writeFile('src/data/species.json', JSON.stringify(manifest));
console.log(`Imported ${species.length} species from ${SOURCE_COMMIT}`);

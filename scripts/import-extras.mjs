// Adds PokeAPI extras to the game data:
//   - each species' real abilities (two regular slots and a hidden one) → src/data/species.json
//   - every ability's name and in-game description               → src/data/abilities.json
//   - every move's in-game description                            → src/data/species.json (moves[].text)
//   - Pokédex entries, category, height, weight and colour         → public/data/dex.json (loaded when the Pokédex opens)
// Run with: node scripts/import-extras.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const SOURCE_COMMIT = 'a0bad27a1c9d97667a3e7f863f55a6a557b1d6cb';
const CSV = `https://raw.githubusercontent.com/PokeAPI/pokeapi/${SOURCE_COMMIT}/data/v2/csv`;
const ENGLISH = '9';

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.filter((r) => r.length === header.length).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}
async function table(name) {
  const response = await fetch(`${CSV}/${name}.csv`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return parseCsv(await response.text());
}
/** In-game text uses line breaks and form feeds for the old text boxes. */
const clean = (text) => text.replace(/[\f\n\r­]+/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.!?])/g, '$1').trim();
/** The newest English text per key (by version group or version id). */
function newest(rows, key, version) {
  const best = new Map();
  for (const row of rows) {
    if (row.language_id !== ENGLISH) continue;
    const id = Number(row[key]), v = Number(row[version]);
    if (!best.has(id) || best.get(id).v < v) best.set(id, { v, text: clean(row.flavor_text) });
  }
  return best;
}

const [abilities, abilityNames, abilityFlavor, pokemonAbilities, pokemon, speciesRows, speciesNames, speciesFlavor, colors, versions, moveFlavor] = await Promise.all([
  'abilities', 'ability_names', 'ability_flavor_text', 'pokemon_abilities', 'pokemon', 'pokemon_species', 'pokemon_species_names', 'pokemon_species_flavor_text', 'pokemon_colors', 'versions', 'move_flavor_text',
].map(table));

const data = JSON.parse(await readFile('src/data/species.json', 'utf8'));

// Abilities.
const identifier = new Map(abilities.map((row) => [row.id, row.identifier]));
const names = new Map(abilityNames.filter((row) => row.local_language_id === ENGLISH).map((row) => [row.ability_id, row.name]));
const abilityText = newest(abilityFlavor, 'ability_id', 'version_group_id');
const abilityData = {};
for (const row of abilities) {
  if (row.is_main_series !== '1') continue;
  abilityData[row.identifier] = { name: names.get(row.id) ?? row.identifier, text: abilityText.get(Number(row.id))?.text ?? '' };
}

// Each species' default form.
const defaultForm = new Map(pokemon.filter((row) => row.is_default === '1').map((row) => [Number(row.species_id), row]));
const slots = new Map();
for (const row of pokemonAbilities) {
  const list = slots.get(row.pokemon_id) ?? [null, null, null];
  list[Number(row.slot) - 1] = identifier.get(row.ability_id) ?? null;
  slots.set(row.pokemon_id, list);
}
for (const entry of data.species) {
  const form = defaultForm.get(entry.id);
  entry.abilities = (form && slots.get(form.id)) ?? ['run-away', null, null];
}

// Moves.
const moveText = newest(moveFlavor, 'move_id', 'version_group_id');
for (const move of Object.values(data.moves)) move.text = moveText.get(move.id)?.text ?? '';

// Pokédex.
const versionName = new Map(versions.map((row) => [Number(row.id), row.identifier.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ')]));
const colourName = new Map(colors.map((row) => [row.id, row.identifier]));
const genus = new Map(speciesNames.filter((row) => row.local_language_id === ENGLISH).map((row) => [Number(row.pokemon_species_id), row.genus]));
const entriesBySpecies = new Map();
for (const row of speciesFlavor) {
  if (row.language_id !== ENGLISH) continue;
  const list = entriesBySpecies.get(Number(row.species_id)) ?? [];
  list.push({ v: Number(row.version_id), text: clean(row.flavor_text) });
  entriesBySpecies.set(Number(row.species_id), list);
}
const speciesInfo = new Map(speciesRows.map((row) => [Number(row.id), row]));
const dex = {};
for (const entry of data.species) {
  const form = defaultForm.get(entry.id);
  const info = speciesInfo.get(entry.id);
  // Newest first, without repeats: up to four of the games' entries.
  const seen = new Set();
  const entries = (entriesBySpecies.get(entry.id) ?? []).sort((a, b) => b.v - a.v).filter((e) => !seen.has(e.text) && seen.add(e.text)).slice(0, 4);
  dex[entry.id] = {
    genus: genus.get(entry.id) ?? '',
    height: form ? Number(form.height) / 10 : null, // metres
    weight: form ? Number(form.weight) / 10 : null, // kilograms
    colour: info ? colourName.get(info.color_id) ?? '' : '',
    entries: entries.map((e) => ({ game: versionName.get(e.v) ?? '', text: e.text })),
  };
}

await writeFile('src/data/species.json', JSON.stringify(data));
await writeFile('src/data/abilities.json', JSON.stringify(abilityData));
await mkdir('public/data', { recursive: true });
await writeFile('public/data/dex.json', JSON.stringify(dex));
console.log(`Abilities: ${Object.keys(abilityData).length}; species with abilities: ${data.species.filter((s) => s.abilities[0]).length}; moves with text: ${Object.values(data.moves).filter((m) => m.text).length}; dex entries: ${Object.values(dex).filter((d) => d.entries.length).length}`);

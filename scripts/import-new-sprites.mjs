// Pulls sprites for species newer than the pinned 1–1025 set (e.g. Gen 10) from PokeAPI as they are published.
// Species without a sprite stay hidden from play; once PokeAPI adds one, the next build includes it automatically.
// Network problems never fail the build: previously imported sprites are kept as they are.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spriteToPaths } from './sprite-paths.mjs';

const ROOT = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';
const manifest = JSON.parse(await readFile('src/data/species.json', 'utf8'));
const newer = manifest.species.filter((entry) => entry.id > 1025).map((entry) => entry.id);
const idsFile = 'src/data/sprite-extra-ids.json';
const known = existsSync(idsFile) ? JSON.parse(await readFile(idsFile, 'utf8')) : [];
const available = new Set(known);

await mkdir('src/data/sprite-code-extra', { recursive: true });
await mkdir('src/data/sprite-code-shiny-extra', { recursive: true });
for (const id of newer) {
  if (available.has(id) && existsSync(`src/data/sprite-code-extra/${id}.json`)) continue;
  try {
    const sprite = await spriteToPaths(`${ROOT}/${id}.png`);
    if (!sprite) { console.log(`No sprite yet for #${id}; it stays hidden.`); continue; }
    const shiny = await spriteToPaths(`${ROOT}/shiny/${id}.png`);
    await writeFile(`src/data/sprite-code-extra/${id}.json`, JSON.stringify(sprite));
    // Until a shiny sprite exists, reuse the normal one so shinies still have art.
    await writeFile(`src/data/sprite-code-shiny-extra/${id}.json`, JSON.stringify(shiny ?? sprite));
    available.add(id);
    console.log(`Imported sprite for #${id}${shiny ? ' (with shiny)' : ''}.`);
  } catch (error) {
    console.log(`Could not check #${id} (${error.message}); keeping current state.`);
  }
}
await writeFile(idsFile, `${JSON.stringify([...available].sort((a, b) => a - b))}\n`);
console.log(`${available.size} of ${newer.length} newer species have sprites.`);

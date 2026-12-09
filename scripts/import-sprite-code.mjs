import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { spriteToPaths } from './sprite-paths.mjs';

// Pin the source so a rebuild cannot silently change art.
const SOURCE_COMMIT = '97d1af6e69e0ca7b988526c1722d4e7f63ab5790';
const COUNT = 1025;
const shiny = process.argv.includes('--shiny');
const ROOT = `https://raw.githubusercontent.com/PokeAPI/sprites/${SOURCE_COMMIT}/sprites/pokemon${shiny ? '/shiny' : ''}`;
const OUTPUT = shiny ? 'src/data/sprite-code-shiny' : 'src/data/sprite-code';

const sprites = Array(COUNT);
let next = 1;
const workers = Array.from({ length: 16 }, async () => {
  while (next <= COUNT) {
    const id = next++;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { sprites[id - 1] = await spriteToPaths(`${ROOT}/${id}.png`); break; }
      catch (error) { if (attempt === 2) throw error; }
    }
    if (id % 100 === 0) console.log(`Converted ${id}/${COUNT}`);
  }
});
await Promise.all(workers);
await mkdir(OUTPUT, { recursive: true });
for (let start = 0; start < COUNT; start += 48) {
  const filename = `${OUTPUT}/${String(Math.floor(start / 48)).padStart(2, '0')}.json`;
  await writeFile(filename, JSON.stringify({ start: start + 1, sprites: sprites.slice(start, start + 48) }));
}
await writeFile(shiny ? 'src/data/sprite-code-shiny-source.txt' : 'src/data/sprite-code-source.txt', `https://github.com/PokeAPI/sprites/tree/${SOURCE_COMMIT}/sprites/pokemon${shiny ? '/shiny' : ''}\n`);
if (!shiny) await unlink('src/data/sprite-code.json').catch((error) => { if (error.code !== 'ENOENT') throw error; });
console.log(`Wrote ${COUNT} ${shiny ? 'shiny ' : ''}pixel-to-path sprites in 48-species source chunks`);

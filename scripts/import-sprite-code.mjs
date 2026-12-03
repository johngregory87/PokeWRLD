import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { PNG } from 'pngjs';

// Pin the source so a rebuild cannot silently change art.
const SOURCE_COMMIT = '97d1af6e69e0ca7b988526c1722d4e7f63ab5790';
const COUNT = 1025;
const shiny = process.argv.includes('--shiny');
const ROOT = `https://raw.githubusercontent.com/PokeAPI/sprites/${SOURCE_COMMIT}/sprites/pokemon${shiny ? '/shiny' : ''}`;
const OUTPUT = shiny ? 'src/data/sprite-code-shiny' : 'src/data/sprite-code';

async function fetchSprite(id) {
  const response = await fetch(`${ROOT}/${id}.png`);
  if (!response.ok) throw new Error(`Sprite ${id}: HTTP ${response.status}`);
  const png = PNG.sync.read(Buffer.from(await response.arrayBuffer()));
  const { width, height, data } = png;
  const grouped = new Map();
  const active = new Map();
  let minX = width, minY = height, maxX = 0, maxY = 0;
  const finish = (rect) => {
    if (!grouped.has(rect.colour)) grouped.set(rect.colour, []);
    grouped.get(rect.colour).push(`M${rect.x} ${rect.y}h${rect.width}v${rect.height}h-${rect.width}z`);
  };
  for (let y = 0; y < height; y++) {
    const row = new Map();
    for (let x = 0; x < width;) {
      const offset = (y * width + x) * 4;
      const alpha = data[offset + 3];
      if (alpha < 24) { x++; continue; }
      const colour = `#${[data[offset], data[offset+1], data[offset+2]].map((n) => n.toString(16).padStart(2, '0')).join('')}${alpha < 255 ? alpha.toString(16).padStart(2, '0') : ''}`;
      let end = x + 1;
      while (end < width) {
        const next = (y * width + end) * 4;
        if (data[next] !== data[offset] || data[next+1] !== data[offset+1] || data[next+2] !== data[offset+2] || data[next+3] !== alpha) break;
        end++;
      }
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, end);
      maxY = Math.max(maxY, y + 1);
      const key = `${x},${end-x},${colour}`;
      const existing = active.get(key);
      row.set(key, existing ? { ...existing, height: existing.height + 1 } : { x, y, width: end-x, height: 1, colour });
      x = end;
    }
    for (const [key, rect] of active) if (!row.has(key)) finish(rect);
    active.clear();
    for (const [key, rect] of row) active.set(key, rect);
  }
  for (const rect of active.values()) finish(rect);
  const pad = 3;
  const left = Math.max(0, minX - pad);
  const top = Math.max(0, minY - pad);
  return [width, height, [...grouped].map(([colour, paths]) => [colour, paths.join('')]), left, top, Math.min(width, maxX + pad) - left, Math.min(height, maxY + pad) - top];
}

const sprites = Array(COUNT);
let next = 1;
const workers = Array.from({ length: 16 }, async () => {
  while (next <= COUNT) {
    const id = next++;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { sprites[id - 1] = await fetchSprite(id); break; }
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

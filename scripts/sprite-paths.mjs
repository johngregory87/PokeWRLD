import { PNG } from 'pngjs';

/** Download a PNG sprite and convert it to compact per-colour SVG paths: [w, h, [[colour, path]], x, y, width, height]. Returns null on 404. */
export async function spriteToPaths(url) {
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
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


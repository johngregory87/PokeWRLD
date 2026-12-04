import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({ entryPoints: ['src/audio.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const encoded = Buffer.from(result.outputFiles[0].contents).toString('base64');
const { composePhrase, musicProfile } = await import(`data:text/javascript;base64,${encoded}`);

const biomes = ['grassland', 'meadow', 'forest', 'jungle', 'mountain', 'desert', 'swamp', 'tundra', 'savanna', 'river', 'coast', 'ocean'];
const venues = ['town', 'city', 'centre', 'shop', 'house', 'battle'];
const profiles = new Set();
for (const scene of [...biomes, ...venues]) {
  const profile = musicProfile(scene);
  assert.ok(profile.bpm > 0 && profile.scale.length >= 5, `Invalid ${scene} music profile`);
  profiles.add(JSON.stringify(profile));
  let seed = 179;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const phrases = Array.from({ length: 12 }, () => composePhrase(scene, random));
  assert.ok(new Set(phrases.map((phrase) => phrase.join(','))).size > 1, `${scene} melody never varies`);
  for (const phrase of phrases) {
    assert.equal(phrase.length, 16);
    assert.ok(phrase.some((note) => note !== null), `${scene} has a silent phrase`);
    for (const note of phrase) {
      if (note !== null) assert.ok(profile.scale.includes((note - profile.root) % 12), `${scene} has an out-of-scale note`);
    }
  }
}
assert.equal(profiles.size, biomes.length + venues.length, 'Scenes must have distinct music profiles');
console.log(`Audio: ${biomes.length} biomes, ${venues.length} other scenes, varied in-scale melodies.`);

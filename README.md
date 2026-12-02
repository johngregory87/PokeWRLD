# Pokéwrld

A top-down, code-drawn Three.js Pokémon exploration game. The world is generated from a seed and streams around the player. There are no imported image, model, texture, or audio files.

## Run

```sh
npm install
npm run dev
```

Open the local address printed by Vite. Use WASD or arrow keys to walk, hold Shift to run, and press E beside a building or trainer to interact. Party, Pokédex, and Settings are in the upper right. Track a species in the Pokédex for a direction and distance to its habitat; tracking also raises its encounter chance there and guarantees an appearance after repeated misses. Settings offer larger text, stronger interface contrast, reduced camera motion, and zoom. The Centre gives the water travel board. The game saves locally every ten seconds and when leaving the page; the Save button saves immediately. Export and Import back up or restore progress as a JSON file.

On a phone, use the direction pad, hold Run to move faster, and tap Talk / Enter near a building. The World / Save menu contains the seed and save controls. Browser saves are local to each device; use Export and Import to transfer progress between devices. The hosted preview is redeployed from this workspace as changes are made, rather than updating live on every local edit.

## What is playable

- Infinite seeded geography with large, softly blended grassland, meadow, forest, jungle, mountain, desert, swamp, tundra, and savanna regions. Rivers, lakes, coasts, and oceans cross the land; each broad region can contain several towns and rare cities.
- Step-based wild encounters in grass and water; species-specific damaging moves, turn-based items, capture, fleeing, experience, fainting, and Centre-based evolution choices.
- A pinned 1,028-species collection: 1,025 numbered National Pokédex species plus three officially announced preview species. Every entry has a reachable home habitat and an in-game coordinate hint.
- Shops, Centres, six-member parties, storage, healing, Pokémon sales, and one-off trainer trades.
- Generated low-poly scenery and people, with runtime-coded biome terrain, wall, roof, and sign textures, animated water, varied trees, rocks, cacti, and grass. 1,025 faithful pixel sprites are converted to SVG drawing paths in code, visible in battles and the paged Pokédex gallery. The three preview species use procedural portraits. No image files are shipped or requested at runtime.

This is a playable foundation. Battles use each species' imported damaging level-up moves plus Daze and Guard. Move PP and secondary effects are simplified. Evolution uses imported level, item, and trade triggers; the shop sells a general Evolution Item and a Link Cable so no other player is needed. Special evolution conditions remain simplified. Numbered species art comes from a pinned [PokéAPI sprites commit](https://github.com/PokeAPI/sprites/tree/97d1af6e69e0ca7b988526c1722d4e7f63ab5790/sprites/pokemon). The import script converts pixels to grouped SVG paths in 48-species code chunks. These are the source sprites' likenesses rather than hand-drawn approximations; their original sprite creators retain their rights. Browt, Pombon, and Gecqua are [officially announced](https://windswaves.pokemon.com/en-us/) but have no published sprites or National Pokédex numbers, so they use generated preview art and temporary game stats. The numbered roster comes from a pinned [PokéAPI data commit](https://github.com/PokeAPI/pokeapi/tree/a0bad27a1c9d97667a3e7f863f55a6a557b1d6cb/data/v2/csv).

## Checks

```sh
npm run check:world
npm run check:game
npm run build
```

`check:world` verifies deterministic generation, encounter coverage, generated portraits and guaranteed habitats for all 1,028 entries, moves, services in sampled settlements, bridge generation, and bounded caches after long travel. `check:game` verifies capture, storage overflow, habitat hints, level/item/trade evolution, battle actions, and faint recovery. The full roadmap is in [GAME_PLAN.md](GAME_PLAN.md).

# Pokéwrld

A top-down, code-drawn Three.js Pokémon exploration game. The world is generated from a seed and streams around the player. There are no imported image, model, texture, or audio files.

## Run

```sh
npm install
npm run dev
```

Open the local address printed by Vite. Use W or Up to move forward, S or Down to back up, and A/D or Left/Right to steer. Hold Shift to run while exploring, press 1–4 to use the matching battle move, or press R to leave a wild encounter. The outdoor camera follows behind the direction you face; the compass shows where north is on screen. Walk into any building's front door to enter its walkable interior. In a Poké Mart, approach the shopkeeper at the counter and press E or tap Talk to shop. In a Pokémon Centre, talk to the nurse at the counter to heal; use the PC to the right for party, storage, and sales. Houses have residents you can talk to. Wandering traders patrol town streets, pause regularly, and show their offers when you press E or tap Talk nearby. Walk south through the doorway to leave. Party, Pokédex, Settings, and Fish are in the upper right. Buy a ₽750 tracker from a Poké Mart, then track a species in the Pokédex for a direction and distance to its habitat. Tracking raises its encounter chance there and guarantees an appearance after repeated misses. Once that species appears, the tracker points to a new location if you do not catch it; catching it turns tracking off while keeping the purchased tracker. Settings offer larger text, stronger interface contrast, reduced camera motion, and zoom. Buy a ₽300 fishing rod from a Poké Mart, stand on land next to water, and press F or Fish. Each cast has a 70% chance to start a battle with one of six common water species. Buy a ₽1,000 raft to travel on water and encounter the full local water pool. The game saves locally every ten seconds and when leaving the page; the Save button saves immediately. Export and Import back up or restore progress as a JSON file.

The camera dips noticeably while walking and further while running, then eases back to its resting angle when you stop. Reduced Camera Motion keeps the resting angle fixed.

On a new game, Professor Oak lets you choose from the three first partner Pokémon in each of the ten generations in the pinned roster. Pick a generation, preview a Pokémon, then start with it. Starting another world keeps the current game intact until you choose and accept a starter. Existing saves continue normally.

On a phone, drag the virtual joystick to move and steer, hold Run to move faster, and tap Talk / Enter near a building. The World / Save menu contains the seed and save controls. Browser saves are local to each device; use Export and Import to transfer progress between devices. The hosted preview is redeployed from this workspace as changes are made, rather than updating live on every local edit. Audio starts after the first tap or key press, as required by mobile browsers. Settings has separate music and effects switches plus a volume control.

## What is playable

- Infinite seeded geography with large, softly blended grassland, meadow, forest, jungle, mountain, desert, swamp, tundra, and savanna regions. Rivers, lakes, coasts, and oceans cross the land; each broad region can contain several towns and rare cities. Bridges cross inland water, while open ocean requires a raft. Tiny sandy islands and NPC boats appear in the ocean at repeatable locations for each seed.
- Step-based wild encounters in grass and water; explicit common, uncommon, rare, very rare, legendary, and mythical appearance weights; and wild levels from two below to two above the highest-level party member. Evolved species enter the encounter pool only when that range reaches their evolution level, and never appear below it. Their Pokédex entry shows the party level needed to unlock them. Biomes modify which types appear most often, and tracking can boost or guarantee an eligible target in its current tracked region. Defeating wild Pokémon awards XP to the Pokémon that fought; Party and Centres show progress toward the next level, and available evolutions can be chosen from Party or a Centre. Poké Balls, Great Balls, and Ultra Balls have separate inventories and 1×, 1.5×, and 2× catch chances. Battles use all six imported base stats, a complete type chart, Speed and move priority, and each species' latest level-up moves. PP, status moves, stat stages, common conditions, recoil, drain, healing, multi-hit attacks, and several variable-power moves are implemented.
- Wild Pokémon from grass, water, and fishing can be shiny at a 1 in 4,096 rate, independently of species rarity. Starter offers can also be shiny at the same rate. Shiny Pokémon keep their colours and shiny status when caught, stored, saved, or evolved; the Pokédex records shiny sightings and catches by species.
- A pinned 1,028-species collection: 1,025 numbered National Pokédex species plus three officially announced preview species. Every entry has a reachable home habitat and an in-game coordinate hint.
- Spaced town and city buildings with readable outdoor Centre and Mart signs. Walkable, code-generated shop, Centre, and house interiors; six-member parties, storage, healing, Pokémon sales, and one-off trades with wandering town NPCs. Every purchasable shop item has a code-drawn illustration. Indoor position persists in saves.
- Generated low-poly scenery and people, with runtime-coded biome terrain, wall, roof, and sign textures, animated water, varied trees, rocks, cacti, and grass. Normal and shiny versions of 1,025 faithful pixel sprites are converted to SVG drawing paths in code, visible in battles and the paged Pokédex gallery. The three preview species use procedural portraits and generated shiny colours. No image files are shipped or requested at runtime.
- Web Audio music is synthesized at runtime for each biome, towns, cities, buildings, and battles. Melodies and rhythms are composed afresh every phrase while following each scene's scale and tempo. Footsteps, water movement, encounters, actions, and service sounds are synthesized too; no audio files are shipped.

This is a playable foundation. The pinned move import contains 938 moves, including status moves and their PP, accuracy, priority, ailments, stat changes, and other battle metadata. Some exceptional effects still need dedicated rules, especially moves requiring held items, abilities, weather, terrain, or multiple combatants; these may currently have no effect in the one-on-one battle system. Evolution uses imported level, item, and trade triggers; the shop sells a general Evolution Item and a Link Cable so no other player is needed. Special evolution conditions remain simplified. Numbered species art comes from a pinned [PokéAPI sprites commit](https://github.com/PokeAPI/sprites/tree/97d1af6e69e0ca7b988526c1722d4e7f63ab5790/sprites/pokemon), including its shiny directory. The import script converts pixels to grouped SVG paths in 48-species code chunks. These are the source sprites' likenesses rather than hand-drawn approximations; their original sprite creators retain their rights. Browt, Pombon, and Gecqua are [officially announced](https://windswaves.pokemon.com/en-us/) but have no published sprites or National Pokédex numbers, so they use generated preview art and temporary game stats. The numbered roster comes from a pinned [PokéAPI data commit](https://github.com/PokeAPI/pokeapi/tree/a0bad27a1c9d97667a3e7f863f55a6cb/data/v2/csv).

## Checks

```sh
npm run check:world
npm run check:game
npm run check:audio
npm run build
```

`check:world` verifies deterministic generation, encounter coverage, generated portraits and guaranteed habitats for all 1,028 entries, moves, services in sampled settlements, bridge generation, and bounded caches after long travel. `check:game` verifies capture, storage overflow, habitat hints, level/item/trade evolution, battle actions, and faint recovery. `check:audio` verifies distinct scene profiles and varied, in-scale melodies. The full roadmap is in [GAME_PLAN.md](GAME_PLAN.md).

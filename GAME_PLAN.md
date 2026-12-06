# Procedural Pokémon World — Game Plan

## Product goal

Build a browser game in Three.js where the player explores a seamless, effectively infinite, procedurally generated world, battles and catches wild Pokémon, and completes a Pokédex containing every official species in a pinned, versioned roster. The world includes countryside, towns, rare cities, rivers, lakes, and oceans. Everything visible is generated in code: no downloaded models, sprites, textures, or audio files.

**Core loop:** explore → enter tall grass or travel on water → encounter → battle or catch → heal and manage the party → trade or shop in settlements → explore for missing species.

The game is single player and saves locally. Every species in the selected roster must be obtainable without another player, time-limited events, or paid content. A roster version makes 100% completion a stable target even when new official species are later added.

## Player experience

- **View and movement:** top-down 3D with a camera that follows the player. Keyboard movement, a clear interaction key, and a small HUD for party, money, nearby place, and Pokédex progress.
- **World:** a shareable seed generates the same geography, paths, buildings, and encounter habitats at the same coordinates. Terrain and settlements appear as the player approaches and unload after they leave. Returning to a place reproduces it, while saved interactions remain changed.
- **Geography:** roughly 480-unit seeded land regions host several settlement cells. Grassland, meadow, forest, jungle, mountain, desert, swamp, tundra, and savanna regions meet along irregular mixed borders. Rivers, lakes, coasts, and oceans interrupt land regions. Roads connect settlements. Towns appear periodically; cities are substantially rarer and denser.
- **Encounters:** each step or distance interval in tall grass and traversable water rolls against a habitat encounter table, like FireRed. Normal ground and roads have no random encounters. Nearby species depend on biome, habitat, and rarity, with a visible in-game way to discover where missing species live.
- **Water travel:** Poké Marts sell a ₽300 fishing rod for shore encounters with a small common water pool and a reusable raft for ₽1,000. Fishing has a 70% bite chance; rafting allows travel across rivers, lakes, and oceans and opens the full local water encounter pool. Existing saves with water access retain it.
- **Battles:** menu-driven, turn-based wild battles with party switching, moves, items, fleeing, experience, fainting, and ball-based capture. The first version can use a compact move and status set, then expand toward full species and move coverage.
- **Collection:** caught species register in the Pokédex. Party size is six; surplus Pokémon go to storage. The Pokédex shows seen, caught, habitat clues, and completion against the selected roster version.
- **Settlements:** towns provide basic services. Rare cities have many buildings and NPCs, shops for Poké Balls and potions, a Pokémon Centre for healing and party/storage management, and roaming NPCs who pause regularly and offer deterministic trades. Centres also buy Pokémon for money, with safeguards against selling the player's last usable Pokémon.

## Technical shape

- **Stack:** TypeScript, Vite, Three.js, browser storage. Keep game rules separate from rendering so encounters, battles, and saves can be verified without a 3D scene.
- **Rendering:** code-built low-poly geometry and procedural colours/materials. Reuse geometry and materials; use instancing for repeated grass, trees, and other scenery. Three.js documents `InstancedMesh` for reducing draw calls when many objects share geometry and material.
- **World generation:** integer-coordinate chunks and a seed-based random generator. Generate large-scale regions first, then terrain, roads, settlements, and details. Adjacent chunks use world coordinates so borders line up. Reserve a safe spawn area with a nearby town and Centre.
- **Simulation:** fixed world seed for geography and encounter tables; a separate gameplay random stream for encounter rolls, battles, and captures. Persist only player state and changes to generated places, not every terrain chunk.
- **Content data:** a versioned species manifest containing IDs, names, types, base stats, evolutions, encounter habitats, rarity, and battle data. Creature appearances use generated shapes, colours, and markings derived from species definitions, with no external art. Data import and validation must catch missing species or unobtainable evolutions.
- **Persistence:** local save with schema version, world seed, player position, money, inventory, party, storage, Pokédex, NPC trades, and world changes. Include migration and backup/export before the save format becomes complex.
- **Performance:** keep a bounded ring of chunks around the player, dispose unloaded GPU resources, and avoid generating large areas in one frame. Test long travel across chunk boundaries and repeated settlement visits.

## Delivery milestones

### 1. Playable exploration slice

One seeded world with top-down movement, countryside, grass, coast, water, a road, one town, and one rare city. Chunk streaming is seamless; revisiting coordinates reproduces the same locations. All visuals are generated in code.

### 2. Encounter and capture slice

Grass and water encounters, a small representative species set, turn-based wild battle, capture, six-slot party, storage, healing, and a saved Pokédex. This is the first complete explore-and-catch loop.

### 3. Settlement economy

Generated buildings and NPCs, shops, potions, ball purchases, Centres, party management, selling, and deterministic trade offers. Money, inventory, trades, and caught Pokémon persist across reloads.

### 4. World and collection depth

More biomes, rivers and ocean travel, encounter balancing, habitat clues, evolutions, richer battles, and a validated path to obtain every species in the pinned official roster. Add content in batches while keeping earlier saves valid.

### 5. Completion and polish

Full roster coverage, collection completion screen, sound generated in code if desired, accessibility options, performance tuning, save export/import, and browser release checks.

## First milestone acceptance checks

1. A new game accepts or creates a world seed and starts beside a safe town.
2. Walking several minutes in any direction continuously generates terrain without visible seams or long pauses.
3. The same seed and coordinates always produce the same geography, roads, town, city, and buildings.
4. Grass and water are visually distinct from safe ground; water blocks entry until traversal is unlocked.
5. Leaving and returning to a town restores its layout; saving and reloading restores player location.
6. The game runs with no imported image, model, texture, or audio assets.

## Design rules to preserve throughout development

- Infinite geography, finite and achievable collection target.
- Every roster species has a documented solo-obtainable route, including evolutions and trades.
- Rare cities remain worth finding, but essential healing and balls are available without excessive travel.
- Generated encounters and NPC trades are repeatable from seed; battle outcomes still feel random.
- World generation cannot trap the player or place required services where they cannot be reached.

## Current decisions

- Camera: top-down 3D.
- Collection target: every official species, tracked by a pinned roster version.
- Visuals: procedural, low-poly, with no external art assets.
- Initial release: browser, single player, local save.

## Implementation status (2 December 2026)

The playable foundation now covers seeded chunk streaming, top-down travel, towns and rare cities, bridges and water travel, step-based grass/water encounters, battles and capture, shops, Centres, party/storage management, sales, NPC trades, local saves, and a pinned 1,028-entry roster with an encounter route for every entry. The roster has 1,025 numbered National Pokédex species plus Browt, Pombon, and Gecqua as provisional entries with placeholder game stats. Numbered Pokémon have faithful source sprites converted into code-only SVG paths, loaded in small chunks for the battle screen and paged Pokédex gallery. The three preview species use generated art until published sprites exist. The world graphics now use CanvasTextures generated from code for terrain, buildings, roofs, and signs, plus animated water, richer foliage, and lighting. See `README.md` for controls and checks.

Battles use imported level-up moves for each numbered species; R leaves a wild encounter. Evolution follows imported level, item, and trade triggers, with general Evolution Items and Link Cables available in shops. The Pokédex can track a species' habitat and guarantees an appearance after repeated missed encounters at that habitat. Settings provide larger text, contrast, reduced camera motion, and zoom. Move PP, secondary effects, and special evolution conditions are simplified. The world check samples 5,000 distant regions and verifies bounded generation caches; a browser check rendered terrain at coordinates 50,000, −50,000 and restored the original save. Longer continuous play checks and future roster updates remain.

## Visual redesign (6 December 2026)

The game mechanics, world generation, roster, saves and audio are unchanged. Everything you see was rebuilt: a perspective diorama camera with soft shadows and tilt-shift depth of field; half-tile terrain meshes with blended biome colours, relief and sloped shores; a stylised water shader with depth tint, foam and glints; instanced, wind-animated grass that bends around the trainer; biome-specific trees and props; detailed houses, Centres and Marts; rounder characters; furnished interiors (with a little added furniture collision that keeps every service reachable); and a new HUD, menu sheets and full-screen battle presentation with catch and faint animations. A Graphics setting (High / Low) trades detail for speed. Rendering code lives in `src/render/`, interface helpers in `src/ui.ts`.

## Living world update (6 December 2026)

Added three save slots and a trainer profile (name prompt, trainer card with distance and play time), a Bag screen, the party list on the left, and world/save options inside Settings. World generation gained ponds with waterfalls, east–west rivers, solid boulders/logs/hay bales/standing stones (placed on alternating tiles so they never wall the player in), stumps, berry bushes, town benches, wells and signposts. A day/night cycle (24 real minutes per day) and biome weather (rain, storms, snow, fog, sandstorms) drive lighting, particles and ambience. The music engine now plays chord progressions with pads, bass, arpeggios, drums, reverb and call-and-response melodies per scene. Older saves migrate into slot 1 and keep working.


Berry bushes are now rarer and harvestable (1–3 berries, regrowing after one in-game week; a berry heals 10% max HP in or out of battle). Nights are darker and the trainer carries a torch; nocturnal species (Ghost, Dark and a curated list) are three times as likely at night. Every town has a Bed & Breakfast and every city a Grand Hotel where sleeping until 07:00 heals the party, with a room laptop for PC storage. Cities are paved and built up with skyscrapers, apartments, offices and shopfronts, and have a Lucky Casino with slots and blackjack (both with a ~6% house edge, verified by simulation). The clock and weather now sit inside the place card.

Cities gained a Travel Agency (daily tickets to new random seeds, plus return trips to visited worlds; party, items and Pokédex carry over) and a Trade Centre with ten trainers whose offers are seeded per city and game day, resetting at midnight. Wandering-trader trades are now remembered per world.

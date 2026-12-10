# Pokéwrld

A top-down, code-drawn Three.js Pokémon exploration game. The world is generated from a seed and streams around the player. There are no imported image, model, texture, or audio files.

## Run

```sh
npm install
npm run dev
```

To play on your phone, run `npm run dev:phone` instead, connect the phone to the same Wi-Fi, and open the `Network:` address Vite prints (for example `http://192.168.1.20:5173`). Windows may ask to allow Node.js through the firewall the first time; allow it on private networks.

Open the local address printed by Vite. Your party sits behind the Party button (left of Bag on desktop, above Bag on phones): tap it to fold the list out, tap again or anywhere else to close it, and tap a Pokémon for the full Party screen. Inside buildings the camera turns with you, just like outdoors. New games start on High graphics with the button layout; Settings → Touch controls switches phones between that and a joystick. In the button layout, hold Walk on the left (slide your finger up to run, then pull it left to lock running on — handy for long crossings; tap Walk to stop) and use the ◀ ▶ buttons on the right to turn. The lock also lets go when a battle starts or a menu opens. With the joystick, hold Run to sprint, slide it right to lock running on, and tap it again to walk; tap the speech bubble that appears over a person or object to interact (desktop shows "Press E to …" instead). Use W or Up to move forward, S or Down to back up, and A/D or Left/Right to steer. Hold Shift to run while exploring, press 1–4 to use the matching battle move, or press R to leave a wild encounter. The outdoor camera follows behind the direction you face; the compass shows where north is on screen. Walk into any building's front door to enter its walkable interior. In a Poké Mart, approach the shopkeeper at the counter and press E or tap Talk to shop. In a Pokémon Centre, talk to the nurse at the counter to heal; use the PC to the right for party, storage, and sales. Houses have residents you can talk to. Wandering traders patrol town streets, pause regularly, and show their offers when you press E or tap Talk nearby. Walk south through the doorway to leave. Party, Pokédex and Settings are in the upper right; a Fish button joins them whenever you're close enough to water to cast. Buy a ₽5,000 tracker from a Poké Mart, then track a species in the Pokédex for a direction and distance to its habitat. Tracking raises its encounter chance there and guarantees an appearance after repeated misses. Once that species appears, the tracker points to a new location if you do not catch it; catching it turns tracking off while keeping the purchased tracker. Settings offer larger text, stronger interface contrast, reduced camera motion, and zoom. Buy a ₽300 fishing rod from a Poké Mart, stand on land within a couple of steps of water, and press F or Fish. Your trainer casts out and waits with the float in the water; after 2–8 seconds a fish bites — the float dips, ripples spread and a "!" pops up. Tap (or click) the ripples, or press F or E, within 2 seconds to reel it in and battle one of six common water species, or it gets away. Walking off or pressing F again reels the line in. Settings → Fishing → Simple makes every bite come after 2 seconds and reel itself in, no tapping needed. Buy a ₽1,000 raft to travel on water. Sailing is encounter-free until you put bait out: while afloat a Bait button appears (or press F). A berry on a short line is tied to the edge of the raft, and while it's in the water, paddling around draws wild Pokémon from the full local water pool, just like walking through tall grass. Tap Reel in (or F) to pull it back up; it's also reeled in when you land, and a Pokémon that takes it eats the bait, so toss more out afterwards. The game saves locally every ten seconds and when leaving the page; the Save button saves immediately. Export and Import back up or restore progress as a JSON file.

The camera follows behind the direction you face and dips lower while walking and further while running, then eases back when you stop. Reduced Motion keeps it steady and turns off interface animations. Trees and buildings that block your view of the trainer turn see-through around them.

On a new game, Professor Oak lets you choose from the three first partner Pokémon in each of the ten generations in the pinned roster. Pick a generation, preview a Pokémon, then start with it. Starting another world keeps the current game intact until you choose and accept a starter. Existing saves continue normally.

On a phone, drag the virtual joystick to move and steer, hold Run to move faster, and tap Talk near a person or trader. The World menu holds the seed and save controls. Browser saves are local to each device; use Export and Import to transfer progress between devices. Audio starts after the first tap or key press, as required by mobile browsers. Settings has separate music and effects switches, a volume control, camera zoom and a Graphics setting (High or Low).

## What is playable

- Infinite seeded geography with large, softly blended grassland, meadow, forest, jungle, mountain, desert, swamp, tundra, and savanna regions. Rivers, lakes, coasts, and oceans cross the land; each broad region can contain several towns and rare cities. Bridges cross inland water, while open ocean requires a raft. Tiny sandy islands and NPC boats appear in the ocean at repeatable locations for each seed.
- Step-based wild encounters in tall grass (water encounters come from fishing or bait thrown from a raft); explicit common, uncommon, rare, very rare, legendary, and mythical appearance weights; and wild levels from two below to two above the highest-level party member. Evolved species enter the encounter pool only when that range reaches their evolution level, and never appear below it. Their Pokédex entry shows the party level needed to unlock them. Biomes modify which types appear most often, and tracking can boost or guarantee an eligible target in its current tracked region. Defeating wild Pokémon awards XP to the Pokémon that fought; Party and Centres show progress toward the next level, and available evolutions can be chosen from Party or a Centre. Poké Balls, Great Balls, and Ultra Balls have separate inventories and 1×, 1.5×, and 2× catch chances. Battles use all six imported base stats, a complete type chart, Speed and move priority, and each species' latest level-up moves. PP, status moves, stat stages, common conditions, recoil, drain, healing, multi-hit attacks, and several variable-power moves are implemented.
- Wild Pokémon from grass, water, and fishing can be shiny at a 1 in 4,096 rate, independently of species rarity. Starter offers can also be shiny at the same rate. Shiny Pokémon keep their colours and shiny status when caught, stored, saved, or evolved; the Pokédex records shiny sightings and catches by species.
- A pinned 1,028-species collection: 1,025 numbered National Pokédex species plus three officially announced preview species. Every entry has a reachable home habitat and an in-game coordinate hint.
- Spaced town and city buildings with readable outdoor Centre and Mart signs. Walkable, code-generated shop, Centre, and house interiors; six-member parties, storage, healing, Pokémon sales, and one-off trades with wandering town NPCs. Every purchasable shop item has a code-drawn illustration. Indoor position persists in saves.
- A stylised diorama look, all generated in code: smooth terrain that blends biome colours and rolls into hills, valleys and snow-capped mountains (water always sits in the valleys, towns on level ground, and roads run up and over the hills), sloping shores with depth-tinted water, shoreline foam and glints, wind-swept tall grass that parts around the trainer, flowers, reeds, mushrooms and pebbles, biome-specific trees (broadleaf, pine, snowy pine, palm, acacia, willow, cactus), gabled houses with chimneys and window boxes, a domed Pokémon Centre and an awninged Poké Mart, bridges with railings, street lamps, soft shadows, drifting cloud shadows, and a tilt-shift depth-of-field pass. Furnished, lit interiors for Centres, Marts and homes. The Low graphics setting drops shadows, depth of field and some grass for slower devices.
- Web Audio music is synthesized at runtime for each biome, towns, cities, buildings, and battles. Melodies and rhythms are composed afresh every phrase while following each scene's scale and tempo. Footsteps, water movement, encounters, actions, and service sounds are synthesized too; no audio files are shipped.

This is a playable foundation. The pinned move import contains 938 moves, including status moves and their PP, accuracy, priority, ailments, stat changes, and other battle metadata. Some exceptional effects still need dedicated rules, especially moves requiring held items, abilities, weather, terrain, or multiple combatants; these may currently have no effect in the one-on-one battle system. Evolution uses imported level, item, and trade triggers; the shop sells a general Evolution Item and a Link Cable so no other player is needed. Special evolution conditions remain simplified. Numbered species art comes from a pinned [PokéAPI sprites commit](https://github.com/PokeAPI/sprites/tree/97d1af6e69e0ca7b988526c1722d4e7f63ab5790/sprites/pokemon), including its shiny directory. The import script converts pixels to grouped SVG paths in 48-species code chunks. These are the source sprites' likenesses rather than hand-drawn approximations; their original sprite creators retain their rights. The game now shows Pokémon using the higher-resolution Pokémon HOME renders from the same pinned commit (sprites/pokemon/other/home, normal and shiny for all 1,025 species), cropped and saved as 256px WebP images in public/sprites/home; the pixel sprite code remains as the fallback, and Browt, Pombon and Gecqua keep their generated art. Browt, Pombon, and Gecqua are [officially announced](https://windswaves.pokemon.com/en-us/) but have no published sprites or National Pokédex numbers, so they use generated preview art and temporary game stats. The numbered roster comes from a pinned [PokéAPI data commit](https://github.com/PokeAPI/pokeapi/tree/a0bad27a1c9d97667a3e7f863f55a6cb/data/v2/csv).

## Trainer, saves and the world

A new adventure starts by telling Professor Oak your name. There are three save slots: Settings lists them with each trainer's name, Pokédex count and play time, and lets you load, start a new game in, or delete a slot (overwriting or deleting asks you to tap twice). Settings also holds the world seed, New world, Save now, Export and Import. The Bag shows a trainer card — name, ID, Pokédex caught/seen, shiny count, money, distance travelled, play time and start date — above every item you own.

The world keeps its own clock: a full day passes in 24 real minutes, with sunrise, golden evenings and blue nights where windows and street lamps glow. Weather fronts drift across regions every few in-game hours and depend on the biome — rain, thunderstorms with lightning and rolling thunder, snow in the cold, fog in swamps and forests, sandstorms in deserts. Day, night and weather also tint battles. After dark the trainer carries a flickering torch that throws a warm beam onto the ground ahead, and Ghost, Dark and other nocturnal species (marked ☾ in the Pokédex) turn up about three times as often.

Beyond tall grass, rivers, lakes and the sea, the countryside has ponds (some fed by waterfalls), a second set of east–west rivers, boulders, fallen logs, hay bales and standing stones you have to walk around, plus stumps and berry bushes. Berry bushes are uncommon: press E beside one to pick 1–3 berries, after which it stays bare for one in-game week. A berry restores 10% of a Pokémon's maximum HP — feed one from the Party screen, or use one from the Bag tab in battle (it takes your turn). Towns have benches, a well and signposts on each road in.

Towns are fewer and further apart than before, with more wilderness (and room to camp) in between, and they no longer all share one crossroads. Each town is one of four plans: a classic crossroads, a village green ringed by a street with a well, trees and footpaths in the middle, a high street with one or two back lanes, or a staggered crossroads where the north and south roads meet the main street at different points (the roads bend in to meet it). Cities are either a grid of avenues or a grand central square ringed by a boulevard. About a third of towns have a stream running through them, ending in a pond either side, with wooden bridges where the streets cross. Around half have a stone church with a bell tower and spire beside a churchyard of headstones and a yew; inside, a vicar by the altar has a word for visitors, under stained-glass windows. Some towns have a windmill out in the fields, its sails turning. Benches face the streets and lamps line them. If an older save leaves you standing somewhere that's now a wall or a stream, you're moved to the nearest clear spot. Town buildings face a street, each with its own garden path out to it. Every town has a Bed & Breakfast and every city a Grand Hotel. Pay at reception (₽120 at a B&B, ₽300 at a hotel) to sleep until 7 a.m. and wake with your party fully healed; the room's laptop opens your PC storage. Cities are paved, lined with street trees and lamps, and built up with glass skyscrapers, apartment blocks, offices and shopfronts whose windows light up at night. Each city also has the Lucky Casino: a slot machine (bets ₽20–₽250, three of a kind pays up to ×50, any two ×1.5) and a blackjack table (dealer stands on 17, blackjack pays 3 to 2). Both keep a small house edge, so you'll lose over time on average.

Cities also have a Travel Agency and a Trade Centre. The agency flies you to any town or city you've discovered (anywhere on your map). It lists them nearest first, with their distance and direction, and the fare rises with distance (from ₽200). You arrive outside that town's Pokémon Centre. You can't fly while your tent is pitched. At the Trade Centre ten trainers offer one trade each — they want Pokémon from the surrounding routes and offer species from far-off regions. The line-up is different in every city and changes at midnight. You hand over your lowest-level non-shiny copy, from storage first, and receive the new Pokémon at the same level.

Music is synthesised live: each place has its own key, tempo, chord progression, instruments and drum style, with melodies that answer each other and a softer mood at night.

## Interface

The HUD shows where you are, with the time and weather in the same card (it turns dark blue at night) and your party listed beneath (tap it for the Party screen), money, balls and Pokédex count, a compass, and a floating prompt above the trainer when someone can be talked to. Menus are themed sheets: Bag (trainer card and items), Party (moves, XP, evolution), Pokédex (search, silhouettes for species you have not seen, base stats, tracking), Poké Mart, Pokémon Centre and PC, hotel and B&B reception, the casino, wandering traders, and Settings. Battles are full screen with a painted backdrop for the biome or water, animated entrances, hits, faints and ball throws, and Fight / Bag / Party / Run tabs.

## Checks

```sh
npm run check:world
npm run check:game
npm run check:audio
npm run build
```

`check:world` verifies deterministic generation, encounter coverage, generated portraits and guaranteed habitats for all 1,028 entries, moves, services in sampled settlements, bridge generation, and bounded caches after long travel. `check:game` verifies capture, storage overflow, habitat hints, level/item/trade evolution, battle actions, and faint recovery. `check:audio` verifies distinct scene profiles and varied, in-scale melodies. The full roadmap is in [GAME_PLAN.md](GAME_PLAN.md).

### Newer species (Gen 10)

Sprites for #1–1025 come from a pinned PokeAPI snapshot. Species added after that (currently the three Gen 10 starters, Browt, Pombon and Gecqua) stay out of the starter picker, Pokédex, wild encounters and trades until PokeAPI publishes a sprite for them. Every deploy runs `npm run import:new-sprites` first, which checks PokeAPI and imports any new sprites, so they join the game automatically once art exists. You can run the same command locally.

### Camping

Poké Marts sell a ₽1,800 Camping Kit. Use it from the Bag out in the wild to pitch a tent with a campfire, a camping chair and a folding table. Tents need open ground: never inside a town or city, on a road or bridge, in water, right beside a windmill, or on top of trees and rocks (the game looks for a clear spot ahead of you, then all around). Pitching in tall grass tramples it flat around the camp, and no wild Pokémon jump out there. On sloping ground the camp levels a small terrace into the hillside; only really steep slopes are refused. Sit in the chair by pressing E beside it. Inside the tent the camp bed lets you sleep until morning, doze until evening or nap, and the rest table slowly heals your party (the tent is lit by lanterns, so it stays cosy after dark): 1 HP per Pokémon every 30 seconds, only while you stay in the tent with the game open and in focus, and never reviving fainted Pokémon. You can wander up to 80 steps from camp; beyond that you're stopped and asked to go back and pack up (tap the backpack left by the tent door — it packs away the tent, chair, table and fire). While the tent is off-screen a tent marker on the screen edge points back to it. If your whole party faints while your tent is pitched, you wake up inside it rather than back at Firstfield, with every Pokémon revived to half its HP.

### Developer tools

Settings → Developer tools opens with PIN 4224. It can add money, items and key items, spawn any Pokémon at any level (optionally shiny) into the party, start a wild battle with a chosen species, heal or hurt the party, level the party up, set the time and weather, and mark the whole Pokédex as seen. It locks again when the page reloads.

## World map (preview)

Press **M** or tap **Map** to open a map of everywhere you've been. It starts as blank parchment and fills in as you explore: about 30 steps around you is revealed as you travel, drawn a pixel per tile with hill shading, snowy peaks, water, roads and buildings. Towns (yellow) and cities (red) you've found are labelled, your camp is marked with a green tent, and a blue arrow shows where you are and which way you're facing. Drag to move around, pinch or scroll (or use + and −) to zoom, and "Centre on me" to jump back. Exploration is saved separately for each world you travel to.

## Gyms and badges (preview)

Every city has a **Pokémon Gym** (the arched hall with a Poké Ball emblem and a "Pokémon Gym" sign). Each gym specialises in one of the 18 types, picked per city and world, and its arena is tinted in that type's colour. Inside, two gym trainers stand along the court and the Gym Leader waits on a dais at the back: walk up to any of them to see their line-up and challenge them.

Trainer battles work like wild battles, except you can't catch their Pokémon or run away, and they send out their whole team one after another. Each of their Pokémon gives 1.5× the usual XP, and winning pays prize money (10% more for every badge you hold). Beat a Gym Leader to earn their badge — Ember, Tide, Bloom, Volt and so on — which opens your badge case. You can take on gyms in any order: gym teams scale with how many badges you already have (level 13 for your first, about 8 levels higher for each badge after). Your badges show in the Bag (tap them for the full badge case). Beaten trainers and leaders can be rematched, but rematches don't pay. If your team is wiped out in a gym, you're sent back to Firstfield (or your tent) as usual.

## Route trainers (preview)

About one in three stretches of countryside has a trainer — a Youngster, Lass, Hiker, Fisher, Ace Trainer and so on — standing three steps off a road looking across it, or, away from the roads, on the highest ground around. They look left and right every few seconds; walk into their line of sight within about five steps and a "!" pops up over their head, they turn to face you and the battle starts. You can also walk up and press E (or tap) to challenge them. Their teams lean towards the local biome's type (Bug in forests, Rock on mountains, Water by rivers and the coast…) and sit around your strongest Pokémon's level. Beaten trainers stay put and just chat. They won't ambush you while you're rafting, fishing, sitting, in a menu or if your whole team has fainted, and there's a short breather after each battle.

## Weather, time and place (preview)

Who turns up now depends on the conditions, and the place card tells you when something's changed (only while you're somewhere wild Pokémon live):

- **Rain** — Water types come ashore into the tall grass (2.5× as likely). **Storms** bring Electric types too.
- **Snow** — Ice types (3×). **Sandstorms** — Ground and Rock types. **Fog** — Ghost and Psychic types.
- **Sunny middays** (11:00–16:00, clear skies) — Fire and Grass types (1.6×).
- **Night** — Ghost and Dark types (2×), on top of the existing nocturnal Pokémon.
- **Dawn** (05:00–07:00) — rare and very rare Pokémon are 3× as likely, and a couple of rare visitors drop by.
- **Churchyards after dark** — walk among the graves at night and only Ghost types appear, even without tall grass.
- **Snowy peaks** — above the snowline, Ice types roam the open ground as well as the grass.

Two visiting species of each favoured type join the local mix, so you'll see Pokémon that don't normally live there.

## Townsfolk quests (preview)

About three in five house residents now have a name and a favour to ask (knock on doors in towns):

- **Show me a Pokémon** — they'd love to see a Pokémon of a certain type. Catch one (party or storage counts) and come back.
- **Delivery** — take a parcel to a named resident of a house in a nearby town or city, and hand it over there.
- **Lost Pokémon** — their Pokémon ran off into the countryside near town. It's out there hopping about in the grass (you'll see it); walk up and pick it up, then take it home.

You can have three quests at a time. Quest destinations show on the map as purple diamonds, even in places you haven't explored yet, and the Bag has a Quests list (tap "quests in progress"). Rewards are money plus Poké Balls, Great Balls, Potions or Berries — deliveries pay more the further you go. Each resident's quest can only be done once per world.

## Hidden items (preview)

About half of every 32×32 stretch of countryside hides an item, marked by a small twinkling glint on the ground. Walk up and press E (or tap) to pick it up. Low ground has Poké Balls, Potions, Berries and the odd Great Ball or Nugget (₽500); hills add Evolution Items; mountain tops (above the treeline) always have something good — Ultra Balls, Great Balls, Evolution Items or a Big Nugget (₽2,000). Each item can be picked up once per world.

## Landmarks (preview)

Out in the wilds, one in about every 288×288 area has a landmark, standing on a levelled clearing with a dirt path to its door. They show on the map (brown squares) once you've explored near them.

- **Caves** in mountains and tundra: a rocky outcrop with a dark mouth. Inside is a dim cavern of stalagmites and glowing crystals, lit by a few lanterns, and it's full of wild Pokémon — Rock, Ground, Poison, Dark and Steel types — that jump out as you walk around.
- **Ancient ruins** in deserts, savanna, jungle and grassland: broken columns and an archway leading down to a torch-lit temple chamber with glyph walls and a statue. Psychic, Ghost and Rock types live inside.
- **Lighthouses** on the coast: a red-and-white striped tower whose lamp glows at night, with the keeper's room at the bottom (talk to the keeper). Around a lighthouse, Electric, Flying and Water types are more common.

Each landmark has its own music.

## Legendary Pokémon (preview)

Legendary and mythical Pokémon each live at one special spot, and only show up under the right conditions:

- **Mountain summits** — a big pale-blue shimmer on some of the highest peaks. Walk into it to meet an Ice, Flying or Dragon legendary.
- **Ancient ruins** — inspect the statue at the back of the temple (about a third hold a Psychic or Ghost legendary).
- **Caves** — touch the great crystal at the back (about a third hold a Rock, Steel, Ice or Ground legendary).
- **Lighthouses in a storm** — talk to the keeper while a storm rages and an Electric legendary circles the lamp.
- **Churchyards at midnight** — walk among the graves between 23:00 and 01:00 (some churches) and a Ghost or Dark legendary rises.
- **The open sea at night** — far from Firstfield, a bait dangled off your raft on the ocean at night can draw a Water legendary.

Legendaries are tough — around 8 levels above your strongest Pokémon (at least level 35) and hard to catch. Catch one and it's yours for good; knock it out and it flees, returning the next day. Run away and it stays put.

## Abilities and held items (preview)

Every Pokémon now has an **ability** (shown on its Party card — hover or long-press for what it does), a classic one suited to its type: Blaze, Torrent, Overgrow and Swarm power up moves of that type at low HP; Static, Poison Point, Rough Skin and Cute Charm punish physical attackers; Sturdy survives a knockout blow from full HP; Levitate dodges Ground moves; Intimidate lowers the foe's Attack on entry; Thick Fat halves Fire and Ice damage; Solid Rock softens super-effective hits; Clear Body blocks stat drops; Magic Guard ignores poison, burn, seeding and recoil; Guts powers up when statused; Keen Eye can't have accuracy lowered; Adaptability makes same-type moves 2× instead of 1.5×. Wild and trainer Pokémon have abilities too.

Pokémon can also **hold an item** (pick it from the dropdown on the Party screen; anything it was holding goes back in the bag): Oran Berry (heals a quarter at half HP, used up), Leftovers (a little HP every turn), Quick Claw (sometimes moves first), Focus Sash (survives a knockout from full HP, used up), Lucky Egg (1.5× XP), and a type booster for each type (+20%, e.g. Charcoal for Fire). Poké Marts sell the basics plus two type boosters each; hills and mountain tops hide held items; and each Gym Leader gives you their type's booster with the badge. Gym Leaders' aces hold boosters too, and some route trainers carry an Oran Berry.

## A FireRed-style start (preview)

Firstfield now has **your house** and **Professor Oak's lab** (the white building with the blue roof). A new game starts at home with no Pokémon. The Pokédex and Map buttons stay hidden until Oak gives them to you. Mum is in the kitchen: before you have a Pokémon she points you to the lab, and afterwards she heals your team. In the lab, talk to Oak at his table of three Poké Balls to choose your partner (any generation). He also gives you the Pokédex and Town Map. If you try to leave Firstfield without a Pokémon, Oak stops you ("Wait! Don't go out!") and walks you back to his lab.

**Developer tools → Wild encounters** turns grass, cave and bait encounters off (or back on) for testing. Fishing, trainers and legendaries still work.

## Trainers: you challenge them, once each (preview)

Route trainers no longer spot you and force a battle. Walk up to one (they turn to face you) and press talk to challenge them. Every trainer, including Gym trainers and Gym Leaders, can only be beaten once. After that they just chat. Trainer teams follow the same levels as wild Pokémon: within two levels of your strongest Pokémon, and only species you could meet in the wild at that level (no level-7 Charizards). A Gym Leader's ace sits at the top of that range, and leaders bring more Pokémon as your badge count grows.

## Nuggets (preview)

Nuggets and Big Nuggets are now rare finds (only a few percent of hidden items, most likely on high ground). They go in your Bag instead of turning straight into money. Sell them at any Poké Mart: a Nugget is worth ₽5,000 and a Big Nugget ₽20,000.

## Town and city names (preview)

Settlement names now combine about 100 first halves with 50 endings, so there are thousands of combinations. A few styles add variety: "Little …", "… Bay", and cities called "… City". Towns within a few regions of each other never share a name. Firstfield is still home.

## Battle mechanics (preview)

Battles now follow the main-series games:
- **Damage** uses the Gen 5+ formula, step by step with the games' rounding: level, power, Attack/Defense, a critical hit (×1.5), the 85–100% random roll, STAB (×1.5), type effectiveness (×0, ¼, ½, 2 or 4), burn (halves physical damage), then abilities and held items.
- **Stats** use the real formulas, and every new Pokémon has its own IVs (0–31). Older Pokémon count as average (15s).
- **Critical hits** use the Gen 7 odds: 1 in 24, 1 in 8 for high-crit moves, 1 in 2 with Focus Energy. Crits ignore your own stat drops and the target's defence boosts.
- **Messages** say "It's super effective!", "It's not very effective…", "A critical hit!" and "It's a one-hit KO!".
- **Two-turn moves** (Solar Beam, Sky Attack, Fly, Dig, Dive, Phantom Force…) charge for a turn first. Fly, Dig, Dive and the like can't be hit while the user is hidden. Hyper Beam, Giga Impact and the like need a turn to recharge. Self-Destruct and Explosion knock out the user.
- **Other details**: speed ties are a coin flip, Protect gets less reliable when used in a row, one-hit KO moves have 30% + level-difference accuracy, burn does 1/16 per turn, and confusion self-hits use the real 40-power hit.
- **Strong species don't appear early.** Powerful Pokémon (by base stat total), and stone or trade evolutions, now have a minimum level before they turn up in the wild or on trainers' teams. So there are no level-8 Honchkrow, Flareon or Aerodactyl.
- **Natures**: every Pokémon has one of the 25 natures, which raises one stat by 10% and lowers another. It's shown on the Party card, with the raised stat in red and the lowered one in blue on the stat line. Pokémon from older saves get a fixed nature and IVs of their own.
- **Effort values**: beating a Pokémon gives the winner that species' real EV yield (e.g. Pidgey gives 1 Speed), up to 252 per stat and 510 in all. Every 4 EVs adds a stat point at level 100. Over time your trained Pokémon outgrow wild ones of the same level, just like in the games.
- **Experience** uses the Gen 5 formula: each species' base experience yield, scaled by the level gap, so beating stronger Pokémon gives more XP and outlevelled ones give less. Trainers' Pokémon give 1.5×. Every species uses its real experience group (Fast, Medium Fast, Medium Slow, Slow, Erratic or Fluctuating).
- **Trainer AI**: wild Pokémon still pick moves at random, but trainers think. They go for knockouts, favour super-effective and same-type moves, skip moves that can't work (e.g. a status move on a Pokémon that already has one), and only heal or boost when it makes sense. Gym Leaders are the most consistent.


## Itemfinder (preview)

Hidden items only sparkle, and can only be picked up, once you own an **Itemfinder**. Poké Marts sell it for ₽750. It's a key item, so you buy it once and it shows in your Bag. Legendary summit auras still appear without it.

## Where Water Pokémon live (preview)

Pokémon that only live in water (fish, jellyfish, shellfish, sea creatures: Magikarp, Tentacool, Goldeen, Horsea, Lapras, Wailmer and so on) are only met in water. Water types that also live on land, such as Squirtle, Psyduck, Golduck, Poliwag and Mudkip, can turn up in grass as well as in water. The split comes from each species' egg groups (Water 2 and Water 3 are the water-only kinds), plus a few hand-checked fixes. The battle background now shows where you are, so grass encounters always get the grass scene, and fishing and surfing get the water scene.

## Sending Pokémon to Professor Oak (preview)

You don't sell Pokémon any more. From any Pokémon Centre PC you can **send a Pokémon to Professor Oak** for his research, and he pays you a research grant for it. Rarer, stronger and shiny Pokémon earn more. Tap twice to confirm, because sent Pokémon stay at his lab for good. Anything they were holding goes back in your Bag. Oak explains all this when he gives you your first Pokémon, and reminds you when you talk to him later.

## Party order (preview)

On the Party screen, each Pokémon has a **Make lead** button and arrows to move it one place left or right, so you can reorder your team at any time outside battle. Your lead is the first Pokémon that can still battle. Wild Pokémon and trainers now match the level of your strongest Pokémon that **can still battle**, so if your level-20 ace faints, encounters drop to suit the rest of your team until it's healed.

## Town discovery and wild starters (preview)

The first time you walk into a town or city, a banner shows "**Red discovered Ashford!**" (with your trainer name). Starter Pokémon and their evolutions (Bulbasaur, Charmander, Squirtle and every other generation's starters) don't appear in the wild until you've discovered **5 towns or cities beyond Firstfield**. The banner tells you when they start turning up. Saves from before this count the towns already on their map.

## Pokémon cries (preview)

Every Pokémon has its real cry, from the [PokeAPI cries](https://github.com/PokeAPI/cries) collection, converted to small MP3s in `public/cries/` (`latest/` and `legacy/`). You hear a wild Pokémon's cry when it appears, a trainer's next Pokémon as it's sent out, and your own Pokémon as it enters battle. Fainting Pokémon give a lower, slower cry. Tap a portrait on the Party screen to hear it. **Settings → Pokémon cries** switches between Modern (latest games), Retro (the original sound chip; Gen 1–5, with newer Pokémon using modern) and Off. Cries follow the sound-effects volume.

## Real abilities (preview)

Every Pokémon now has one of its species' **real abilities** from PokeAPI. Pikachu has Static, or rarely its hidden ability Lightning Rod. A Pokémon gets one of its species' regular abilities, or its **hidden ability 1 time in 20** (marked "Hidden" on the Party card). It keeps that slot when it evolves, so a hidden-ability Charmander becomes a Solar Power Charizard. Pokémon from older saves get a fixed regular ability. Hover or long-press an ability for its in-game description. `scripts/import-extras.mjs` pulls in the ability data.

About 130 abilities work in battle (`ACTIVE_ABILITIES` in `src/abilities.ts`):
- **Power**: Technician, Huge Power, Adaptability, Pixilate, Sheer Force, Tough Claws, Strong Jaw, Iron Fist, Sniper and more.
- **Defence**: Multiscale, Filter, Thick Fat, Fur Coat, Fluffy and more.
- **Immunities and absorbing**: Levitate, Volt/Water Absorb, Lightning Rod, Storm Drain, Flash Fire, Sap Sipper, Wonder Guard, Soundproof and more.
- **Status protection**: Insomnia, Limber, Immunity, Own Tempo, Inner Focus, Shield Dust and more.
- **Contact effects**: Static, Flame Body, Effect Spore, Rough Skin, Poison Point and more.
- **Stat abilities**: Intimidate, Clear Body, Defiant, Competitive, Contrary, Simple, Speed Boost, Moxie, Justified and more.
- **Turn order and other**: Prankster, Gale Wings, Triage, No Guard, Compound Eyes, Skill Link, Serene Grace, Regenerator, Natural Cure, Poison Heal, Shed Skin, Pressure, and Pickup (sometimes finds an item after a wild battle).

The rest, mostly abilities that need weather, double battles or held items the game doesn't have, show their description with a note that they have no effect in battle yet.

## Pokédex entries (preview)

Selecting a Pokémon in the Pokédex plays its cry and shows its **category** (e.g. "Lizard"), **height**, **weight** and **colour**. For Pokémon you've caught, it also shows their **abilities** (hidden one marked) and their **Pokédex entry** from the games. "Another entry" cycles through up to four entries from different games. Unseen Pokémon stay silhouettes, and seen-but-not-caught ones show the basics only. The data comes from PokeAPI via `scripts/import-extras.mjs` into `public/data/dex.json`, which loads the first time you open the Pokédex.

## Move descriptions (preview)

Every move has its in-game description (from PokeAPI). In battle, tap the **ⓘ** on a move to show it in the text box. The box also shows the move's category, power, accuracy, PP and added effects: flinch chance, draining, recoil, priority, multi-hits, high critical-hit ratio and status chances. On the Party screen, tap a move to see the same (or hover on a computer). **Flinching** now works too: moves like Fake Out, Bite and Headbutt can make the target flinch if the user moves first. Inner Focus prevents it, and Stench and Serene Grace add to it. Moves changed by an ability (e.g. Pixilate) show their new type.


## Ball Return (preview)

A **Ball Return** (₽800 at Poké Marts, a one-time key item) sometimes gives you back a ball when a wild Pokémon breaks free: 1 in 5 for a Poké Ball, 1 in 7 for a Great Ball and 1 in 12 for an Ultra Ball. The Pokémon Tracker now costs ₽5,000 and the Itemfinder ₽750.

## Battle fixes, move learning and Pokémon Centres (preview)

- **Damage was being applied twice.** The battle text showed the right number, but double that came off the Pokémon's HP, which is why battles ended so quickly and one-hit KOs were common. Each hit now comes off once.
- **Wild levels**: wild Pokémon are now always 1–3 levels below your strongest Pokémon that can still battle (never below level 2). Trainers still match your level, within two either side.
- **Learning moves**: your Pokémon now remember their own four moves. When one reaches a level where it learns a new move, it learns it straight away if it has a free slot. If it already knows four, a screen asks which move to forget (each shows its description), or you can choose not to learn it, just like the games. Evolving can teach moves too. Wild Pokémon still know the last four moves they learned.
- **Whiting out**: if your whole party faints, you wake up at the last Pokémon Centre where the nurse healed you, fully healed. With a tent pitched you still wake in your tent, and before you've used any Centre you wake in Firstfield.

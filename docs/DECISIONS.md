# Decisions

Judgement calls made while building Phase 1, so they can be reviewed instead of asked about.

## Setup

- **Repo.** No existing repo fit; Greg chose a new private repo `onlygreg/rank-and-file`. The session could not create repos, so Greg creates it and the work is pushed there.
- **Versions.** Phaser 4.2.1 (current stable), Vite 8, Vitest 5, TypeScript 7.
- **Vite base path** is `./` (relative). It works on GitHub Pages under any repo name, from `file://`, and inside Capacitor with no change.
- **PWA.** `public/manifest.webmanifest` + an SVG icon (the only non-code asset; it is vector and app chrome, not game art). No service worker yet: offline caching would make testing new Pages builds on the phone confusing.
- **Milestone commits.** The sim was written in one pass covering M1–M4 mechanics (they share the same tick loop), then verified and committed milestone by milestone.

## Field and coordinates

- Field is 8 × 44 cells. Each Bastion zone is 2 cells deep at either end; formation rows are the 10 rows directly in front (bottom player: y 2–12; top player mirrored, y 32–42). Front lines start 20 cells apart, so first contact is about 6–7 s after a spawn.
- The top player's grid is a 180° rotation of the bottom player's (their column 0 is on their left as they face down).
- **Enemy tab** shows the enemy's last spawned formation as it stands on the battlefield facing you: their front row at the bottom, columns mirrored.
- Distances: ranges are edge to edge (center distance − both radii). The **search box** is measured on centers in the unit's own forward frame. Detection/aura radii are plain circles on centers.
- Units are clamped inside the field and cannot walk into either Bastion zone.

## Combat

- **Hits are resolved instantly** in the sim (hitscan). Projectiles are visual only. Exception: Soot Sapper's charge (1 s fuse) and spore clouds are real delayed/area effects.
- Damage formula order: `base × (1 + 0.1·Attack) × hero 1.5 × Triad 1.08 × ability mults (Wind-Up, Backstab, Ambush, Lament) × type multiplier × taken mults (Hunter's Mark, Searchlight light, Brace) − armour`, min 0. Splash falloff multiplies before armour.
- **Brace** "first 4 s of combat" starts at the unit's first attack or first time it is hit.
- **Wind-Up** counts shots per unit; every 4th is double. **Backstab** applies when the target is currently attacking someone other than the Hushblade.
- **Soot Sapper**: its attack does no immediate damage; it plants the charge (90 to the target + 40 splash r1 after 1 s). If the target dies, the charge blows where it last was.
- **Splash** never hits allies; it ignores cloak. Pulse (Canopy Whale) and cleave (Mourning Giant) deal full damage to everything in their radius.
- **Mourning Giant cleave** = enemies within 1 cell of its target (and in reach) take full damage.
- **Several attacks per tick**: the cooldown loop fires as many attacks as fit in a tick (capped at 64 per tick). Attacks faster than 0.12 s are drawn as a continuous beam.
- **Bastion attacks**: a unit attacks the enemy Bastion when it has no unit target and the Bastion face is within its range. Bastion = Heavy, armour 1. Units prefer enemy units over the Bastion.
- **Turret** targets the nearest visible enemy within 5 cells of its face.
- **Stalemate**: contact time between two enemies is accumulated (fighting or body-blocking). "Can't hurt" means 0 damage per hit after all known mults both ways and no on-hit effect (bleed, mark, Sapper charge, Nightfall stun) and/or the target is invisible to it. After 3 s the pair is ignored for the rest of their lives.
- **Blocking**: enemy bodies in the same layer push each other apart fully; allies only soft-separate (20% overlap allowed, stationary units yield less) so back rows flow past a stopped front line.
- **Stomp** fires when any enemy ground unit is within 1.5 cells and the 5 s cooldown is ready (first stomp ready after 2.5 s).
- **Truffle Hound Pounce** needs a cloaked ground enemy inside its own detection radius and within 3 cells (edge); it lands next to the target and attacks it.
- **Ashmoth Drawn to Light** looks for enemy detector units within 6 cells (circle) first; detectors still count while snuffed.
- **Leash**: "ally ahead" = nearest allied unit with an attack that is further forward (any lane, within 4 cells sideways). Supports drift gently toward that ally's lane.
- Healers pick the ally with the most missing HP (ties by id). Heals are per tick (10 HP/s).

## Stealth

- Gloam units spawn cloaked. Attacking (or healing/casting) breaks cloak; passive auras do not.
- Re-veil timer = 4 s since the last attack or hit. For permanently cloaked Gloam (Hushblade) Re-veil only re-arms Ambush Strike.
- Ambush Strike / Nightfall require the matching Resonance level at the time of the attack.
- A Lamp Snuffer that is snuffing at least one detector is revealed for the next aura pass. A snuffed Truffle Hound can't pounce.
- Spore Burst and Sporelobber clouds are reveal zones owned by the side that created them.

## Economy and waves

- Wave 1 spawns at 20 s; then every 20 s. Income `100 + 8 × wave` is paid at each spawn (plus invest and Beacon).
- **Tech** "from wave 3 / wave 7" = can be bought once the wave about to spawn is wave 3 / 7, so the new tier can be fielded that wave.
- **Beacon**: counts all living units in the circle at 5 Hz. The side with more units accumulates time (reset when it loses the lead); 4 s captures. The holder keeps it until the other side captures.
- **Unit cap**: cards spawn front rows first, so the back rows are the ones skipped; the HUD and grid show skipped cards. Sprouts count toward living units.
- **Selling a hero** removes the living hero body too (it is tied to the card). Normal units already on the field stay when their card is sold.
- Bounty is paid to the killer side per body (8% of cost / pack size). Salvage refunds the owner 5% per body.
- Kills by damage over time and Sapper charges still give bounty.

## Heroes

- A hero's sim radius stays the tier radius; it is only *drawn* 30% bigger (keeps spacing and collisions identical).
- A merged pack hero keeps the type's tier radius and moves as one body.
- Hero names: "<first> <title>" from per-race word lists via the sim RNG (deterministic).
- Heroes heal 25% at each wave spawn while alive; permanently cloaked Gloam heroes re-arm Ambush Strike each wave.

## Bot

- Acts once per wave, 4 s before the spawn (2 s on Easy). Picks a main race at random (Shadow always Gloam) and borrows other races when the counters call for it.
- Easy: random placement, spends 70%, no counters, upgrades from wave 9. Normal/Hard/Brutal: role-based rows (tanks front, assassins next to them, support/detectors mid, ranged behind, artillery back), counters, upgrades from wave 5. Brutal = Hard + 20% income (the only cheat).
- The bot only reads your last spawned formation (`lastSpawn`), never live edits.

## UI

- Tapping a placed card also opens its info card (in addition to long-press), because a plain tap has no other meaning there.
- In a match, loading a saved formation places cards into empty spots (front rows first) and pays for them until gold runs out. In the Lab it replaces the grid.
- Pause and speed are allowed vs the bot (single-player).
- Battle Lab: both grids editable ("Switch side"), unlimited gold, free upgrades (+1, all +10, all +50), set tech per side, pause/step/+1 s, 1×/2×/4×, overlays (ranges, search boxes, detection), damage meter, reset battle, run 20 seeds headless (fixed grids, no bots, wave cap 40).
- **Spawn jitter.** Each spawned body gets a seeded ±0.04-cell offset. Without it the only random thing in a lab battle is Seedfall, so "run 20 seeds" would return the same result 20 times.
- **Gold display** drops the "g" once a suffix appears (2.5k, not "2.5kg").

## Balance pass (M6)

`tools/balance-sim.ts --fast` runs 120 Normal bot-vs-bot matches (all personality pairings) and 11 scripted
matchups × 10 seeds on 4 worker threads in ~30 s. I ran it 4 times (baseline + 3 tuning rounds). Changes, all within ±30%:

| Number | Brief | Now | Why |
|---|---|---|---|
| Bastion HP | 6000 | 7800 (+30%) | matches far too short |
| Bastion turret damage | 30 | 39 (+30%) | same |
| Bastion turret interval | 1.0 s | 0.8 s (−20%) | same |
| Rivetjack HP | 230 | 185 (−20%) | Cog dominated (68% race win rate) |
| Mossling HP | 50 | 55 (+10%) | Bloom weak |
| Thornspitter HP | 120 | 140 (+17%) | Bloom weak |
| Truffle Hound HP | 390 | 430 (+10%) | Bloom weak |
| Hushblade HP / damage | 100 / 11 | 125 / 13 (+25% / +18%) | Gloam weak, Hushblade 30% win rate |
| Ashmoth HP / damage | 55 / 6 | 62 / 7 (+13% / +17%) | Gloam weak |

Bot changes: saves for the next tech tier once half the price is banked (T2/T3 were almost never fielded);
Champion keeps less gold in reserve.

Fixed along the way: attacks on Bastions ran at double speed (a cooldown was decremented twice), and deaths caused
between ticks skipped death effects.

**Not reached** (see BALANCE_REPORT.md): median match ~3.8 min (target 6–9); race win rates Cog 58 / Gloam 43 / Bloom 35
(target 45–55); Champion and Shadow personalities lose most games; T2/T3 pick rates are low because most games end
before wave 10. The structural cause is snowballing: once one side wins a mid-field clash, its survivors join the next
wave and the Bastion falls within ~1–2 min of the first hit. Bigger levers than ±30% on numbers are suggested in the
Phase 1 report.

## Name

- Greg renamed the game to **Squadron Strike** (repo `onlygreg/squadronstrike`). The brief's working title was RANK & FILE. Note: the brief asks for no names from the StarCraft II arcade map *Nexus Squadron Strike*; the overlap was flagged to Greg, and the rename is applied at his request. The Vite base stays relative (`./`), which works at `/squadronstrike/` on Pages.

## Phase 1.5 — step 1: defender advantage

Implemented as asked: Bastion 12,000 HP; turret 45 Pierce / 1 s, range 6, splash 1.0 (100% → 50%), G+A; home ground
(−20% damage taken within 12 cells of own Bastion, edge distance to the face); catch-up income (+3% per full 10 points of
Bastion-HP% behind, max +30%, applied to wave income); overtime unchanged. Optional levers added to `DEFENCE`/`BASTION` in
balance data but left off (`regen: 0`, `deepBounty: 1`) because they weren't needed.

Bot fixes that were needed for pacing: grids filled up (80 cards) while gold piled up and armies stalled forever; the bot
now pours spare gold into upgrades from wave 6 and, with a full grid, sells its two cheapest lower-tier cards to make room.

"First big fight" metric: at each wave spawn from wave 3, the first time one living army (cost per body) is worth at least
2× the other's and at least 400 gold. Results (120 Normal bot matches): median 6.4 min (was 3.8), first-big-fight winner
wins 57% (was effectively ~100% via snowball). Tried home ground 10 cells / 15%: no better, so kept the brief's values.

Not solved: ~17% of matches reach wave 30. Cause: late game both grids are full, and the spawn-cell push shoves any
attacker standing in the defender's 10 formation rows back to mid-field every 20 s, so a 2× army can sit at the enemy's
front row for several waves. Overtime only scales damage to Bastions, so it can't break that. Suggested fix for Greg:
let overtime also shrink the spawn push (e.g. only push out of the front 5 rows from wave 18).

## Phase 1.5 — step 2: heroes

Implemented as asked: promotion costs 0.5× unit cost; hero gets +100% HP, damage and healing and +3 armour; a living
hero heals 50% of max HP at each wave spawn. Hero tracks stay at half the type-upgrade price (Armour at full price).

The Champion bot was the real problem (0–11% after the rule change). Diagnosed with `tools/pers.sh` (one personality vs
the other five, 200 matches): it spent 50% of its gold every wave on hero tracks, whose price grows 25% per level, and
capped its card count, so its army was too small. Turning hero spending off entirely gave 51%. Kept a moderate version
so the personality still shows heroes: it promotes 2 heroes from wave 3 (3 from wave 9), preferring its highest-tier
tank, and spends up to 25% of gold on hero levels that cost ≤ 30% of the unit's price. Result: 47% in 120 bot matches
(target 45–55%). Its weak matchup is still Balanced (~15–20%).

## Phase 1.5 — step 3: tech

Bots already had tech timing, but upgrades, investing and hero levels spent gold the tech savings were meant to keep, and
after Tier III no bot could afford a ~500-gold card because it spent its gold on cheap cards every wave. Now one savings
figure (`keep`) is computed first and every spending path respects it; after Tier III the bot saves for its best-scored
Tier III card until it owns 2 (+1 every 4 waves). Result: Tier II median wave 4 (100% by wave 6), Tier III median wave 10
(82% by wave 11); Tier II units in 84% of matches, Tier III in 98% (was 21%).

Side effect: Tier III units now decide more games, which exposed race gaps (Cog 75%, Gloam 30%) and pushed Champion to
74% (it promotes its Tier III tank). Those are handled in step 4.

## Phase 1.5 — step 4: race and personality balance

Measured with two new quick tools besides the balance sim: `tools/race.sh` (Balanced bots with forced races, every race
pair, 384 matches) and `tools/pers.sh` (one personality vs the other five, 320 matches). The 120-match `--fast` sim has
only ~40 sides per personality (±8 points of noise), so it is not precise enough to tune personalities on its own.

Races (start: Cog 68 / Bloom 47 / Gloam 35 head to head):
- Bloom damage over time, as suggested: Thornspitter bleed 2 → 3 dmg/s, Sporelobber spore cloud 6 → 8 dmg/s; Regrowth
  2% → 2.5%/s (3% overshot to Bloom 59%).
- Cog armour edge: Bulwark (Resonance III) +2 → +1 armour. Removing Riveted's +1 armour changed almost nothing, so it
  stays; the real Cog edge was damage. Ticker 8 → 7, Gatling 10 → 8, Overclock +15% → +10%, Anvil 1900/95 → 1650/85.
- Gloam: Ambush Strike +50% → +100%, Nightfall +100% → +150%; Ashmoth 70 HP / 9, Hushblade 150 HP / 16, Duskwing
  400 HP / 30, Lamp Snuffer 450 HP, Mourning Giant 2200 HP / 80. Tried making Ambush Strike ignore armour: Shadow got
  worse (36 → 28%), so it was reverted.
- Result: Cog 44 / Bloom 51 / Gloam 55 (±4).

Why the Shadow bot lost: it weighted Gloam and cloaked cards 2.2× and everything else 0.6× on top of the race bonus, so it
fielded almost no frontline, no Tier II for long stretches, and Lamp Snuffers (no attack) even when the enemy had no
detectors. It also hoarded gold for Tier III while its army was far smaller. Fixes: Shadow still always plays Gloam but
leans only 1.3× toward permanently cloaked units; all bots buy Lamp Snuffers only against detectors; all bots stop saving
(tech, Tier III cards) when their grid is worth under 75% of the enemy's.

Other personalities: Sky's flyer weight 2.6 → 1.8 (it fielded only flyers, and most units hit air); Fortress softened
(heavy 1.6, tank 1.3, armour-upgrade budget 40%); Champion promotes 1 hero from wave 5 and a 2nd from wave 10 (2 heroes
from wave 3 made it 64–67% once Tier III units appeared).

Result (`tools/pers.sh`, 320 matches each): Balanced 55, Champion 50, Swarm 52, Fortress 56, Sky 51, Shadow 43.
Shadow stays a little under 45%: its Gloam-only armies struggle against Fortress (Heavy, armour) at ~30%.

## Phase 1.5 — step 5: FPS counter

"FPS counter" toggle next to Sound and Screen shake in the main menu; saved with the other settings. It is a small DOM
overlay at the top centre showing fps and the worst frame time per half second (orange under 50 fps). It runs its own
requestAnimationFrame loop only while switched on, so it costs nothing when off. Checked in headless Chromium: 60 fps on
the menu and in a match, and the setting survives a reload.

## Reskin: side-view lane (Greg chose option C of docs/REWORK_PROPOSAL.md)

Greg wanted the look and feel of classic lane war games while keeping the auto-spawn tug of war. Only the battle view
changed; the sim, rules, balance and formation grid are untouched (one sim line added: Bastion attacks now carry the
attacker id so the renderer can animate the lunge; no gameplay effect, tests and determinism unchanged).
- Projection: sim y (lane) → screen x, sim x (8 columns) → depth on the road, 16 px per column; units sorted by depth.
- Art: `src/render/sideArt.ts`, all drawn in code: race bodies (Cog helmets and boxy torsos, Bloom leafy blobs, Gloam
  hooded floaters), role weapons, special shapes for flyers and big units, team scarf colour, gold crown for heroes.
  Units are drawn 1.5× larger than their footprint so they read on a phone. Shop and grid icons use the same art.
- Detector rings are no longer drawn on the battlefield (they cluttered the side view); the Battle Lab overlay still
  shows them.
- Not done: no landscape layout (the formation sheet is still portrait-first).
- Wide screens (desktop/tablet/landscape, aspect ≥ 1 and ≥ 760 px wide): the formation panel docks on the right
  (440 px, between the HUD and the bottom bar) instead of covering the screen, and the battle camera re-centres in the
  space left of it. Greg reported the full-width sheet covering the lane on desktop. Phones in portrait keep the
  bottom sheet.

## Bug fix: taps lost during battle

The HUD (mute/menu), the bottom bar (Formation, Invest, Tech, …) and the formation panel header (✕, My grid/Enemy, 💾)
were rebuilt from scratch several times a second (every UI tick, and every time gold changed). A tap that started on a
button which was then replaced never registered, so buttons often seemed not to work, worst at 2–4× speed. Fix: a small
`patch()` in `src/ui/dom.ts` updates those elements in place (same DOM nodes, new text/handlers), and the shop only
rebuilds when a card's affordability changes. Checked with a headless phone test: 12/12 slow taps on Formation/✕ and
3/3 card placements work at 4× speed; with the old code the ✕ button was detached mid-tap.

## Phase 2a: three modern armies (first look)

- Greg found the game confusing and asked for recognisable modern-war units, a modern cartoon look and better
  animation. He picked option B of FACTIONS_PROPOSAL.md (three modern armies) and approved the rule cuts.
- Renamed rather than redesigned: every unit keeps its id, stats and ability, so Phase 1.5 balance and all tests carry
  over. Only names, ability texts, tags and art change.
- Rule cuts are switches in `RULES` (balance.ts), all off. Spectre Systems keeps a fixed first-strike bonus
  (`FIXED_RES`), so camo still matters without counting unit types. Old tests run with `legacyRules(true)`.
- Animation: units are drawn as small code rigs baked into 9-frame strips (`src/render/rigs.ts`): 6 walk frames,
  aim, fire (muzzle flash), recoil. The scene picks the frame from the unit state and its last shot. Units without a
  rig still use the old single picture, so armies can be converted one at a time. Iron Division is done first so Greg
  can judge the look before the other 12 units are drawn.
- Deaths: vehicles and aircraft become dark wrecks with a fireball, smoke column and debris; soldiers fall flat on the
  road (corpses now land on a floor instead of falling off screen). The Beacon circle and totem are gone.
- Open: balance has not been re-run since the cuts (Spectre lost re-veil and nightfall; Iron lost bulwark/overclock).

## Phase 2a: art for Rapid Response and Spectre Systems

- Greg approved the Iron Division look ("Yes redo in the same way"). All 18 units now have frame-strip rigs; shared
  parts (soldier body, head styles helmet/boonie/cap/mask, rifles, muzzle flashes) live in `src/render/rigKit.ts`,
  one painter file per army (`rigs.ts` Iron, `rigsRapid.ts`, `rigsSpectre.ts`).
- Rapid Response reads as desert light infantry: Breachers with shotguns, Ranger with boonie hat and scoped rifle
  (orange incendiary flash), Medic with red-cross kit, Mortar Team that carries the tube and sets it up to fire, K9
  handler whose dog lunges on attack, Medevac helicopter with door gunner.
- Spectre Systems reads as robotics: dark graphite with cyan lights, laser bolts. Energy damage projectiles and beams
  changed from purple to cyan to match.
- Shop cards and info icons now use the aim frame of the rig (they still showed the old fantasy pictures).

## Phase 2a: balance after the rule cuts

- Without Resonance, Iron Division dropped to 23% head-to-head (it lost Salvage, Overclock and Bulwark). Folding the
  old Bulwark into the trait (+2 armour) and adding +20% HP brought it back. Rapid Response's heal went 2.5% -> 3%/s;
  Spectre's first strike +100% -> +75%, and the Phase 1.5 Spectre buffs were partly undone (Mech, Strike Drone,
  Stealth Operative). Head-to-head (`tools/race.sh 26`, 416 matches per army): Iron 49%, Rapid 46%, Spectre 55%.
- Swarm bot fell to 34% (its many cheap types used to collect Resonance and Triad). It now values Tier II/III more and
  techs one wave sooner: 41%. Other styles (320 matches each): Balanced 62, Champion 49, Fortress 51, Sky 50,
  Shadow 52. Raising Swarm's invest cap made it worse (30%), so that was not kept.
- Fast sim: median match 6.8 min, 77% in 6–9 min, first-big-fight winner wins 58%, wave-30 stalls 3%.

## Phase 2b: mass battles, modern battlefield, clearer soldiers

- Greg wants enormous armies that build up because units survive, not bigger waves (he corrected a first attempt
  that sent extra copies of each card; that was dropped before shipping). Lever chosen: one global unit-vs-unit damage
  share, `unitDamageAt(wave)`: 10% until wave 17, +10 points per wave, 100% from wave 26. It keeps every unit's numbers
  and the counters between them intact, only stretching fights. Bases and turrets keep full damage, so a side that
  breaks through still ends the match. Tried: 40% flat (armies only ~200), 20% flat (600–800 units but 11-min matches
  that hit the wave-45 limit), 25%/12% with earlier ramps (peaks 220–320). Chosen setting: peak ~360 units, median
  match 8.8 min (`tools/army-size.ts`).
- Rule tests run with full unit damage (`tests/helpers.ts` sets it), and one test covers the damage ramp.
- Unit cap per side 200 -> 400. Performance: a profile at ~350 units in headless Chromium shows game logic at about 10%
  of frame time; the rest is software rasterising, which a phone GPU does far faster. Extra savings when crowded:
  health bars only below 50% HP (units are always slightly hurt now), plain-rect bars and reduced effects past
  220/320 units, gentle auto zoom-out.
- Hit flash shortened and dimmed: with constant low-damage hits units were permanently washed out.
- Scenery replaced (src/render/warScene.ts); the old green hills, clouds and castle forts are gone. The bunker turret
  sits where the old fort cannon was so turret shots still line up.
- Soldier rig proportions changed (head 0.17 -> 0.125 of height, longer legs and torso) to read as soldiers.
- Balance under mass battles (128 matches per army, `tools/race.sh 8`, ~8 min a run now): first pass Iron 34 / Rapid
  53 / Spectre 63. Scaling healing by the same damage share kept ratios but changed nothing (35/51/64). Iron HP bonus
  20% -> 30% and Spectre first strike +75% -> +50%: 45/47/59. Combat Mech 2000 -> 1800 HP and Quadcopter damage
  9 -> 8: 41/52/57. Spectre stays a little ahead; the larger 400-match check is too slow to run per change now
  (matches are longer with big armies), so it is a follow-up. Median match 8.6 min, peak ~350 units.

## Phase 3: simple play and overhead view (2026-12-24)
- Newbie playtest at phone size found: the match opened on a spreadsheet-like grid sheet with tips covering it while the prep timer ran; info popups kept the game running; no sign of losing until the base fell; both armies merged into one blob; too many controls. Fixed by one army per side, auto tiers, a strength meter, team rings, non-blocking hints and pause on menus.
- A unit bar (buy without a grid) was started, then dropped when Greg asked for the arcade layout: overhead tilted view, high-ground bases with the grid on the ground, battle on the low ground. Taken: the layout and camera only. Not taken: the map, names or art.
- Camera is vertical only (the lane fits the screen width); Base view is the opening view so the grid is the first thing you see.
- Damage share raised to 18% from wave 14 so matches end (~7 min median, ~310 units peak in tools/army-size.ts) and losing shows earlier.

## Phase 3: 3D-rendered art (2026-12-24)
- Greg rejected both the chunky cartoon and the neon vector sample as cartoonish and cheap, and asked for a cyberpunk / synthwave look with high detail. Flat vector art can't get there, so units, bases and the battlefield are now real 3D models rendered with Blender's Cycles renderer (pip package `bpy`) and baked to sprites. The game still runs 2D sprites, so it stays fast with hundreds of units.
- Everything is modelled procedurally in tools/render3d (kit.py, units.py, field.py). No third-party models or textures are used, so there are no licences to track.
- The camera is orthographic at the game's tilt (asin(28/46) ≈ 37.5°), at 28 world px per metre, rendered at 3x. Your units are seen from behind and the enemy's from the front. Shadows are baked in with a shadow catcher, and near-transparent pixels are cleared so the sprites don't show box edges.
- The battlefield (high grounds, ramps, wet road, street lamps, both bases, the city below) is one pre-rendered image, aligned pixel for pixel with the game projection. HG went from 18 to 36 px so the high grounds read as raised.
- The canvas now renders at the phone's device pixel ratio (it rendered at 1x before, which blurred everything on iPhone).
- Team colours are cyan for you and hot pink for the enemy, as light strips on the units and rings under them.
- Sample only: rifleman, tank and drone. The other 15 units still use the old drawings until Greg approves the look.

## Phase 3c: all units in 3D and a matching interface (2026-12-24)
- Greg approved the 3D direction ("Yes but it's too dark"), so all 18 units are now Blender renders (tools/render3d/units.py), each with an icon rendered from a 3/4 front view for the build panel and menu.
- Greg: "the buttons and everything need the same aesthetic". The interface got one theme layer at the end of src/ui/style.css instead of a rewrite: dark glass panels, cut corners (clip-path), thin neon edges (cyan you, pink enemy, violet neutral), uppercase tracked labels, monospaced numbers, segmented glowing health bars, amber money. Emoji were replaced with inline SVG line icons. The menu shows the rendered battlefield behind a dark wash. Buttons stay at least 38 to 40 px tall for thumbs.

## Phase 3c: late-match check, upgrades, stacking rule, realistic effects (2026-12-24)
- Late-match check found a renderer crash on the first 3D unit death (corpse looked up the wrong art key); fixed. Matches now load only the two armies' 3D strips (start-up download 7 MB to 1 MB, about half the GPU memory).
- The balance tool (race-sim) was still playing the old full rules; it now plays the one-army rules the game uses. Under them Iron won 86%.
- Upgrades: Greg missed them. Chose one button per unit type (all copies) rather than per placed unit: one number to understand, and new copies inherit it. Three levels, +30% damage and health each.
- Stacking: instead of a hidden wave-based damage rule, durability now comes from the unit being hit (tier and level), so a player can see why armies grow: the field holds about 70 units at wave 6 (was about 130) and still passes 400 late. Median match about 8 minutes.
- Effects: replaced the comic bursts, outlined balls and puff circles with soft additive glows, tracers, muzzle flashes that light the ground, armour sparks, noise-based smoke and fire, scorch marks, burning wrecks and crashing aircraft. Foot units fall with a 4-frame 3D-rendered fall (tools/render3d/units.py --die). Effects thin out automatically when fps drops or above 320 units.

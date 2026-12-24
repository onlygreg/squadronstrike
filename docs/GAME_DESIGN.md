Build a mobile-first strategy game prototype in this repo. This
is PHASE 1: a playable vertical slice with 18 of the 45 units.
Work through the milestones in section 13 on your own, then STOP
and report so I can play it on my phone. Don't ask me questions
along the way: make sensible calls and log them in
docs/DECISIONS.md.

This brief ends with the line END OF BRIEF. If that line is
missing, the text was cut off: stop and tell me.

Before coding:
- Save this whole brief word for word as docs/GAME_DESIGN.md
  (skip this if it's already there).
- Create CLAUDE.md (commands, the rules in section 11, pointer to
  the design doc) and docs/PROGRESS.md (milestone checklist) so
  work can resume in a new session.

## 1. The game
Working title: RANK & FILE (rows are ranks, columns are files).

A 1v1 lane tug-of-war auto-battler for iPhone, in the spirit of
the StarCraft II arcade map Nexus Squadron Strike, but 100%
original: no names, art, sounds, text or lore from StarCraft or
any other game.

Players never control units. They buy unit cards and arrange them
on a formation grid. Every wave, each card spawns a copy of its
unit on that exact spot, and the army marches at the enemy
Bastion. Every unit moves at the same speed, so the layout IS the
battle plan: row order decides who makes contact first, empty
rows become deliberate delays, and columns hold their own lanes.
Experimenting with the layout and with how many, and which, cards
to field is the heart of the game.

Upgrades have no caps, so there are several ways to win: a big
army, an upgraded army, armour stacks, or a few promoted heroes
and almost no army.

## 2. Battlefield and formation
- Portrait field, 8 cells wide × 44 long. Your Bastion at the
  bottom, the enemy's at the top.
- Formation grid: 8 columns × 10 rows (80 cells), mapped 1:1 onto
  the 10 rows in front of your Bastion. Row 1 is the front line.
  Keep sizes in constants.
- T1 and T2 cards take 1 cell; T3 cards take 2×2. Pack cards
  spawn 2–3 bodies from one cell.
- Place as many cards as you can afford, anywhere, gaps allowed.
  Moving is free; selling refunds 70%. Changes apply next wave.
- 20 s prep, then every 20 s both sides spawn at the same moment.
- If enemy units stand on your spawn cells when a wave spawns,
  push them toward mid-field just enough to clear the spot,
  keeping them inside the field.
- Visibility: each side can inspect the other's formation as it
  was at their last spawn, never their live edits. The bot plays
  by the same rule.
- All units move 1.5 cells/s, flyers too. Only abilities (slow,
  root, knockback, pull, leap, fear) break formation.
- Cap of 200 living units per side. If a spawn would exceed it,
  back-row cards skip that wave and the UI says so.

## 3. Movement and targeting
- Units march straight ahead. A unit turns toward the nearest
  valid enemy inside its search box, stops to attack once in
  range, and marches on when clear. Units that reach the enemy
  Bastion attack it. Air-only attacks deal 50% to Bastions.
- Search box: forward up to range + 3 (min 5), backward up to the
  unit's range (min 2), and at most 3 cells to either side.
  Ranged units only fire at targets inside it. This keeps columns
  in their lanes, so flank and center placement matter, while
  units can still turn on attackers behind them. Ability radii
  (auras, detection, Drawn to Light) are plain circles and ignore
  the box.
- Units keep attacking their target even when armour blocks all
  their damage, so armoured tanks hold attention.
- Stalemate rule: if two enemies can't hurt each other (0 damage
  both ways, no on-hit effects) and have been fighting or
  blocking each other for 3 s, they ignore each other from then
  on: no targeting, no blocking. Nothing can stall.
- Allies never hard-block allies: soft separation only (slight
  overlap allowed, no jitter), so back rows flow past a stopped
  front line. Enemies do block each other. Melee units spread to
  free spots around their target.
- Support leash: units with no attack (healers, Puffcap, Lamp
  Snuffer), and air-only units with no air target in their search
  box, stay about 1.5 cells behind the nearest fighting or
  marching ally ahead of them and stop when it stops. If no such
  ally is left, supports hold position and air-only units march
  on.
- Minimum range: artillery only fires at targets between its min
  and max range. If there are none, it holds position (no backing
  up).
- Ranges are edge to edge in cells; melee = 0.3. Radius: T1 0.35,
  T2 0.45, T3 0.9. Ground and air units don't collide.

## 4. Combat rules
Damage multipliers (attack type vs body):
             Light   Heavy   Ethereal
  Pierce     1.5     0.75    1.0
  Blast      1.0     1.5     0.75
  Arcane     0.75    1.0     1.5

Armour: every unit has an Armour stat, and each point blocks
1 damage from every hit. Damage can reach 0.
- Damage per hit = base × (1 + 0.1 × Attack levels) × type
  multiplier × buffs − armour, minimum 0. Keep decimals
  internally.
- Base armour: Light 0, Ethereal 0, Heavy 1; T3 units get +1.
  Race traits, upgrades and hero promotion add more.
- Damage over time (bleed, fire, spore clouds) ignores armour.
- Show fully blocked hits as a small metallic spark, at most one
  per unit every 0.5 s. No floating text.

Other rules:
- Flying units can only be hit by attacks marked A or G+A.
- Cloaked units can't be targeted unless inside an enemy
  detector's radius (or temporarily revealed). Splash and auras
  still hit them. Show undetected enemy cloaked units as a faint
  shimmer so players learn the mechanic; your own cloaked units
  are semi-transparent.
- Detectors reveal cloaked enemies within their radius for their
  whole side. Each Bastion detects within 4 cells, and nothing
  can switch that off.
- Splash falls off from 100% at the center to 50% at the edge.
  No friendly fire.
- T3 units are immune to knockback, pull, fear and control. After
  a root, fear or control ends, that unit is immune to the same
  effect for 2 s.
- Healing never exceeds max HP. Rewind sets HP to
  max(current HP, HP 4 s ago).
- Controlled units (Puppeteer) keep their own stats and buffs,
  still count toward their owner's cap and Resonance, don't
  attack Bastions, and give no bounty if they die while
  controlled.
- Summoned units (Sprouts, Echoes, Grovemother's Mosslings) give
  no bounty and don't count for Resonance.

## 5. Economy and match flow
- Start with 500 gold. Each wave pays 100 + 8 × wave number.
- Invest: +15 income per wave; costs 100, +25 per purchase.
- Kill bounty: 8% of the killed unit's cost (packs split it;
  heroes: see section 6).
- [Phase 2a: removed. No Beacon; code kept behind RULES.beacon.]
  Beacon: capture circle (radius 2.5) at mid-field. Having more
  units inside for 4 s captures it; the holder gets +20 gold per
  wave.
- Tech: Tier II costs 350 (from wave 3). Tier III costs 750
  (needs Tier II, from wave 7).
- Bastion: 12,000 HP, Heavy (armour 1). Turret: 45 Pierce every
  1 s, range 6, splash 1.0, hits G+A. Bastions detect within 4
  cells. [Phase 1.5; was 6,000 HP, 30 Pierce, range 5, no splash]
- Home ground: units within 12 cells of their own Bastion take
  20% less damage. [Phase 1.5]
- Catch-up income: the side whose Bastion has the lower HP % gets
  +3% wave income for every 10 percentage points it trails by
  (max +30%). [Phase 1.5]
- Overtime: from wave 18, damage to Bastions +15% per wave
  (compounding).
- Destroy the enemy Bastion to win. Target length: 6–9 minutes.

## 6. Upgrades and heroes (no caps on anything)
Upgrades are bought per unit type and apply at once to living
and future units of that type. Percentage bonuses are additive:
n levels = +10% × n, and attack-speed bonuses from all sources
add together (interval = base ÷ (1 + total bonus)). In the cost
formulas, n = levels already bought in that track.
- Attack: +10% base damage per level.
  Cost 0.2 × unit cost × 1.25^n.
- Armour: +1 per level. Cost 0.5 × unit cost × 1.4^n.
- Attack speed: +10% per level. Cost 0.25 × unit cost × 1.3^n.
- HP: +10% max HP per level (current HP rises by the same
  amount). Cost 0.2 × unit cost × 1.25^n.
- Gold is the only limit. Real matches rarely pass level 10–12,
  but the code must survive anything (the Battle Lab can set
  level 50+): allow several attacks per tick, draw very fast
  attacks as a continuous beam instead of separate projectiles,
  and show big numbers as 1.2k or 3.4M.
- Masteries (one per unit, about +50% to its ability) come in
  Phase 2; leave room for them in the data and UI.

Heroes:
- Any card on your grid can be promoted to a Hero for 0.5 × its
  unit cost. No limit on how many. [Phase 1.5; was 1 ×]
- Promotion gives +100% HP, +100% to all damage and healing it
  deals (abilities included) and +3 armour. [Phase 1.5; was
  +50% / +50% / +2] Heroes are drawn 30%
  bigger with a gold outline and get a generated name from
  race-themed word lists (e.g. "Rivetjack the Unbent").
- Promoting a pack card merges the pack into one hero body with
  the pack's combined HP and damage, before the hero bonus.
- A hero is unique and never spawns a copy. If it's alive when a
  wave spawns, it stays where it is and heals 50% of max HP
  [Phase 1.5; was 25%]. If
  it died, it respawns on its grid spot with the wave.
- At promotion it keeps its type's current upgrade levels, then
  gets its own four upgrade tracks with no caps. Its prices
  continue from the inherited levels (n starts where the type
  was): Attack, Attack speed and HP at half the type price,
  Armour at the full type price. Type upgrades bought later don't
  affect it.
- Heroes count as their base type for Resonance and Triad, and
  as 1 unit for the unit cap.
- Kill bounty for a hero: 8% of unit cost + promotion (upgrades
  don't count). Puppeteer's "most expensive" check uses its full
  value including upgrades.
- Selling a hero refunds 70% of unit cost + promotion; its
  upgrades are lost.
- A hero build should crush low-damage armies and lose to damage
  over time, big hitters, control and execute effects.

## 7. Races
[Phase 2a] The races are now three modern armies (display names;
internal ids unchanged): cog = Iron Division, bloom = Rapid
Response, gloam = Spectre Systems. Resonance and Triad are
removed: each army keeps exactly one fixed trait.
- Iron Division, Heavy Plating: +2 armour and +30% HP; armour
  upgrades cost 25% less. [Phase 2a: was +1 armour; 2b: HP 20% -> 30%]
- Rapid Response, Field Medicine: heal 3% max HP per second [was 2.5%]
  after 3 s without taking damage.
- Spectre Systems, Active Camo: spawn camouflaged until the first
  attack; that first strike deals +50%. [2a: +75%; 2b: +50%]
The text below is the old Phase 1 rule, kept for reference (code
behind RULES.resonance / RULES.triad, used only by legacy tests).

Anyone can field any mix of races. Each race has a trait on all
its units, plus Resonance bonuses based on how many DIFFERENT
unit types of that race are on your grid (copies don't count).
Thresholds I / II / III: 2 / 4 / 6 types in Phase 1, raised to
3 / 6 / 9 in Phase 2. Keep them in balance data. Resonance and
Triad are checked at each wave spawn and apply to all your living
units until the next spawn, so mid-wave grid edits change
nothing.

COGWRIGHT GUILD: brass clockwork and steam machines. Mostly
Heavy. Brass, amber and copper; hexagons, rivets, gears.
- Trait, Riveted: Cogwright units get +1 armour, and their Armour
  upgrades (type and hero) cost 25% less.
- I Salvage: dead Cogwright units refund 5% of their cost.
- II Overclock: +15% attack speed. [Phase 1.5: +10%]
- III Bulwark: +2 armour for all Cogwright units. [Phase 1.5: +1]

THE VERDANT BLOOM: a living fungal forest. Mostly Light, cheap
and numerous. Moss green, teal glow, magenta caps; round, wobbly
shapes.
- Trait, Regrowth: regenerate 2% [Phase 1.5: 2.5%] max HP per second after 3 s
  without taking damage.
- I Spore Burst: dying Bloom units reveal cloaked enemies within
  2 cells for 4 s.
- II Seedfall: 30% of dying Bloom units leave a Sprout (40 HP,
  Light, Pierce melee 6 / 1.0 s, lasts 12 s).
- III Overgrowth: Regrowth also works in combat at half rate.

THE GLOAM: twilight spirits with lanterns, masks and mirrors.
Mostly Ethereal. Violet, indigo, pale cyan, candle gold; thin
crescents and flickering outlines.
- Trait, Ambush: Gloam units spawn cloaked and stay cloaked until
  they first attack, heal or cast. Passive auras don't break it.
- I Ambush Strike: first attack out of cloak deals +50%. [Phase 1.5: +100%]
- II Re-veil: re-cloak after 4 s without attacking or being hit.
- III Nightfall: Ambush Strike becomes +100% and stuns 0.5 s.
  [Phase 1.5: +150%]
- Permanently cloaked Gloam units (Hushblade) get Ambush Strike
  and Nightfall on their first attack each wave, and again after
  Re-veil's 4 s without attacking or being hit, without ever
  losing cloak.

TRIAD (mixing bonus): with at least 2 different unit types of
every race on your grid, all your units get +8% damage and +8%
HP.

## 8. Units (45; * = Phase 1)
Format:
  Name: tier, cost · ground/flying · body
    attack, range, hits G / A / G+A · HP · damage / seconds
    ability
Numbers are starting values; the balance sim may move each by up
to 30%. Put all 45 in the data file (unstarred ones marked
phase 2 and hidden from the shop). Only the 18 starred units need
working abilities now.

COGWRIGHT GUILD
*Rivetjack: T1, 70 · ground · Heavy
  Blast melee, G · HP 230 · 10 / 1.2 s
  Brace: takes 25% less damage for its first 4 s of combat.
*Ticker Rifle: T1, 65 · ground · Heavy
  Pierce range 4, G+A · HP 125 · 8 / 1.0 s
  Wind-Up: every 4th shot deals double damage.
Scrap Hound: T1, 55 · ground · Light
  Pierce melee, G · HP 120 · 7 / 0.7 s
  Latch: hits slow the target's movement and attacks 20% for 2 s.
*Searchlight Gyro: T1, 80 · flying · Heavy
  Pierce range 3, G+A · HP 140 · 5 / 1.0 s
  Detector (radius 4). Enemies in its light take +10% damage.
Mortar Crab: T1, 90 · ground · Heavy
  Blast range 6 (min 2), splash 1.0, G · HP 120 · 25 / 2.5 s
Patch Bot: T1, 75 · ground · Heavy
  No attack · HP 150
  Repairs the most damaged Heavy ally within 3 cells, 10 HP/s.
Boilerback: T2, 190 · ground · Heavy
  Blast melee, G · HP 640 · 26 / 1.2 s
  Vent: every 6 s, a 1.5-cell steam cone deals 40 Blast.
Flak Tortoise: T2, 170 · ground · Heavy
  Blast range 6, splash 1.0, A only · HP 340 · 28 / 1.5 s
Skyhook: T2, 210 · flying · Heavy
  Pierce range 3, G · HP 410 · 13 / 0.5 s
  Hook: every 8 s, drags the nearest enemy ground unit within
  3 cells 2 cells toward your side.
*Soot Sapper: T2, 180 · ground · Light
  Blast range 1.5, G · HP 320 · 90 / 3.0 s
  Each attack plants a charge on the target that blows 1 s later:
  90 to the target plus 40 splash (radius 1) around it. If the
  target dies first, the charge still blows where it was.
  Permanently cloaked by smoke, even while attacking.
*Gearstorm Gatling: T2, 230 · ground · Heavy
  Pierce range 4, G+A · HP 500 · 10 / 0.5 s
  Spin-Up: +10% attack speed per shot (max +100%); resets after
  2 s without a target.
*The Anvil: T3, 520 · ground · Heavy
  Blast melee, G · HP 1900 · 95 / 1.5 s
  Stomp: every 5 s, 60 Blast within 1.5 cells; knocks Light
  units back 1 cell.
Barrelstorm Zeppelin: T3, 600 · flying · Heavy
  Blast range 1 (bombs below it), splash 1.2, G · HP 1450 ·
  100 / 2.0 s
  Fuse Barrels: impacts leave fire for 3 s (8 dmg/s).
Coilstrider: T3, 480 · ground · Heavy
  Arcane range 4, G+A · HP 1000 · 55 / 1.0 s
  Chain Arc: jumps to 3 more enemies within 2 cells, −20% per
  jump.
Orrery Engine: T3, 450 · ground · Heavy
  Arcane range 3, G+A · HP 1100 · 15 / 1.0 s
  Detector (radius 5). Enemies within 4 cells attack 20% slower.
  Rewind: every 12 s, the most damaged ally within 4 cells gets
  back the HP it had 4 s ago (never lowers HP).

THE VERDANT BLOOM
*Mossling: T1, 60 for a pack of 3 · ground · Light
  Pierce melee, G · HP 50 each · 5 / 0.9 s
*Thornspitter: T1, 65 · ground · Light
  Pierce range 4, G+A · HP 120 · 8 / 1.0 s
  Barbs: hits add a 2 dmg/s bleed for 3 s (stacks 3×).
  [Phase 1.5: 3 dmg/s]
Puffcap: T1, 75 · flying · Light
  No attack · HP 160
  Detector (radius 4). Bursts on death: enemies within 2 cells
  slowed 30% for 3 s.
Snapjaw Trap: T1, 70 · ground · Light
  Pierce melee, G · HP 150 · 14 / 1.2 s
  Camouflage: cloaked until its first bite each wave; that bite
  deals triple damage.
*Sap Tender: T1, 70 · ground · Light
  No attack · HP 140
  Heals the most damaged Light ally within 3 cells, 10 HP/s.
Seedglider: T1, 70 for a pack of 2 · flying · Light
  Pierce range 2.5, G+A · HP 60 each · 5 / 1.0 s
Barkback Brute: T2, 200 · ground · Heavy
  Blast melee, G · HP 700 · 28 / 1.2 s
  Bark: every 8 s, enemies within 2 cells must attack it for 2 s.
*Sporelobber: T2, 220 · ground · Light
  Arcane range 7 (min 2), splash 1.2, G · HP 300 · 60 / 2.5 s
  Pods leave a 3 s spore cloud (6 dmg/s [Phase 1.5: 8]) that reveals cloaked
  enemies inside.
Vine Lasher: T2, 180 · ground · Light
  Pierce range 3, G · HP 400 · 20 / 0.8 s
  Snare: every 6 s, roots the farthest enemy ground unit within
  4 cells for 2 s.
Drift Jelly: T2, 170 · flying · Light
  Arcane range 3, splash 0.8, A only · HP 330 · 25 / 1.2 s
  Tendrils: slows air units hit by 25% for 2 s.
*Truffle Hound: T2, 160 · ground · Light
  Pierce melee, G · HP 390 · 17 / 0.8 s
  Detector (radius 5). Pounce: every 6 s, leaps up to 3 cells
  onto a cloaked enemy it reveals.
Grovemother: T3, 560 · ground · Heavy
  Blast melee, G · HP 2000 · 60 / 1.5 s
  Offshoots: every 6 s, sprouts 2 Mosslings beside her (max 6).
*Canopy Whale: T3, 620 · flying · Heavy
  Arcane pulse, radius 2 around itself, G+A · HP 2200 ·
  50 / 3.0 s
  Spore Rain: each pulse also heals allies within 2 cells for 40.
Corpse Bloom: T3, 500 · ground · Light
  Pierce range 1.5, G · HP 1400 · 45 / 1.2 s
  Cloaked until its first attack each wave. Devour: every 6 s,
  instantly kills a non-T3 ground enemy within 1.5 cells under
  30% HP (otherwise deals 120).
Thornwood Sentinel: T3, 540 · ground · Heavy
  Pierce range 6, G+A · HP 1300 · 22 / 1.5 s
  Splinter Volley: every attack hits up to 5 different targets.

THE GLOAM
Masquer: T1, 70 · ground · Ethereal
  Arcane melee, G · HP 170 · 13 / 1.0 s
  Riposte: 25% chance to strike back instantly when hit in melee.
*Lantern Bearer: T1, 80 · ground · Ethereal
  Arcane range 3.5, G+A · HP 130 · 9 / 1.0 s
  Detector (radius 3).
Marionette: T1, 60 for a pack of 3 · ground · Ethereal
  Pierce melee, G · HP 45 each · 5 / 0.9 s
  Cut Strings: when one dies, Marionettes within 2 cells get
  +10% damage for the wave (max +50%).
*Ashmoth: T1, 70 for a pack of 2 · flying · Ethereal
  Arcane range 2, G+A · HP 55 each · 6 / 1.0 s
  Drawn to Light: targets enemy detectors first if any are
  within 6 cells.
Candle Keeper: T1, 70 · ground · Ethereal
  No attack · HP 130
  Mends the most damaged Ethereal ally within 3 cells, 10 HP/s.
*Hushblade: T1, 85 · ground · Ethereal
  Pierce melee, G · HP 100 · 11 / 1.1 s
  Permanently cloaked. Backstab: double damage vs targets
  already fighting another unit.
Mirrorguard: T2, 210 · ground · Heavy
  Pierce melee, G · HP 680 · 24 / 1.1 s
  Mirror Plate: reflects 25% of ranged damage taken back at the
  shooter.
Bellringer: T2, 190 · ground · Ethereal
  Arcane range 3, G+A · HP 420 · 10 / 1.0 s
  Dread Toll: every 6 s, enemies within 3 cells flee 1.5 cells
  and can't attack for 1.5 s.
*Duskwing Harrier: T2, 200 · flying · Ethereal
  Arcane range 3, G+A · HP 380 · 25 / 1.0 s
  Hunter's Mark: its target takes +20% damage from everything
  for 4 s.
*Lamp Snuffer: T2, 170 · ground · Ethereal
  No attack · HP 360
  Snuff (passive aura): enemy detectors within 2.5 cells stop
  detecting. While it is snuffing at least one detector, the
  Snuffer itself is revealed. Bastion detection is unaffected.
Echo Weaver: T2, 230 · ground · Ethereal
  Arcane range 4, G+A · HP 380 · 14 / 1.0 s
  Every 7 s, conjures an Echo of the most expensive ally within
  3 cells (50% HP, 30% damage, lasts 8 s, max 2).
Puppeteer: T3, 580 · ground · Ethereal
  Arcane range 5, G+A · HP 1300 · 20 / 1.2 s
  Strings of Command: every 10 s, takes control of the most
  expensive non-T3 enemy within 5 cells for 6 s.
Ghost Galleon: T3, 650 · flying · Ethereal
  Arcane range 4, G+A · HP 1500 · 40 / 2.0 s
  Broadside: every volley hits up to 4 targets.
*Mourning Giant: T3, 540 · ground · Ethereal
  Arcane melee cleave (1-cell arc), G · HP 1900 · 60 / 1.4 s
  Lament: +5% damage each time an ally dies within 4 cells
  (max +50%).
Moonlit Watcher: T3, 470 · flying · Ethereal
  Arcane range 8, G+A · HP 900 · 85 / 2.5 s
  Detector (radius 6). Pinpoint: double damage vs cloaked
  targets.

## 9. Opponent, Battle Lab, saving
- Bot with a random personality each match (Balanced, Swarm,
  Fortress, Sky, Shadow, Champion) and difficulties Easy /
  Normal / Hard / Brutal. Only Brutal cheats (+20% income).
  Champion promotes 2–3 cards and pours gold into them.
  [Phase 1.5] Champion promotes its best card from wave 5 and a
  second from wave 10, and spends up to 25% of its gold on their
  cheap hero levels. Shadow always plays Gloam and leans only
  slightly toward permanently cloaked units; Sky leans toward
  flyers and anti-air; Fortress toward Heavy units and tanks.
  Every bot buys Lamp Snuffers only against detectors, and stops
  saving for tech when its grid is worth under 75% of the enemy's.
- [Phase 1.5] Tech timing: Normal and harder bots buy Tier II by
  wave 4–5 and Tier III by wave 9–10 (Easy 4 waves later, Swarm 2
  later), saving gold for two waves beforehand, unless they are
  about to lose (own Bastion under 40% and behind). After Tier
  III they save for Tier III cards until they own 2 (+1 every 4
  waves).
- The bot invests, techs and upgrades: Attack on unit types it
  owns 4+ copies of, Armour against low-damage armies, Speed on
  fast hitters, HP on tanks. It puts tanks in front (and pairs
  cloaked assassins like Hushblade with a frontline), ranged and
  artillery behind, and support and detectors in the middle. It
  reacts to your last spawned formation (anti-air vs flyers,
  detectors vs cloak, Blast or damage over time vs armour,
  Arcane vs Ethereal) and borrows units from other races when
  its own can't answer.
- Battle Lab (sandbox): edit both grids, unlimited gold, set tech,
  upgrade levels and heroes, pause, step, 1×/2×/4× speed, show
  ranges, search boxes and detection radii, a damage meter per
  unit type, and "run 20 seeds" for a win percentage.
- Save formations locally.

## 10. Look, sound, phone UX
- All art drawn in code, neon vector style, no image files. Race
  shapes and colors as above; tier shown by size and outline;
  flyers cast an offset shadow; cloaked units shimmer; detectors
  show a faint radar ring; heroes are bigger with a gold outline
  and a name tag. Pierce = thin streaks, Blast = arcing shells
  and explosions, Arcane = glowing orbs and beams. Hit flashes,
  death bursts, light screen shake (toggle). Bake glow into
  pre-rendered textures: no per-sprite shaders or post-FX.
- [Reskin, Greg's pick "C"] The battle is drawn side-on like a
  classic lane war game: your fort on the left, the enemy's on the
  right, the lane running across the screen. The field's 8 columns
  become depth on a dirt road (column 1 at the back). Chunky
  cartoon units drawn in code (big heads, thick outlines, team
  scarves: blue = you, red = enemy) with walk bob, attack lunge,
  hit flash and a tumble on death; flyers float above the army.
  Sky, clouds and parallax hills behind. The camera follows the
  fight, drag sideways to pan, pinch to zoom. Rules, waves and the
  formation grid are unchanged.
- Small procedural sound effects with Web Audio; mute button.
- [Phase 1.5] FPS counter, off by default, switched on in the
  main-menu settings (saved): frames per second and the worst
  frame time of each half second, at the top of the screen.
- Portrait iPhone layout (390 × 844 reference), safe-area insets
  respected, no hover. Every touch target at least 44 px, except
  grid rows, which may shrink to 38 px (see below).
- Two screen states, never crammed together:
  1. Battle view: the battlefield gets about 75% of the screen
     (camera follows the fight; drag to pan, pinch to zoom out).
     Slim top HUD: both Bastions' HP, gold, income, wave timer,
     and your heroes' portraits (alive or respawning).
     Bottom bar: Formation, Invest, Tech, Upgrades, pause/speed.
  2. Formation sheet: slides up over the battle, which keeps
     running. It never scrolls and must fit about 660 px of
     height (Safari with its toolbars showing): a header with the
     wave timer, My grid / Enemy tabs and the Resonance and Triad
     chips; the 8 × 10 grid with touch-action: none, columns
     about 46 px wide and rows that flex down to a minimum of
     38 px (full size in the home-screen app); one
     horizontal-scroll row of filter pills (race, tier, Flying,
     Cloaked, Detector, Anti-air, Splash, Support, Pack); and
     one horizontal-scroll strip of shop cards. While you drag a
     placed card, the shop strip turns into the sell zone. The
     Enemy tab shows their last spawned formation.
- Tap a card, then tap cells to place (keeps placing until
  cancelled). Drag to move, drag onto the sell zone to sell,
  long-press for an info card (stats, armour, tags, ability,
  damage chart, upgrade buttons, "Promote to Hero"). Heroes have
  a gold border on the grid.
- Upgrades panel: heroes in a row at the top, then each unit type
  you own, with all four tracks, current values and next costs.
- Short first-time tips: waves, formation, armour, heroes, cloak
  and detection.

## 11. Tech and architecture (copy these rules into CLAUDE.md)
- Vite + TypeScript (strict) + Phaser (current stable) + Vitest.
  No backend; localStorage for saves. Must run in iPhone Safari
  and stay Capacitor-ready (relative paths, no server). Add a PWA
  manifest.
- Phaser draws ONLY the battlefield. All HUD, shop, grid editor,
  info cards and Battle Lab panels are HTML/CSS over the canvas.
- src/sim: pure deterministic simulation. No Phaser, DOM,
  Math.random or Date.now. Fixed 20 Hz tick, seeded RNG, spatial
  hash. Iterate units in id order and break every tie (targets,
  auras, separation) by unit id. Use vector math, not
  Math.sin/cos/atan2, inside the sim.
- Update auras and detection every 4 ticks (5 Hz) through the
  spatial hash. Pre-allocate scratch arrays; no allocations per
  tick.
- The renderer reads sim snapshots and interpolates.
- src/data: units, races and balance numbers as typed data, the
  single source of truth. Abilities are small reusable effect
  handlers referenced from the data.
- src/ai, src/render (Phaser, procedural art), src/ui (DOM).
- Performance: 300+ units at 60 fps on an iPhone 12-class phone.
  Pool objects, pre-render unit shapes, cap particles, cut
  effects if fps drops.
- Generate docs/UNITS.md from the data.
- Add a GitHub Actions workflow that builds and deploys to GitHub
  Pages (set the Vite base path) so I can play on my iPhone. Tell
  me exactly what to turn on in the repo settings and the final
  URL. If you can't push workflow files, save it as
  docs/deploy-workflow.yml and tell me how to add it. If Pages
  isn't available (e.g. private repo on a free plan), tell me my
  options.

## 12. Tests and balance
- Vitest: damage table; armour (hits can reach 0, damage over
  time ignores it, units keep attacking a target they can't
  hurt); the 3 s stalemate rule; the search box (3 cells sideways,
  backward reach, turning on attackers from behind); spawn cells
  pushing enemies clear; air/ground targeting; the air-only
  Bastion and leash rules (use a test-only fixture unit, since no
  Phase 1 unit is air-only); cloaked units can't be targeted
  without detection, can be inside a detector's radius, and still
  take splash; Lamp Snuffer (2.5-cell aura, revealed while
  snuffing, can't touch Bastion detection); Gloam Ambush,
  including Hushblade's bonus without losing cloak; support
  leash; artillery minimum range; grid-to-spawn mapping including
  2×2 T3; Resonance counting different types and updating only at
  wave spawn; additive upgrades and level 50+ in every track
  (several attacks per tick, big-number display); heroes (staying
  alive with the 25% heal, respawning when dead, uniqueness, pack
  merging, separate upgrades priced from inherited levels with
  full-price Armour, bounty without upgrades, selling); economy
  (income, bounty, invest, sell, upgrade costs); determinism
  (same seed + inputs = same final state hash).
- tools/balance-sim.ts: headless, worker threads, two modes:
  --fast (about 60–90 s; you run this) and --full (about
  10 min; leave it for me to run by hand).
  a) Random bot-vs-bot matches (personalities and seeds).
  b) Scripted matchups: cloak rush vs no detection; cloak rush vs
     detection; Lamp Snuffer + permanent cloak vs detector-heavy;
     T1-only swarm vs mixed tiers; all-air vs anti-air; tight
     formation vs the same units with empty timing rows; left-
     flank-heavy vs balanced columns; armour stack vs swarm;
     armour stack vs damage over time; 3 heroes vs balanced army;
     hero vs big hitters.
  Report per unit: pick rate, win rate when fielded, damage per
  gold, survival. Per race and per personality: win rate. Pack
  heroes (Mossling, Ashmoth) reported separately. Plus every
  scripted result. Flag outliers and any match that reaches
  wave 30, adjust the data (max 30% per number), rerun --fast up
  to 3 times, and write docs/BALANCE_REPORT.md.
- Targets: Normal-bot matches last 6–9 min; by wave 15 a typical
  army has 20–30 cards; each race wins 45–55%; counters win about
  70–85% of their matchups, never 100%.

## 13. Phase 1 milestones
Keep the game playable at every step. After each milestone, run
the tests and the build, update docs/PROGRESS.md, then commit.
1. Scaffold, CLAUDE.md, Pages deploy. Sim core: field, Bastions,
   spawn-from-grid, marching, search box, soft separation,
   targeting, combat with armour, 4 starter units, basic
   rendering, determinism test.
2. DOM UI: Battle view, Formation sheet, shop, grid editing, info
   cards. Economy, waves, tech tiers, win/lose, a simple bot.
3. All 18 Phase 1 units: damage types, flying, cloak and
   detection (incl. Lamp Snuffer), support leash, race traits,
   Resonance, Triad.
4. Upgrades and heroes, Beacon, overtime, Enemy tab, bot
   personalities and difficulties.
5. Battle Lab and saved formations.
6. Polish: effects, sound, tips, performance pass, balance sim
   (--fast) with scripted matchups and report, README (how to
   run, how to play).
Then STOP. Tell me what works, how to play, the Pages URL, known
issues, and anything in this brief you'd change before Phase 2.

## Phase 1.5 changes

This document stays the single source of truth: rules changed in
Phase 1.5 are edited in place above and marked [Phase 1.5].
Balance numbers that moved are listed in docs/DECISIONS.md.

Phase 1.5 unit numbers (brief value → current; the live values
are in src/data/units.ts and docs/UNITS.md):
- Ticker Rifle damage 8 → 7.
- Gearstorm Gatling damage 10 → 8.
- The Anvil HP 1900 → 1650, damage 95 → 85.
- Ashmoth (brief 55 HP / 6) → 70 HP / 9 each.
- Hushblade (brief 100 HP / 11) → 150 HP / 16.
- Duskwing Harrier HP 380 → 400, damage 25 → 30.
- Lamp Snuffer HP 360 → 450.
- Mourning Giant HP 1900 → 2200, damage 60 → 80.
- Phase 1 changes that stay: Rivetjack HP 185, Mossling 55 HP /
  5, Thornspitter HP 140, Truffle Hound HP 430.

## Phase 2a: modern armies (2026-12-07)
Greg chose "three modern armies" and approved the rule cuts.
- Units renamed and re-themed, mechanics unchanged (ids kept):
  Iron Division: Shield Trooper, Rifleman, Recon Drone,
  Demolition Expert, Autocannon IFV, Main Battle Tank.
  Rapid Response: Breacher Squad, Ranger, Combat Medic, Mortar
  Team, K9 Handler, Medevac Gunship.
  Spectre Systems: Scanner Bot, Quadcopter Pair, Stealth
  Operative, Strike Drone, EW Jammer, Combat Mech.
- Display names: bodies light/heavy/ethereal = Infantry / Armour /
  Robotic; damage pierce/blast/arcane = Ballistic / Explosive /
  Energy; cloak = Camo, detector = Spotter.
- Removed: Resonance, Triad, Beacon (see sections 5 and 7).
- Art: animated rigs (6 walk frames, aim, fire with muzzle flash,
  recoil). Vehicles explode into burning wrecks, soldiers fall,
  aircraft spin down. All three armies are animated.
- Balance after the cuts (Phase 2a): Combat Mech 2200 -> 2000 HP,
  damage 80 -> 70; Strike Drone damage 30 -> 26; Stealth Operative
  damage 16 -> 14; Breacher Squad 55 -> 62 HP, damage 5 -> 6.

## Phase 2b: mass battles and a modern battlefield (2026-12-07)
Greg: "after a while units stack and enormous armies form on both
sides... they grow because they don't die and start stacking."
- Spawn rate is unchanged (each card spawns once per wave).
- Units hit each other for only 10% of normal damage until wave
  17, then +10 points per wave up to full damage at wave 26. Bases,
  base turrets and hits on bases are unchanged. Armies pile up to
  about 350 units on the field, then the late-game clash breaks
  one side. [COMBAT in balance.ts]
- Unit cap 200 -> 400 per side.
- Health bars only show below 50% HP (plus heroes and Tier III).
  With 220+ units on the field, bars are plain rectangles and
  effects are reduced; the camera zooms out (up to 28%) as the
  armies grow.
- Battlefield: dusk haze sky, ruined city skyline, smoke columns,
  asphalt road with craters, jersey barriers and wrecks behind,
  sandbags, barbed wire and tank traps in front. Bases are concrete
  command bunkers with a twin-cannon turret.
- Soldiers redrawn with realistic proportions (smaller heads,
  longer bodies) so they read as soldiers, not mascots.
- Healing (medics, medevac, Field Medicine) is scaled by the same
  damage share. Balance for the slower fights: Iron HP bonus 30%,
  Spectre first strike +50%, Combat Mech 1800 HP, Quadcopter
  damage 8.

END OF BRIEF

## Phase 3: simple play and the overhead view (2026-12-24)
Greg found the game unplayable and hard to understand, and pointed at the classic arcade layout: a base on high ground per side, a grid on the ground, the fight on the low ground between. Rules elsewhere in this file still apply except where changed here.
- **[Phase 3] View:** tilted overhead view (replaces the side view in §10). Your base and 8×10 grid sit on a raised plateau at the bottom of the screen, the enemy's at the top; ramps with chevrons lead down to the low-ground battlefield. Art and armies are our own.
- **[Phase 3] Placing:** pick a unit in the bottom build panel, then tap a free tile on your grid (2×2 units cover the tapped tile). The unit stands on its tile and sends a copy every wave. Tap a placed unit for its card and a Remove (sell) button. The separate grid sheet, Formation, Invest, Tech, Upgrades, heroes and the sell zone are gone from matches (Lab keeps them).
- **[Phase 3] One army each:** you pick one of the three armies on the menu; the bot plays a different one. Tier 2 unlocks at wave 5, tier 3 at wave 10 for both sides (no tech purchases).
- **[Phase 3] Readability:** blue/red team rings under every unit, a strength meter ("You are winning / Even fight / Enemy is stronger") with live unit counts, one-line hints that never block taps, menus pause the match. Base / Battle buttons switch the camera; drag to look around.
- ~~[Phase 3] Mass battles: unit damage share 18% until wave 14, then +10% per wave.~~ Replaced in Phase 3c.
- **[Phase 3c] Stacking comes from strong units:** the share of unit damage a unit takes depends on that unit, not on the wave: Tier I 100% (basic units die at a normal pace), Tier II 30%, Tier III 12%, ×0.7 per unit level above 1. From wave 19 every share rises by 8% per wave so long matches end. Healing uses the same share. Greg: "the army should only start stacking when there are strong units".
- **[Phase 3c] Unit levels (upgrades):** pick a unit you own in the build panel (Level button) or tap it on your grid (Upgrade button in its card). Levels 1 to 3; each level costs 2× then 4× the unit's price and gives +30% damage and +30% health to every unit of that type, now and later. Levels show as L2/L3 on the build buttons, gold chevrons on the tiles, and slightly larger units with wider rings. The bot levels a type once it has about three copies or its grid is full.
- **[Phase 3c] Army tuning for the one-army game:** health and damage multipliers per army (ARMY_HP_MULT, ARMY_DMG_MULT in balance.ts).

# Squadron Strike: rework proposal

Greg's feedback after playing Phase 1.5: it should look and feel like an Age of War–style game, not a top-down grid
auto-battler. This proposal covers three options for an **original** game in that genre: a side-view lane between two
bases where you spawn units and push. It borrows no names, art, eras or text from any existing game.

## What "that genre" means here (shared by all options)

- **Side view, one horizontal lane.** Your base is on the left and the enemy's on the right. Units walk toward each
  other, stop at the first enemy and trade blows. Ranged units fire over the front line.
- **Landscape on iPhone.** A horizontal lane doesn't fit a 390 px-wide portrait screen. The camera shows about a third
  of the lane, and you drag to scroll (or tap the minimap). There's a bottom bar of big spawn buttons.
- **Chunky, readable cartoon look.**
  - Big-headed units with thick dark outlines and flat colours plus one shade.
  - 3–4 frame animations (walk bob, wind-up, hit, fall over).
  - Clear HP bars, damage numbers, and a hit-stop pop on big hits.
  - Bright parallax background with three layers.
  - Art is drawn in code (shapes and outlines baked to textures, like now but side-on), so it stays original and loads
    fast. Later it can be swapped for a CC0 sprite pack or commissioned art without touching the sim.
- **Base:** has an HP bar and 1–3 turret slots you buy and upgrade. There's also a special power on a long cooldown
  (for example a barrage across the lane).
- **Economy:** passive gold plus kill bounty. Kills also give **XP**, which unlocks the next age (if there are ages,
  see the options below).

## Option A: Classic tap-to-spawn with ages (recommended)

- **Spawning:** tap a unit button. It costs gold, goes into a short build queue (about 1–3 s per unit) and walks out of
  your base. There are about 5 buttons per age: melee, ranged, tank, anti-air flyer and one special.
- **Ages:** 4 ages, unlocked with XP. Each one restyles your base and turrets and replaces your unit buttons with
  stronger units. Their themes are our own, for example:
  1. Driftwood & Bone
  2. Brass & Steam
  3. Stormglass
  4. Starforged
- **Our three races** (Cog, Bloom, Gloam) become the factions you pick at the start. Each has its own look and twist in
  every age, so a match is "my faction through 4 ages".
- **Match feel:** 5–8 min. You make constant small decisions (what to spawn, when to save for the next age, turret vs
  units), much like the genre's classic games.
- **Bot:** decides spawns every few seconds from its gold, the enemy's front units and its personality. It saves for
  ages and turrets.
- **Pros:** this is exactly the genre's feel, it's fast to learn on a phone, and it uses our races and tiers directly.
- **Cons:** the formation grid goes away, along with the "layout is the plan" idea.

## Option B: Tap-to-spawn plus a "squad deck"

- Same lane, look and ages as A. Instead of single units, you build up to **4 squad cards** between waves, for
  example "2 spears + 1 archer". Tapping a squad spawns all of it in that order.
- **Pros:** keeps a little of the formation-planning idea.
- **Cons:** it's an extra screen and an extra concept. It reads less like the genre and is slower to play on a phone.

## Option C: Reskin only (keep the auto-battler, show it side-on)

- Keep the grid, waves and auto-spawning. Only the battle view becomes a side-view lane with cartoon sprites.
- **Pros:** least work (about 1–2 days), and all the balance work stays valid.
- **Cons:** it still *plays* like the current game: you watch instead of act. I don't think this fixes what Greg
  dislikes.

## What we keep from the current code

| Part | A | B | C |
|---|---|---|---|
| Deterministic sim loop, RNG, events, tests framework | keep | keep | keep |
| Combat rules: damage types × body types, armour, cloak/detection, abilities (bleed, spore cloud, mark, backstab, splash) | keep, simplified to 1D | keep | keep |
| Unit data (45 units, 3 races, tiers) | remap tiers → ages; add per-age units | same | keep |
| Economy (gold, bounty, upgrade cost curves) | keep and add XP | keep and add XP | keep |
| Movement/targeting (2D grid, search box, spatial hash) | replace with 1D lane (simpler) | replace | keep |
| Formation grid, Formation sheet UI, Battle Lab | drop (Lab can become a spawn sandbox) | adapt | keep |
| Bot | rewrite decisions; keep personalities | rewrite | keep |
| Balance-sim tooling (`--fast`, pers/race scripts) | keep, retarget | keep | keep |
| Phaser renderer and textures | rewrite for side view | rewrite | rewrite |
| Settings, sound, tips shell, FPS counter, Pages deploy | keep | keep | keep |

Roughly a third of the code carries over for A and B (sim core, combat, data, economy, tooling, shell). Rendering, lane
movement, the controls UI and the bot are new.

## Recommendation

**Option A.** It's the one that will actually feel like the genre Greg wants. Our races map onto it naturally (faction
× 4 ages), and the 1D lane is simpler than the current 2D sim, so it should be quicker to make fun and balance.

Suggested first milestone (about 1–2 sessions): a landscape lane with two bases and Age 1 only, with 4 units per faction,
tap-to-spawn with a queue, one turret slot, a simple bot and the new cartoon art style. That's enough to play on an
iPhone and judge the feel before building ages 2–4.

**Decisions for Greg:**
1. Which option (A / B / C)?
2. Is landscape OK?
3. Should the three factions stay, or should everyone share one roster that evolves through the ages?

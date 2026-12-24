# Progress

Phase 1 milestones (section 13 of the brief).

- [x] **M1** Scaffold, CLAUDE.md, Pages deploy workflow. Sim core: field, Bastions, spawn-from-grid, marching, search box, soft separation, targeting, combat with armour, starter units, basic rendering, determinism test.
- [x] **M2** DOM UI: Battle view, Formation sheet, shop, grid editing, info cards. Economy, waves, tech tiers, win/lose, simple bot.
- [x] **M3** All 18 Phase 1 units: damage types, flying, cloak and detection (incl. Lamp Snuffer), support leash, race traits, Resonance, Triad.
- [x] **M4** Upgrades and heroes, Beacon, overtime, Enemy tab, bot personalities and difficulties.
- [x] **M5** Battle Lab and saved formations.
- [x] **M6** Polish: effects, sound, tips, performance pass, balance sim (--fast) with scripted matchups and report, README.

## Status notes

- 2026-12-06: M1–M6 done in one session. See DECISIONS.md for interpretations and the balance log.
- Known gaps for Phase 2: match length is short (median ~3.8 min vs 6–9 target), Cog is the strongest race, heroes/Champion bot underperform. Details in BALANCE_REPORT.md and DECISIONS.md.

## Phase 1.5 (pacing, heroes, balance)

- [x] Step 1: defender advantage (Bastion 12k, turret splash, home ground, catch-up income).
- [x] Step 2: heroes (0.5× promotion, ×2 stats, +3 armour, 50% wave heal) and Champion bot.
- [x] Step 3: tech timing and Tier III card saving.
- [x] Step 4: race and personality balance.
- [x] Step 5: FPS counter toggle.
- 2026-12-06: median match 6.9 min (63% in 6–9), first-big-fight winner wins 63%, Tier III units in 98% of matches.
  Open: ~6% of matches reach wave 30 (spawn push stalls full grids); Balanced bot ~59%; scripted counters still mostly
  0%/100% because fixed formations are deterministic. Quick tuning tools: `tools/pers.sh`, `tools/race.sh`.

## Phase 2a: modern armies
- [x] Rename 18 units and 3 armies; rule cuts (Resonance, Triad, Beacon).
- [x] Animated rigs for Iron Division; new death effects.
- [x] Rigs for Rapid Response and Spectre Systems; shop icons use the new art.
- [x] Balance re-run after the cuts (armies 46–55%, median match 6.8 min).

## Phase 2b: mass battles and modern battlefield
- [x] Units survive and pile up (damage ramp), unit cap 400, crowd-mode rendering, auto zoom-out.
- [x] Modern-war scenery and command bunkers.
- [x] Soldiers redrawn with realistic proportions.

## Phase 3: simple play, overhead view
- [x] One army per side, auto tiers, strength meter, team rings, non-blocking hints, pause on menus.
- [x] Overhead tilted view: high-ground bases and grids, low-ground battlefield, ramps and chevrons.
- [x] Pick a unit in the build panel, tap a tile to place it; Base / Battle camera buttons.
- [ ] Greg's feedback on the new view; balance pass for one-army play.

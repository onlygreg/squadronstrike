# Squadron Strike

A mobile-first 1v1 lane tug-of-war auto-battler. Rows are ranks, columns are files.

_Working title in the design brief: RANK & FILE (rows are ranks, columns are files)._
You never control units: you buy unit cards, arrange them on an 8 × 10 formation grid,
and every 20 seconds each card spawns its unit on that exact spot. The army marches at
the enemy Bastion. Destroy it to win.

Phase 1 prototype: 18 of 45 units, 3 races, a bot with 6 personalities and 4 difficulties,
a Battle Lab sandbox, and saved formations. Everything is drawn in code; no image or sound files.

**Play:** https://onlygreg.github.io/squadronstrike/ (once GitHub Pages is enabled, see below).
On iPhone, open it in Safari and use Share → Add to Home Screen for full-screen play.

## How to play

1. **Start a match** from the menu and pick a difficulty (Normal is a good first game).
2. **Formation** (bottom-left button) slides up your grid. Row 1 is your front line.
   - Tap a card in the shop strip, then tap cells to place it. It keeps placing until you tap **Done**.
   - Drag a placed card to move it (free). Drag it onto the red sell zone to sell it for 70%.
   - Tap or long-press any card for its info card: stats, damage chart, upgrades, **Promote to Hero**.
   - Changes apply at the next wave. The **Enemy** tab shows the enemy's formation as of their last spawn.
3. **Waves:** 20 s of prep, then both sides spawn every 20 s. Everyone moves at the same speed,
   so row order decides who meets the enemy first, and empty rows are deliberate delays.
   Columns mostly hold their own lanes (units only look 3 cells sideways).
4. **Gold:** 500 to start, `100 + 8 × wave` each wave, plus kill bounties.
   **Invest** (+15 income per wave), **Tech** (Tier II from wave 3, Tier III from wave 7),
   and **Upgrades** (Attack, Armour, Speed, HP per unit type, no caps).
5. **Armour** blocks that many points from every hit, so swarms of small hits can do nothing
   (look for the metal sparks). Blast, big hitters and damage over time crack armour.
6. **Cloak:** Gloam units spawn cloaked; Hushblade and Soot Sapper stay cloaked. You can only
   target them inside a detector's radius (Searchlight Gyro, Truffle Hound, Lantern Bearer) or near your Bastion.
   Splash still hits them. Lamp Snuffer switches off enemy detectors near it.
7. **Resonance:** field 2 / 4 / 6 *different* unit types of a race for its bonuses I / II / III.
   **Triad:** 2+ types of every race gives everything +8% damage and HP.
8. **Heroes:** promote any placed card (costs half its price). A hero is one unique body with double HP and damage
   and +3 armour, with its own upgrade tracks. It heals 50% each wave while alive and respawns if it dies.
9. **Beacon:** the gold circle at mid-field. Hold more units inside it for 4 s to earn +20 gold per wave.

Top-right: mute and menu. Bottom bar: pause and 1×/2×/4× speed.
Drag the battlefield to look around and pinch to zoom out; it re-follows the fight after a few seconds.

### Battle Lab

Menu → Battle Lab. Edit both grids (**Grids**, then **Switch side**) with unlimited gold, free upgrades
(+1, all +10, all +50 in the info card) and heroes, set each side's tech, pause/step/+1 s, 1×/2×/4×,
show ranges, search boxes and detection radii, open the damage meter, reset the battle,
and **20 seeds** to get a win percentage for the current grids. Save and load formations with 💾.

## Develop

```bash
npm ci
npm run dev -- --host   # open the printed LAN URL on your phone
npm test                # Vitest
npm run build           # type check + production build into dist/
npm run balance         # headless balance sim, --fast (~30-90 s) -> docs/BALANCE_REPORT.md
npm run balance:full    # ~10 min, run by hand
npm run units-md        # regenerate docs/UNITS.md from src/data
```

Stack: Vite + TypeScript (strict) + Phaser 4 (battlefield only) + HTML/CSS UI + Vitest.
No backend; saves live in localStorage. Relative paths everywhere, so it also works inside Capacitor.

Docs: [design brief](docs/GAME_DESIGN.md) · [decisions](docs/DECISIONS.md) · [progress](docs/PROGRESS.md) ·
[units](docs/UNITS.md) · [balance report](docs/BALANCE_REPORT.md).

## Deploy (GitHub Pages)

`.github/workflows/deploy.yml` runs the tests, builds, and publishes `dist/` on every push to `main`.
In the repo on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
The site is then at `https://<user>.github.io/<repo>/`.

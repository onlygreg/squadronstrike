# Squadron Strike

Mobile-first 1v1 lane tug-of-war auto-battler. The full design brief is
[docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) (word for word). Progress lives in
[docs/PROGRESS.md](docs/PROGRESS.md); every judgement call is logged in
[docs/DECISIONS.md](docs/DECISIONS.md). Unit stats: [docs/UNITS.md](docs/UNITS.md) (generated).

## Commands

| What | Command |
|---|---|
| Install | `npm ci` |
| Dev server (open on phone via LAN IP) | `npm run dev -- --host` |
| Tests | `npm test` |
| Type check | `npm run typecheck` |
| Production build (`dist/`) | `npm run build` |
| Regenerate docs/UNITS.md | `npm run units-md` |
| Balance sim, fast (~60–90 s) | `npm run balance` |
| Balance sim, full (~10 min, run by hand) | `npm run balance:full` |

Deploy: `.github/workflows/deploy.yml` builds and publishes `dist/` to GitHub Pages on every push to `main`.

## Layout

- `src/data` – units, races, balance numbers: typed data, the single source of truth. Abilities are referenced by `kind` with params.
- `src/sim` – pure deterministic simulation (`world.ts` is the core; `economy.ts`, `grid.ts`, `rng.ts`, `unit.ts`).
- `src/ai` – the bot (personalities, difficulties).
- `src/game` – fixed-step controller and headless runner.
- `src/render` – Phaser battlefield only, procedural textures.
- `src/ui` – all HUD, formation sheet, shop, info cards, panels, Battle Lab (HTML/CSS over the canvas).
- `tests` – Vitest. `tools` – balance sim, docs generator.

## Rules (from section 11 of the brief)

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
  Pages (set the Vite base path) so I can play on my iPhone.

## Working agreements

- Keep the game playable at every step. After each milestone: tests + build, update docs/PROGRESS.md, commit.
- Log judgement calls in docs/DECISIONS.md instead of asking.
- Balance changes: max ±30% per number from the brief's starting values.

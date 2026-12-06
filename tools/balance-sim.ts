/**
 * Headless balance simulator.
 *   npx tsx tools/balance-sim.ts --fast   (~60-90 s)
 *   npx tsx tools/balance-sim.ts --full   (~10 min; run by hand)
 * Writes docs/BALANCE_REPORT.md.
 */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Bot, type Personality, PERSONALITIES } from '../src/ai/bot';
import { RACE_IDS } from '../src/data/races';
import { PHASE1_UNITS, UNIT_BY_ID } from '../src/data/units';
import type { RaceId } from '../src/data/types';
import type { Levels, Track } from '../src/sim/economy';
import { Sim, type Card } from '../src/sim/world';

// ───────────────────────────── scripted matchups ─────────────────────────────

interface Side { cards: [string, number, number][]; heroes?: number[]; up?: Record<string, Partial<Levels>>; heroUp?: Partial<Levels> }
interface Scripted { name: string; a: Side; b: Side; expect: string }

const row = (id: string, r: number, cols: number[]) => cols.map((c) => [id, c, r] as [string, number, number]);
const ALL = [0, 1, 2, 3, 4, 5, 6, 7];

const STANDARD: Side = {
  cards: [...row('rivetjack', 1, ALL), ...row('mossling', 2, [0, 3, 4, 7]), ...row('ticker', 4, ALL), ...row('thornspitter', 5, [0, 1, 2, 5, 6, 7]), ...row('sapTender', 6, [2, 5])],
};
const DETECT: Side = {
  cards: [...row('rivetjack', 1, ALL), ...row('mossling', 2, [0, 3, 4, 7]), ...row('ticker', 4, ALL), ...row('lantern', 3, [2, 5]), ...row('truffleHound', 2, [2, 5]), ...row('searchlight', 5, [3, 4]), ...row('sapTender', 6, [2, 5])],
};
const BALANCED_ARMY: Side = { cards: [...STANDARD.cards, ...row('gatling', 3, [1, 3, 4, 6])] };
const CLOAK_RUSH: Side = {
  cards: [...row('hushblade', 1, ALL), ...row('hushblade', 2, [1, 3, 4, 6]), ...row('sootSapper', 3, [1, 3, 4, 6]), ...row('lantern', 5, [3])],
};
const SNUFF_CLOAK: Side = {
  cards: [...row('hushblade', 1, ALL), ...row('lampSnuffer', 2, [1, 3, 4, 6]), ...row('sootSapper', 3, [2, 5]), ...row('hushblade', 3, [0, 7])],
};
const DETECTOR_HEAVY: Side = {
  cards: [...row('rivetjack', 1, [1, 2, 5, 6]), ...row('truffleHound', 2, [0, 2, 5, 7]), ...row('lantern', 3, [1, 3, 4, 6]), ...row('searchlight', 4, [2, 5]), ...row('ticker', 5, [1, 3, 4, 6])],
};
const T1_SWARM: Side = {
  cards: [...row('mossling', 1, ALL), ...row('rivetjack', 2, ALL), ...row('ticker', 3, ALL), ...row('ticker', 4, ALL), ...row('thornspitter', 5, ALL), ...row('mossling', 6, [0, 2, 4, 6]), ...row('mossling', 7, ALL)],
};
const MIXED: Side = {
  cards: [['anvil', 0, 1], ['mourningGiant', 6, 1], ...row('rivetjack', 1, [2, 3, 4, 5]), ...row('gatling', 3, [1, 3, 4, 6]), ['sporelobber', 2, 5], ['sporelobber', 5, 5], ...row('sapTender', 4, [2, 5]), ['canopyWhale', 3, 6]],
};
const ALL_AIR: Side = {
  cards: [...row('ashmoth', 1, ALL), ...row('duskwing', 2, [0, 2, 5, 7]), ...row('searchlight', 3, [1, 3, 4, 6]), ['canopyWhale', 3, 4], ...row('ashmoth', 6, ALL)],
};
const ANTI_AIR: Side = {
  cards: [...row('rivetjack', 1, [2, 5]), ...row('gatling', 2, [0, 2, 4, 6]), ...row('ticker', 4, ALL), ...row('thornspitter', 5, ALL), ...row('lantern', 6, [2, 5]), ...row('thornspitter', 7, ALL)],
};
const tight = (gap: boolean): Side => ({
  cards: [...row('rivetjack', 1, ALL), ...row('ticker', gap ? 4 : 2, ALL), ...row('thornspitter', gap ? 7 : 3, ALL), ...row('sapTender', gap ? 9 : 4, [2, 5])],
});
const LEFT: Side = {
  cards: [...row('rivetjack', 1, [0, 1, 2, 3]), ...row('rivetjack', 2, [0, 1, 2, 3]), ...row('ticker', 3, [0, 1, 2, 3]), ...row('ticker', 4, [0, 1, 2, 3]), ...row('thornspitter', 5, [0, 1, 2, 3])],
};
const BALANCED_COLS: Side = {
  cards: [...row('rivetjack', 1, ALL), ...row('ticker', 3, ALL), ...row('thornspitter', 4, [1, 3, 4, 6])],
};
const ARMOUR: Side = {
  cards: [...row('rivetjack', 1, ALL), ...row('rivetjack', 2, ALL), ...row('gatling', 3, [1, 3, 4, 6])],
  up: { rivetjack: { arm: 6 }, gatling: { arm: 3 } },
};
const SWARM: Side = {
  cards: [...row('mossling', 1, ALL), ...row('mossling', 2, ALL), ...row('mossling', 3, ALL), ...row('ashmoth', 4, ALL), ...row('mossling', 5, ALL)],
  up: { mossling: { atk: 3 } },
};
const DOT: Side = {
  cards: [...row('mossling', 1, ALL), ...row('thornspitter', 3, ALL), ...row('thornspitter', 4, ALL), ['sporelobber', 1, 6], ['sporelobber', 3, 6], ['sporelobber', 5, 6], ['sporelobber', 7, 6]],
};
const HEROES3: Side = {
  cards: [['anvil', 3, 1], ['mourningGiant', 0, 1], ['gatling', 6, 2], ...row('sapTender', 4, [1, 6])],
  heroes: [0, 1, 2],
  heroUp: { atk: 2, hp: 2, arm: 1 },
};
const BIG_HITTERS: Side = {
  cards: [...row('sootSapper', 1, [0, 2, 4, 6]), ['mourningGiant', 3, 2], ['anvil', 0, 2], ['anvil', 6, 2], ...row('thornspitter', 5, ALL), ['sporelobber', 3, 6]],
};
const HERO1: Side = { cards: [['anvil', 3, 1], ...row('sapTender', 3, [2, 5])], heroes: [0], heroUp: { atk: 3, hp: 4, arm: 4 } };

export const SCRIPTED: Scripted[] = [
  { name: 'Cloak rush vs no detection', a: CLOAK_RUSH, b: STANDARD, expect: 'A wins' },
  { name: 'Cloak rush vs detection', a: CLOAK_RUSH, b: DETECT, expect: 'B wins 70-85%' },
  { name: 'Lamp Snuffer + permanent cloak vs detector-heavy', a: SNUFF_CLOAK, b: DETECTOR_HEAVY, expect: 'A competitive' },
  { name: 'T1-only swarm vs mixed tiers', a: T1_SWARM, b: MIXED, expect: 'close' },
  { name: 'All-air vs anti-air', a: ALL_AIR, b: ANTI_AIR, expect: 'B wins 70-85%' },
  { name: 'Tight formation vs same units with timing rows', a: tight(false), b: tight(true), expect: 'different' },
  { name: 'Left-flank-heavy vs balanced columns', a: LEFT, b: BALANCED_COLS, expect: 'B favoured' },
  { name: 'Armour stack vs swarm', a: ARMOUR, b: SWARM, expect: 'A wins 70-85%' },
  { name: 'Armour stack vs damage over time', a: ARMOUR, b: DOT, expect: 'B wins 70-85%' },
  { name: '3 heroes vs balanced army', a: HEROES3, b: BALANCED_ARMY, expect: 'close / A favoured' },
  { name: 'Hero vs big hitters', a: HERO1, b: BIG_HITTERS, expect: 'B wins 70-85%' },
];

function setupSide(sim: Sim, s: 0 | 1, def: Side) {
  sim.sides[s].tech = 3;
  const cards: Card[] = [];
  for (const [id, col, r] of def.cards) {
    const res = sim.placeCard(s, id, col, r);
    if (!res.ok) throw new Error(`scripted placement failed: ${id} ${col},${r}: ${res.reason}`);
    cards.push(res.card!);
  }
  for (const [id, lv] of Object.entries(def.up ?? {})) for (const [t, n] of Object.entries(lv)) sim.buyUpgrade(s, id, t as Track, n!);
  for (const i of def.heroes ?? []) {
    sim.promote(s, cards[i].id);
    for (const [t, n] of Object.entries(def.heroUp ?? {})) sim.buyHeroUpgrade(s, cards[i].id, t as Track, n!);
  }
}

function sideCost(def: Side): number {
  let c = def.cards.reduce((a, [id]) => a + UNIT_BY_ID[id].cost, 0);
  for (const i of def.heroes ?? []) c += UNIT_BY_ID[def.cards[i][0]].cost;
  return c;
}

// ───────────────────────────── jobs ─────────────────────────────

type Job = { kind: 'bot'; seed: number; p0: Personality; p1: Personality } | { kind: 'scripted'; idx: number; seed: number; swap: boolean };

interface SideResult {
  personality: string;
  race: RaceId;
  cards: Record<string, number>;
  heroes: Record<string, number>;
  damage: Record<string, number>;
  invested: Record<string, number>;
  bodies: Record<string, number>;
  deaths: Record<string, number>;
  cardsAt15: number;
  techWave: [number, number];
}
interface BotResult { kind: 'bot'; seed: number; winner: number; time: number; wave: number; firstBig: number; sides: [SideResult, SideResult] }
interface ScriptedResult { kind: 'scripted'; idx: number; seed: number; aWon: boolean; draw: boolean; time: number; wave: number; costA: number; costB: number }
type Result = BotResult | ScriptedResult;

function mainRace(inv: Record<string, number>): RaceId {
  const t: Record<RaceId, number> = { cog: 0, bloom: 0, gloam: 0 };
  for (const [id, g] of Object.entries(inv)) if (UNIT_BY_ID[id]) t[UNIT_BY_ID[id].race] += g;
  return RACE_IDS.reduce((a, b) => (t[b] > t[a] ? b : a));
}

function runJob(job: Job): Result {
  if (job.kind === 'bot') {
    const sim = new Sim({ seed: job.seed });
    const bots = [new Bot(sim, 0, job.p0, 'Normal', job.seed), new Bot(sim, 1, job.p1, 'Normal', job.seed + 7777)];
    const at15 = [0, 0];
    const techWave: [number, number][] = [[-1, -1], [-1, -1]];
    while (sim.winner === -1 && sim.wave <= 45) {
      bots[0].update();
      bots[1].update();
      sim.step();
      for (const k of [0, 1]) {
        const t = sim.sides[k].tech;
        if (t >= 2 && techWave[k][0] < 0) techWave[k][0] = sim.wave + 1;
        if (t >= 3 && techWave[k][1] < 0) techWave[k][1] = sim.wave + 1;
      }
      if (sim.wave === 15 && !at15[0]) {
        at15[0] = sim.sides[0].cards.length;
        at15[1] = sim.sides[1].cards.length;
      }
    }
    const sides = sim.sides.map((s, i) => {
      const cards: Record<string, number> = {};
      const heroes: Record<string, number> = {};
      for (const c of s.cards) {
        cards[c.typeId] = (cards[c.typeId] ?? 0) + 1;
        if (c.hero) heroes[c.typeId] = (heroes[c.typeId] ?? 0) + 1;
      }
      return {
        personality: i === 0 ? job.p0 : job.p1, race: mainRace(s.stats.invested), cards, heroes,
        damage: s.stats.damage, invested: s.stats.invested, bodies: s.stats.bodies, deaths: s.stats.deaths, cardsAt15: at15[i], techWave: techWave[i],
      };
    }) as [SideResult, SideResult];
    return { kind: 'bot', seed: job.seed, winner: sim.winner, time: sim.time, wave: sim.wave, firstBig: sim.firstBigFight, sides };
  }
  const sc = SCRIPTED[job.idx];
  const sim = new Sim({ seed: job.seed, lab: true });
  const [a, b] = job.swap ? [1, 0] as const : [0, 1] as const;
  setupSide(sim, a, sc.a);
  setupSide(sim, b, sc.b);
  const cost = (k: 0 | 1) => Object.values(sim.sides[k].stats.invested).reduce((x, y) => x + y, 0);
  const costA = cost(a);
  const costB = cost(b);
  while (sim.winner === -1 && sim.wave <= 40) sim.step();
  return { kind: 'scripted', idx: job.idx, seed: job.seed, aWon: sim.winner === a, draw: sim.winner === 2 || sim.winner === -1, time: sim.time, wave: sim.wave, costA, costB };
}

// ───────────────────────────── worker ─────────────────────────────

if (!isMainThread) {
  const jobs = workerData as Job[];
  for (const j of jobs) parentPort!.postMessage(runJob(j));
  parentPort!.postMessage('done');
} else if (process.argv[1]?.includes('balance-sim')) {
  void main();
}

async function main() {
  const full = process.argv.includes('--full');
  const nBot = full ? 720 : 120;
  const nScripted = full ? 40 : 10;
  const jobs: Job[] = [];
  for (let i = 0; i < nBot; i++) {
    const seed = 1000 + i;
    jobs.push({ kind: 'bot', seed, p0: PERSONALITIES[i % 6], p1: PERSONALITIES[Math.floor(i / 6) % 6] });
  }
  for (let k = 0; k < SCRIPTED.length; k++) for (let s = 0; s < nScripted; s++) jobs.push({ kind: 'scripted', idx: k, seed: 50 + s, swap: s % 2 === 1 });
  const nw = Math.max(1, Math.min(cpus().length, 8));
  const buckets: Job[][] = Array.from({ length: nw }, () => []);
  jobs.forEach((j, i) => buckets[i % nw].push(j));
  const t0 = Date.now();
  const results: Result[] = [];
  await Promise.all(buckets.map((b) => new Promise<void>((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: b, execArgv: ['--import', 'tsx'] });
    w.on('message', (m) => {
      if (m === 'done') {
        void w.terminate();
        res();
      } else {
        results.push(m);
        if (results.length % 50 === 0) process.stdout.write(`  ${results.length}/${jobs.length}\n`);
      }
    });
    w.on('error', rej);
  })));
  const secs = (Date.now() - t0) / 1000;
  const md = report(results, full, secs);
  writeFileSync(new URL('../docs/BALANCE_REPORT.md', import.meta.url), md);
  console.log(md.split('\n').slice(0, 60).join('\n'));
  console.log(`\n${jobs.length} jobs in ${secs.toFixed(0)} s → docs/BALANCE_REPORT.md`);
}

// ───────────────────────────── report ─────────────────────────────

const pct = (x: number) => `${Math.round(x * 100)}%`;

function report(results: Result[], full: boolean, secs: number): string {
  const bots = results.filter((r): r is BotResult => r.kind === 'bot').sort((a, b) => a.seed - b.seed);
  const scr = results.filter((r): r is ScriptedResult => r.kind === 'scripted');
  const L: string[] = [];
  const flags: string[] = [];
  L.push('# Balance report', '', `_Generated by \`tools/balance-sim.ts ${full ? '--full' : '--fast'}\`: ${bots.length} bot-vs-bot matches (Normal), ${scr.length} scripted battles, ${secs.toFixed(0)} s._`, '');

  const times = bots.map((b) => b.time / 60).sort((a, b) => a - b);
  const med = times[Math.floor(times.length / 2)] ?? 0;
  const in69 = times.filter((t) => t >= 6 && t <= 9).length / Math.max(1, times.length);
  const w30 = bots.filter((b) => b.wave >= 30);
  const c15 = bots.flatMap((b) => b.sides.map((s) => s.cardsAt15)).filter((n) => n > 0);
  const avg15 = c15.reduce((a, b) => a + b, 0) / Math.max(1, c15.length);
  L.push('## Match length', '',
    `- Median ${med.toFixed(1)} min; ${pct(in69)} of matches in the 6–9 min target. Min ${times[0]?.toFixed(1)}, max ${times[times.length - 1]?.toFixed(1)}.`,
    `- Cards on the grid at wave 15: average ${avg15.toFixed(1)} (target 20–30; ${c15.length} sides reached wave 15).`,
    `- Matches reaching wave 30: ${w30.length}${w30.length ? ` (seeds ${w30.map((b) => b.seed).join(', ')})` : ''}.`,
    `- Draws / unfinished: ${bots.filter((b) => b.winner === 2 || b.winner === -1).length}.`, '');
  const fb = bots.filter((b) => b.firstBig >= 0);
  const fbw = fb.filter((b) => b.winner === b.firstBig).length / Math.max(1, fb.length);
  L.push('## First big fight', '', `"First big fight" = the first wave spawn (from wave 3) at which one living army is worth at least 2x the other's (and at least 400 gold). It happened in ${fb.length}/${bots.length} matches; its winner won the match ${pct(fbw)} of the time (target well under 80%).`, '');
  if (fbw >= 0.8) flags.push(`First big fight decides ${pct(fbw)} of matches.`);
  const sidesAll = bots.flatMap((b) => b.sides);
  const by = (k: 0 | 1, w: number) => sidesAll.filter((s) => s.techWave[k] > 0 && s.techWave[k] <= w).length / Math.max(1, sidesAll.length);
  const medTech = (k: 0 | 1) => { const v = sidesAll.map((s) => s.techWave[k]).filter((x) => x > 0).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : -1; };
  const t2m = bots.filter((b) => b.sides.some((s) => Object.keys(s.bodies).some((id) => UNIT_BY_ID[id]?.tier === 2))).length / Math.max(1, bots.length);
  const t3m = bots.filter((b) => b.sides.some((s) => Object.keys(s.bodies).some((id) => UNIT_BY_ID[id]?.tier === 3))).length / Math.max(1, bots.length);
  L.push('## Tech', '', `- Tier II bought by ${pct(by(0, 99))} of sides (median wave ${medTech(0)}; ${pct(by(0, 6))} by wave 6). Tier III by ${pct(by(1, 99))} (median wave ${medTech(1)}; ${pct(by(1, 11))} by wave 11).`,
    `- Matches where a Tier II unit took the field: ${pct(t2m)}. Tier III: ${pct(t3m)}.`, '');
  if (med < 6 || med > 9) flags.push(`Median match length ${med.toFixed(1)} min is outside 6–9.`);
  if (w30.length) flags.push(`${w30.length} match(es) reached wave 30.`);

  // per race / personality
  const tally = (key: (s: SideResult) => string) => {
    const m = new Map<string, { w: number; n: number }>();
    for (const b of bots) b.sides.forEach((s, i) => {
      const k = key(s);
      const e = m.get(k) ?? { w: 0, n: 0 };
      e.n++;
      if (b.winner === i) e.w++;
      m.set(k, e);
    });
    return m;
  };
  L.push('## Win rate by main race', '', '| Race | Sides | Win rate |', '|---|---|---|');
  for (const [k, v] of [...tally((s) => s.race)].sort()) {
    L.push(`| ${k} | ${v.n} | ${pct(v.w / v.n)} |`);
    if (v.n >= 20 && (v.w / v.n < 0.45 || v.w / v.n > 0.55)) flags.push(`Race ${k} wins ${pct(v.w / v.n)} (target 45–55%).`);
  }
  L.push('', '## Win rate by bot personality', '', '| Personality | Sides | Win rate |', '|---|---|---|');
  for (const [k, v] of [...tally((s) => s.personality)].sort()) L.push(`| ${k} | ${v.n} | ${pct(v.w / v.n)} |`);
  L.push('');

  // per unit
  L.push('## Units', '', 'Pick rate = share of sides with the card on their grid at the end. Win rate when fielded. Damage per gold = damage dealt ÷ gold invested in that type (cards, promotions, upgrades). Survival = 1 − deaths ÷ bodies spawned.', '',
    '| Unit | Pick | Win when fielded | Dmg / gold | Survival | Flag |', '|---|---|---|---|---|---|');
  const nSides = bots.length * 2;
  const unitRows: { id: string; dpg: number }[] = [];
  for (const d of PHASE1_UNITS) {
    let picked = 0;
    let wins = 0;
    let dmg = 0;
    let inv = 0;
    let bodies = 0;
    let deaths = 0;
    for (const b of bots) b.sides.forEach((s, i) => {
      if (s.cards[d.id]) {
        picked++;
        if (b.winner === i) wins++;
      }
      dmg += s.damage[d.id] ?? 0;
      inv += s.invested[d.id] ?? 0;
      bodies += s.bodies[d.id] ?? 0;
      deaths += s.deaths[d.id] ?? 0;
    });
    const wr = picked ? wins / picked : 0;
    const dpg = inv ? dmg / inv : 0;
    unitRows.push({ id: d.id, dpg });
    let flag = '';
    if (picked >= 15 && (wr > 0.62 || wr < 0.38)) flag = wr > 0.62 ? 'strong' : 'weak';
    if (picked / nSides < 0.05) flag = (flag ? flag + ', ' : '') + 'rarely picked';
    if (flag) flags.push(`${d.name}: ${flag} (win ${pct(wr)}, pick ${pct(picked / nSides)}).`);
    L.push(`| ${d.name} | ${pct(picked / nSides)} | ${picked ? pct(wr) : '–'} | ${dpg.toFixed(2)} | ${bodies ? pct(1 - deaths / bodies) : '–'} | ${flag} |`);
  }
  const dpgs = unitRows.map((r) => r.dpg).filter((x) => x > 0).sort((a, b) => a - b);
  const mdpg = dpgs[Math.floor(dpgs.length / 2)] ?? 1;
  for (const r of unitRows) if (r.dpg > mdpg * 2.5 || (r.dpg > 0 && r.dpg < mdpg / 2.5)) flags.push(`${UNIT_BY_ID[r.id].name}: damage per gold ${r.dpg.toFixed(2)} vs median ${mdpg.toFixed(2)}.`);
  L.push('');

  // pack heroes
  L.push('## Pack heroes (reported separately)', '');
  for (const id of ['mossling', 'ashmoth']) {
    let n = 0;
    let w = 0;
    for (const b of bots) b.sides.forEach((s, i) => {
      if (s.heroes[id]) {
        n++;
        if (b.winner === i) w++;
      }
    });
    L.push(`- ${UNIT_BY_ID[id].name} hero: fielded by ${n} sides${n ? `, won ${pct(w / n)}` : ''}.`);
  }
  L.push('', '_Only the Champion bot promotes, and it promotes its most expensive cards, so pack heroes are rare in bot play; use the scripted runs and the Battle Lab to judge them._', '');

  // scripted
  L.push('## Scripted matchups', '', `Each matchup ran ${scr.length / SCRIPTED.length} seeds with sides swapped on half of them. Tech III. Cost = gold value of each side (cards, promotions and upgrades). Fixed formations are nearly deterministic, so a result is often 0% or 100%; read the direction, and use the Battle Lab to probe the margin.`, '',
    '| Matchup | A cost | B cost | A wins | Draws | Avg min | Expected |', '|---|---|---|---|---|---|---|');
  SCRIPTED.forEach((sc, k) => {
    const rs = scr.filter((r) => r.idx === k);
    const aw = rs.filter((r) => r.aWon).length / Math.max(1, rs.length);
    const dr = rs.filter((r) => r.draw).length;
    const t = rs.reduce((a, r) => a + r.time, 0) / Math.max(1, rs.length) / 60;
    L.push(`| ${sc.name} | ${rs[0]?.costA ?? sideCost(sc.a)} | ${rs[0]?.costB ?? sideCost(sc.b)} | ${pct(aw)} | ${dr} | ${t.toFixed(1)} | ${sc.expect} |`);
    if (aw === 0 || aw === 1) flags.push(`Scripted "${sc.name}" is ${aw === 1 ? '100% A' : '100% B'} (counters should be 70–85%, never 100%).`);
  });
  L.push('', '## Flags', '');
  if (!flags.length) L.push('None.');
  for (const f of flags) L.push(`- ${f}`);
  L.push('');
  return L.join('\n');
}

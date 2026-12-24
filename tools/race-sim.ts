// Quick experiment: race vs race with Balanced bots. Usage: tsx tools/race-sim.ts <seedStart> <n> [personality]
import { Sim } from '../src/sim/world';
import { Bot, type Personality } from '../src/ai/bot';
import { RACE_IDS } from '../src/data/races';
import { PHASE1_UNITS } from '../src/data/units';
// tuning experiments: RACE_HP="cog:0.9,bloom:1.1" scales hit points of an army's units
for (const kv of (process.env.RACE_HP ?? '').split(',').filter(Boolean)) {
  const [r, m] = kv.split(':');
  for (const d of PHASE1_UNITS) if (d.race === r) (d as { hp: number }).hp = Math.round(d.hp * Number(m));
}
const s0 = Number(process.argv[2] ?? 1);
const n = Number(process.argv[3] ?? 5);
const P = (process.argv[4] ?? 'Balanced') as Personality;
const out: Record<string, [number, number]> = {};
const len: number[] = [];
for (let seed = s0; seed < s0 + n; seed++) {
  for (let i = 0; i < RACE_IDS.length; i++) for (let j = i + 1; j < RACE_IDS.length; j++) {
    for (const flip of [0, 1]) {
      const r = flip ? [RACE_IDS[j], RACE_IDS[i]] : [RACE_IDS[i], RACE_IDS[j]];
      const sim = new Sim({ seed: seed * 13 + flip });
      const bots = [new Bot(sim, 0, P, 'Normal', seed, true), new Bot(sim, 1, P, 'Normal', seed + 7777, true)];
      bots[0].race = r[0]; bots[1].race = r[1];
      while (sim.winner === -1 && sim.wave <= 45) { bots[0].update(); bots[1].update(); sim.step(); }
      len.push(sim.time / 60);
      for (const k of [0, 1]) {
        out[r[k]] ??= [0, 0];
        out[r[k]][1]++;
        out[r[k]][0] += sim.winner === k ? 1 : sim.winner === 0 || sim.winner === 1 ? 0 : 0.5;
      }
    }
  }
}
console.log(JSON.stringify(out));

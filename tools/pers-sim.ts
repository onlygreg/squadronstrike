// Quick experiment: one personality vs all others. Usage: tsx tools/pers-sim.ts <Personality> <seedStart> <n>
import { Sim } from '../src/sim/world';
import { Bot, PERSONALITIES, type Personality } from '../src/ai/bot';
const P = process.argv[2] as Personality;
const s0 = Number(process.argv[3] ?? 1);
const n = Number(process.argv[4] ?? 10);
let w = 0, t = 0;
const per: Record<string, [number, number]> = {};
for (let seed = s0; seed < s0 + n; seed++) {
  for (const o of PERSONALITIES) {
    if (o === P) continue;
    for (const side of [0, 1] as const) {
      const sim = new Sim({ seed: seed * 31 + side });
      const ps: Personality[] = side === 0 ? [P, o] : [o, P];
      const bots = [new Bot(sim, 0, ps[0], 'Normal', seed), new Bot(sim, 1, ps[1], 'Normal', seed + 7777)];
      while (sim.winner === -1 && sim.wave <= 45) { bots[0].update(); bots[1].update(); sim.step(); }
      const won = sim.winner === side ? 1 : sim.winner === -1 || sim.winner === 2 ? 0.5 : 0;
      w += won; t++;
      per[o] ??= [0, 0]; per[o][0] += won; per[o][1]++;
    }
  }
}
console.log(JSON.stringify({ P, w, t, per }));

// How big do armies get? Usage: tsx tools/army-size.ts <seedStart> <n>
import { Sim } from '../src/sim/world';
import { Bot, PERSONALITIES } from '../src/ai/bot';
import { RACE_IDS } from '../src/data/races';
const s0 = Number(process.argv[2] ?? 1), n = Number(process.argv[3] ?? 6);
const rows: string[] = [];
const peaks: number[] = [], lens: number[] = [], byWave: Record<number, number[]> = {};
for (let seed = s0; seed < s0 + n; seed++) {
  const sim = new Sim({ seed });
  const bots = [new Bot(sim, 0, PERSONALITIES[seed % 6], 'Normal', seed, true), new Bot(sim, 1, PERSONALITIES[(seed + 3) % 6], 'Normal', seed + 99, true)];
  bots[0].race = RACE_IDS[seed % 3]; bots[1].race = RACE_IDS[(seed + 1) % 3];
  let peak = 0, lastWave = 0;
  while (sim.winner === -1 && sim.wave <= 45) {
    bots[0].update(); bots[1].update(); sim.step();
    const t = sim.livingCount(0) + sim.livingCount(1);
    if (t > peak) peak = t;
    if (sim.wave !== lastWave) { lastWave = sim.wave; (byWave[sim.wave] ??= []).push(t); }
  }
  peaks.push(peak); lens.push(sim.time / 60);
}
const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
console.log('peak units (both sides) median', med(peaks), 'max', Math.max(...peaks), '| match min median', med(lens).toFixed(1));
console.log(Object.entries(byWave).filter(([w]) => +w % 3 === 0).map(([w, a]) => `w${w}:${med(a)}`).join(' '));

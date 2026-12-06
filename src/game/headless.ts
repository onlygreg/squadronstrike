import type { Levels } from '../sim/economy';
import { Sim, type Card } from '../sim/world';

export interface LabSetup { cards: Card[]; upgrades: Record<string, Levels>; tech: 1 | 2 | 3 }

/** Runs a lab battle (fixed grids, no bots) to completion or a wave cap. */
export function runHeadless(setup: [LabSetup, LabSetup], seed: number, maxWave = 40): { winner: number; time: number; wave: number } {
  const sim = new Sim({ seed, lab: true });
  for (const s of [0, 1] as const) {
    sim.sides[s].cards = setup[s].cards.map((c) => ({ ...c, hero: c.hero ? { ...c.hero, levels: { ...c.hero.levels }, unitId: -1 } : null }));
    sim.sides[s].upgrades = JSON.parse(JSON.stringify(setup[s].upgrades));
    sim.sides[s].tech = setup[s].tech;
  }
  sim.nextCardId = 1e6;
  while (sim.winner === -1 && sim.wave <= maxWave) sim.step();
  return { winner: sim.winner, time: sim.time, wave: sim.wave };
}

import { registerUnit } from '../src/data/units';
import type { UnitDef } from '../src/data/types';
import { Sim } from '../src/sim/world';
import { COMBAT, DURABILITY } from '../src/data/balance';

/** Rule tests use full unit damage; the mass-battle damage share is tested on its own (combat.test.ts). */
export const SAVED = { unitDamage: COMBAT.unitDamage };
COMBAT.unitDamage = 1;
DURABILITY.off = true; // unit tests check raw damage numbers

/** Test-only fixture: an air-only ground unit (no Phase 1 unit is air-only). */
export const AIR_ONLY: UnitDef = {
  id: 'testFlak', name: 'Test Flak', race: 'cog', tier: 1, cost: 100, flying: false, body: 'heavy',
  attack: { type: 'pierce', range: 4, hits: 'A', damage: 20, interval: 1 }, hp: 300, pack: 1, abilities: [],
  abilityText: '', phase: 1,
};
/** Test-only: a dummy ground target with lots of HP and no attack, no race trait effects. */
export const DUMMY: UnitDef = {
  id: 'testDummy', name: 'Dummy', race: 'bloom', tier: 1, cost: 100, flying: false, body: 'light',
  attack: null, hp: 1e6, pack: 1, abilities: [], abilityText: '', phase: 2,
};
export const DUMMY_HEAVY: UnitDef = { ...DUMMY, id: 'testDummyHeavy', body: 'heavy', race: 'bloom' };
registerUnit(AIR_ONLY);
registerUnit(DUMMY);
registerUnit(DUMMY_HEAVY);

export function newSim(seed = 1): Sim {
  return new Sim({ seed, manualWaves: true, lab: true });
}

export function run(sim: Sim, seconds: number): void {
  const n = Math.round(seconds * 20);
  for (let i = 0; i < n; i++) sim.step();
}

import { ECON, RULES } from '../src/data/balance';
/** Switch the pre-simplification rules (Resonance, Triad, Beacon) back on for the tests that cover that code. */
export function legacyRules(on: boolean): void {
  RULES.resonance = on;
  RULES.triad = on;
  RULES.beacon = on;
  ECON.beaconGold = on ? 20 : 0;
}

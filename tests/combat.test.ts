import { describe, expect, it, onTestFinished } from 'vitest';
import { BASTION, DAMAGE_TABLE } from '../src/data/balance';
import { T_BASTION } from '../src/sim/unit';
import { DURABILITY, UNIT_CAP, unitDamageShare } from '../src/data/balance';
import { SAVED } from './helpers';
import { newSim, run } from './helpers';

describe('damage table', () => {
  it('matches the brief', () => {
    expect(DAMAGE_TABLE.pierce).toEqual({ light: 1.5, heavy: 0.75, ethereal: 1.0 });
    expect(DAMAGE_TABLE.blast).toEqual({ light: 1.0, heavy: 1.5, ethereal: 0.75 });
    expect(DAMAGE_TABLE.arcane).toEqual({ light: 0.75, heavy: 1.0, ethereal: 1.5 });
  });
  it('applies type multiplier then armour', () => {
    const sim = newSim();
    const t = sim.spawnAt(1, 'testDummyHeavy', 4, 20); // heavy, armour 1
    expect(sim.hitDamage(10, 'blast', t)).toBeCloseTo(10 * 1.5 - 1);
    expect(sim.hitDamage(10, 'pierce', t)).toBeCloseTo(10 * 0.75 - 1);
  });
});

describe('armour', () => {
  it('hits can reach 0 and units keep attacking a target they cannot hurt', () => {
    const sim = newSim();
    const m = sim.spawnAt(0, 'mossling', 4, 20);
    const r = sim.spawnAt(1, 'rivetjack', 4, 20.75);
    sim.buyUpgrade(1, 'rivetjack', 'arm', 20);
    expect(sim.hitDamage(5, 'pierce', r)).toBe(0);
    const hp0 = r.hp;
    run(sim, 3);
    expect(r.hp).toBe(hp0);
    expect(m.alive).toBe(true);
    expect(m.target).toBe(r);
    expect(m.state).toBe('attack');
  });
  it('damage over time ignores armour', () => {
    const sim = newSim();
    const t = sim.spawnAt(0, 'thornspitter', 4, 15);
    const r = sim.spawnAt(1, 'rivetjack', 4, 18);
    sim.buyUpgrade(1, 'rivetjack', 'arm', 30);
    run(sim, 2);
    expect(r.hp).toBeLessThan(r.maxHp); // bleed got through 30+ armour
  });
});

describe('stalemate rule', () => {
  it('two enemies that cannot hurt each other ignore each other after 3 s', () => {
    const sim = newSim();
    const a = sim.spawnAt(0, 'rivetjack', 4, 20);
    const b = sim.spawnAt(1, 'rivetjack', 4, 20.75);
    sim.buyUpgrade(0, 'rivetjack', 'arm', 40);
    sim.buyUpgrade(1, 'rivetjack', 'arm', 40);
    run(sim, 2.5);
    const key = a.id * 1048576 + b.id;
    expect(sim.ignore.has(key)).toBe(false);
    run(sim, 1);
    expect(sim.ignore.has(key)).toBe(true);
    // they now pass each other
    run(sim, 3);
    expect(a.y).toBeGreaterThan(b.y);
  });
});

describe('search box', () => {
  it('reaches at most 3 cells sideways', () => {
    const sim = newSim();
    const t = sim.spawnAt(0, 'ticker', 4, 10);
    const far = sim.spawnAt(1, 'testDummy', 7.6, 12); // 3.6 sideways
    run(sim, 0.1);
    expect(t.target).toBe(null);
    const near = sim.spawnAt(1, 'testDummy', 6.5, 12); // 2.5 sideways
    run(sim, 0.6);
    expect(t.target).toBe(near);
    expect(far.alive).toBe(true);
  });
  it('forward reach is range + 3 (min 5)', () => {
    const sim = newSim();
    const t = sim.spawnAt(0, 'ticker', 4, 10); // range 4 -> 7 forward
    expect(sim.inSearchBox(t, 4, 16.9)).toBe(true);
    expect(sim.inSearchBox(t, 4, 17.2)).toBe(false);
    const m = sim.spawnAt(0, 'mossling', 2, 10); // melee -> min 5
    expect(sim.inSearchBox(m, 2, 14.9)).toBe(true);
    expect(sim.inSearchBox(m, 2, 15.1)).toBe(false);
  });
  it('turns on attackers from behind within backward reach', () => {
    const sim = newSim();
    const r = sim.spawnAt(0, 'rivetjack', 4, 20);
    const behind = sim.spawnAt(1, 'testDummy', 4, 18.5); // 1.5 behind, within min 2
    run(sim, 0.2);
    expect(r.target).toBe(behind);
    expect(sim.inSearchBox(r, r.x, r.y - 2.1)).toBe(false); // beyond 2 backward
  });
});

describe('air and ground', () => {
  it('G attacks cannot hit flyers; G+A can', () => {
    const sim = newSim();
    const rj = sim.spawnAt(0, 'rivetjack', 3, 20);
    const tk = sim.spawnAt(0, 'ticker', 5, 20);
    const fly = sim.spawnAt(1, 'searchlight', 4, 21);
    expect(sim.canHit(rj, fly)).toBe(false);
    expect(sim.canHit(tk, fly)).toBe(true);
    run(sim, 0.2);
    expect(rj.target).toBe(null);
    expect(tk.target).toBe(fly);
  });
  it('air-only attacks deal 50% to Bastions', () => {
    const sim = newSim();
    const u = sim.spawnAt(0, 'testFlak', 4, 41.5);
    run(sim, 1.05);
    expect(u.targetId).toBe(T_BASTION);
    const dealt = BASTION.hp - sim.sides[1].bastionHp;
    expect(dealt).toBeCloseTo(2 * (20 * 0.75 - 1) * 0.5, 5); // 2 hits in 1.05 s
  });
  it('air-only units with no air target leash behind allies, stop when they stop, then march on', () => {
    const sim = newSim();
    const lead = sim.spawnAt(0, 'rivetjack', 4, 12);
    const u = sim.spawnAt(0, 'testFlak', 4, 11.2);
    run(sim, 2);
    let gap = lead.y - u.y;
    expect(gap).toBeGreaterThan(1.3);
    expect(gap).toBeLessThan(1.7);
    sim.spawnAt(1, 'testDummyHeavy', 4, lead.y + 1.5); // lead stops to fight
    run(sim, 3);
    gap = lead.y - u.y;
    expect(lead.state).toBe('attack');
    expect(gap).toBeGreaterThan(1.3);
    expect(gap).toBeLessThan(1.7);
    lead.alive = false;
    lead.hp = 0;
    const y0 = u.y;
    run(sim, 1);
    expect(u.y).toBeGreaterThan(y0 + 1); // no ally ahead: marches on
  });
});

describe('spawn cells', () => {
  it('pushes enemies off spawn cells toward mid-field, inside the field', () => {
    const sim = newSim();
    sim.placeCard(0, 'rivetjack', 3, 1); // row 1 -> y in [11, 12]
    const e = sim.spawnAt(1, 'rivetjack', 3.5, 11.5);
    sim.spawnWave();
    expect(e.y - e.r).toBeGreaterThanOrEqual(12);
    expect(e.y).toBeLessThan(13);
    const mine = sim.units.find((u) => u.side === 0)!;
    expect(mine.x).toBeCloseTo(3.5, 1); // within the small seeded spawn jitter
    expect(mine.y).toBeCloseTo(11.5, 1);
  });
  it('respects the unit cap: back rows skip', () => {
    const sim = newSim();
    for (let i = 0; i < UNIT_CAP - 1; i++) sim.spawnAt(0, 'testDummy', 1 + (i % 6), 20);
    sim.placeCard(0, 'rivetjack', 0, 1);
    sim.placeCard(0, 'mossling', 0, 5);
    sim.spawnWave();
    expect(sim.livingCount(0)).toBe(UNIT_CAP);
    expect(sim.sides[0].skipped.length).toBe(1);
  });
});

describe('durability (Phase 3c)', () => {
  it('basic units take full damage, strong and levelled units take a small share, rising late', () => {
    DURABILITY.off = false;
    onTestFinished(() => { DURABILITY.off = true; });
    expect(unitDamageShare(1, 1, 1)).toBe(1);
    expect(unitDamageShare(2, 1, 1)).toBeCloseTo(DURABILITY.tier[2]);
    expect(unitDamageShare(3, 1, 1)).toBeCloseTo(DURABILITY.tier[3]);
    expect(unitDamageShare(1, 3, 1)).toBeCloseTo(DURABILITY.perLevel ** 2);
    expect(unitDamageShare(3, 1, DURABILITY.rampFrom + 2)).toBeCloseTo(DURABILITY.tier[3] + 2 * DURABILITY.rampStep);
    expect(unitDamageShare(3, 3, 200)).toBe(1);
    const sim = newSim();
    const a = sim.spawnAt(0, 'ticker', 4, 20);
    const t = sim.spawnAt(1, 'anvil', 4, 23);
    const full = sim.hitDamage(a.def.attack!.damage * a.dmgMult, 'pierce', t);
    sim.damage(a, t, a.def.attack!.damage * a.dmgMult, 'pierce', false);
    expect(t.maxHp - t.hp).toBeCloseTo(full * DURABILITY.tier[3]);
  });

  it('a unit level raises damage and health for every unit of that type', () => {
    const sim = newSim();
    sim.sides[0].gold = 1e6;
    sim.placeCard(0, 'ticker', 0, 1);
    const u = sim.spawnAt(0, 'ticker', 4, 20);
    const hp0 = u.maxHp, d0 = u.dmgMult;
    expect(sim.buyRank(0, 'ticker').ok).toBe(true);
    expect(sim.rankOf(0, 'ticker')).toBe(2);
    expect(u.maxHp / hp0).toBeCloseTo(1.3 / 1.0, 1);
    expect(u.dmgMult / d0).toBeCloseTo(1.3, 1);
    expect(sim.buyRank(0, 'ticker').ok).toBe(true);
    expect(sim.rankPrice(0, 'ticker')).toBeNull();
    expect(sim.buyRank(0, 'ticker').ok).toBe(false);
  });
});

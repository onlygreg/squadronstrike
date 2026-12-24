import { describe, expect, it, onTestFinished } from 'vitest';
import { UNIT_BY_ID } from '../src/data/units';
import { newSim, run, legacyRules } from './helpers';

describe('Phase 1 abilities', () => {
  it('Wind-Up: every 4th shot deals double', () => {
    const sim = newSim();
    sim.spawnAt(0, 'ticker', 4, 20);
    const t = sim.spawnAt(1, 'testDummy', 4, 23);
    run(sim, 3.05); // 4 shots at 0,1,2,3 s
    expect(t.maxHp - t.hp).toBeCloseTo(UNIT_BY_ID.ticker.attack!.damage * 1.5 * 5);
  });
  it('Spin-Up speeds the Gatling up to +100%', () => {
    const sim = newSim();
    const g = sim.spawnAt(0, 'gatling', 4, 20);
    sim.spawnAt(1, 'testDummy', 4, 23);
    run(sim, 6);
    expect(g.spin).toBeCloseTo(1);
    expect(sim.attackInterval(g)).toBeCloseTo(0.25);
  });
  it('Stomp hits nearby ground enemies and knocks Light units back', () => {
    const sim = newSim();
    const a = sim.spawnAt(0, 'anvil', 4, 20);
    const m = sim.spawnAt(1, 'testDummy', 4, 21.5);
    const y0 = m.y;
    run(sim, 2.6);
    expect(m.y).toBeGreaterThan(y0 + 0.5);
    expect(a.alive).toBe(true);
  });
  it('Soot Sapper charge blows 1 s later, even if the target died', () => {
    const sim = newSim();
    sim.spawnAt(0, 'sootSapper', 4, 20);
    const t = sim.spawnAt(1, 'testDummyHeavy', 4, 22.2);
    const side = sim.spawnAt(1, 'testDummyHeavy', 4.9, 22.2);
    sim.step();
    expect(t.hp).toBe(t.maxHp);
    run(sim, 1);
    expect(t.maxHp - t.hp).toBeCloseTo(90 * 1.5 - 1);
    expect(side.hp).toBeLessThan(side.maxHp);
  });
  it("Hunter's Mark makes the target take +20% from everything", () => {
    const sim = newSim();
    sim.spawnAt(0, 'duskwing', 4, 20);
    const t = sim.spawnAt(1, 'testDummy', 4, 23);
    run(sim, 0.05);
    expect(t.markUntil).toBeGreaterThan(sim.tick);
    expect(sim.takenMult(t)).toBeCloseTo(1.2);
  });
  it('Lament grows with allied deaths nearby (max +50%)', () => {
    const sim = newSim();
    const g = sim.spawnAt(0, 'mourningGiant', 4, 10);
    for (let i = 0; i < 14; i++) {
      const a = sim.spawnAt(0, 'testDummy', 3 + (i % 3), 11);
      sim.damage(null, a, 1e9, 'pierce', true, 1, 'test');
    }
    sim.step();
    expect(g.lament).toBeCloseTo(0.5);
  });
  it('Canopy Whale pulses everything around it and heals allies', () => {
    const sim = newSim();
    sim.spawnAt(0, 'canopyWhale', 4, 20);
    const ally = sim.spawnAt(0, 'rivetjack', 5, 20);
    ally.hp = 100;
    const e1 = sim.spawnAt(1, 'testDummy', 4, 22.5);
    const e2 = sim.spawnAt(1, 'testDummy', 3, 21.8);
    sim.step();
    expect(e1.hp).toBeLessThan(e1.maxHp);
    expect(e2.hp).toBeLessThan(e2.maxHp);
    expect(ally.hp).toBeGreaterThanOrEqual(140);
  });
  it('Seedfall, Spore Burst and Salvage trigger on death (legacy rules)', () => {
    legacyRules(true);
    onTestFinished(() => legacyRules(false));
    const sim = newSim(3);
    for (const [i, id] of ['mossling', 'thornspitter', 'sapTender', 'sporelobber', 'rivetjack', 'ticker'].entries()) sim.placeCard(0, id, i, 9);
    sim.applyResonance();
    let sprouts = 0;
    for (let i = 0; i < 40; i++) {
      const m = sim.spawnAt(0, 'thornspitter', 1 + (i % 6), 15);
      sim.damage(null, m, 1e9, 'pierce', true, 1, 'test');
      sim.step();
      sprouts = sim.units.filter((u) => u.def.id === 'sprout').length;
    }
    expect(sprouts).toBeGreaterThan(4);
    expect(sprouts).toBeLessThan(25);
    expect(sim.zones.some((z) => z.active && z.reveal)).toBe(true);
    const g = sim.sides[0].gold;
    const r = sim.spawnAt(0, 'rivetjack', 4, 15);
    sim.damage(null, r, 1e9, 'pierce', true, 1, 'test');
    sim.step();
    expect(sim.sides[0].gold - g).toBeCloseTo(70 * 0.05);
  });
  it('Regrowth heals Bloom units after 3 s without damage', () => {
    const sim = newSim();
    const t = sim.spawnAt(0, 'thornspitter', 4, 10);
    t.hp = 60;
    t.lastDamagedTick = 0;
    run(sim, 2.5);
    expect(t.hp).toBe(60);
    run(sim, 1.5);
    expect(t.hp).toBeGreaterThan(60);
  });
  it('Truffle Hound pounces onto a cloaked enemy it reveals', () => {
    const sim = newSim();
    const th = sim.spawnAt(0, 'truffleHound', 4, 20);
    const hb = sim.spawnAt(1, 'hushblade', 5.5, 22.5);
    run(sim, 3.1);
    expect(Math.hypot(th.x - hb.x, th.y - hb.y)).toBeLessThan(1);
  });
  it('Ashmoth goes for enemy detectors first', () => {
    const sim = newSim();
    const am = sim.spawnAt(0, 'ashmoth', 4, 20);
    sim.spawnAt(1, 'testDummy', 4, 21.5);
    const det = sim.spawnAt(1, 'lantern', 6.5, 24);
    det.cloaked = false;
    run(sim, 0.1);
    expect(am.target).toBe(det);
  });
});

describe('Beacon', () => {
  it('more units inside for 4 s captures it and pays +20 per wave (legacy rules)', () => {
    legacyRules(true);
    onTestFinished(() => legacyRules(false));
    const sim = newSim();
    for (let i = 0; i < 3; i++) {
      const u = sim.spawnAt(0, 'sapTender', 3 + i * 0.8, 22);
      u.def = { ...u.def };
    }
    sim.spawnAt(1, 'sapTender', 4, 22.5);
    run(sim, 3.5);
    expect(sim.beaconHolder).toBe(-1);
    run(sim, 1);
    expect(sim.beaconHolder).toBe(0);
  });
});

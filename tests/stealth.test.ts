import { RACE_NUMBERS } from '../src/data/balance';
import { UNIT_BY_ID } from '../src/data/units';
import { describe, expect, it, onTestFinished } from 'vitest';
import { newSim, run, legacyRules } from './helpers';

const AMB = RACE_NUMBERS.gloam.ambush;

describe('cloak and detection', () => {
  it('cloaked units cannot be targeted without detection', () => {
    const sim = newSim();
    const r = sim.spawnAt(0, 'ticker', 4, 15);
    const hb = sim.spawnAt(1, 'hushblade', 4, 18);
    run(sim, 0.3);
    expect(hb.cloaked).toBe(true);
    expect(r.target).toBe(null);
  });
  it('can be targeted inside an enemy detector radius', () => {
    const sim = newSim();
    const r = sim.spawnAt(0, 'ticker', 4, 15);
    sim.spawnAt(0, 'lantern', 5, 16); // detector radius 3
    const hb = sim.spawnAt(1, 'hushblade', 4, 18);
    run(sim, 0.3);
    expect(hb.detected).toBe(true);
    expect(r.target).toBe(hb);
  });
  it('still takes splash damage while undetected', () => {
    const sim = newSim();
    sim.spawnAt(0, 'sporelobber', 4, 12);
    const visible = sim.spawnAt(1, 'testDummy', 4, 17);
    const hb = sim.spawnAt(1, 'hushblade', 4.6, 17.2);
    hb.permCloak = true;
    sim.step(); // the first pod lands this tick, before any reveal
    expect(sim.visibleTo(hb, 0)).toBe(false);
    expect(hb.hp).toBeLessThan(hb.maxHp);
    run(sim, 0.3);
    expect(hb.detected).toBe(true); // and the spore cloud now reveals it
    expect(visible.hp).toBeLessThan(visible.maxHp);
  });
  it('Bastions detect within 4 cells', () => {
    const sim = newSim();
    const hb = sim.spawnAt(1, 'hushblade', 4, 5);
    run(sim, 0.25);
    expect(hb.detected).toBe(true);
  });
});

describe('Lamp Snuffer', () => {
  it('switches off enemy detectors within 2.5 cells and is revealed while snuffing', () => {
    const sim = newSim();
    const lan = sim.spawnAt(0, 'lantern', 4, 20);
    const sn = sim.spawnAt(1, 'lampSnuffer', 4, 22.3);
    const hb = sim.spawnAt(1, 'hushblade', 5, 21.5);
    run(sim, 0.2);
    expect(lan.snuffed).toBe(true);
    expect(sn.snuffing).toBe(true);
    expect(sn.detected).toBe(true);
    expect(hb.detected).toBe(false);
  });
  it('does nothing beyond 2.5 cells', () => {
    const sim = newSim();
    const lan = sim.spawnAt(0, 'lantern', 4, 20);
    const sn = sim.spawnAt(1, 'lampSnuffer', 4, 22.7);
    run(sim, 0.2);
    expect(lan.snuffed).toBe(false);
    expect(sn.snuffing).toBe(false);
    expect(sn.detected).toBe(true); // the lantern sees it (radius 3)
  });
  it('cannot touch Bastion detection', () => {
    const sim = newSim();
    sim.spawnAt(1, 'lampSnuffer', 4, 4);
    const hb = sim.spawnAt(1, 'hushblade', 5, 4.5);
    run(sim, 0.2);
    expect(hb.detected).toBe(true);
  });
});

describe('Gloam Ambush', () => {
  it('Gloam units spawn cloaked and first attack out of cloak deals +100% with Resonance I', () => {
    const sim = newSim();
    sim.placeCard(0, 'lantern', 0, 5);
    sim.placeCard(0, 'ashmoth', 1, 5);
    sim.applyResonance();
    expect(sim.sides[0].resonance.gloam).toBe(1);
    const l = sim.spawnAt(0, 'lantern', 4, 20);
    expect(l.cloaked).toBe(true);
    const t = sim.spawnAt(1, 'testDummy', 4, 23);
    run(sim, 0.05);
    expect(l.cloaked).toBe(false);
    expect(t.maxHp - t.hp).toBeCloseTo(UNIT_BY_ID.lantern.attack!.damage * 0.75 * (1 + AMB));
    run(sim, 1.0);
    expect(t.maxHp - t.hp).toBeCloseTo(UNIT_BY_ID.lantern.attack!.damage * 0.75 * (2 + AMB)); // second hit normal
  });
  it('Hushblade gets Ambush Strike without ever losing cloak', () => {
    const sim = newSim();
    sim.placeCard(0, 'hushblade', 0, 5);
    sim.placeCard(0, 'ashmoth', 1, 5);
    sim.applyResonance();
    const hb = sim.spawnAt(0, 'hushblade', 4, 20);
    const t = sim.spawnAt(1, 'testDummy', 4, 20.75);
    run(sim, 0.05);
    expect(hb.cloaked).toBe(true);
    const dmg = UNIT_BY_ID.hushblade.attack!.damage;
    expect(t.maxHp - t.hp).toBeCloseTo(dmg * 1.5 * (1 + AMB));
    run(sim, 1.1);
    expect(hb.cloaked).toBe(true);
    expect(t.maxHp - t.hp).toBeCloseTo(dmg * 1.5 * (2 + AMB));
  });
  it('Nightfall (III) boosts the strike and stuns (legacy rules)', () => {
    legacyRules(true);
    onTestFinished(() => legacyRules(false));
    const sim = newSim();
    for (const [i, id] of ['lantern', 'ashmoth', 'hushblade', 'duskwing', 'lampSnuffer', 'mourningGiant'].entries()) sim.placeCard(0, id, i, 6);
    sim.applyResonance();
    expect(sim.sides[0].resonance.gloam).toBe(3);
    const hb = sim.spawnAt(0, 'hushblade', 4, 20);
    const t = sim.spawnAt(1, 'rivetjack', 4, 20.75);
    run(sim, 0.05);
    expect(t.stunUntil).toBeGreaterThan(sim.tick);
    expect(hb.ambushReady).toBe(false);
  });
});

describe('support leash and artillery', () => {
  it('supports stay about 1.5 cells behind the nearest ally ahead and hold when alone', () => {
    const sim = newSim();
    const lead = sim.spawnAt(0, 'rivetjack', 4, 12);
    const st = sim.spawnAt(0, 'sapTender', 4, 11.5);
    run(sim, 3);
    expect(lead.y - st.y).toBeGreaterThan(1.3);
    expect(lead.y - st.y).toBeLessThan(1.7);
    lead.alive = false;
    lead.hp = 0;
    run(sim, 0.1);
    const y0 = st.y;
    run(sim, 2);
    expect(st.y).toBeCloseTo(y0, 3);
    expect(st.state).toBe('hold');
  });
  it('artillery only fires between min and max range and never backs up', () => {
    const sim = newSim();
    const sl = sim.spawnAt(0, 'sporelobber', 4, 20);
    const t = sim.spawnAt(1, 'testDummyHeavy', 4, 21.5); // edge distance ~0.6 < min 2
    run(sim, 0.2);
    const y0 = sl.y;
    run(sim, 3);
    expect(t.hp).toBe(t.maxHp);
    expect(sl.state).toBe('hold');
    expect(sl.y).toBeGreaterThanOrEqual(y0 - 0.2);
  });
});

describe('simplified rules', () => {
  it('Spectre active camo: first strike bonus with no Resonance counting; no Bulwark, no Triad', () => {
    const sim = newSim();
    const l = sim.spawnAt(0, 'lantern', 4, 20);
    expect(l.cloaked).toBe(true);
    const t = sim.spawnAt(1, 'testDummy', 4, 23);
    run(sim, 0.05);
    expect(t.maxHp - t.hp).toBeCloseTo(UNIT_BY_ID.lantern.attack!.damage * 0.75 * (1 + AMB));
    sim.placeCard(0, 'rivetjack', 0, 1);
    for (const [i, id] of ['ticker', 'searchlight', 'mossling', 'thornspitter', 'lantern', 'ashmoth'].entries()) sim.placeCard(0, id, i + 1, 3);
    sim.applyResonance();
    expect(sim.sides[0].resonance).toEqual({ cog: 0, bloom: 0, gloam: 1 });
    expect(sim.sides[0].triad).toBe(false);
  });
});

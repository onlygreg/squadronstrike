import { ARMY_HP_MULT, BASTION, RACE_NUMBERS } from '../src/data/balance';
import { describe, expect, it, onTestFinished } from 'vitest';
import { Bot } from '../src/ai/bot';
import { UNIT_BY_ID } from '../src/data/units';
import { bounty, fmt, heroUpgradeCost, investCost, upgradeCost, waveIncome } from '../src/sim/economy';
import { spawnCenter } from '../src/sim/grid';
import { Sim } from '../src/sim/world';
import { newSim, run, legacyRules } from './helpers';

const IRON_HP = 1 + RACE_NUMBERS.cog.traitHp;

describe('grid to spawn mapping', () => {
  it('row 1 is the front line, 1:1 onto the 10 rows in front of the Bastion', () => {
    const rj = UNIT_BY_ID.rivetjack;
    expect(spawnCenter(0, rj, 0, 1)).toEqual({ x: 0.5, y: 11.5 });
    expect(spawnCenter(0, rj, 7, 10)).toEqual({ x: 7.5, y: 2.5 });
    expect(spawnCenter(1, rj, 0, 1)).toEqual({ x: 7.5, y: 32.5 });
  });
  it('T3 cards take 2x2 and spawn at the block center', () => {
    const sim = newSim();
    expect(sim.placeCard(0, 'anvil', 7, 1).ok).toBe(false); // off grid
    expect(sim.placeCard(0, 'anvil', 2, 3).ok).toBe(true);
    expect(sim.placeCard(0, 'rivetjack', 3, 4).ok).toBe(false); // overlaps
    expect(spawnCenter(0, UNIT_BY_ID.anvil, 2, 3)).toEqual({ x: 3, y: 9 });
    sim.spawnWave();
    const a = sim.units.find((u) => u.def.id === 'anvil')!;
    expect(a.x).toBeCloseTo(3, 1);
    expect(a.y).toBeCloseTo(9, 1);
  });
  it('packs spawn several bodies from one cell', () => {
    const sim = newSim();
    sim.placeCard(0, 'mossling', 0, 1);
    sim.placeCard(0, 'ashmoth', 1, 1);
    sim.spawnWave();
    expect(sim.units.filter((u) => u.def.id === 'mossling').length).toBe(3);
    expect(sim.units.filter((u) => u.def.id === 'ashmoth').length).toBe(2);
  });
});

describe('Resonance and Triad', () => {
  it('counts different types, not copies, and updates only at wave spawn (legacy rules)', () => {
    legacyRules(true);
    onTestFinished(() => legacyRules(false));
    const sim = newSim();
    sim.placeCard(0, 'rivetjack', 0, 1);
    sim.placeCard(0, 'rivetjack', 1, 1);
    sim.placeCard(0, 'rivetjack', 2, 1);
    expect(Sim.resonanceFor(sim.sides[0].cards).res.cog).toBe(0);
    sim.placeCard(0, 'ticker', 3, 1);
    expect(Sim.resonanceFor(sim.sides[0].cards).res.cog).toBe(1);
    expect(sim.sides[0].resonance.cog).toBe(0); // not yet: mid-wave edits change nothing
    sim.spawnWave();
    expect(sim.sides[0].resonance.cog).toBe(1);
  });
  it('thresholds 2/4/6 and Triad needs 2 types of every race (legacy rules)', () => {
    legacyRules(true);
    onTestFinished(() => legacyRules(false));
    const r = Sim.resonanceFor(['rivetjack', 'ticker', 'searchlight', 'gatling', 'mossling', 'thornspitter', 'lantern'].map((typeId) => ({ typeId })));
    expect(r.res).toEqual({ cog: 2, bloom: 1, gloam: 0 });
    expect(r.triad).toBe(false);
    const t = Sim.resonanceFor(['rivetjack', 'ticker', 'mossling', 'thornspitter', 'lantern', 'ashmoth'].map((typeId) => ({ typeId })));
    expect(t.triad).toBe(true);
  });
  it('Riveted, Overclock and Bulwark apply to Cogwright armour and speed (legacy rules)', () => {
    legacyRules(true);
    onTestFinished(() => legacyRules(false));
    const sim = newSim();
    for (const [i, id] of ['rivetjack', 'ticker', 'searchlight', 'sootSapper', 'gatling', 'anvil'].entries()) sim.placeCard(0, id, i, 9);
    sim.spawnWave();
    const rj = sim.units.find((u) => u.def.id === 'rivetjack')!;
    expect(rj.armour).toBe(1 + RACE_NUMBERS.cog.traitArmour + 1); // heavy + Heavy Plating + Bulwark
    expect(rj.spdBonus).toBeCloseTo(0.1);
  });
});

describe('upgrades', () => {
  it('are additive (+10% per level) and attack speed bonuses add together', () => {
    const sim = newSim();
    sim.buyUpgrade(0, 'ticker', 'atk', 3);
    sim.buyUpgrade(0, 'ticker', 'spd', 5);
    sim.buyUpgrade(0, 'ticker', 'hp', 2);
    const t = sim.spawnAt(0, 'ticker', 4, 10);
    expect(t.dmgMult).toBeCloseTo(1.3);
    expect(t.maxHp).toBeCloseTo(Math.round(125 * ARMY_HP_MULT.cog) * 1.2 * IRON_HP);
    expect(sim.attackInterval(t)).toBeCloseTo(1.0 / 1.5);
  });
  it('apply at once to living units, raising current HP by the same amount', () => {
    const sim = newSim();
    const t = sim.spawnAt(0, 'rivetjack', 4, 10);
    t.hp = 100;
    sim.buyUpgrade(0, 'rivetjack', 'hp', 1);
    const base = UNIT_BY_ID.rivetjack.hp * IRON_HP;
    expect(t.maxHp).toBeCloseTo(base * 1.1);
    expect(t.hp).toBeCloseTo(100 + base * 0.1);
  });
  it('survive level 50+ in every track: several attacks per tick, big numbers', () => {
    const sim = newSim();
    for (const tr of ['atk', 'arm', 'spd', 'hp'] as const) sim.buyUpgrade(0, 'gatling', tr, 60);
    sim.buyUpgrade(0, 'gatling', 'spd', 90); // 150 levels: +1500%
    const g = sim.spawnAt(0, 'gatling', 4, 20);
    const t = sim.spawnAt(1, 'testDummy', 4, 23);
    expect(sim.attackInterval(g)).toBeLessThan(0.05);
    run(sim, 1);
    const perHit = UNIT_BY_ID.gatling.attack!.damage * 7 * 1.5;
    const hits = Math.round((t.maxHp - t.hp) / perHit);
    expect(hits).toBeGreaterThan(30); // more attacks than the 20 ticks in a second
    expect(Number.isFinite(t.hp)).toBe(true);
    expect(upgradeCost(UNIT_BY_ID.gatling, 'atk', 60)).toBeGreaterThan(1e6);
    expect(fmt(1234)).toBe('1.2k');
    expect(fmt(3_400_000)).toBe('3.4M');
    expect(fmt(950)).toBe('950');
  });
  it('cost formulas', () => {
    const rj = UNIT_BY_ID.rivetjack;
    expect(upgradeCost(rj, 'atk', 0)).toBe(14);
    expect(upgradeCost(rj, 'atk', 2)).toBe(Math.round(70 * 0.2 * 1.25 ** 2));
    expect(upgradeCost(rj, 'arm', 1)).toBe(Math.round(70 * 0.5 * 1.4 * 0.75)); // Riveted: 25% off
    expect(upgradeCost(UNIT_BY_ID.mossling, 'arm', 0)).toBe(30);
    expect(upgradeCost(rj, 'spd', 0)).toBe(Math.round(70 * 0.25));
  });
});

describe('heroes', () => {
  it('promotion costs 0.5x the unit cost', () => {
    const sim = new Sim({ seed: 1, manualWaves: true });
    const c = sim.placeCard(0, 'rivetjack', 0, 1).card!;
    const g = sim.sides[0].gold;
    sim.promote(0, c.id);
    expect(g - sim.sides[0].gold).toBe(35);
  });
  it('a living hero stays put and heals 25%; a dead hero respawns; never spawns copies', () => {
    const sim = newSim();
    const c = sim.placeCard(0, 'rivetjack', 3, 1).card!;
    sim.promote(0, c.id);
    sim.spawnWave();
    const heroes = () => sim.units.filter((u) => u.isHero && u.alive);
    expect(heroes().length).toBe(1);
    const h = heroes()[0];
    expect(h.maxHp).toBeCloseTo(UNIT_BY_ID.rivetjack.hp * IRON_HP * 2); // +100%
    expect(h.armour).toBe(1 + RACE_NUMBERS.cog.traitArmour + 3); // heavy + Heavy Plating + hero
    h.y = 20;
    h.hp = 100;
    sim.spawnWave();
    expect(heroes().length).toBe(1);
    expect(h.y).toBe(20);
    expect(h.hp).toBeCloseTo(100 + UNIT_BY_ID.rivetjack.hp * IRON_HP * 2 * 0.5); // heals 50%
    h.hp = 0;
    h.alive = false;
    h.killedBySide = 1;
    sim.step();
    sim.spawnWave();
    expect(heroes().length).toBe(1);
    expect(heroes()[0]).not.toBe(h);
    expect(heroes()[0].y).toBeCloseTo(11.5);
  });
  it('promoting a pack merges it into one body with combined HP and damage', () => {
    const sim = newSim();
    const c = sim.placeCard(0, 'mossling', 0, 1).card!;
    sim.promote(0, c.id);
    sim.spawnWave();
    const ms = sim.units.filter((u) => u.def.id === 'mossling');
    expect(ms.length).toBe(1);
    expect(ms[0].maxHp).toBeCloseTo(UNIT_BY_ID.mossling.hp * 3 * 2);
    expect(ms[0].dmgMult).toBeCloseTo(3 * 2);
  });
  it('inherits type levels; own tracks priced from them (half, Armour full); later type upgrades do not apply', () => {
    const sim = newSim();
    sim.buyUpgrade(0, 'ticker', 'atk', 3);
    sim.buyUpgrade(0, 'ticker', 'arm', 2);
    const c = sim.placeCard(0, 'ticker', 0, 1).card!;
    sim.promote(0, c.id);
    expect(c.hero!.levels.atk).toBe(3);
    const d = UNIT_BY_ID.ticker;
    expect(sim.heroPrice(0, c.id, 'atk')).toBe(Math.round(upgradeCost(d, 'atk', 3) * 0.5));
    expect(sim.heroPrice(0, c.id, 'arm')).toBe(upgradeCost(d, 'arm', 2));
    expect(heroUpgradeCost(d, 'hp', 0)).toBe(Math.round(upgradeCost(d, 'hp', 0) * 0.5));
    sim.spawnWave();
    const h = sim.units.find((u) => u.isHero)!;
    const before = h.dmgMult;
    sim.buyUpgrade(0, 'ticker', 'atk', 5);
    expect(h.dmgMult).toBe(before);
    sim.buyHeroUpgrade(0, c.id, 'atk', 1);
    expect(h.dmgMult).toBeGreaterThan(before);
  });
  it('bounty for a hero is 8% of unit cost + promotion, ignoring upgrades; selling refunds 70% of both', () => {
    expect(bounty(UNIT_BY_ID.anvil, true)).toBeCloseTo(0.08 * (520 + 260)); // cost + promotion (0.5x)
    expect(bounty(UNIT_BY_ID.mossling, false)).toBeCloseTo((0.08 * 60) / 3);
    const sim = new Sim({ seed: 1, manualWaves: true });
    sim.sides[0].gold = 1000;
    const c = sim.placeCard(0, 'rivetjack', 0, 1).card!;
    sim.promote(0, c.id);
    sim.buyHeroUpgrade(0, c.id, 'atk', 2);
    sim.spawnWave();
    const g0 = sim.sides[0].gold;
    const h = sim.units.find((u) => u.isHero)!;
    sim.sellCard(0, c.id);
    expect(sim.sides[0].gold - g0).toBe(Math.floor((70 + 35) * 0.7));
    expect(h.alive).toBe(false);
    expect(sim.sides[0].cards.length).toBe(0);
  });
});

describe('economy', () => {
  it('income, invest, sell, bounty (legacy rules)', () => {
    legacyRules(true);
    onTestFinished(() => legacyRules(false));
    expect(waveIncome(1, 0, false)).toBe(108);
    expect(waveIncome(10, 2, true)).toBe(100 + 80 + 30 + 20);
    expect(investCost(0)).toBe(100);
    expect(investCost(3)).toBe(175);
    const sim = new Sim({ seed: 1, manualWaves: true });
    expect(sim.sides[0].gold).toBe(500);
    sim.invest(0);
    expect(sim.sides[0].gold).toBe(400);
    const c = sim.placeCard(0, 'ticker', 0, 1).card!;
    expect(sim.sides[0].gold).toBe(335);
    sim.sellCard(0, c.id);
    expect(sim.sides[0].gold).toBe(335 + 45);
    sim.spawnWave();
    expect(sim.sides[0].gold).toBe(380 + 108 + 15);
    // bounty on kill
    const g = sim.sides[0].gold;
    const t = sim.spawnAt(0, 'gatling', 4, 20);
    const v = sim.spawnAt(1, 'mossling', 4, 22);
    v.hp = 1;
    run(sim, 0.5);
    expect(v.alive).toBe(false);
    expect(sim.sides[0].gold).toBeCloseTo(g + 1.6);
    expect(t.alive).toBe(true);
  });
  it('tech tiers gate cards and unlock by wave', () => {
    const sim = new Sim({ seed: 1, manualWaves: true });
    sim.sides[0].gold = 5000;
    expect(sim.placeCard(0, 'gatling', 0, 1).ok).toBe(false);
    expect(sim.buyTech(0).ok).toBe(false);
    sim.spawnWave();
    sim.spawnWave();
    expect(sim.buyTech(0).ok).toBe(true);
    expect(sim.placeCard(0, 'gatling', 0, 1).ok).toBe(true);
    expect(sim.buyTech(0).ok).toBe(false); // III from wave 7
  });
  it('overtime: damage to Bastions +15% per wave from wave 18', () => {
    const sim = newSim();
    sim.wave = 19;
    sim.spawnAt(0, 'rivetjack', 4, 41.5);
    sim.step();
    const dealt = BASTION.hp - sim.sides[1].bastionHp;
    expect(dealt).toBeCloseTo((UNIT_BY_ID.rivetjack.attack!.damage * 1.5 - 1) * 1.15 ** 2);
  });
});

describe('determinism', () => {
  const play = (seed: number) => {
    const sim = new Sim({ seed });
    const bots = [new Bot(sim, 0, 'Balanced', 'Hard', seed), new Bot(sim, 1, 'Shadow', 'Normal', seed + 1)];
    for (let i = 0; i < 20 * 150 && sim.winner === -1; i++) {
      bots[0].update();
      bots[1].update();
      sim.step();
    }
    return sim.hash();
  };
  it('same seed + inputs = same final state hash', () => {
    expect(play(42)).toBe(play(42));
    expect(play(42)).not.toBe(play(43));
  });
});

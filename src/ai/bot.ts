import { BASTION, ECON, GRID_COLS, GRID_ROWS, TICK_HZ } from '../data/balance';
import { RACE_IDS } from '../data/races';
import { PHASE1_UNITS, UNIT_BY_ID } from '../data/units';
import type { RaceId, UnitDef } from '../data/types';
import { investCost, promoteCost, type Track } from '../sim/economy';
import { footprint } from '../sim/grid';
import { Rng } from '../sim/rng';
import type { Sim } from '../sim/world';

export type Personality = 'Balanced' | 'Swarm' | 'Fortress' | 'Sky' | 'Shadow' | 'Champion';
export type Difficulty = 'Easy' | 'Normal' | 'Hard' | 'Brutal';
export const PERSONALITIES: Personality[] = ['Balanced', 'Swarm', 'Fortress', 'Sky', 'Shadow', 'Champion'];
export const DIFFICULTIES: Difficulty[] = ['Easy', 'Normal', 'Hard', 'Brutal'];

export type Role = 'tank' | 'melee' | 'assassin' | 'ranged' | 'artillery' | 'support' | 'detector' | 'air';

export const ROLE: Record<string, Role> = {
  rivetjack: 'tank', ticker: 'ranged', searchlight: 'detector', sootSapper: 'assassin', gatling: 'ranged', anvil: 'tank',
  mossling: 'melee', thornspitter: 'ranged', sapTender: 'support', sporelobber: 'artillery', truffleHound: 'detector',
  canopyWhale: 'air', lantern: 'detector', ashmoth: 'air', hushblade: 'assassin', duskwing: 'air', lampSnuffer: 'support',
  mourningGiant: 'tank',
};

/** Preferred rows (front = 1) per role. */
const ROLE_ROWS: Record<Role, number[]> = {
  tank: [1, 2],
  melee: [2, 3, 1],
  assassin: [2, 3],
  ranged: [4, 5, 3, 6],
  artillery: [7, 8, 6, 9],
  support: [4, 5, 6],
  detector: [3, 4, 5],
  air: [5, 6, 4, 7],
};

const PERSONALITY_WEIGHT: Record<Personality, (d: UnitDef) => number> = {
  Balanced: () => 1,
  Swarm: (d) => (d.tier === 1 ? 2.0 : d.tier === 2 ? 1.0 : 0.5) * (d.pack > 1 ? 1.8 : 1),
  Fortress: (d) => (d.body === 'heavy' ? 1.6 : 0.7) * (ROLE[d.id] === 'tank' ? 1.3 : 1),
  Sky: (d) => (d.flying ? 1.8 : d.attack && d.attack.hits !== 'G' ? 1.1 : 0.7),
  Shadow: (d) => (d.permCloak ? 1.3 : 1),
  Champion: (d) => (d.tier >= 2 ? 1.5 : 0.8),
};

interface EnemyRead {
  flyers: number;
  cloaked: number;
  heavy: number;
  ethereal: number;
  lowDamage: number;
  detectors: number;
  total: number;
}

export class Bot {
  rng: Rng;
  race: RaceId;
  nextDecision = 0;
  constructor(
    public sim: Sim,
    public side: 0 | 1,
    public personality: Personality,
    public difficulty: Difficulty,
    seed: number,
    /** Simplified game (Phase 3): one army only, no Invest, no upgrades, no heroes; tiers unlock by themselves. */
    public simple = false,
  ) {
    this.rng = new Rng(seed * 7919 + side * 104729 + 17);
    this.race = this.rng.pick(RACE_IDS);
    if (personality === 'Shadow') this.race = 'gloam';
  }

  /** Called every tick; acts a few seconds before each wave spawn. */
  update(): void {
    const sim = this.sim;
    if (sim.winner !== -1) return;
    const lead = this.difficulty === 'Easy' ? 2 : 4;
    const decideAt = sim.nextWaveTick - lead * TICK_HZ;
    if (sim.tick >= decideAt && this.nextDecision <= sim.tick) {
      this.decide();
      this.nextDecision = sim.nextWaveTick + 1;
    }
  }

  private read(): EnemyRead {
    const snap = this.sim.sides[1 - this.side].lastSpawn;
    const r: EnemyRead = { flyers: 0, cloaked: 0, heavy: 0, ethereal: 0, lowDamage: 0, detectors: 0, total: 0 };
    for (const c of snap) {
      const d = UNIT_BY_ID[c.typeId];
      const w = d.cost;
      r.total += w;
      if (d.flying) r.flyers += w;
      if (d.permCloak || d.race === 'gloam') r.cloaked += w;
      if (d.body === 'heavy') r.heavy += w;
      if (d.body === 'ethereal') r.ethereal += w;
      if (d.detector) r.detectors += w;
      if (d.attack && d.attack.damage * (d.pack > 1 ? 1 : 1) <= 10) r.lowDamage += w;
    }
    return r;
  }

  private score(d: UnitDef, e: EnemyRead, owned: Map<string, number>): number {
    let s = PERSONALITY_WEIGHT[this.personality](d);
    if (d.race === this.race) s *= 1.8;
    const smart = this.difficulty !== 'Easy';
    const share = (x: number) => (e.total > 0 ? x / e.total : 0);
    if (smart) {
      if (share(e.flyers) > 0.2 && d.attack && d.attack.hits !== 'G') s *= 1 + 2 * share(e.flyers);
      if (share(e.flyers) > 0.4 && d.attack && d.attack.hits === 'G') s *= 0.5;
      if (share(e.cloaked) > 0.15 && d.detector) s *= 1 + 4 * share(e.cloaked);
      if (share(e.heavy) > 0.4 && d.attack && (d.attack.type === 'blast' || d.abilities.some((a) => a.kind === 'bleed' || a.kind === 'sporeCloud')))
        s *= 1.5;
      if (share(e.ethereal) > 0.35 && d.attack?.type === 'arcane') s *= 1.5;
    }
    // need a frontline and some support
    const role = ROLE[d.id];
    const tanks = [...owned.entries()].filter(([id]) => ROLE[id] === 'tank').reduce((a, [, n]) => a + n, 0);
    if (role === 'tank' && tanks < 2) s *= 2;
    if (role === 'support' && (owned.get(d.id) ?? 0) >= 2) s *= 0.3;
    // Lamp Snuffer only pays off against detectors
    if (d.id === 'lampSnuffer') s *= share(e.detectors) > 0.1 ? (this.personality === 'Shadow' ? 1.5 : 1) : 0.3;
    if (d.id === 'lampSnuffer' && (owned.get(d.id) ?? 0) >= 1 && this.personality !== 'Shadow') s *= 0.3;
    // variety: diminishing returns per copy
    s /= 1 + 0.25 * (owned.get(d.id) ?? 0);
    // higher tiers are better value later
    if (d.tier === 3) s *= 1.4;
    return s * (0.75 + this.rng.next() * 0.5);
  }

  private decide(): void {
    const sim = this.sim;
    const s = sim.sides[this.side];
    const wave = sim.wave + 1; // the wave about to spawn
    const e = this.read();
    const diff = this.difficulty;
    const spendFrac = diff === 'Easy' ? 0.7 : 1;

    // tech: Tier II by ~wave 5, Tier III by ~wave 10 (later on Easy, a bit later for Swarm), unless about to lose
    const foe = sim.sides[1 - this.side];
    const losing = s.bastionHp / BASTION.hp < 0.4 && s.bastionHp < foe.bastionHp;
    // army clearly smaller than the enemy's: keep buying cards instead of saving
    const gridValue = (cards: typeof s.cards) => cards.reduce((v, c) => v + UNIT_BY_ID[c.typeId].cost, 0);
    const behind = gridValue(s.cards) < 0.75 * gridValue(foe.cards);
    const techDue = (tier: 2 | 3) => (tier === 2 ? 5 : 10) + (diff === 'Easy' ? 4 : 0) + (this.personality === 'Swarm' ? 1 : 0) - 1;
    const t = sim.techAvailable(this.side);
    if (!this.simple && t && t.ready && !losing && wave >= techDue(t.tier) && s.gold >= t.cost) sim.buyTech(this.side);
    // savings: for the next tech tier when it is close, then for the first Tier III cards
    let keep = 0;
    const nt = sim.techAvailable(this.side);
    if (nt && !losing && !this.simple) {
      const due = techDue(nt.tier);
      if (wave >= due - 2) keep = Math.min(s.gold * (wave >= due ? 0.8 : 0.5) * (behind ? 0.5 : 1), nt.cost);
    }
    let t3Goal: UnitDef | null = null;
    if (s.tech >= 3 && !losing && !behind) {
      const t3Owned = s.cards.filter((c) => UNIT_BY_ID[c.typeId].tier === 3).length;
      if (t3Owned < 2 + Math.floor((wave - techDue(3)) / 4)) {
        const owned = this.ownedCounts();
        let bs = -1;
        for (const d of PHASE1_UNITS) {
          if (d.tier !== 3 || (this.simple && d.race !== this.race)) continue;
          const sc = this.score(d, e, owned);
          if (sc > bs) {
            bs = sc;
            t3Goal = d;
          }
        }
        if (t3Goal) keep = Math.max(keep, Math.min(s.gold, t3Goal.cost));
      }
    }
    const free = () => Math.max(0, s.gold - keep);
    // invest early
    const investCap = this.personality === 'Swarm' ? 2 : this.personality === 'Champion' ? 5 : 4;
    if (!this.simple && wave >= 2 && wave <= 10 && s.investCount < investCap && s.investCount < wave / 2) {
      if (s.gold >= investCost(s.investCount) + 120) sim.invest(this.side); // investing pays for the tech too
    }

    // champion: promote its best card from wave 5 and a second from wave 10; spend up to 25% of gold on their cheap early hero levels
    if (!this.simple && this.personality === 'Champion' && wave >= 5) {
      const heroes = s.cards.filter((c) => c.hero).length;
      const want = wave >= 10 ? 2 : 1;
      if (heroes < want) {
        const cand = s.cards
          .filter((c) => !c.hero)
          .sort((a, b) => UNIT_BY_ID[b.typeId].tier - UNIT_BY_ID[a.typeId].tier || (ROLE[a.typeId] === 'tank' ? -1 : 0) - (ROLE[b.typeId] === 'tank' ? -1 : 0) || UNIT_BY_ID[b.typeId].cost - UNIT_BY_ID[a.typeId].cost || a.id - b.id)[0];
        if (cand && s.gold >= promoteCost(UNIT_BY_ID[cand.typeId])) sim.promote(this.side, cand.id);
      }
      let budget = free() * 0.25;
      for (let i = 0; i < 30; i++) {
        let best: { id: number; tr: Track; p: number } | null = null;
        for (const c of s.cards) {
          if (!c.hero) continue;
          for (const tr of ['atk', 'hp', 'arm', 'spd'] as Track[]) {
            const p = sim.heroPrice(this.side, c.id, tr) * (tr === 'spd' ? 1.3 : 1);
            if (!best || p < best.p) best = { id: c.id, tr, p };
          }
        }
        if (!best) break;
        const price = sim.heroPrice(this.side, best.id, best.tr);
        if (price > budget || price > s.gold || price > UNIT_BY_ID[s.cards.find((c) => c.id === best!.id)!.typeId].cost * 0.3) break; // only the cheap early levels
        sim.buyHeroUpgrade(this.side, best.id, best.tr);
        budget -= price;
      }
    }

    // upgrades
    const upgradeFrom = diff === 'Easy' ? 9 : 5;
    if (!this.simple && wave >= upgradeFrom) {
      const budget = free() * (this.personality === 'Fortress' ? 0.4 : this.personality === 'Swarm' ? 0.3 : 0.35);
      let spent = 0;
      const owned = this.ownedCounts();
      const types = [...owned.keys()].sort((a, b) => (owned.get(b)! - owned.get(a)!) || (a < b ? -1 : 1));
      const lowDmgEnemy = e.total > 0 && e.lowDamage / e.total > 0.45;
      for (const id of types) {
        const d = UNIT_BY_ID[id];
        const n = owned.get(id)!;
        const tracks: Track[] = [];
        if (n >= 4) tracks.push('atk');
        if (lowDmgEnemy && d.body === 'heavy') tracks.push('arm');
        if (d.attack && d.attack.interval <= 0.8) tracks.push('spd');
        if (ROLE[id] === 'tank') tracks.push('hp');
        if (this.personality === 'Fortress' && d.body === 'heavy') tracks.push('arm');
        for (const tr of tracks) {
          const p = sim.upgradePrice(this.side, id, tr);
          if (spent + p <= budget && p <= s.gold) {
            sim.buyUpgrade(this.side, id, tr);
            spent += p;
          }
        }
      }
    }

    // buy cards (save up for the next tech tier when it is close)
    // full grid: make room by selling a couple of the cheapest cards once better tiers are open
    if (s.cards.length >= 72 && s.tech >= 2 && s.gold >= 400) {
      const cheap = s.cards.filter((c) => !c.hero).sort((a, b) => UNIT_BY_ID[a.typeId].cost - UNIT_BY_ID[b.typeId].cost || b.row - a.row || a.id - b.id);
      for (const c of cheap.slice(0, 2)) if (UNIT_BY_ID[c.typeId].tier < s.tech) sim.sellCard(this.side, c.id);
    }
    if (t3Goal && s.gold >= t3Goal.cost) {
      const spot = this.findSpot(t3Goal);
      if (spot && sim.placeCard(this.side, t3Goal.id, spot.col, spot.row).ok) keep = nt ? keep : 0;
      if (keep > s.gold) keep = s.gold;
    }
    let gridFull = this.findSpot(PHASE1_UNITS.find((d) => d.race === this.race && d.tier === 1)!) === null;
    // [Phase 3c] unit levels: worth it once a type has a few copies (before buying more cards), or when the grid is full
    if (this.simple && wave >= 3) {
      for (let i = 0; i < 6; i++) {
        let bestId = '';
        let bestV = 0;
        for (const [id, n] of this.ownedCounts()) {
          const p = sim.rankPrice(this.side, id);
          if (p === null || p > s.gold - keep) continue;
          const v = (0.5 * n * UNIT_BY_ID[id].cost) / p;
          if (v > bestV) {
            bestV = v;
            bestId = id;
          }
        }
        if (!bestId || (bestV < 0.75 && !gridFull)) break;
        if (!sim.buyRank(this.side, bestId).ok) break;
      }
    }
    let budget = (s.gold - keep) * spendFrac;
    let guard = 0;
    while (guard++ < 40) {
      const owned = this.ownedCounts();
      const avail = PHASE1_UNITS.filter((d) => d.tier <= s.tech && d.cost <= budget && d.cost <= s.gold && (!this.simple || d.race === this.race));
      if (!avail.length) break;
      let best: UnitDef | null = null;
      let bs = -1;
      for (const d of avail) {
        const sc = this.score(d, e, owned);
        if (sc > bs) {
          bs = sc;
          best = d;
        }
      }
      if (!best) break;
      const spot = this.findSpot(best);
      if (!spot) {
        gridFull = true;
        break;
      }
      const r = sim.placeCard(this.side, best.id, spot.col, spot.row);
      if (!r.ok) break;
      budget -= best.cost;
    }
    // leftover gold (grid full or nothing worth buying): pour it into upgrades
    if (!this.simple && wave >= 6 && s.gold - keep > 300) {
      const owned = this.ownedCounts();
      for (let i = 0; i < 40 && s.gold - keep > 150; i++) {
        let bestId = '';
        let bestTr: Track = 'atk';
        let bestP = Infinity;
        for (const [id, n] of owned) {
          for (const tr of (ROLE[id] === 'tank' ? ['atk', 'hp', 'arm'] : ['atk', 'hp']) as Track[]) {
            const p = sim.upgradePrice(this.side, id, tr) / n;
            if (p < bestP) {
              bestP = p;
              bestId = id;
              bestTr = tr;
            }
          }
        }
        if (!bestId || sim.upgradePrice(this.side, bestId, bestTr) > s.gold - keep) break;
        sim.buyUpgrade(this.side, bestId, bestTr);
      }
    }
  }

  private ownedCounts(): Map<string, number> {
    const m = new Map<string, number>();
    for (const c of this.sim.sides[this.side].cards) m.set(c.typeId, (m.get(c.typeId) ?? 0) + 1);
    return m;
  }

  private findSpot(d: UnitDef): { col: number; row: number } | null {
    return autoSpot(this.sim, this.side, d, this.difficulty === 'Easy' ? this.rng : null);
  }
}

/**
 * A sensible grid spot for a unit: tanks in front, shooters in the middle, artillery and support at the back, filling
 * from the centre out. Used by the bot and by the player's one-tap buying. With an rng the spot is random (Easy bot).
 */
export function autoSpot(sim: Sim, side: 0 | 1, d: UnitDef, rng: Rng | null = null): { col: number; row: number } | null {
  const role = ROLE[d.id] ?? 'ranged';
  const f = footprint(d);
  const rows = rng ? shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], rng) : [...ROLE_ROWS[role], ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]];
  const center = [3, 4, 2, 5, 1, 6, 0, 7];
  for (const row of rows) {
    const cols = rng ? shuffle([0, 1, 2, 3, 4, 5, 6, 7], rng) : center;
    for (const col of cols) {
      if (row + f - 1 > GRID_ROWS || col + f > GRID_COLS) continue;
      if (!sim.canPlace(side, d.id, col, row)) return { col, row };
    }
  }
  return null;
}

function shuffle<T>(a: T[], rng: Rng): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function incomeMultFor(d: Difficulty): number {
  return d === 'Brutal' ? ECON.brutalIncome : 1;
}

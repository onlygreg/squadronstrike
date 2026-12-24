import {
  AURA_EVERY, RANK, BASTION, DEFENCE, BASTION_DEPTH, CC_IMMUNITY, DAMAGE_TABLE, BASE_ARMOUR, DT, ECON, FIELD_H, FIELD_W,
  GRID_ROWS, HERO, LEASH_GAP, MOVE_SPEED, PREP_TIME, RACE_NUMBERS, RADIUS, RESONANCE_THRESHOLDS, SEARCH,
  SPARK_COOLDOWN, SPROUT, STALEMATE_TIME, T3_ARMOUR_BONUS, TICK_HZ, TRIAD, UNIT_CAP, unitDamageShare, UPGRADE, WAVE_INTERVAL,
  RULES, FIXED_RES, AUTO_TECH,
} from '../data/balance';
import { RACES, RACE_IDS } from '../data/races';
import { SPROUT_DEF, UNIT_BY_ID } from '../data/units';
import type { AbilityRef, DamageType, RaceId, UnitDef } from '../data/types';
import {
  bounty, heroUpgradeCost, investCost, type Levels, promoteCost, sellRefund, type Track, upgradeCost,
  waveIncome, zeroLevels,
} from './economy';
import { fitsGrid, footprint, footprintRect, overlaps, spawnCenter } from './grid';
import { Rng } from './rng';
import { T_BASTION, T_NONE, Unit } from './unit';

export interface HeroInfo {
  name: string;
  levels: Levels;
  unitId: number;
  promoCost: number;
}
export interface Card {
  id: number;
  typeId: string;
  col: number;
  row: number;
  hero: HeroInfo | null;
}
export interface SnapCard { typeId: string; col: number; row: number; hero: boolean; heroName: string }

export interface SideStats {
  damage: Record<string, number>;
  goldEarned: number;
  kills: number;
  spawned: Record<string, number>;
  bodies: Record<string, number>;
  deaths: Record<string, number>;
  /** Gold spent on cards, promotions and upgrades, per unit type. */
  invested: Record<string, number>;
}

export interface SideState {
  side: 0 | 1;
  gold: number;
  investCount: number;
  tech: 1 | 2 | 3;
  cards: Card[];
  upgrades: Record<string, Levels>;
  /** [Phase 3c] unit level per type, 1 to RANK.max (missing = 1). */
  ranks: Record<string, number>;
  bastionHp: number;
  turretCd: number;
  resonance: Record<RaceId, number>;
  triad: boolean;
  lastSpawn: SnapCard[];
  skipped: number[];
  incomeMult: number;
  stats: SideStats;
}

export type EventKind = 'shot' | 'spark' | 'death' | 'boom' | 'bastionHit' | 'wave' | 'heal' | 'cloud' | 'stomp' | 'pounce';
export class SimEvent {
  kind: EventKind = 'shot';
  side: 0 | 1 = 0;
  x = 0;
  y = 0;
  x2 = 0;
  y2 = 0;
  dtype: DamageType | 'turret' = 'pierce';
  typeId = '';
  radius = 0;
  value = 0;
  fast = false;
  big = false;
  id = 0;
}

export interface SimOptions {
  seed: number;
  lab?: boolean;
  incomeMult?: [number, number];
  /** Disable automatic wave timer (tests). */
  manualWaves?: boolean;
}

export interface CmdResult { ok: boolean; reason?: string; card?: Card }

interface Zone { active: boolean; side: 0 | 1; x: number; y: number; r: number; until: number; dps: number; reveal: boolean; typeId: string }
interface Charge { active: boolean; at: number; side: 0 | 1; targetId: number; x: number; y: number; dmg: number; splash: number; splashR: number; typeId: string }

const MAX_HITS_PER_TICK = 64;
const SPAWN_JITTER = 0.08;
const HASH_COLS = FIELD_W;
const HASH_ROWS = FIELD_H;
const pairKey = (a: number, b: number) => (a < b ? a * 1048576 + b : b * 1048576 + a);

export class Sim {
  readonly seed: number;
  readonly lab: boolean;
  rng: Rng;
  tick = 0;
  wave = 0;
  nextWaveTick: number;
  manualWaves: boolean;
  sides: [SideState, SideState];
  units: Unit[] = [];
  byId = new Map<number, Unit>();
  nextUnitId = 1;
  nextCardId = 1;
  winner: -1 | 0 | 1 | 2 = -1; // 2 = draw
  /** Side that first got an army worth 2x the other's (balance metric). */
  firstBigFight: -1 | 0 | 1 = -1;
  beaconHolder: -1 | 0 | 1 = -1;
  beaconTimer: [number, number] = [0, 0];
  beaconCount: [number, number] = [0, 0];

  events: SimEvent[] = [];
  eventCount = 0;

  zones: Zone[] = [];
  charges: Charge[] = [];

  stalemate = new Map<number, number>();
  ignore = new Set<number>();
  private contactTick = new Map<number, number>();

  // spatial hash scratch
  private cellStart = new Int32Array(HASH_COLS * HASH_ROWS + 1);
  private cellFill = new Int32Array(HASH_COLS * HASH_ROWS);
  private cellItems = new Int32Array(2048);
  private unitCell = new Int32Array(2048);
  private qbuf = new Int32Array(2048);
  private qbuf2 = new Int32Array(2048);

  constructor(opts: SimOptions) {
    this.seed = opts.seed;
    this.lab = !!opts.lab;
    this.manualWaves = !!opts.manualWaves;
    this.rng = new Rng(opts.seed);
    const im = opts.incomeMult ?? [1, 1];
    this.sides = [this.makeSide(0, im[0]), this.makeSide(1, im[1])];
    this.nextWaveTick = Math.round(PREP_TIME * TICK_HZ);
    for (let i = 0; i < 512; i++) this.events.push(new SimEvent());
    for (let i = 0; i < 128; i++) {
      this.zones.push({ active: false, side: 0, x: 0, y: 0, r: 0, until: 0, dps: 0, reveal: false, typeId: '' });
      this.charges.push({ active: false, at: 0, side: 0, targetId: 0, x: 0, y: 0, dmg: 0, splash: 0, splashR: 0, typeId: '' });
    }
  }

  private makeSide(side: 0 | 1, incomeMult: number): SideState {
    return {
      side, gold: ECON.startGold, investCount: 0, tech: this.lab ? 3 : 1, cards: [], upgrades: {}, ranks: {},
      bastionHp: BASTION.hp, turretCd: 0, resonance: RULES.resonance ? { cog: 0, bloom: 0, gloam: 0 } : { ...FIXED_RES }, triad: false,
      lastSpawn: [], skipped: [], incomeMult,
      stats: { damage: {}, goldEarned: 0, kills: 0, spawned: {}, bodies: {}, deaths: {}, invested: {} },
    };
  }

  get time(): number {
    return this.tick / TICK_HZ;
  }
  get timeToWave(): number {
    return Math.max(0, (this.nextWaveTick - this.tick) / TICK_HZ);
  }

  // ───────────────────────────── commands ─────────────────────────────

  levelsOf(side: 0 | 1, typeId: string): Levels {
    const s = this.sides[side];
    return (s.upgrades[typeId] ??= zeroLevels());
  }

  private invest_(side: 0 | 1, typeId: string, cost: number): void {
    const inv = this.sides[side].stats.invested;
    inv[typeId] = (inv[typeId] ?? 0) + cost;
  }

  private pay(side: 0 | 1, cost: number): boolean {
    if (this.lab) return true;
    const s = this.sides[side];
    if (s.gold + 1e-9 < cost) return false;
    s.gold -= cost;
    return true;
  }

  canPlace(side: 0 | 1, typeId: string, col: number, row: number, ignoreId = -1): string | null {
    const def = UNIT_BY_ID[typeId];
    if (!def || def.summoned) return 'unknown unit';
    if (def.phase !== 1 && !this.lab) return 'not available';
    if (!fitsGrid(def, col, row)) return 'off grid';
    if (overlaps(this.sides[side].cards, (id) => UNIT_BY_ID[id], def, col, row, ignoreId)) return 'occupied';
    return null;
  }

  placeCard(side: 0 | 1, typeId: string, col: number, row: number): CmdResult {
    const def = UNIT_BY_ID[typeId];
    const why = this.canPlace(side, typeId, col, row);
    if (why) return { ok: false, reason: why };
    if (def.tier > this.sides[side].tech) return { ok: false, reason: `needs Tier ${def.tier === 2 ? 'II' : 'III'}` };
    if (!this.pay(side, def.cost)) return { ok: false, reason: 'not enough gold' };
    this.invest_(side, typeId, def.cost);
    const card: Card = { id: this.nextCardId++, typeId, col, row, hero: null };
    this.sides[side].cards.push(card);
    return { ok: true, card };
  }

  moveCard(side: 0 | 1, cardId: number, col: number, row: number): CmdResult {
    const card = this.sides[side].cards.find((c) => c.id === cardId);
    if (!card) return { ok: false, reason: 'no card' };
    const why = this.canPlace(side, card.typeId, col, row, cardId);
    if (why) return { ok: false, reason: why };
    card.col = col;
    card.row = row;
    return { ok: true, card };
  }

  sellCard(side: 0 | 1, cardId: number): CmdResult {
    const s = this.sides[side];
    const i = s.cards.findIndex((c) => c.id === cardId);
    if (i < 0) return { ok: false, reason: 'no card' };
    const card = s.cards[i];
    const def = UNIT_BY_ID[card.typeId];
    if (!this.lab) s.gold += sellRefund(def, !!card.hero);
    if (card.hero && card.hero.unitId >= 0) {
      const u = this.byId.get(card.hero.unitId);
      if (u && u.alive) {
        u.alive = false; // removed silently: no bounty
        u.hp = 0;
        u.killedBySide = -1;
      }
    }
    s.cards.splice(i, 1);
    return { ok: true, card };
  }

  rankOf(side: 0 | 1, typeId: string): number {
    return this.sides[side].ranks[typeId] ?? 1;
  }

  /** Price of the next unit level for a type, or null at the top level. */
  rankPrice(side: 0 | 1, typeId: string): number | null {
    const next = this.rankOf(side, typeId) + 1;
    if (next > RANK.max) return null;
    return Math.round(UNIT_BY_ID[typeId].cost * RANK.priceMult[next]);
  }

  /** Raise a unit type one level: +30% damage and hit points for every unit of that type on this side. */
  buyRank(side: 0 | 1, typeId: string): CmdResult {
    const p = this.rankPrice(side, typeId);
    if (p === null) return { ok: false, reason: 'already at top level' };
    if (!this.pay(side, p)) return { ok: false, reason: 'not enough gold' };
    this.invest_(side, typeId, p);
    this.sides[side].ranks[typeId] = this.rankOf(side, typeId) + 1;
    const lv = this.levelsOf(side, typeId);
    lv.atk += RANK.pctLevels;
    lv.hp += RANK.pctLevels;
    for (const u of this.units) if (u.alive && u.side === side && u.def.id === typeId && !u.isHero) this.refreshStats(u);
    return { ok: true };
  }

  upgradePrice(side: 0 | 1, typeId: string, track: Track): number {
    return upgradeCost(UNIT_BY_ID[typeId], track, this.levelsOf(side, typeId)[track]);
  }

  buyUpgrade(side: 0 | 1, typeId: string, track: Track, levels = 1): CmdResult {
    for (let i = 0; i < levels; i++) {
      const p = this.upgradePrice(side, typeId, track);
      if (!this.pay(side, p)) return { ok: i > 0, reason: 'not enough gold' };
      this.invest_(side, typeId, p);
      this.levelsOf(side, typeId)[track]++;
    }
    for (const u of this.units) if (u.alive && u.side === side && u.def.id === typeId && !u.isHero) this.refreshStats(u);
    return { ok: true };
  }

  heroPrice(side: 0 | 1, cardId: number, track: Track): number {
    const card = this.sides[side].cards.find((c) => c.id === cardId);
    if (!card || !card.hero) return Infinity;
    return heroUpgradeCost(UNIT_BY_ID[card.typeId], track, card.hero.levels[track]);
  }

  buyHeroUpgrade(side: 0 | 1, cardId: number, track: Track, levels = 1): CmdResult {
    const card = this.sides[side].cards.find((c) => c.id === cardId);
    if (!card || !card.hero) return { ok: false, reason: 'not a hero' };
    for (let i = 0; i < levels; i++) {
      const p = this.heroPrice(side, cardId, track);
      if (!this.pay(side, p)) return { ok: i > 0, reason: 'not enough gold' };
      this.invest_(side, card.typeId, p);
      card.hero.levels[track]++;
    }
    const u = this.byId.get(card.hero.unitId);
    if (u && u.alive) this.refreshStats(u);
    return { ok: true };
  }

  promote(side: 0 | 1, cardId: number): CmdResult {
    const card = this.sides[side].cards.find((c) => c.id === cardId);
    if (!card) return { ok: false, reason: 'no card' };
    if (card.hero) return { ok: false, reason: 'already a hero' };
    const def = UNIT_BY_ID[card.typeId];
    const cost = promoteCost(def);
    if (!this.pay(side, cost)) return { ok: false, reason: 'not enough gold' };
    this.invest_(side, card.typeId, cost);
    const words = RACES[def.race].heroWords;
    const name = `${this.rng.pick(words.first)} ${this.rng.pick(words.title)}`;
    card.hero = { name, levels: { ...this.levelsOf(side, card.typeId) }, unitId: -1, promoCost: cost };
    return { ok: true, card };
  }

  invest(side: 0 | 1): CmdResult {
    const s = this.sides[side];
    if (!this.pay(side, investCost(s.investCount))) return { ok: false, reason: 'not enough gold' };
    s.investCount++;
    return { ok: true };
  }

  techAvailable(side: 0 | 1): { tier: 2 | 3; cost: number; ready: boolean; reason?: string } | null {
    const s = this.sides[side];
    if (s.tech >= 3) return null;
    if (s.tech === 1) {
      const ready = this.wave + 1 >= ECON.tech2Wave;
      return { tier: 2, cost: ECON.tech2Cost, ready, reason: ready ? undefined : `from wave ${ECON.tech2Wave}` };
    }
    const ready = this.wave + 1 >= ECON.tech3Wave;
    return { tier: 3, cost: ECON.tech3Cost, ready, reason: ready ? undefined : `from wave ${ECON.tech3Wave}` };
  }

  buyTech(side: 0 | 1): CmdResult {
    const t = this.techAvailable(side);
    if (!t) return { ok: false, reason: 'maxed' };
    if (!t.ready && !this.lab) return { ok: false, reason: t.reason };
    if (!this.pay(side, t.cost)) return { ok: false, reason: 'not enough gold' };
    this.sides[side].tech = t.tier;
    return { ok: true };
  }

  // ───────────────────────────── resonance ─────────────────────────────

  static resonanceFor(cards: readonly { typeId: string }[]): { res: Record<RaceId, number>; counts: Record<RaceId, number>; triad: boolean } {
    const types: Record<RaceId, Set<string>> = { cog: new Set(), bloom: new Set(), gloam: new Set() };
    for (const c of cards) {
      const d = UNIT_BY_ID[c.typeId];
      if (d && !d.summoned) types[d.race].add(d.id);
    }
    const res = { cog: 0, bloom: 0, gloam: 0 } as Record<RaceId, number>;
    const counts = { cog: 0, bloom: 0, gloam: 0 } as Record<RaceId, number>;
    let triad = true;
    for (const r of RACE_IDS) {
      const n = types[r].size;
      counts[r] = n;
      let lvl = 0;
      for (const t of RESONANCE_THRESHOLDS) if (n >= t) lvl++;
      res[r] = lvl;
      if (n < TRIAD.minPerRace) triad = false;
    }
    if (!RULES.resonance) Object.assign(res, FIXED_RES);
    if (!RULES.triad) triad = false;
    return { res, counts, triad };
  }

  refreshStats(u: Unit): void {
    const s = this.sides[u.side];
    const d = u.def;
    let levels: Levels;
    if (u.isHero) {
      const card = s.cards.find((c) => c.id === u.cardId);
      levels = card?.hero?.levels ?? zeroLevels();
    } else if (u.summoned) levels = zeroLevels();
    else levels = this.levelsOf(u.side, d.id);
    const triad = s.triad ? 1 : 0;
    const res = s.resonance[d.race];
    const hero = u.isHero ? 1 : 0;
    const oldMax = u.maxHp;
    const newMax = d.hp * u.packMult * (1 + UPGRADE.pct * levels.hp) * (hero ? HERO.hpMult : 1) * (1 + TRIAD.hp * triad) * (d.race === 'cog' && !u.summoned ? 1 + RACE_NUMBERS.cog.traitHp : 1);
    u.maxHp = newMax;
    if (oldMax <= 0) u.hp = newMax;
    else if (newMax > oldMax) u.hp += newMax - oldMax;
    else if (u.hp > newMax) u.hp = newMax;
    let arm = BASE_ARMOUR[d.body] + (d.tier === 3 ? T3_ARMOUR_BONUS : 0) + levels.arm + (hero ? HERO.armour : 0);
    if (d.race === 'cog' && !u.summoned) {
      arm += RACE_NUMBERS.cog.traitArmour;
      if (res >= 3) arm += RACE_NUMBERS.cog.bulwark;
    }
    u.armour = arm;
    u.dmgMult = u.packMult * (1 + UPGRADE.pct * levels.atk) * (hero ? HERO.dmgMult : 1) * (1 + TRIAD.dmg * triad);
    u.healMult = hero ? HERO.dmgMult : 1;
    u.spdBonus = UPGRADE.pct * levels.spd + (d.race === 'cog' && res >= 2 ? RACE_NUMBERS.cog.overclock : 0);
  }

  // ───────────────────────────── spawning ─────────────────────────────

  private addUnit(side: 0 | 1, def: UnitDef, cardId: number, x: number, y: number): Unit {
    const u = new Unit(this.nextUnitId++, side, def, cardId, x, y, RADIUS[def.tier]);
    u.permCloak = !!def.permCloak;
    if (def.race === 'gloam' || u.permCloak) {
      u.cloaked = true;
      u.ambushReady = def.race === 'gloam';
    }
    const st = def.abilities.find((a) => a.kind === 'stomp' || a.kind === 'pounce') as any;
    if (st) u.abilityCd = st.every * TICK_HZ * 0.5;
    this.units.push(u);
    this.byId.set(u.id, u);
    const stats = this.sides[side].stats;
    stats.bodies[def.id] = (stats.bodies[def.id] ?? 0) + 1;
    return u;
  }

  /** Place a unit directly (Battle Lab, tests). Not used by normal play. */
  spawnAt(side: 0 | 1, typeId: string, x: number, y: number, cardId = -1): Unit {
    const u = this.addUnit(side, UNIT_BY_ID[typeId], cardId, x, y);
    this.refreshStats(u);
    return u;
  }

  /** Recompute Resonance/Triad from the grids now (tests/lab); normally only at wave spawn. */
  applyResonance(): void {
    for (const s of this.sides) {
      const { res, triad } = Sim.resonanceFor(s.cards);
      s.resonance = res;
      s.triad = triad;
      for (const u of this.units) if (u.alive && u.side === s.side) this.refreshStats(u);
    }
  }

  /** Catch-up income bonus for `side` (0 when not trailing). */
  catchUp(side: 0 | 1): number {
    const me = this.sides[side].bastionHp / BASTION.hp;
    const foe = this.sides[1 - side].bastionHp / BASTION.hp;
    if (me >= foe) return 0;
    const steps = Math.floor(((foe - me) * 100 + 1e-9) / 10);
    return Math.min(DEFENCE.catchUpMax, steps * DEFENCE.catchUpStep);
  }

  /** Living army value (cost per body) of a side. */
  armyValue(side: 0 | 1): number {
    let v = 0;
    for (const u of this.units) if (u.alive && u.side === side && !u.summoned) v += u.def.cost / (u.isHero ? 1 : u.def.pack);
    return v;
  }

  spawnWave(): void {
    // first big fight: the first time one army is worth at least twice the other's (and worth something)
    if (this.firstBigFight === -1 && this.wave >= 2) {
      const a = this.armyValue(0);
      const b = this.armyValue(1);
      if (Math.max(a, b) >= 400 && Math.max(a, b) >= 2 * Math.min(a, b)) this.firstBigFight = a > b ? 0 : 1;
    }
    this.wave++;
    this.pushEvent('wave', 0, 0, 0).value = this.wave;
    if (RULES.autoTech) {
      // cards bought during the countdown to wave N spawn in wave N, so unlock one wave early
      const next = this.wave + 1;
      for (const sd of this.sides) {
        if (next >= AUTO_TECH.t2 && sd.tech < 2) sd.tech = 2;
        if (next >= AUTO_TECH.t3 && sd.tech < 3) sd.tech = 3;
      }
    }
    const spawned: Unit[] = [];
    for (const s of this.sides) {
      const { res, triad } = Sim.resonanceFor(s.cards);
      s.resonance = res;
      s.triad = triad;
      s.lastSpawn = s.cards.map((c) => ({ typeId: c.typeId, col: c.col, row: c.row, hero: !!c.hero, heroName: c.hero?.name ?? '' }));
      s.skipped = [];
      for (const u of this.units) if (u.alive && u.side === s.side) this.refreshStats(u);
      let living = 0;
      for (const u of this.units) if (u.alive && u.side === s.side) living++;
      // front rows first, so back rows are the ones skipped at the cap
      const order = [...s.cards].sort((a, b) => a.row - b.row || a.col - b.col || a.id - b.id);
      for (const card of order) {
        const def = UNIT_BY_ID[card.typeId];
        const c = spawnCenter(s.side, def, card.col, card.row);
        if (card.hero) {
          const h = this.byId.get(card.hero.unitId);
          if (h && h.alive) {
            h.hp = Math.min(h.maxHp, h.hp + h.maxHp * HERO.waveHeal);
            if (h.permCloak && h.def.race === 'gloam') h.ambushReady = true;
            continue;
          }
          if (living + 1 > UNIT_CAP) {
            s.skipped.push(card.id);
            continue;
          }
          const u = this.addUnit(s.side, def, card.id, c.x, c.y);
          u.isHero = true;
          u.heroName = card.hero.name;
          u.packMult = def.pack;
          card.hero.unitId = u.id;
          this.refreshStats(u);
          spawned.push(u);
          living++;
          s.stats.spawned[def.id] = (s.stats.spawned[def.id] ?? 0) + 1;
          continue;
        }
        if (living + def.pack > UNIT_CAP) {
          s.skipped.push(card.id);
          continue;
        }
        for (let i = 0; i < def.pack; i++) {
          const o = packOffset(def.pack, i);
          // tiny seeded jitter so different seeds play out differently (Battle Lab "run 20 seeds")
          const jx = (this.rng.next() - 0.5) * SPAWN_JITTER;
          const jy = (this.rng.next() - 0.5) * SPAWN_JITTER;
          const u = this.addUnit(s.side, def, card.id, c.x + o.x * (s.side === 0 ? 1 : -1) + jx, c.y + o.y * (s.side === 0 ? 1 : -1) + jy);
          this.refreshStats(u);
          spawned.push(u);
        }
        living += def.pack;
        s.stats.spawned[def.id] = (s.stats.spawned[def.id] ?? 0) + 1;
      }
    }
    // push enemies off the cells that just spawned
    for (const s of this.sides) {
      for (const card of s.cards) {
        const def = UNIT_BY_ID[card.typeId];
        const rect = footprintRect(s.side, def, card.col, card.row);
        for (const e of this.units) {
          if (!e.alive || e.side === s.side || e.flying !== def.flying) continue;
          this.pushClear(e, rect, s.side);
        }
      }
    }
    // income
    for (const s of this.sides) {
      const inc = Math.round(waveIncome(this.wave, s.investCount, this.beaconHolder === s.side, s.incomeMult) * (1 + this.catchUp(s.side)));
      s.gold += inc;
      s.stats.goldEarned += inc;
    }
    // cleanup stalemate memory for dead units
    for (const k of this.ignore) {
      const a = Math.floor(k / 1048576);
      const b = k % 1048576;
      if (!this.byId.get(a)?.alive || !this.byId.get(b)?.alive) this.ignore.delete(k);
    }
    for (const k of this.stalemate.keys()) {
      const a = Math.floor(k / 1048576);
      const b = k % 1048576;
      if (!this.byId.get(a)?.alive || !this.byId.get(b)?.alive) {
        this.stalemate.delete(k);
        this.contactTick.delete(k);
      }
    }
  }

  /** Push an enemy unit toward mid-field until it no longer overlaps rect. */
  private pushClear(e: Unit, rect: { x0: number; x1: number; y0: number; y1: number }, spawnSide: 0 | 1): void {
    if (e.x + e.r <= rect.x0 || e.x - e.r >= rect.x1 || e.y + e.r <= rect.y0 || e.y - e.r >= rect.y1) return;
    // toward mid-field = away from spawnSide's Bastion
    if (spawnSide === 0) e.y = rect.y1 + e.r + 0.01;
    else e.y = rect.y0 - e.r - 0.01;
    e.y = Math.min(FIELD_H - BASTION_DEPTH - e.r, Math.max(BASTION_DEPTH + e.r, e.y));
    e.py = e.y;
  }

  // ───────────────────────────── main tick ─────────────────────────────

  step(): void {
    if (this.winner !== -1) return;
    this.eventCount = 0;
    for (const u of this.units) {
      u.px = u.x;
      u.py = u.y;
    }
    if (!this.manualWaves && this.tick >= this.nextWaveTick) {
      this.spawnWave();
      this.nextWaveTick += Math.round(WAVE_INTERVAL * TICK_HZ);
    }
    this.processDeaths(); // deaths caused between ticks (commands, lab edits)
    this.compact();
    this.buildHash();
    if (this.tick % AURA_EVERY === 0) this.auraPass();

    const n = this.units.length;
    for (let i = 0; i < n; i++) {
      const u = this.units[i];
      if (u.alive) this.think(u);
    }
    this.move();
    this.updateZones();
    this.updateCharges();
    this.updateStatus();
    this.turrets();
    this.processDeaths();
    this.tick++;
    if (this.sides[0].bastionHp <= 0 || this.sides[1].bastionHp <= 0) {
      if (this.sides[0].bastionHp <= 0 && this.sides[1].bastionHp <= 0) this.winner = 2;
      else this.winner = this.sides[0].bastionHp <= 0 ? 1 : 0;
    }
  }

  private compact(): void {
    let w = 0;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.alive) this.units[w++] = u;
      else this.byId.delete(u.id);
    }
    this.units.length = w;
    if (w > this.cellItems.length) {
      const sz = w * 2;
      this.cellItems = new Int32Array(sz);
      this.unitCell = new Int32Array(sz);
      this.qbuf = new Int32Array(sz);
      this.qbuf2 = new Int32Array(sz);
    }
  }

  private buildHash(): void {
    const cs = this.cellStart;
    cs.fill(0);
    const n = this.units.length;
    for (let i = 0; i < n; i++) {
      const u = this.units[i];
      const cx = Math.min(HASH_COLS - 1, Math.max(0, Math.floor(u.x)));
      const cy = Math.min(HASH_ROWS - 1, Math.max(0, Math.floor(u.y)));
      const c = cy * HASH_COLS + cx;
      this.unitCell[i] = c;
      cs[c + 1]++;
    }
    for (let c = 0; c < HASH_COLS * HASH_ROWS; c++) cs[c + 1] += cs[c];
    this.cellFill.set(cs.subarray(0, HASH_COLS * HASH_ROWS));
    for (let i = 0; i < n; i++) this.cellItems[this.cellFill[this.unitCell[i]]++] = i;
  }

  /** Indices (into this.units) of units whose cell overlaps the rect; fills buf, returns count. Sorted by unit index = id order. */
  private query(x0: number, y0: number, x1: number, y1: number, buf = this.qbuf): number {
    const cx0 = Math.max(0, Math.floor(x0 - 1));
    const cx1 = Math.min(HASH_COLS - 1, Math.floor(x1 + 1));
    const cy0 = Math.max(0, Math.floor(y0 - 1));
    const cy1 = Math.min(HASH_ROWS - 1, Math.floor(y1 + 1));
    let k = 0;
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const c = cy * HASH_COLS + cx;
        for (let j = this.cellStart[c]; j < this.cellStart[c + 1]; j++) buf[k++] = this.cellItems[j];
      }
    }
    return k;
  }

  // ───────────────────────────── auras & detection (5 Hz) ─────────────────────────────

  isDetector(u: Unit): boolean {
    return !!u.def.detector;
  }

  private auraPass(): void {
    const units = this.units;
    for (const u of units) {
      u.detected = false;
      u.lightAmp = false;
      u.snuffed = false;
      u.snuffing = false;
    }
    // Lamp Snuffers
    for (const s of units) {
      if (!s.alive) continue;
      const sn = ability(s.def, 'snuff');
      if (!sn) continue;
      const k = this.query(s.x - sn.radius, s.y - sn.radius, s.x + sn.radius, s.y + sn.radius);
      for (let j = 0; j < k; j++) {
        const d = units[this.qbuf[j]];
        if (!d.alive || d.side === s.side || !d.def.detector) continue;
        if (dist2(s, d) <= sn.radius * sn.radius) {
          d.snuffed = true;
          s.snuffing = true;
        }
      }
    }
    // detectors
    for (const d of units) {
      if (!d.alive || !d.def.detector || d.snuffed) continue;
      const r = d.def.detector;
      const amp = ability(d.def, 'lightAmp');
      const k = this.query(d.x - r, d.y - r, d.x + r, d.y + r);
      for (let j = 0; j < k; j++) {
        const e = units[this.qbuf[j]];
        if (!e.alive || e.side === d.side) continue;
        if (dist2(d, e) <= r * r) {
          e.detected = true;
          if (amp) e.lightAmp = true;
        }
      }
    }
    // Bastions (cannot be switched off), reveal zones, revealed snuffers
    for (const e of units) {
      if (!e.alive) continue;
      if (this.distToBastion(e, (1 - e.side) as 0 | 1) <= BASTION.detect) e.detected = true;
      if (e.snuffing) e.detected = true;
    }
    for (const z of this.zones) {
      if (!z.active || !z.reveal) continue;
      const k = this.query(z.x - z.r, z.y - z.r, z.x + z.r, z.y + z.r);
      for (let j = 0; j < k; j++) {
        const e = units[this.qbuf[j]];
        if (e.alive && e.side !== z.side && dist2xy(e.x, e.y, z.x, z.y) <= (z.r + e.r) * (z.r + e.r)) e.detected = true;
      }
    }
    // Beacon (removed in the simplified rules)
    if (RULES.beacon) this.updateBeacon();
  }

  private updateBeacon(): void {
    const units = this.units;
    const bx = FIELD_W / 2;
    const by = FIELD_H / 2;
    const br = ECON.beaconRadius;
    let c0 = 0;
    let c1 = 0;
    for (const u of units) {
      if (!u.alive) continue;
      if (dist2xy(u.x, u.y, bx, by) <= br * br) {
        if (u.side === 0) c0++;
        else c1++;
      }
    }
    this.beaconCount[0] = c0;
    this.beaconCount[1] = c1;
    const step = AURA_EVERY / TICK_HZ;
    if (c0 !== c1) {
      const lead = c0 > c1 ? 0 : 1;
      this.beaconTimer[lead] += step;
      this.beaconTimer[1 - lead] = 0;
      if (this.beaconTimer[lead] >= ECON.beaconCapture && this.beaconHolder !== lead) this.beaconHolder = lead;
    } else {
      this.beaconTimer[0] = this.beaconTimer[1] = 0;
    }
  }

  /** Edge distance from a unit to the face of `side`'s Bastion. */
  distToBastion(u: Unit, side: 0 | 1): number {
    const face = side === 0 ? BASTION_DEPTH : FIELD_H - BASTION_DEPTH;
    return Math.abs(u.y - face) - u.r;
  }

  visibleTo(t: Unit, side: 0 | 1): boolean {
    if (t.side === side) return true;
    return !t.cloaked || t.detected || t.revealUntil > this.tick;
  }

  canHit(u: Unit, t: Unit): boolean {
    const a = u.def.attack;
    if (!a) return false;
    if (t.flying) return a.hits !== 'G';
    return a.hits !== 'A';
  }

  private validTarget(u: Unit, t: Unit): boolean {
    return t.alive && t.side !== u.side && this.canHit(u, t) && this.visibleTo(t, u.side) && !this.ignore.has(pairKey(u.id, t.id));
  }

  inSearchBox(u: Unit, tx: number, ty: number): boolean {
    const range = u.def.attack?.range ?? 0;
    const fwd = (ty - u.y) * u.dir;
    const fwdMax = Math.max(range + SEARCH.fwdExtra, SEARCH.fwdMin);
    const backMax = Math.max(range, SEARCH.backMin);
    return fwd <= fwdMax && fwd >= -backMax && Math.abs(tx - u.x) <= SEARCH.side;
  }

  edgeDist(a: Unit, b: Unit): number {
    return Math.sqrt(dist2(a, b)) - a.r - b.r;
  }

  /** Finds the best target in the search box (nearest; ties by id). Artillery prefers targets within its band. */
  private ftHold = false;
  private findTarget(u: Unit): Unit | null {
    this.ftHold = false;
    const a = u.def.attack!;
    const dtl = ability(u.def, 'drawnToLight');
    if (dtl) {
      const r = dtl.radius;
      const k = this.query(u.x - r, u.y - r, u.x + r, u.y + r, this.qbuf2);
      let best: Unit | null = null;
      let bd = Infinity;
      for (let j = 0; j < k; j++) {
        const t = this.units[this.qbuf2[j]];
        if (!t.def.detector || !this.validTarget(u, t)) continue;
        const d = dist2(u, t);
        if (d <= r * r && (d < bd || (d === bd && best && t.id < best.id))) {
          bd = d;
          best = t;
        }
      }
      if (best) return best;
    }
    const fwdMax = Math.max(a.range + SEARCH.fwdExtra, SEARCH.fwdMin);
    const backMax = Math.max(a.range, SEARCH.backMin);
    const yA = u.y + u.dir * fwdMax;
    const yB = u.y - u.dir * backMax;
    const k = this.query(u.x - SEARCH.side, Math.min(yA, yB), u.x + SEARCH.side, Math.max(yA, yB), this.qbuf2);
    let best: Unit | null = null;
    let bd = Infinity;
    let bandBest: Unit | null = null;
    let bandD = Infinity;
    let tooClose = false;
    const minR = a.minRange ?? 0;
    for (let j = 0; j < k; j++) {
      const t = this.units[this.qbuf2[j]];
      if (!this.validTarget(u, t) || !this.inSearchBox(u, t.x, t.y)) continue;
      const d = dist2(u, t);
      if (d < bd || (d === bd && best && t.id < best.id)) {
        bd = d;
        best = t;
      }
      if (minR > 0) {
        const ed = Math.sqrt(d) - u.r - t.r;
        if (ed < minR) tooClose = true;
        else if (ed <= a.range && (d < bandD || (d === bandD && bandBest && t.id < bandBest.id))) {
          bandD = d;
          bandBest = t;
        }
      }
    }
    if (minR > 0) {
      if (bandBest) return bandBest;
      if (tooClose) {
        this.ftHold = true;
        return null;
      }
    }
    return best;
  }

  // ───────────────────────────── per-unit logic ─────────────────────────────

  private think(u: Unit): void {
    u.vx = 0;
    u.vy = 0;
    const tick = this.tick;
    if (u.summoned && u.expiresTick >= 0 && tick >= u.expiresTick) {
      u.alive = false;
      u.killedBySide = -1;
      return;
    }
    if (u.stunUntil > tick) {
      u.state = 'stun';
      return;
    }
    const a = u.def.attack;
    // abilities that act on their own
    this.abilityTick(u);
    if (!u.alive) return;

    if (u.def.abilities.length) {
      for (const ab of u.def.abilities) if (ab.kind === 'heal') this.healTick(u, ab);
    }

    if (!a) {
      this.leash(u, false);
      return;
    }

    // keep current target if still valid and in range; else re-acquire
    let t = u.target;
    let hold = false;
    if (t && (!this.validTarget(u, t) || !this.inSearchBox(u, t.x, t.y))) t = null;
    if (t) {
      const ed = this.edgeDist(u, t);
      const inBand = ed <= a.range && ed >= (a.minRange ?? 0);
      if (!inBand || --u.retargetIn <= 0) t = null;
    }
    if (!t) {
      t = this.findTarget(u);
      hold = this.ftHold;
      u.retargetIn = 10;
    }
    u.target = t;
    u.targetId = t ? t.id : T_NONE;

    const spin = ability(u.def, 'spinUp');
    if (t || hold) u.noTargetTicks = 0;
    else if (++u.noTargetTicks >= (spin ? spin.reset * TICK_HZ : 1e9)) u.spin = 0;

    if (t) {
      const ed = this.edgeDist(u, t);
      if (ed <= a.range && ed >= (a.minRange ?? 0)) {
        u.state = 'attack';
        this.attackLoop(u, t);
        this.contact(u, t);
        return;
      }
      // approach
      const dx = t.x - u.x;
      const dy = t.y - u.y;
      const l = Math.sqrt(dx * dx + dy * dy) || 1;
      u.vx = (dx / l) * MOVE_SPEED;
      u.vy = (dy / l) * MOVE_SPEED;
      u.state = 'march';
      u.cd = Math.max(0, u.cd - DT);
      return;
    }
    // enemy Bastion in range?
    const enemy = (1 - u.side) as 0 | 1;
    if (!hold && this.distToBastion(u, enemy) <= a.range + 1e-6) {
      u.state = 'attack';
      u.target = null;
      u.targetId = T_BASTION;
      this.attackLoop(u, null);
      return;
    }
    u.cd = Math.max(0, u.cd - DT);
    if (hold) {
      u.state = 'hold';
      return;
    }
    if (a.hits === 'A') {
      // air-only without an air target: leash, else march on
      if (this.leash(u, true)) return;
    }
    u.state = 'march';
    u.vy = u.dir * MOVE_SPEED;
  }

  /** Support leash. Returns true if leashed (velocity set). airOnly = march on if no ally ahead. */
  private leash(u: Unit, airOnly: boolean): boolean {
    let best: Unit | null = null;
    let bd = Infinity;
    const k = this.query(u.x - 4, Math.min(u.y, u.y + u.dir * 12), u.x + 4, Math.max(u.y, u.y + u.dir * 12));
    for (let j = 0; j < k; j++) {
      const o = this.units[this.qbuf[j]];
      if (!o.alive || o.side !== u.side || o === u) continue;
      if (!o.def.attack || (o.def.attack.hits === 'A' && o.state !== 'attack')) continue;
      const fwd = (o.y - u.y) * u.dir;
      if (fwd <= 0.05) continue;
      const d = dist2(u, o);
      if (d < bd || (d === bd && best && o.id < best.id)) {
        bd = d;
        best = o;
      }
    }
    if (!best) {
      if (airOnly) return false;
      u.state = 'hold';
      return true;
    }
    u.state = 'leash';
    const desired = (best.y - u.y) * u.dir - LEASH_GAP;
    if (desired > 0.02) {
      const stepMax = MOVE_SPEED;
      u.vy = u.dir * Math.min(stepMax, desired * TICK_HZ);
      // drift laterally toward the ally's lane, gently
      const dx = best.x - u.x;
      if (Math.abs(dx) > 0.5) u.vx = Math.sign(dx) * 0.3;
    }
    return true;
  }

  private healTick(u: Unit, ab: Extract<AbilityRef, { kind: 'heal' }>): void {
    const r = ab.radius;
    const k = this.query(u.x - r, u.y - r, u.x + r, u.y + r);
    let best: Unit | null = null;
    let bm = 0;
    for (let j = 0; j < k; j++) {
      const o = this.units[this.qbuf[j]];
      if (!o.alive || o.side !== u.side || o === u || o.def.body !== ab.body) continue;
      const miss = o.maxHp - o.hp;
      if (miss <= 1e-6) continue;
      if (this.edgeDist(u, o) > r) continue;
      if (miss > bm || (miss === bm && best && o.id < best.id)) {
        bm = miss;
        best = o;
      }
    }
    if (best) {
      best.hp = Math.min(best.maxHp, best.hp + ab.hps * DT * u.healMult * this.shareOf(best));
      if (u.def.race === 'gloam' && !u.permCloak) this.breakCloak(u);
      if (this.tick % 10 === 0) {
        const e = this.pushEvent('heal', u.side, best.x, best.y);
        e.x2 = u.x;
        e.y2 = u.y;
      }
    }
  }

  private breakCloak(u: Unit): void {
    if (u.permCloak) return;
    u.cloaked = false;
  }

  private abilityTick(u: Unit): void {
    for (const ab of u.def.abilities) {
      if (ab.kind === 'stomp') {
        if (u.abilityCd > 0) {
          u.abilityCd -= 1;
          continue;
        }
        const r = ab.radius;
        const k = this.query(u.x - r - 1, u.y - r - 1, u.x + r + 1, u.y + r + 1);
        let any = false;
        for (let j = 0; j < k; j++) {
          const e = this.units[this.qbuf[j]];
          if (e.alive && e.side !== u.side && !e.flying && this.edgeDist(u, e) <= r) {
            any = true;
            break;
          }
        }
        if (!any) continue;
        u.abilityCd = ab.every * TICK_HZ;
        this.pushEvent('stomp', u.side, u.x, u.y).radius = r + u.r;
        for (let j = 0; j < k; j++) {
          const e = this.units[this.qbuf[j]];
          if (!e.alive || e.side === u.side || e.flying || this.edgeDist(u, e) > r) continue;
          this.damage(u, e, ab.damage * u.dmgMult, 'blast', false);
          if (e.def.body === 'light' && e.def.tier !== 3) {
            const dx = e.x - u.x;
            const dy = e.y - u.y;
            const l = Math.sqrt(dx * dx + dy * dy) || 1;
            e.x += (dx / l) * ab.knockback;
            e.y += (dy / l) * ab.knockback;
            this.clamp(e);
          }
        }
        if (u.combatStartTick < 0) u.combatStartTick = this.tick;
      } else if (ab.kind === 'pounce') {
        if (u.abilityCd > 0) {
          u.abilityCd -= 1;
          continue;
        }
        const r = u.def.detector ?? 5;
        const k = this.query(u.x - r, u.y - r, u.x + r, u.y + r);
        let best: Unit | null = null;
        let bd = Infinity;
        for (let j = 0; j < k; j++) {
          const e = this.units[this.qbuf[j]];
          if (!e.alive || e.side === u.side || !e.cloaked || e.flying) continue;
          if (u.snuffed) continue;
          const d2 = dist2(u, e);
          if (d2 > r * r) continue;
          const ed = Math.sqrt(d2) - u.r - e.r;
          if (ed > ab.leap) continue;
          if (d2 < bd || (d2 === bd && best && e.id < best.id)) {
            bd = d2;
            best = e;
          }
        }
        if (!best) continue;
        u.abilityCd = ab.every * TICK_HZ;
        const dx = u.x - best.x;
        const dy = u.y - best.y;
        const l = Math.sqrt(dx * dx + dy * dy) || 1;
        const ex = u.x;
        const ey = u.y;
        u.x = best.x + (dx / l) * (u.r + best.r + 0.05);
        u.y = best.y + (dy / l) * (u.r + best.r + 0.05);
        this.clamp(u);
        best.detected = true;
        u.target = best;
        u.targetId = best.id;
        const ev = this.pushEvent('pounce', u.side, ex, ey);
        ev.x2 = u.x;
        ev.y2 = u.y;
      }
    }
  }

  private attackLoop(u: Unit, t: Unit | null): void {
    const a = u.def.attack!;
    let hits = 0;
    while (u.cd <= 1e-9 && hits < MAX_HITS_PER_TICK) {
      if (t && !t.alive) break;
      this.performAttack(u, t);
      hits++;
      const spin = ability(u.def, 'spinUp');
      if (spin) u.spin = Math.min(spin.max, u.spin + spin.perShot);
      const interval = a.interval / (1 + u.spdBonus + u.spin);
      u.cd += interval;
    }
    if (hits >= MAX_HITS_PER_TICK && u.cd < 0) u.cd = 0;
    if (t && !t.alive) u.cd = Math.max(u.cd, 0);
    u.cd -= DT;
  }

  attackInterval(u: Unit): number {
    const a = u.def.attack;
    if (!a) return 0;
    return a.interval / (1 + u.spdBonus + u.spin);
  }

  private performAttack(u: Unit, t: Unit | null): void {
    const a = u.def.attack!;
    const tick = this.tick;
    u.lastAttackTick = tick;
    if (u.combatStartTick < 0) u.combatStartTick = tick;
    let mult = u.dmgMult * (1 + u.lament);
    // wind-up
    const wu = ability(u.def, 'windUp');
    if (wu) {
      u.shots++;
      if (u.shots % wu.every === 0) mult *= wu.mult;
    }
    // backstab
    const bs = ability(u.def, 'backstab');
    if (bs && t && t.state === 'attack' && t.targetId !== u.id && t.targetId !== T_NONE) mult *= bs.mult;
    // Gloam ambush
    let stun = false;
    if (u.def.race === 'gloam') {
      const res = this.sides[u.side].resonance.gloam;
      if (u.ambushReady && (u.cloaked || u.permCloak)) {
        if (res >= 1) {
          mult *= 1 + (res >= 3 ? RACE_NUMBERS.gloam.nightfall : RACE_NUMBERS.gloam.ambush);
          stun = res >= 3;
        }
        u.ambushReady = false;
      }
      this.breakCloak(u);
    }
    const fast = this.attackInterval(u) < 0.12;
    if (!t) {
      // Bastion
      const enemy = (1 - u.side) as 0 | 1;
      let dmg = a.damage * mult * DAMAGE_TABLE[a.type].heavy - BASTION.armour;
      if (a.hits === 'A') dmg *= BASTION.airOnlyMult;
      this.damageBastion(enemy, dmg, u.def.id, u.side);
      const ev = this.pushEvent('shot', u.side, u.x, u.y);
      ev.x2 = u.x;
      ev.y2 = enemy === 0 ? BASTION_DEPTH - 0.5 : FIELD_H - BASTION_DEPTH + 0.5;
      ev.dtype = a.type;
      ev.typeId = u.def.id;
      ev.fast = fast;
      ev.id = u.id;
      return;
    }
    const ev = this.pushEvent('shot', u.side, u.x, u.y);
    ev.x2 = t.x;
    ev.y2 = t.y;
    ev.dtype = a.type;
    ev.typeId = u.def.id;
    ev.fast = fast;
    ev.id = u.id;
    ev.value = t.id;
    ev.big = t.flying;

    const sap = ability(u.def, 'sapCharge');
    if (sap) {
      const c = this.charges.find((c) => !c.active) ?? this.newCharge();
      c.active = true;
      c.at = tick + Math.round(sap.delay * TICK_HZ);
      c.side = u.side;
      c.targetId = t.id;
      c.x = t.x;
      c.y = t.y;
      c.dmg = sap.damage * mult;
      c.splash = sap.splash * mult;
      c.splashR = sap.splashRadius;
      c.typeId = u.def.id;
      return;
    }
    if (a.pulse) {
      const r = a.range;
      const k = this.query(u.x - r - 1, u.y - r - 1, u.x + r + 1, u.y + r + 1, this.qbuf2);
      const ph = ability(u.def, 'pulseHeal');
      for (let j = 0; j < k; j++) {
        const o = this.units[this.qbuf2[j]];
        if (!o.alive) continue;
        const ed = this.edgeDist(u, o);
        if (ed > r) continue;
        if (o.side !== u.side) {
          if (this.canHit(u, o)) this.damage(u, o, a.damage * mult, a.type, false);
        } else if (ph && o !== u) {
          o.hp = Math.min(o.maxHp, o.hp + ph.heal * u.healMult * this.shareOf(o));
        }
      }
      const b = this.pushEvent('boom', u.side, u.x, u.y);
      b.radius = r + u.r;
      b.dtype = a.type;
      return;
    }
    this.damage(u, t, a.damage * mult, a.type, false);
    if (stun) t.stunUntil = Math.max(t.stunUntil, tick + Math.round(RACE_NUMBERS.gloam.nightfallStun * TICK_HZ));
    for (const ab of u.def.abilities) {
      if (ab.kind === 'bleed') this.addBleed(t, ab, u);
      else if (ab.kind === 'mark') {
        t.markUntil = tick + Math.round(ab.duration * TICK_HZ);
        t.markAmp = Math.max(t.markAmp, ab.amp);
      }
    }
    if (a.splash) {
      const r = a.splash;
      const k = this.query(t.x - r - 1, t.y - r - 1, t.x + r + 1, t.y + r + 1, this.qbuf2);
      for (let j = 0; j < k; j++) {
        const o = this.units[this.qbuf2[j]];
        if (!o.alive || o === t || o.side === u.side || !this.canHit(u, o)) continue;
        const d = Math.sqrt(dist2(o, t)) - o.r;
        if (d > r) continue;
        const f = 1 - 0.5 * Math.max(0, d) / r;
        this.damage(u, o, a.damage * mult * f, a.type, false);
      }
      const b = this.pushEvent('boom', u.side, t.x, t.y);
      b.radius = r;
      b.dtype = a.type;
      const sc = ability(u.def, 'sporeCloud');
      if (sc) this.addZone(u.side, t.x, t.y, r, sc.duration, sc.dps * u.dmgMult, true, u.def.id);
    }
    if (a.cleave) {
      const r = a.cleave;
      const k = this.query(t.x - r - 1, t.y - r - 1, t.x + r + 1, t.y + r + 1, this.qbuf2);
      for (let j = 0; j < k; j++) {
        const o = this.units[this.qbuf2[j]];
        if (!o.alive || o === t || o.side === u.side || !this.canHit(u, o)) continue;
        if (this.edgeDist(o, t) > r || this.edgeDist(u, o) > a.range + r) continue;
        this.damage(u, o, a.damage * mult, a.type, false);
      }
    }
  }

  private newCharge(): Charge {
    const c: Charge = { active: false, at: 0, side: 0, targetId: 0, x: 0, y: 0, dmg: 0, splash: 0, splashR: 0, typeId: '' };
    this.charges.push(c);
    return c;
  }

  private addBleed(t: Unit, ab: Extract<AbilityRef, { kind: 'bleed' }>, src: Unit): void {
    const until = this.tick + Math.round(ab.duration * TICK_HZ);
    // replace the stack that ends soonest
    let idx = 0;
    for (let i = 1; i < ab.maxStacks && i < 3; i++) if (t.bleedUntil[i] < t.bleedUntil[idx]) idx = i;
    t.bleedUntil[idx] = until;
    t.bleedDps = Math.max(t.bleedDps, ab.dps * src.dmgMult);
    t.bleedSide = src.side;
  }

  addZone(side: 0 | 1, x: number, y: number, r: number, dur: number, dps: number, reveal: boolean, typeId: string): void {
    let z = this.zones.find((z) => !z.active);
    if (!z) {
      z = { active: false, side: 0, x: 0, y: 0, r: 0, until: 0, dps: 0, reveal: false, typeId: '' };
      this.zones.push(z);
    }
    z.active = true;
    z.side = side;
    z.x = x;
    z.y = y;
    z.r = r;
    z.until = this.tick + Math.round(dur * TICK_HZ);
    z.dps = dps;
    z.reveal = reveal;
    z.typeId = typeId;
    const e = this.pushEvent('cloud', side, x, y);
    e.radius = r;
    e.value = dur;
    e.dtype = dps > 0 ? 'arcane' : 'pierce';
  }

  // ───────────────────────────── damage ─────────────────────────────

  takenMult(t: Unit): number {
    let m = 1;
    if (t.markUntil > this.tick) m *= 1 + t.markAmp;
    if (t.lightAmp) m *= 1.1;
    if (this.distToBastion(t, t.side) <= DEFENCE.homeRange) m *= 1 - DEFENCE.homeReduction;
    const br = ability(t.def, 'brace');
    if (br && t.combatStartTick >= 0 && this.tick - t.combatStartTick < br.duration * TICK_HZ) m *= 1 - br.reduction;
    return m;
  }

  /** [Phase 3c] Share of unit damage (and healing) this unit takes: strong and levelled units are durable. */
  shareOf(t: Unit): number {
    const tier = t.isHero ? 3 : t.summoned ? 1 : t.def.tier;
    const rank = t.isHero || t.summoned ? 1 : this.rankOf(t.side, t.def.id);
    return unitDamageShare(tier, rank, this.wave);
  }

  /** Per-hit damage formula. Exposed for tests/UI. */
  hitDamage(raw: number, dtype: DamageType, t: Unit): number {
    return Math.max(0, raw * DAMAGE_TABLE[dtype][t.def.body] * this.takenMult(t) - t.armour);
  }

  damage(src: Unit | null, t: Unit, raw: number, dtype: DamageType, dot: boolean, srcSide?: 0 | 1, srcType?: string): number {
    if (!t.alive) return 0;
    const side = src ? src.side : srcSide!;
    let dmg: number;
    if (dot) dmg = raw * this.takenMult(t);
    else dmg = this.hitDamage(raw, dtype, t);
    if (src || dot) dmg *= this.shareOf(t);
    if (t.combatStartTick < 0) t.combatStartTick = this.tick;
    if (dmg <= 0) {
      if (!dot && this.tick - t.lastSparkTick >= SPARK_COOLDOWN * TICK_HZ) {
        t.lastSparkTick = this.tick;
        this.pushEvent('spark', t.side, t.x, t.y);
      }
      return 0;
    }
    t.lastDamagedTick = this.tick;
    t.hp -= dmg;
    const st = this.sides[side].stats.damage;
    const key = src ? src.def.id : srcType ?? 'other';
    st[key] = (st[key] ?? 0) + dmg;
    if (t.hp <= 0) {
      t.hp = 0;
      if (t.alive) {
        t.alive = false;
        t.killedBySide = side;
      }
    }
    return dmg;
  }

  private damageBastion(side: 0 | 1, dmg: number, typeId: string, srcSide: 0 | 1): void {
    if (dmg <= 0) return;
    if (this.wave >= BASTION.overtimeWave) dmg *= Math.pow(1 + BASTION.overtimeStep, this.wave - BASTION.overtimeWave + 1);
    this.sides[side].bastionHp -= dmg;
    const st = this.sides[srcSide].stats.damage;
    st[typeId] = (st[typeId] ?? 0) + dmg;
    if (this.tick % 4 === 0) this.pushEvent('bastionHit', side, 0, 0).value = dmg;
  }

  // ───────────────────────────── movement & separation ─────────────────────────────

  private move(): void {
    const units = this.units;
    for (const u of units) {
      if (!u.alive) continue;
      u.x += u.vx * DT;
      u.y += u.vy * DT;
    }
    const n = units.length;
    for (let i = 0; i < n; i++) {
      const a = units[i];
      if (!a.alive) continue;
      const k = this.query(a.x - 1, a.y - 1, a.x + 1, a.y + 1);
      for (let j = 0; j < k; j++) {
        const bi = this.qbuf[j];
        if (bi <= i) continue;
        const b = units[bi];
        if (!b.alive || a.flying !== b.flying) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const rr = a.r + b.r;
        let d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        if (d2 < 1e-10) {
          dx = a.id < b.id ? 0.01 : -0.01;
          dy = 0;
          d2 = 1e-4;
        }
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        if (a.side === b.side) {
          const minD = rr * 0.8;
          if (d >= minD) continue;
          const push = (minD - d) * 0.5;
          const am = a.vx === 0 && a.vy === 0;
          const bm = b.vx === 0 && b.vy === 0;
          let wa = 0.5;
          if (am && !bm) wa = 0.15;
          else if (!am && bm) wa = 0.85;
          a.x -= nx * push * wa;
          a.y -= ny * push * wa;
          b.x += nx * push * (1 - wa);
          b.y += ny * push * (1 - wa);
        } else {
          const key = pairKey(a.id, b.id);
          if (this.ignore.has(key)) continue;
          const push = rr - d;
          a.x -= nx * push * 0.5;
          a.y -= ny * push * 0.5;
          b.x += nx * push * 0.5;
          b.y += ny * push * 0.5;
          this.contact(a, b);
        }
      }
    }
    for (const u of units) if (u.alive) this.clamp(u);
  }

  private clamp(u: Unit): void {
    if (u.x < u.r) u.x = u.r;
    if (u.x > FIELD_W - u.r) u.x = FIELD_W - u.r;
    const lo = BASTION_DEPTH + u.r;
    const hi = FIELD_H - BASTION_DEPTH - u.r;
    if (u.y < lo) u.y = lo;
    if (u.y > hi) u.y = hi;
  }

  /** Stalemate bookkeeping: called for each fighting or blocking enemy pair each tick. */
  private contact(a: Unit, b: Unit): void {
    const key = pairKey(a.id, b.id);
    if (this.contactTick.get(key) === this.tick) return;
    this.contactTick.set(key, this.tick);
    if (this.canHurt(a, b) || this.canHurt(b, a)) {
      this.stalemate.delete(key);
      return;
    }
    const t = (this.stalemate.get(key) ?? 0) + DT;
    this.stalemate.set(key, t);
    if (t >= STALEMATE_TIME - 1e-9) {
      this.ignore.add(key);
      if (a.target === b) a.target = null;
      if (b.target === a) b.target = null;
    }
  }

  canHurt(a: Unit, b: Unit): boolean {
    const at = a.def.attack;
    if (!at || !this.canHit(a, b) || !this.visibleTo(b, a.side)) return false;
    if (a.def.abilities.some((x) => x.kind === 'bleed' || x.kind === 'mark' || x.kind === 'sapCharge')) return true;
    if (a.def.race === 'gloam' && a.ambushReady && this.sides[a.side].resonance.gloam >= 3) return true;
    let raw = at.damage * a.dmgMult * (1 + a.lament);
    const wu = ability(a.def, 'windUp');
    if (wu) raw *= wu.mult;
    const bs = ability(a.def, 'backstab');
    if (bs) raw *= bs.mult;
    if (a.def.race === 'gloam' && a.ambushReady && this.sides[a.side].resonance.gloam >= 1) raw *= 1 + RACE_NUMBERS.gloam.ambush;
    return raw * DAMAGE_TABLE[at.type][b.def.body] * (1 + b.markAmp) * 1.1 - b.armour > 0;
  }

  // ───────────────────────────── zones, charges, status ─────────────────────────────

  private updateZones(): void {
    for (const z of this.zones) {
      if (!z.active) continue;
      if (this.tick >= z.until) {
        z.active = false;
        continue;
      }
      if (z.dps <= 0) continue;
      const k = this.query(z.x - z.r, z.y - z.r, z.x + z.r, z.y + z.r);
      for (let j = 0; j < k; j++) {
        const e = this.units[this.qbuf[j]];
        if (!e.alive || e.side === z.side || e.flying) continue;
        if (dist2xy(e.x, e.y, z.x, z.y) <= (z.r + e.r) * (z.r + e.r)) this.damage(null, e, z.dps * DT, 'arcane', true, z.side, z.typeId);
      }
    }
  }

  private updateCharges(): void {
    for (const c of this.charges) {
      if (!c.active || this.tick < c.at) continue;
      c.active = false;
      const t = this.byId.get(c.targetId);
      if (t && t.alive) {
        c.x = t.x;
        c.y = t.y;
        this.damage(null, t, c.dmg, 'blast', false, c.side, c.typeId);
      }
      const r = c.splashR;
      const k = this.query(c.x - r - 1, c.y - r - 1, c.x + r + 1, c.y + r + 1);
      for (let j = 0; j < k; j++) {
        const o = this.units[this.qbuf[j]];
        if (!o.alive || o.side === c.side || o.flying || o.id === c.targetId) continue;
        const d = Math.sqrt(dist2xy(o.x, o.y, c.x, c.y)) - o.r;
        if (d > r) continue;
        const f = 1 - 0.5 * Math.max(0, d) / r;
        this.damage(null, o, c.splash * f, 'blast', false, c.side, c.typeId);
      }
      const b = this.pushEvent('boom', c.side, c.x, c.y);
      b.radius = r;
      b.dtype = 'blast';
      b.big = true;
    }
  }

  private updateStatus(): void {
    const tick = this.tick;
    const bl = RACE_NUMBERS.bloom;
    for (const u of this.units) {
      if (!u.alive) continue;
      // bleed (damage over time ignores armour)
      let stacks = 0;
      for (let i = 0; i < 3; i++) if (u.bleedUntil[i] > tick) stacks++;
      if (stacks > 0) this.damage(null, u, u.bleedDps * stacks * DT, 'pierce', true, u.bleedSide, 'thornspitter');
      else u.bleedDps = 0;
      if (!u.alive) continue;
      // Bloom regrowth
      if (u.def.race === 'bloom' && u.hp < u.maxHp) {
        const res = this.sides[u.side].resonance.bloom;
        const quiet = tick - u.lastDamagedTick >= bl.regrowDelay * TICK_HZ;
        let rate = 0;
        if (quiet) rate = bl.regrowPct;
        else if (res >= 3) rate = bl.regrowPct * bl.overgrowthMult;
        if (rate > 0) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * rate * DT * this.shareOf(u));
      }
      // Gloam Re-veil
      if (u.def.race === 'gloam' && this.sides[u.side].resonance.gloam >= 2) {
        const idle = tick - Math.max(u.lastAttackTick, u.lastDamagedTick) >= RACE_NUMBERS.gloam.reveil * TICK_HZ;
        if (idle && u.def.attack) {
          if (!u.cloaked) {
            u.cloaked = true;
            u.ambushReady = true;
          } else if (u.permCloak && !u.ambushReady) u.ambushReady = true;
        }
      }
      if (u.markUntil <= tick) u.markAmp = 0;
    }
  }

  private turrets(): void {
    for (const s of this.sides) {
      // regeneration while no enemy is near
      if (BASTION.regen > 0 && s.bastionHp < BASTION.hp) {
        let near = false;
        for (const u of this.units) {
          if (u.alive && u.side !== s.side && this.distToBastion(u, s.side) <= BASTION.regenClear) {
            near = true;
            break;
          }
        }
        if (!near) s.bastionHp = Math.min(BASTION.hp, s.bastionHp + BASTION.regen * DT);
      }
      s.turretCd -= DT;
      if (s.turretCd > 0) continue;
      let best: Unit | null = null;
      let bd = Infinity;
      for (const u of this.units) {
        if (!u.alive || u.side === s.side || !this.visibleTo(u, s.side)) continue;
        const d = this.distToBastion(u, s.side);
        if (d <= BASTION.turretRange && (d < bd || (d === bd && best && u.id < best.id))) {
          bd = d;
          best = u;
        }
      }
      if (!best) {
        s.turretCd = 0;
        continue;
      }
      s.turretCd += BASTION.turretInterval;
      const bx = best.x;
      const by = best.y;
      const bid = best.id;
      this.damage(null, best, BASTION.turretDamage, 'pierce', false, s.side, 'bastion');
      // splash (100% -> 50% at the edge), hits ground and air, ignores cloak
      const r = BASTION.turretSplash;
      if (r > 0) {
        const k = this.query(bx - r - 1, by - r - 1, bx + r + 1, by + r + 1);
        for (let j = 0; j < k; j++) {
          const o = this.units[this.qbuf[j]];
          if (!o.alive || o.side === s.side || o.id === bid) continue;
          const d = Math.sqrt(dist2xy(o.x, o.y, bx, by)) - o.r;
          if (d > r) continue;
          this.damage(null, o, BASTION.turretDamage * (1 - 0.5 * Math.max(0, d) / r), 'pierce', false, s.side, 'bastion');
        }
      }
      const ev = this.pushEvent('shot', s.side, bx, s.side === 0 ? BASTION_DEPTH - 0.4 : FIELD_H - BASTION_DEPTH + 0.4);
      ev.x2 = bx;
      ev.y2 = by;
      ev.dtype = 'turret';
      ev.typeId = 'bastion';
    }
  }

  private processDeaths(): void {
    const bl = RACE_NUMBERS.bloom;
    for (const u of this.units) {
      if (u.alive || u.processed) continue;
      u.processed = true;
      const s = this.sides[u.side];
      const def = u.def;
      const ev = this.pushEvent('death', u.side, u.x, u.y);
      ev.typeId = def.id;
      ev.big = def.tier === 3 || u.isHero;
      ev.value = u.killedBySide;
      if (u.isHero) {
        const card = s.cards.find((c) => c.id === u.cardId);
        if (card?.hero && card.hero.unitId === u.id) card.hero.unitId = -1;
      }
      if (u.killedBySide < 0) continue; // removed (sold / expired)
      s.stats.deaths[def.id] = (s.stats.deaths[def.id] ?? 0) + 1;
      if (!u.summoned) {
        const killer = this.sides[u.killedBySide];
        const deep = u.side === 0 ? u.y < FIELD_H / 2 : u.y > FIELD_H / 2;
        const b = bounty(def, u.isHero) * (deep ? DEFENCE.deepBounty : 1);
        killer.gold += b;
        killer.stats.goldEarned += b;
        killer.stats.kills++;
        const res = s.resonance[def.race];
        if (def.race === 'cog' && res >= 1) s.gold += (RACE_NUMBERS.cog.salvage * def.cost) / (u.isHero ? 1 : def.pack);
        if (def.race === 'bloom') {
          if (res >= 1) this.addZone(u.side, u.x, u.y, bl.sporeBurstRadius, bl.sporeBurstTime, 0, true, def.id);
          if (res >= 2 && this.rng.next() < bl.seedfallChance && !u.flying) {
            const sp = this.addUnit(u.side, SPROUT_DEF, -1, u.x, u.y);
            sp.summoned = true;
            sp.expiresTick = this.tick + SPROUT.life * TICK_HZ;
            this.refreshStats(sp);
          }
        }
      }
      // Lament
      for (const g of this.units) {
        if (!g.alive || g.side !== u.side) continue;
        const la = ability(g.def, 'lament');
        if (!la) continue;
        if (dist2(g, u) <= la.radius * la.radius) g.lament = Math.min(la.max, g.lament + la.perDeath);
      }
    }
  }

  pushEvent(kind: EventKind, side: 0 | 1, x: number, y: number): SimEvent {
    if (this.eventCount >= this.events.length) this.events.push(new SimEvent());
    const e = this.events[this.eventCount++];
    e.kind = kind;
    e.side = side;
    e.x = x;
    e.y = y;
    e.x2 = x;
    e.y2 = y;
    e.radius = 0;
    e.value = 0;
    e.fast = false;
    e.big = false;
    e.typeId = '';
    e.id = 0;
    return e;
  }

  // ───────────────────────────── misc ─────────────────────────────

  livingCount(side: 0 | 1): number {
    let n = 0;
    for (const u of this.units) if (u.alive && u.side === side) n++;
    return n;
  }

  heroUnit(side: 0 | 1, cardId: number): Unit | null {
    const c = this.sides[side].cards.find((c) => c.id === cardId);
    if (!c?.hero) return null;
    const u = this.byId.get(c.hero.unitId);
    return u && u.alive ? u : null;
  }

  /** Deterministic state hash (FNV-1a over quantized state). */
  hash(): number {
    let h = 0x811c9dc5;
    const mix = (v: number) => {
      h ^= v | 0;
      h = Math.imul(h, 0x01000193);
    };
    mix(this.tick);
    mix(this.wave);
    for (const s of this.sides) {
      mix(Math.round(s.gold * 100));
      mix(Math.round(s.bastionHp * 100));
      mix(s.cards.length);
    }
    for (const u of this.units) {
      if (!u.alive) continue;
      mix(u.id);
      mix(Math.round(u.x * 1000));
      mix(Math.round(u.y * 1000));
      mix(Math.round(u.hp * 100));
    }
    return h >>> 0;
  }
}

export function ability<K extends AbilityRef['kind']>(def: UnitDef, kind: K): Extract<AbilityRef, { kind: K }> | undefined {
  for (const a of def.abilities) if (a.kind === kind) return a as Extract<AbilityRef, { kind: K }>;
  return undefined;
}

function dist2(a: Unit, b: Unit): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}
function dist2xy(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function packOffset(pack: number, i: number): { x: number; y: number } {
  if (pack === 2) return { x: i === 0 ? -0.2 : 0.2, y: 0 };
  if (pack === 3) return [{ x: -0.22, y: 0.15 }, { x: 0.22, y: 0.15 }, { x: 0, y: -0.2 }][i];
  return { x: 0, y: 0 };
}

export { CC_IMMUNITY, GRID_ROWS, footprint };

import type { Body, DamageType } from './types';

/** All tunable numbers that are not per-unit live here. */
export const FIELD_W = 8;
export const FIELD_H = 44;
export const GRID_COLS = 8;
export const GRID_ROWS = 10;
/** Depth of each Bastion zone at either end of the field. */
export const BASTION_DEPTH = 2;
export const TICK_HZ = 20;
export const DT = 1 / TICK_HZ;
export const AURA_EVERY = 4;
export const MOVE_SPEED = 1.5;
export const MELEE_RANGE = 0.3;
export const RADIUS: Record<1 | 2 | 3, number> = { 1: 0.35, 2: 0.45, 3: 0.9 };

export const PREP_TIME = 20;
export const WAVE_INTERVAL = 20;
export const UNIT_CAP = 400;
/**
 * [Phase 2b] Mass battles: units hit each other for only this share of normal damage (Bastions, turrets and the
 * Bastion's own hits are unchanged), so units survive their fights and both armies pile up wave after wave.
 */
export const COMBAT = { unitDamage: 0.18, rampFrom: 14, rampStep: 0.1 };
/**
 * [Phase 3c] Greg: "the army should only start stacking when there are strong units". The share now
 * depends on the unit being hit, not on the wave number: basic (Tier I) units take full damage and die
 * at a normal pace, so the early field stays small; Tier II and Tier III units and higher unit levels
 * shrug off most of it and pile up. A late ramp still ends long matches.
 */
export const DURABILITY = { tier: { 1: 1, 2: 0.3, 3: 0.12 } as Record<number, number>, perLevel: 0.7, rampFrom: 19, rampStep: 0.08, off: false };
export function unitDamageShare(tier: number, rank: number, wave: number): number {
  if (DURABILITY.off) return 1;
  const base = DURABILITY.tier[tier] * Math.pow(DURABILITY.perLevel, rank - 1);
  return Math.min(1, base + Math.max(0, wave - DURABILITY.rampFrom) * DURABILITY.rampStep);
}
/** Old wave-based share (Phase 2b, kept for reference and tests). */
export function unitDamageAt(wave: number): number {
  return Math.min(1, COMBAT.unitDamage + Math.max(0, wave - COMBAT.rampFrom) * COMBAT.rampStep);
}

export const DAMAGE_TABLE: Record<DamageType, Record<Body, number>> = {
  pierce: { light: 1.5, heavy: 0.75, ethereal: 1.0 },
  blast: { light: 1.0, heavy: 1.5, ethereal: 0.75 },
  arcane: { light: 0.75, heavy: 1.0, ethereal: 1.5 },
};
export const BASE_ARMOUR: Record<Body, number> = { light: 0, heavy: 1, ethereal: 0 };
export const T3_ARMOUR_BONUS = 1;

export const SEARCH = { fwdExtra: 3, fwdMin: 5, backMin: 2, side: 3 };
export const LEASH_GAP = 1.5;
export const STALEMATE_TIME = 3;
export const SPARK_COOLDOWN = 0.5;
export const CC_IMMUNITY = 2;

export const ECON = {
  startGold: 500,
  waveBase: 100,
  wavePer: 8,
  investIncome: 15,
  investCost: 100,
  investStep: 25,
  bountyPct: 0.08,
  sellPct: 0.7,
  beaconGold: 0, // Beacon removed (RULES.beacon)
  beaconRadius: 2.5,
  beaconCapture: 4,
  tech2Cost: 350,
  tech2Wave: 3,
  tech3Cost: 750,
  tech3Wave: 7,
  brutalIncome: 1.2,
};

export const BASTION = {
  hp: 12000,
  armour: 1,
  turretDamage: 45,
  turretInterval: 1,
  turretRange: 6,
  turretSplash: 1.0,
  detect: 4,
  airOnlyMult: 0.5,
  overtimeWave: 18,
  overtimeStep: 0.15,
  /** HP/s regenerated while no enemy is within regenClear cells of the face. */
  regen: 0,
  regenClear: 8,
};

/** Phase 1.5 defender advantage. */
export const DEFENCE = {
  /** Units within this many cells of their own Bastion take less damage. */
  homeRange: 12,
  homeReduction: 0.2,
  /** Trailing side (lower Bastion HP %) gets +catchUpStep income per 10 points behind. */
  catchUpStep: 0.03,
  catchUpMax: 0.3,
  /** Bounty multiplier for kills made in the enemy's half (victim in its own half). */
  deepBounty: 1,
};

/**
 * [Phase 3c] Unit levels, the simple upgrade: tap a placed unit, pay, and every unit of that type on
 * your side (on the grid, in the field and spawned later) gets stronger. Level 1 is free; each further
 * level adds +30% damage and +30% hit points. Price = unit cost × priceMult[next level].
 */
export const RANK = { max: 3, pctLevels: 3, priceMult: { 2: 2, 3: 4 } as Record<number, number> };

export const UPGRADE = {
  pct: 0.1,
  atk: { base: 0.2, growth: 1.25 },
  arm: { base: 0.5, growth: 1.4 },
  spd: { base: 0.25, growth: 1.3 },
  hp: { base: 0.2, growth: 1.25 },
};

export const HERO = {
  costMult: 0.5, // Phase 1.5 (was 1)
  hpMult: 2, // +100% (was +50%)
  dmgMult: 2, // +100% damage and healing (was +50%)
  armour: 3, // (was 2)
  waveHeal: 0.5, // (was 0.25)
  trackDiscount: 0.5, // atk, spd, hp at half type price; armour full
  drawScale: 1.3,
};

export const RESONANCE_THRESHOLDS = [2, 4, 6]; // Phase 2: [3, 6, 9]
export const TRIAD = { minPerRace: 2, dmg: 0.08, hp: 0.08 };

export const RACE_NUMBERS = {
  cog: { traitArmour: 2, traitHp: 0.3, armourDiscount: 0.25, salvage: 0.05, overclock: 0.1, bulwark: 1 },
  bloom: {
    regrowPct: 0.03, regrowDelay: 3, sporeBurstRadius: 2, sporeBurstTime: 4,
    seedfallChance: 0.3, overgrowthMult: 0.5,
  },
  gloam: { ambush: 0.5, nightfall: 1.5, nightfallStun: 0.5, reveil: 4 },
};

export const SPROUT = { hp: 40, damage: 6, interval: 1.0, life: 12 };

/**
 * Simplified rules (Greg, 7 Dec): no Resonance counting, no Triad, no mid-field Beacon. Each army has one fixed
 * bonus instead: Iron Division +1 armour (trait), Rapid Response out-of-combat healing (trait), Spectre Systems
 * active camo whose first strike deals +100% (old Gloam Resonance I, now always on).
 */
export const RULES = { resonance: false, triad: false, beacon: false, autoTech: true };
/** [Phase 3] Tiers unlock by themselves: the first wave that can spawn Tier II / Tier III units. */
export const AUTO_TECH = { t2: 5, t3: 10 };
export const FIXED_RES = { cog: 0, bloom: 0, gloam: 1 };

/** Player-facing names for bodies and damage types (modern armies). */
export const BODY_NAME = { light: 'Infantry', heavy: 'Armour', ethereal: 'Robotic' } as const;
export const DMG_NAME = { pierce: 'Ballistic', blast: 'Explosive', arcane: 'Energy' } as const;
/**
 * [Phase 3c] Hit points per army in the one-army game. Measured with tools/race.sh (simplified rules,
 * 160 matches per army): Iron Division won 86%, Rapid Response 23%, Spectre 41% before this.
 */
export const ARMY_HP_MULT: Record<string, number> = { cog: 0.92, bloom: 1.2, gloam: 1 };
/** [Phase 3c] Damage per army, tuned together with ARMY_HP_MULT. */
export const ARMY_DMG_MULT: Record<string, number> = { cog: 0.95, bloom: 1.1, gloam: 1 };

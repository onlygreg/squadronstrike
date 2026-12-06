import { ECON, HERO, RACE_NUMBERS, UPGRADE } from '../data/balance';
import type { UnitDef } from '../data/types';

export type Track = 'atk' | 'arm' | 'spd' | 'hp';
export const TRACKS: Track[] = ['atk', 'arm', 'spd', 'hp'];
export interface Levels { atk: number; arm: number; spd: number; hp: number }
export const zeroLevels = (): Levels => ({ atk: 0, arm: 0, spd: 0, hp: 0 });

/** Cost of the next type-upgrade level; n = levels already bought in that track. */
export function upgradeCost(def: UnitDef, track: Track, n: number): number {
  const t = UPGRADE[track];
  let c = def.cost * t.base * Math.pow(t.growth, n);
  if (track === 'arm' && def.race === 'cog') c *= 1 - RACE_NUMBERS.cog.armourDiscount;
  return Math.max(1, Math.round(c));
}

/** Hero tracks: Attack, Speed, HP at half type price; Armour at the full type price. */
export function heroUpgradeCost(def: UnitDef, track: Track, n: number): number {
  const full = upgradeCost(def, track, n);
  return track === 'arm' ? full : Math.max(1, Math.round(full * HERO.trackDiscount));
}

export function promoteCost(def: UnitDef): number {
  return Math.round(def.cost * HERO.costMult);
}

export function investCost(n: number): number {
  return ECON.investCost + ECON.investStep * n;
}

export function waveIncome(wave: number, investCount: number, beacon: boolean, mult = 1): number {
  const base = ECON.waveBase + ECON.wavePer * wave + ECON.investIncome * investCount + (beacon ? ECON.beaconGold : 0);
  return Math.round(base * mult);
}

export function sellRefund(def: UnitDef, hero: boolean): number {
  const v = def.cost + (hero ? promoteCost(def) : 0);
  return Math.floor(v * ECON.sellPct);
}

/** Bounty for killing one body. Heroes: 8% of unit cost + promotion; upgrades don't count. */
export function bounty(def: UnitDef, hero: boolean): number {
  if (hero) return ECON.bountyPct * (def.cost + promoteCost(def));
  return (ECON.bountyPct * def.cost) / def.pack;
}

/** Big-number display: 950, 1.2k, 3.4M. */
export function fmt(n: number): string {
  const a = Math.abs(n);
  if (a < 1000) return String(Math.round(n));
  const units = ['k', 'M', 'B', 'T'];
  let v = n;
  let i = -1;
  while (Math.abs(v) >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  const s = Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1);
  return s.replace(/\.0$/, '') + units[i];
}

/** Gold display: 950g, 1.2k, 3.4M (no 'g' after a suffix, so 2.5k never reads as kilograms). */
export function gold(n: number): string {
  const s = fmt(Math.floor(n));
  return /[a-zA-Z]$/.test(s) ? s : s + 'g';
}

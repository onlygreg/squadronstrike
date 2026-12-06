import type { UnitDef } from '../data/types';

export const T_NONE = -1;
export const T_BASTION = -2;

export type UnitState = 'march' | 'attack' | 'hold' | 'leash' | 'stun';

/** A living body on the field. Plain mutable object; created only at spawn. */
export class Unit {
  id: number;
  side: 0 | 1;
  def: UnitDef;
  cardId: number;
  x: number;
  y: number;
  px: number;
  py: number;
  r: number;
  hp = 0;
  maxHp = 0;
  alive = true;
  flying: boolean;
  dir: 1 | -1;

  // derived stats (refreshStats)
  armour = 0;
  dmgMult = 1;
  healMult = 1;
  spdBonus = 0;
  packMult = 1;

  isHero = false;
  heroName = '';
  summoned = false;
  expiresTick = -1;

  // combat
  targetId = T_NONE;
  target: Unit | null = null;
  state: UnitState = 'march';
  cd = 0;
  shots = 0;
  spin = 0;
  noTargetTicks = 0;
  combatStartTick = -1;
  lastDamagedTick = -1000;
  lastAttackTick = -1000;
  retargetIn = 0;
  vx = 0;
  vy = 0;

  // stealth
  cloaked = false;
  permCloak = false;
  ambushReady = false;
  detected = false; // detected by the enemy side (aura pass)
  revealUntil = -1;
  snuffed = false;
  snuffing = false;
  lightAmp = false;

  // effects
  markUntil = -1;
  markAmp = 0;
  stunUntil = -1;
  bleedUntil: [number, number, number] = [-1, -1, -1];
  bleedDps = 0;
  bleedSide: 0 | 1 = 0;
  abilityCd = 0;
  lament = 0;
  lastSparkTick = -1000;
  killedBySide = -1;
  processed = false;

  constructor(id: number, side: 0 | 1, def: UnitDef, cardId: number, x: number, y: number, r: number) {
    this.id = id;
    this.side = side;
    this.def = def;
    this.cardId = cardId;
    this.x = this.px = x;
    this.y = this.py = y;
    this.r = r;
    this.flying = def.flying;
    this.dir = side === 0 ? 1 : -1;
  }
}

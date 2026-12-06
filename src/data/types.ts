export type RaceId = 'cog' | 'bloom' | 'gloam';
export type Body = 'light' | 'heavy' | 'ethereal';
export type DamageType = 'pierce' | 'blast' | 'arcane';
export type Hits = 'G' | 'A' | 'GA';
export type Tier = 1 | 2 | 3;

export interface AttackDef {
  type: DamageType;
  /** Edge-to-edge range in cells. Melee = 0.3. */
  range: number;
  minRange?: number;
  hits: Hits;
  damage: number;
  /** Seconds between attacks. */
  interval: number;
  splash?: number;
  /** Pulse attacks hit every valid enemy within `range` of the attacker (Canopy Whale). */
  pulse?: boolean;
  /** Cleave: also hits enemies within this many cells of the primary target. */
  cleave?: number;
}

/**
 * Abilities are referenced by kind; the sim maps each kind to a small reusable
 * effect handler (src/sim/abilities.ts). Params live here so balance can tune them.
 */
export type AbilityRef =
  | { kind: 'brace'; duration: number; reduction: number }
  | { kind: 'windUp'; every: number; mult: number }
  | { kind: 'lightAmp'; amp: number }
  | { kind: 'sapCharge'; delay: number; damage: number; splash: number; splashRadius: number }
  | { kind: 'spinUp'; perShot: number; max: number; reset: number }
  | { kind: 'stomp'; every: number; damage: number; radius: number; knockback: number }
  | { kind: 'bleed'; dps: number; duration: number; maxStacks: number }
  | { kind: 'heal'; body: Body; radius: number; hps: number }
  | { kind: 'sporeCloud'; duration: number; dps: number }
  | { kind: 'pounce'; every: number; leap: number }
  | { kind: 'pulseHeal'; heal: number }
  | { kind: 'drawnToLight'; radius: number }
  | { kind: 'backstab'; mult: number }
  | { kind: 'mark'; amp: number; duration: number }
  | { kind: 'snuff'; radius: number }
  | { kind: 'lament'; perDeath: number; max: number; radius: number }
  | { kind: 'phase2'; text: string };

export interface UnitDef {
  id: string;
  name: string;
  race: RaceId;
  tier: Tier;
  /** Card cost (whole pack for packs). */
  cost: number;
  flying: boolean;
  body: Body;
  attack: AttackDef | null;
  /** HP per body. */
  hp: number;
  /** Bodies spawned per card (packs). */
  pack: number;
  detector?: number;
  permCloak?: boolean;
  abilities: AbilityRef[];
  abilityText: string;
  phase: 1 | 2;
  /** Phase 2: one mastery per unit (+~50% to its ability). Reserved. */
  mastery?: { name: string; text: string } | null;
  summoned?: boolean;
}

export type FilterTag =
  | 'flying' | 'cloaked' | 'detector' | 'antiair' | 'splash' | 'support' | 'pack';

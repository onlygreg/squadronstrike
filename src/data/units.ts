import type { AbilityRef, AttackDef, Body, RaceId, Tier, UnitDef } from './types';
import { ARMY_DMG_MULT, ARMY_HP_MULT, MELEE_RANGE, SPROUT } from './balance';

const M = MELEE_RANGE;
function atk(type: AttackDef['type'], range: number, hits: AttackDef['hits'], damage: number, interval: number, extra: Partial<AttackDef> = {}): AttackDef {
  return { type, range, hits, damage, interval, ...extra };
}
function u(
  id: string, name: string, race: RaceId, tier: Tier, cost: number, flying: boolean, body: Body,
  attack: AttackDef | null, hp: number, abilityText: string, phase: 1 | 2,
  opts: { pack?: number; detector?: number; permCloak?: boolean; abilities?: AbilityRef[] } = {},
): UnitDef {
  const abilities = opts.abilities ?? (phase === 2 && abilityText ? [{ kind: 'phase2', text: abilityText } as AbilityRef] : []);
  return {
    id, name, race, tier, cost, flying, body, attack, hp, abilityText, phase,
    pack: opts.pack ?? 1, detector: opts.detector, permCloak: opts.permCloak, abilities, mastery: null,
  };
}

export const UNITS: UnitDef[] = [
  // ───────── COGWRIGHT GUILD ─────────
  u('rivetjack', 'Shield Trooper', 'cog', 1, 70, false, 'heavy', atk('blast', M, 'G', 10, 1.2), 185,
    'Shield Up: takes 25% less damage for its first 4 s of combat. Breaching hammer.', 1,
    { abilities: [{ kind: 'brace', duration: 4, reduction: 0.25 }] }),
  u('ticker', 'Rifleman', 'cog', 1, 65, false, 'heavy', atk('pierce', 4, 'GA', 7, 1.0), 125,
    'Aimed Shot: every 4th shot deals double damage. Can hit aircraft.', 1,
    { abilities: [{ kind: 'windUp', every: 4, mult: 2 }] }),
  u('scrapHound', 'Scrap Hound', 'cog', 1, 55, false, 'light', atk('pierce', M, 'G', 7, 0.7), 120,
    "Latch: hits slow the target's movement and attacks 20% for 2 s.", 2),
  u('searchlight', 'Recon Drone', 'cog', 1, 80, true, 'heavy', atk('pierce', 3, 'GA', 5, 1.0), 140,
    'Spotter (radius 4): reveals camouflaged enemies; enemies it spots take +10% damage.', 1,
    { detector: 4, abilities: [{ kind: 'lightAmp', amp: 0.1 }] }),
  u('mortarCrab', 'Mortar Crab', 'cog', 1, 90, false, 'heavy', atk('blast', 6, 'G', 25, 2.5, { minRange: 2, splash: 1.0 }), 120,
    '', 2),
  u('patchBot', 'Patch Bot', 'cog', 1, 75, false, 'heavy', null, 150,
    'Repairs the most damaged Heavy ally within 3 cells, 10 HP/s.', 2),
  u('boilerback', 'Boilerback', 'cog', 2, 190, false, 'heavy', atk('blast', M, 'G', 26, 1.2), 640,
    'Vent: every 6 s, a 1.5-cell steam cone deals 40 Blast.', 2),
  u('flakTortoise', 'Flak Tortoise', 'cog', 2, 170, false, 'heavy', atk('blast', 6, 'A', 28, 1.5, { splash: 1.0 }), 340,
    '', 2),
  u('skyhook', 'Skyhook', 'cog', 2, 210, true, 'heavy', atk('pierce', 3, 'G', 13, 0.5), 410,
    'Hook: every 8 s, drags the nearest enemy ground unit within 3 cells 2 cells toward your side.', 2),
  u('sootSapper', 'Demolition Expert', 'cog', 2, 180, false, 'light', atk('blast', 1.5, 'G', 90, 3.0), 320,
    'Sticky Charges: each attack plants a charge that blows 1 s later, 90 to the target plus 40 splash (radius 1). Hidden by a smoke screen, even while attacking.', 1,
    { permCloak: true, abilities: [{ kind: 'sapCharge', delay: 1, damage: 90, splash: 40, splashRadius: 1 }] }),
  u('gatling', 'Autocannon IFV', 'cog', 2, 230, false, 'heavy', atk('pierce', 4, 'GA', 8, 0.5), 500,
    'Sustained Fire: +10% fire rate per shot (max +100%); resets after 2 s without a target. Can hit aircraft.', 1,
    { abilities: [{ kind: 'spinUp', perShot: 0.1, max: 1.0, reset: 2 }] }),
  u('anvil', 'Main Battle Tank', 'cog', 3, 520, false, 'heavy', atk('blast', M, 'G', 85, 1.5), 1650,
    'Main Gun: every 5 s, a 60 Explosive blast within 1.5 cells that knocks infantry back 1 cell.', 1,
    { abilities: [{ kind: 'stomp', every: 5, damage: 60, radius: 1.5, knockback: 1 }] }),
  u('zeppelin', 'Barrelstorm Zeppelin', 'cog', 3, 600, true, 'heavy', atk('blast', 1, 'G', 100, 2.0, { splash: 1.2 }), 1450,
    'Fuse Barrels: impacts leave fire for 3 s (8 dmg/s).', 2),
  u('coilstrider', 'Coilstrider', 'cog', 3, 480, false, 'heavy', atk('arcane', 4, 'GA', 55, 1.0), 1000,
    'Chain Arc: jumps to 3 more enemies within 2 cells, -20% per jump.', 2),
  u('orrery', 'Orrery Engine', 'cog', 3, 450, false, 'heavy', atk('arcane', 3, 'GA', 15, 1.0), 1100,
    'Detector (radius 5). Enemies within 4 cells attack 20% slower. Rewind: every 12 s, the most damaged ally within 4 cells gets back the HP it had 4 s ago.', 2,
    { detector: 5 }),

  // ───────── THE VERDANT BLOOM ─────────
  u('mossling', 'Breacher Squad', 'bloom', 1, 60, false, 'light', atk('pierce', M, 'G', 6, 0.9), 62,
    'Squad of 3 with close-range shotguns.', 1, { pack: 3, abilities: [] }),
  u('thornspitter', 'Ranger', 'bloom', 1, 65, false, 'light', atk('pierce', 4, 'GA', 8, 1.0), 140,
    'Incendiary Rounds: hits burn for 3 dmg/s for 3 s (stacks 3x). Can hit aircraft.', 1,
    { abilities: [{ kind: 'bleed', dps: 3, duration: 3, maxStacks: 3 }] }),
  u('puffcap', 'Puffcap', 'bloom', 1, 75, true, 'light', null, 160,
    'Detector (radius 4). Bursts on death: enemies within 2 cells slowed 30% for 3 s.', 2, { detector: 4 }),
  u('snapjaw', 'Snapjaw Trap', 'bloom', 1, 70, false, 'light', atk('pierce', M, 'G', 14, 1.2), 150,
    'Camouflage: cloaked until its first bite each wave; that bite deals triple damage.', 2),
  u('sapTender', 'Combat Medic', 'bloom', 1, 70, false, 'light', null, 140,
    'Heals the most wounded infantry ally within 3 cells, 10 HP/s.', 1,
    { abilities: [{ kind: 'heal', body: 'light', radius: 3, hps: 10 }] }),
  u('seedglider', 'Seedglider', 'bloom', 1, 70, true, 'light', atk('pierce', 2.5, 'GA', 5, 1.0), 60,
    'Pack of 2.', 2, { pack: 2 }),
  u('barkback', 'Barkback Brute', 'bloom', 2, 200, false, 'heavy', atk('blast', M, 'G', 28, 1.2), 700,
    'Bark: every 8 s, enemies within 2 cells must attack it for 2 s.', 2),
  u('sporelobber', 'Mortar Team', 'bloom', 2, 220, false, 'light', atk('arcane', 7, 'G', 60, 2.5, { minRange: 2, splash: 1.2 }), 300,
    'Thermite shells leave 3 s of burning ground (8 dmg/s) that reveals camouflaged enemies.', 1,
    { abilities: [{ kind: 'sporeCloud', duration: 3, dps: 8 }] }),
  u('vineLasher', 'Vine Lasher', 'bloom', 2, 180, false, 'light', atk('pierce', 3, 'G', 20, 0.8), 400,
    'Snare: every 6 s, roots the farthest enemy ground unit within 4 cells for 2 s.', 2),
  u('driftJelly', 'Drift Jelly', 'bloom', 2, 170, true, 'light', atk('arcane', 3, 'A', 25, 1.2, { splash: 0.8 }), 330,
    'Tendrils: slows air units hit by 25% for 2 s.', 2),
  u('truffleHound', 'K9 Handler', 'bloom', 2, 160, false, 'light', atk('pierce', M, 'G', 17, 0.8), 430,
    'Spotter (radius 5): the dog sniffs out camouflaged enemies. Lunge: every 6 s, leaps up to 3 cells onto one it reveals.', 1,
    { detector: 5, abilities: [{ kind: 'pounce', every: 6, leap: 3 }] }),
  u('grovemother', 'Grovemother', 'bloom', 3, 560, false, 'heavy', atk('blast', M, 'G', 60, 1.5), 2000,
    'Offshoots: every 6 s, sprouts 2 Mosslings beside her (max 6).', 2),
  u('canopyWhale', 'Medevac Gunship', 'bloom', 3, 620, true, 'heavy', atk('arcane', 2, 'GA', 50, 3.0, { pulse: true }), 2200,
    'Door guns sweep everything within 2 cells. Each sweep also drops medkits, healing allies within 2 cells for 40.', 1,
    { abilities: [{ kind: 'pulseHeal', heal: 40 }] }),
  u('corpseBloom', 'Corpse Bloom', 'bloom', 3, 500, false, 'light', atk('pierce', 1.5, 'G', 45, 1.2), 1400,
    'Cloaked until its first attack each wave. Devour: every 6 s, instantly kills a non-T3 ground enemy within 1.5 cells under 30% HP (otherwise deals 120).', 2),
  u('thornwood', 'Thornwood Sentinel', 'bloom', 3, 540, false, 'heavy', atk('pierce', 6, 'GA', 22, 1.5), 1300,
    'Splinter Volley: every attack hits up to 5 different targets.', 2),

  // ───────── THE GLOAM ─────────
  u('masquer', 'Masquer', 'gloam', 1, 70, false, 'ethereal', atk('arcane', M, 'G', 13, 1.0), 170,
    'Riposte: 25% chance to strike back instantly when hit in melee.', 2),
  u('lantern', 'Scanner Bot', 'gloam', 1, 80, false, 'ethereal', atk('arcane', 3.5, 'GA', 9, 1.0), 130,
    'Spotter (radius 3): its scanner reveals camouflaged enemies. Laser blaster, can hit aircraft.', 1, { detector: 3, abilities: [] }),
  u('marionette', 'Marionette', 'gloam', 1, 60, false, 'ethereal', atk('pierce', M, 'G', 5, 0.9), 45,
    'Pack of 3. Cut Strings: when one dies, Marionettes within 2 cells get +10% damage for the wave (max +50%).', 2, { pack: 3 }),
  u('ashmoth', 'Quadcopter Pair', 'gloam', 1, 70, true, 'ethereal', atk('arcane', 2, 'GA', 8, 1.0), 70,
    'Two armed quadcopters. Signal Hunters: target enemy spotters first if any are within 6 cells.', 1,
    { pack: 2, abilities: [{ kind: 'drawnToLight', radius: 6 }] }),
  u('candleKeeper', 'Candle Keeper', 'gloam', 1, 70, false, 'ethereal', null, 130,
    'Mends the most damaged Ethereal ally within 3 cells, 10 HP/s.', 2),
  u('hushblade', 'Stealth Operative', 'gloam', 1, 85, false, 'ethereal', atk('pierce', M, 'G', 14, 1.1), 150,
    'Always camouflaged. Flank: double damage vs targets already fighting another unit.', 1,
    { permCloak: true, abilities: [{ kind: 'backstab', mult: 2 }] }),
  u('mirrorguard', 'Mirrorguard', 'gloam', 2, 210, false, 'heavy', atk('pierce', M, 'G', 24, 1.1), 680,
    'Mirror Plate: reflects 25% of ranged damage taken back at the shooter.', 2),
  u('bellringer', 'Bellringer', 'gloam', 2, 190, false, 'ethereal', atk('arcane', 3, 'GA', 10, 1.0), 420,
    "Dread Toll: every 6 s, enemies within 3 cells flee 1.5 cells and can't attack for 1.5 s.", 2),
  u('duskwing', 'Strike Drone', 'gloam', 2, 200, true, 'ethereal', atk('arcane', 3, 'GA', 26, 1.0), 400,
    'Laser Designator: its target takes +20% damage from everything for 4 s.', 1,
    { abilities: [{ kind: 'mark', amp: 0.2, duration: 4 }] }),
  u('lampSnuffer', 'EW Jammer', 'gloam', 2, 170, false, 'ethereal', null, 450,
    'Jamming field: enemy spotters within 2.5 cells stop working. While jamming one, the Jammer itself shows up. Base sensors are unaffected.', 1,
    { abilities: [{ kind: 'snuff', radius: 2.5 }] }),
  u('echoWeaver', 'Echo Weaver', 'gloam', 2, 230, false, 'ethereal', atk('arcane', 4, 'GA', 14, 1.0), 380,
    'Every 7 s, conjures an Echo of the most expensive ally within 3 cells (50% HP, 30% damage, lasts 8 s, max 2).', 2),
  u('puppeteer', 'Puppeteer', 'gloam', 3, 580, false, 'ethereal', atk('arcane', 5, 'GA', 20, 1.2), 1300,
    'Strings of Command: every 10 s, takes control of the most expensive non-T3 enemy within 5 cells for 6 s.', 2),
  u('galleon', 'Ghost Galleon', 'gloam', 3, 650, true, 'ethereal', atk('arcane', 4, 'GA', 40, 2.0), 1500,
    'Broadside: every volley hits up to 4 targets.', 2),
  u('mourningGiant', 'Combat Mech', 'gloam', 3, 540, false, 'ethereal', atk('arcane', M, 'G', 70, 1.4, { cleave: 1 }), 1800,
    'Power Fist: hits sweep a 1-cell arc. Combat AI: +5% damage each time an ally dies within 4 cells (max +50%).', 1,
    { abilities: [{ kind: 'lament', perDeath: 0.05, max: 0.5, radius: 4 }] }),
  u('moonlitWatcher', 'Moonlit Watcher', 'gloam', 3, 470, true, 'ethereal', atk('arcane', 8, 'GA', 85, 2.5), 900,
    'Detector (radius 6). Pinpoint: double damage vs cloaked targets.', 2, { detector: 6 }),
];

/** Summoned unit used by Seedfall. Not a card. */
export const SPROUT_DEF: UnitDef = {
  id: 'sprout', name: 'Sprout', race: 'bloom', tier: 1, cost: 0, flying: false, body: 'light',
  attack: { type: 'pierce', range: M, hits: 'G', damage: SPROUT.damage, interval: SPROUT.interval },
  hp: SPROUT.hp, pack: 1, abilities: [], abilityText: 'Summoned by Seedfall. Lasts 12 s.', phase: 1, summoned: true,
};

for (const d of UNITS) {
  d.hp = Math.round(d.hp * (ARMY_HP_MULT[d.race] ?? 1));
  if (d.attack) d.attack = { ...d.attack, damage: +(d.attack.damage * (ARMY_DMG_MULT[d.race] ?? 1)).toFixed(2) };
}

export const UNIT_BY_ID: Record<string, UnitDef> = Object.fromEntries(
  [...UNITS, SPROUT_DEF].map((d) => [d.id, d]),
);
export const PHASE1_UNITS = UNITS.filter((d) => d.phase === 1);

export function registerUnit(def: UnitDef): void {
  UNIT_BY_ID[def.id] = def;
}

export function unitTags(d: UnitDef): string[] {
  const t: string[] = [];
  if (d.flying) t.push('flying');
  if (d.permCloak || d.race === 'gloam') t.push('cloaked');
  if (d.detector) t.push('detector');
  if (d.attack && d.attack.hits !== 'G') t.push('antiair');
  if (d.attack && (d.attack.splash || d.attack.pulse || d.attack.cleave || d.abilities.some((a) => a.kind === 'sapCharge')))
    t.push('splash');
  if (!d.attack) t.push('support');
  if (d.pack > 1) t.push('pack');
  return t;
}

/** Player-facing tag labels. */
export const TAG_LABEL: Record<string, string> = {
  flying: 'Aircraft', cloaked: 'Camo', detector: 'Spotter', antiair: 'Anti-air', splash: 'Splash', support: 'Support', pack: 'Squad',
};

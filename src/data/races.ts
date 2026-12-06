import type { RaceId } from './types';

export interface RaceInfo {
  id: RaceId;
  name: string;
  short: string;
  colors: { main: string; accent: string; glow: string };
  trait: string;
  resonance: [string, string, string];
  heroWords: { first: string[]; title: string[] };
}

export const RACES: Record<RaceId, RaceInfo> = {
  cog: {
    id: 'cog', name: 'Cogwright Guild', short: 'Cog',
    colors: { main: '#e0a33a', accent: '#c8643a', glow: '#ffcc66' },
    trait: 'Riveted: +1 armour; Armour upgrades cost 25% less.',
    resonance: [
      'Salvage: dead Cogwright units refund 5% of their cost.',
      'Overclock: +10% attack speed.',
      'Bulwark: +1 armour.',
    ],
    heroWords: {
      first: ['Rivetjack', 'Brassbolt', 'Cindergear', 'Copperjaw', 'Ironwhistle', 'Steamhart', 'Ambercog', 'Gaskettle'],
      title: ['the Unbent', 'the Tireless', 'of the Ninth Gear', 'the Rustproof', 'Boltheart', 'the Overwound', 'the Riveted', 'the Steady'],
    },
  },
  bloom: {
    id: 'bloom', name: 'The Verdant Bloom', short: 'Bloom',
    colors: { main: '#58c95a', accent: '#e04fbf', glow: '#4ff0d0' },
    trait: 'Regrowth: regenerate 2% max HP/s after 3 s without taking damage.',
    resonance: [
      'Spore Burst: dying Bloom units reveal cloaked enemies within 2 cells for 4 s.',
      'Seedfall: 30% of dying Bloom units leave a Sprout.',
      'Overgrowth: Regrowth also works in combat at half rate.',
    ],
    heroWords: {
      first: ['Mossbeard', 'Fernwhisk', 'Sporeling', 'Bramblequill', 'Lichenmaw', 'Rootsong', 'Capglow', 'Thistledown'],
      title: ['the Evergreen', 'of Deep Loam', 'the Unwilting', 'Rainsworn', 'the Mycelial', 'the Patient', 'of the Hollow Log', 'the Bright Cap'],
    },
  },
  gloam: {
    id: 'gloam', name: 'The Gloam', short: 'Gloam',
    colors: { main: '#9a6cff', accent: '#7fe7ff', glow: '#ffd27a' },
    trait: 'Ambush: spawn cloaked until first attack, heal or cast.',
    resonance: [
      'Ambush Strike: first attack out of cloak deals +100%.',
      'Re-veil: re-cloak after 4 s without attacking or being hit.',
      'Nightfall: Ambush Strike becomes +150% and stuns 0.5 s.',
    ],
    heroWords: {
      first: ['Wickwane', 'Veilmourn', 'Hushlight', 'Moonmask', 'Ashveil', 'Duskmirror', 'Candlewisp', 'Gloamhollow'],
      title: ['the Unseen', 'of the Last Lamp', 'the Pale', 'the Whispering', 'Who Waits', 'the Crescent', 'of Seven Masks', 'the Quiet'],
    },
  },
};
export const RACE_IDS: RaceId[] = ['cog', 'bloom', 'gloam'];

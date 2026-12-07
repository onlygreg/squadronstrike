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
    id: 'cog', name: 'Iron Division', short: 'Iron',
    colors: { main: '#6f7d3c', accent: '#4a5326', glow: '#ffcc66' },
    trait: 'Heavy Plating: +2 armour and +20% HP; armour upgrades cost 25% less.',
    resonance: [
      'Salvage: dead Cogwright units refund 5% of their cost.',
      'Overclock: +10% attack speed.',
      'Bulwark: +1 armour.',
    ],
    heroWords: {
      first: ['Sgt. Stone', 'Cpl. Hammer', 'Lt. Granite', 'Sgt. Bulldog', 'Maj. Anvil', 'Cpt. Steel', 'Sgt. Brick', 'Lt. Tank'],
      title: ['the Unbreakable', 'Ironside', 'the Wall', 'of the 9th', 'Steelheart', 'the Steady', 'Bedrock', 'the Bulwark'],
    },
  },
  bloom: {
    id: 'bloom', name: 'Rapid Response', short: 'Rapid',
    colors: { main: '#c9a467', accent: '#8a6a3a', glow: '#7dffb0' },
    trait: 'Field Medicine: heal 3% max HP per second after 3 s without taking damage.',
    resonance: [
      'Spore Burst: dying Bloom units reveal cloaked enemies within 2 cells for 4 s.',
      'Seedfall: 30% of dying Bloom units leave a Sprout.',
      'Overgrowth: Regrowth also works in combat at half rate.',
    ],
    heroWords: {
      first: ['Sgt. Swift', 'Cpl. Dash', 'Lt. Falcon', 'Sgt. Viper', 'Cpt. Rush', 'Sgt. Blaze', 'Lt. Hawk', 'Cpl. Sprint'],
      title: ['the Quick', 'Lightfoot', 'the Relentless', 'of Rapid One', 'the Daring', 'Trailblazer', 'the Tireless', 'Fasthand'],
    },
  },
  gloam: {
    id: 'gloam', name: 'Spectre Systems', short: 'Spectre',
    colors: { main: '#3d4654', accent: '#35e0ff', glow: '#35e0ff' },
    trait: 'Active Camo: spawn camouflaged until the first attack; that first strike deals +75%.',
    resonance: [
      'Ambush Strike: first attack out of cloak deals +100%.',
      'Re-veil: re-cloak after 4 s without attacking or being hit.',
      'Nightfall: Ambush Strike becomes +150% and stuns 0.5 s.',
    ],
    heroWords: {
      first: ['Unit Zero', 'Echo-7', 'Ghost-3', 'Cipher', 'Vector', 'Nyx-9', 'Halo-2', 'Specter-1'],
      title: ['Prime', 'the Unseen', 'Mk II', 'the Silent', 'Overclocked', 'Zero-Day', 'the Phantom', 'Alpha'],
    },
  },
};
export const RACE_IDS: RaceId[] = ['cog', 'bloom', 'gloam'];

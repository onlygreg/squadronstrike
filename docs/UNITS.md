# Units

_Generated from `src/data/units.ts` by `npm run units-md`. Do not edit by hand._

Resonance thresholds (different unit types on the grid): 2 / 4 / 6.

## Iron Division

**Trait:** Heavy Plating: +2 armour and +30% HP; armour upgrades cost 25% less.

- Resonance I: Salvage: dead Cogwright units refund 5% of their cost.
- Resonance II: Overclock: +10% attack speed.
- Resonance III: Bulwark: +1 armour.

| Unit | Phase | Tier | Cost | Move | Body | Attack | HP | Ability | Tags |
|---|---|---|---|---|---|---|---|---|---|
| Shield Trooper | **1** | T1 | 70 | ground | heavy | blast melee, G · 10 / 1.2 s | 185 | Shield Up: takes 25% less damage for its first 4 s of combat. Breaching hammer. |  |
| Rifleman | **1** | T1 | 65 | ground | heavy | pierce 4, G+A · 7 / 1 s | 125 | Aimed Shot: every 4th shot deals double damage. Can hit aircraft. | antiair |
| Scrap Hound | 2 | T1 | 55 | ground | light | pierce melee, G · 7 / 0.7 s | 120 | Latch: hits slow the target's movement and attacks 20% for 2 s. |  |
| Recon Drone | **1** | T1 | 80 | flying | heavy | pierce 3, G+A · 5 / 1 s | 140 | Spotter (radius 4): reveals camouflaged enemies; enemies it spots take +10% damage. | flying, detector, antiair |
| Mortar Crab | 2 | T1 | 90 | ground | heavy | blast 6 (min 2), splash 1, G · 25 / 2.5 s | 120 |  | splash |
| Patch Bot | 2 | T1 | 75 | ground | heavy | none | 150 | Repairs the most damaged Heavy ally within 3 cells, 10 HP/s. | support |
| Boilerback | 2 | T2 | 190 | ground | heavy | blast melee, G · 26 / 1.2 s | 640 | Vent: every 6 s, a 1.5-cell steam cone deals 40 Blast. |  |
| Flak Tortoise | 2 | T2 | 170 | ground | heavy | blast 6, splash 1, A · 28 / 1.5 s | 340 |  | antiair, splash |
| Skyhook | 2 | T2 | 210 | flying | heavy | pierce 3, G · 13 / 0.5 s | 410 | Hook: every 8 s, drags the nearest enemy ground unit within 3 cells 2 cells toward your side. | flying |
| Demolition Expert | **1** | T2 | 180 | ground | light | blast 1.5, G · 90 / 3 s | 320 | Sticky Charges: each attack plants a charge that blows 1 s later, 90 to the target plus 40 splash (radius 1). Hidden by a smoke screen, even while attacking. | cloaked, splash |
| Autocannon IFV | **1** | T2 | 230 | ground | heavy | pierce 4, G+A · 8 / 0.5 s | 500 | Sustained Fire: +10% fire rate per shot (max +100%); resets after 2 s without a target. Can hit aircraft. | antiair |
| Main Battle Tank | **1** | T3 | 520 | ground | heavy | blast melee, G · 85 / 1.5 s | 1650 | Main Gun: every 5 s, a 60 Explosive blast within 1.5 cells that knocks infantry back 1 cell. |  |
| Barrelstorm Zeppelin | 2 | T3 | 600 | flying | heavy | blast 1, splash 1.2, G · 100 / 2 s | 1450 | Fuse Barrels: impacts leave fire for 3 s (8 dmg/s). | flying, splash |
| Coilstrider | 2 | T3 | 480 | ground | heavy | arcane 4, G+A · 55 / 1 s | 1000 | Chain Arc: jumps to 3 more enemies within 2 cells, -20% per jump. | antiair |
| Orrery Engine | 2 | T3 | 450 | ground | heavy | arcane 3, G+A · 15 / 1 s | 1100 | Detector (radius 5). Enemies within 4 cells attack 20% slower. Rewind: every 12 s, the most damaged ally within 4 cells gets back the HP it had 4 s ago. | detector, antiair |

## Rapid Response

**Trait:** Field Medicine: heal 3% max HP per second after 3 s without taking damage.

- Resonance I: Spore Burst: dying Bloom units reveal cloaked enemies within 2 cells for 4 s.
- Resonance II: Seedfall: 30% of dying Bloom units leave a Sprout.
- Resonance III: Overgrowth: Regrowth also works in combat at half rate.

| Unit | Phase | Tier | Cost | Move | Body | Attack | HP | Ability | Tags |
|---|---|---|---|---|---|---|---|---|---|
| Breacher Squad | **1** | T1 | 60 (pack 3) | ground | light | pierce melee, G · 6 / 0.9 s | 62 each | Squad of 3 with close-range shotguns. | pack |
| Ranger | **1** | T1 | 65 | ground | light | pierce 4, G+A · 8 / 1 s | 140 | Incendiary Rounds: hits burn for 3 dmg/s for 3 s (stacks 3x). Can hit aircraft. | antiair |
| Puffcap | 2 | T1 | 75 | flying | light | none | 160 | Detector (radius 4). Bursts on death: enemies within 2 cells slowed 30% for 3 s. | flying, detector, support |
| Snapjaw Trap | 2 | T1 | 70 | ground | light | pierce melee, G · 14 / 1.2 s | 150 | Camouflage: cloaked until its first bite each wave; that bite deals triple damage. |  |
| Combat Medic | **1** | T1 | 70 | ground | light | none | 140 | Heals the most wounded infantry ally within 3 cells, 10 HP/s. | support |
| Seedglider | 2 | T1 | 70 (pack 2) | flying | light | pierce 2.5, G+A · 5 / 1 s | 60 each | Pack of 2. | flying, antiair, pack |
| Barkback Brute | 2 | T2 | 200 | ground | heavy | blast melee, G · 28 / 1.2 s | 700 | Bark: every 8 s, enemies within 2 cells must attack it for 2 s. |  |
| Mortar Team | **1** | T2 | 220 | ground | light | arcane 7 (min 2), splash 1.2, G · 60 / 2.5 s | 300 | Thermite shells leave 3 s of burning ground (8 dmg/s) that reveals camouflaged enemies. | splash |
| Vine Lasher | 2 | T2 | 180 | ground | light | pierce 3, G · 20 / 0.8 s | 400 | Snare: every 6 s, roots the farthest enemy ground unit within 4 cells for 2 s. |  |
| Drift Jelly | 2 | T2 | 170 | flying | light | arcane 3, splash 0.8, A · 25 / 1.2 s | 330 | Tendrils: slows air units hit by 25% for 2 s. | flying, antiair, splash |
| K9 Handler | **1** | T2 | 160 | ground | light | pierce melee, G · 17 / 0.8 s | 430 | Spotter (radius 5): the dog sniffs out camouflaged enemies. Lunge: every 6 s, leaps up to 3 cells onto one it reveals. | detector |
| Grovemother | 2 | T3 | 560 | ground | heavy | blast melee, G · 60 / 1.5 s | 2000 | Offshoots: every 6 s, sprouts 2 Mosslings beside her (max 6). |  |
| Medevac Gunship | **1** | T3 | 620 | flying | heavy | arcane 2, pulse, G+A · 50 / 3 s | 2200 | Door guns sweep everything within 2 cells. Each sweep also drops medkits, healing allies within 2 cells for 40. | flying, antiair, splash |
| Corpse Bloom | 2 | T3 | 500 | ground | light | pierce 1.5, G · 45 / 1.2 s | 1400 | Cloaked until its first attack each wave. Devour: every 6 s, instantly kills a non-T3 ground enemy within 1.5 cells under 30% HP (otherwise deals 120). |  |
| Thornwood Sentinel | 2 | T3 | 540 | ground | heavy | pierce 6, G+A · 22 / 1.5 s | 1300 | Splinter Volley: every attack hits up to 5 different targets. | antiair |

## Spectre Systems

**Trait:** Active Camo: spawn camouflaged until the first attack; that first strike deals +50%.

- Resonance I: Ambush Strike: first attack out of cloak deals +100%.
- Resonance II: Re-veil: re-cloak after 4 s without attacking or being hit.
- Resonance III: Nightfall: Ambush Strike becomes +150% and stuns 0.5 s.

| Unit | Phase | Tier | Cost | Move | Body | Attack | HP | Ability | Tags |
|---|---|---|---|---|---|---|---|---|---|
| Masquer | 2 | T1 | 70 | ground | ethereal | arcane melee, G · 13 / 1 s | 170 | Riposte: 25% chance to strike back instantly when hit in melee. | cloaked |
| Scanner Bot | **1** | T1 | 80 | ground | ethereal | arcane 3.5, G+A · 9 / 1 s | 130 | Spotter (radius 3): its scanner reveals camouflaged enemies. Laser blaster, can hit aircraft. | cloaked, detector, antiair |
| Marionette | 2 | T1 | 60 (pack 3) | ground | ethereal | pierce melee, G · 5 / 0.9 s | 45 each | Pack of 3. Cut Strings: when one dies, Marionettes within 2 cells get +10% damage for the wave (max +50%). | cloaked, pack |
| Quadcopter Pair | **1** | T1 | 70 (pack 2) | flying | ethereal | arcane 2, G+A · 8 / 1 s | 70 each | Two armed quadcopters. Signal Hunters: target enemy spotters first if any are within 6 cells. | flying, cloaked, antiair, pack |
| Candle Keeper | 2 | T1 | 70 | ground | ethereal | none | 130 | Mends the most damaged Ethereal ally within 3 cells, 10 HP/s. | cloaked, support |
| Stealth Operative | **1** | T1 | 85 | ground | ethereal | pierce melee, G · 14 / 1.1 s | 150 | Always camouflaged. Flank: double damage vs targets already fighting another unit. | cloaked |
| Mirrorguard | 2 | T2 | 210 | ground | heavy | pierce melee, G · 24 / 1.1 s | 680 | Mirror Plate: reflects 25% of ranged damage taken back at the shooter. | cloaked |
| Bellringer | 2 | T2 | 190 | ground | ethereal | arcane 3, G+A · 10 / 1 s | 420 | Dread Toll: every 6 s, enemies within 3 cells flee 1.5 cells and can't attack for 1.5 s. | cloaked, antiair |
| Strike Drone | **1** | T2 | 200 | flying | ethereal | arcane 3, G+A · 26 / 1 s | 400 | Laser Designator: its target takes +20% damage from everything for 4 s. | flying, cloaked, antiair |
| EW Jammer | **1** | T2 | 170 | ground | ethereal | none | 450 | Jamming field: enemy spotters within 2.5 cells stop working. While jamming one, the Jammer itself shows up. Base sensors are unaffected. | cloaked, support |
| Echo Weaver | 2 | T2 | 230 | ground | ethereal | arcane 4, G+A · 14 / 1 s | 380 | Every 7 s, conjures an Echo of the most expensive ally within 3 cells (50% HP, 30% damage, lasts 8 s, max 2). | cloaked, antiair |
| Puppeteer | 2 | T3 | 580 | ground | ethereal | arcane 5, G+A · 20 / 1.2 s | 1300 | Strings of Command: every 10 s, takes control of the most expensive non-T3 enemy within 5 cells for 6 s. | cloaked, antiair |
| Ghost Galleon | 2 | T3 | 650 | flying | ethereal | arcane 4, G+A · 40 / 2 s | 1500 | Broadside: every volley hits up to 4 targets. | flying, cloaked, antiair |
| Combat Mech | **1** | T3 | 540 | ground | ethereal | arcane melee, cleave, G · 70 / 1.4 s | 1800 | Power Fist: hits sweep a 1-cell arc. Combat AI: +5% damage each time an ally dies within 4 cells (max +50%). | cloaked, splash |
| Moonlit Watcher | 2 | T3 | 470 | flying | ethereal | arcane 8, G+A · 85 / 2.5 s | 900 | Detector (radius 6). Pinpoint: double damage vs cloaked targets. | flying, cloaked, detector, antiair |

# Squadron Strike: new factions, simpler play, better animation (proposal)

Greg's feedback (7 Dec): too confusing, doesn't work properly, the factions should be recognisable units from
history or modern war, the cartoon style is good but should look modern, and the animations are weak. It stays an
auto-spawn tug of war.

**Already fixed today:** buttons often ignored taps during battle. The HUD, bottom bar and formation header were rebuilt
several times a second, which swallowed taps, especially at 2–4× speed. They now update in place.

All names below are our own generic military terms. Nothing is taken from an existing game.

## 1. Three factions (recommended set: one per era)

Each faction has 6 units: three Tier I, two Tier II and one Tier III, the same slots as today. They all follow the same
simple counter rules:

- **Bullets** beat infantry.
- **Explosives** beat armour.
- **Anti-air** beats aircraft.

### Iron Brigade: 1940s

Olive drab, round helmets, riveted tanks.

| Tier | Unit | Role |
|---|---|---|
| I | Riflemen (squad of 3) | cheap frontline infantry |
| I | Machine Gunner | fast bullets, can hit aircraft |
| I | Field Medic | heals infantry |
| II | Bazooka Team | anti-armour |
| II | Mortar Crew | lobs shells over the front line (splash) |
| III | Medium Tank | armoured spearhead, cannon (splash) |

**Faction bonus: Dig In.** Infantry take less damage while standing still.

### Task Force: modern army

Desert camo, night-vision goggles, drones.

| Tier | Unit | Role |
|---|---|---|
| I | Assault Squad (3) | infantry |
| I | Sniper | long range, hidden until it fires |
| I | Recon Drone | flying spotter that reveals hidden enemies |
| II | Rocket Trooper | anti-armour and anti-air missiles |
| II | Armoured Car | fast, machine gun turret |
| III | Attack Helicopter | rockets, flies over the front line |

**Faction bonus: Air Support.** Each wave, one airstrike hits the densest enemy group.

### Vanguard: near future

White and neon armour, visors, hover tech.

| Tier | Unit | Role |
|---|---|---|
| I | Exo Troopers (3) | armoured infantry |
| I | Shield Drone | projects a shield on allies |
| I | Ghost Operative | cloaked assassin |
| II | Railgunner | very long range artillery |
| II | Hover Tank | floats over obstacles, anti-armour |
| III | Walker Mech | big two-legged tank, missiles (splash) |

**Faction bonus: Energy Shields.** Units regenerate shields out of combat.

**Alternative sets** if you prefer:

- **(B)** Three modern armies with different styles: heavy armour, light and fast, and drones and tech.
- **(C)** A longer history arc: medieval, WW-era, and modern.

## 2. Simpler play (what we cut or hide)

- **Cut:** Resonance tiers, Triad, the mid-field Beacon, and per-unit armour points. Armour becomes just
  "infantry / armour / aircraft".
- **Keep:** the formation grid (it *is* the game), auto-spawn waves, gold and income, Tech (now "Tier II / Tier III"),
  heroes (one "Veteran" promotion per card), and simple upgrades (+damage / +health per unit type).
- **Clearer screen:**
  - Big counter icons on every card (bullet / explosive / AA), shown again on hover or long-press.
  - A short tutorial match.
  - The formation grid shows a ghost preview of how your army will march.

## 3. Better animation (modern cartoon)

Units are drawn as rigs: separate body parts (legs, torso, arms, head, weapon) animated in code, then baked into
frame strips so 300 units stay at 60 fps on an iPhone.

- **Infantry:** a 6-frame walk cycle with swinging legs and arms; aim, then recoil with a muzzle flash and ejected
  casings; a reload pause; a hit stagger; a death fall.
- **Vehicles:** rolling treads with dust, a rotating turret that tracks its target, cannon recoil with a smoke puff.
- **Aircraft:** spinning rotors, banking, and missile trails.
- **Effects:** proper explosions (flash, fireball, smoke, debris), tracer rounds, craters that fade, and screen shake on
  big hits only.

## 4. What it costs

- **Sim and grid:** kept.
- **Unit data:** replaced, using the same slots and mechanics.
- **Art:** rebuilt.
- **Rules:** simplified, with balance re-run in the sim tool.

The plan is 2–3 work sessions, starting with one faction fully animated so you can judge the look before the other two
are built.

**Decisions for Greg:**
1. Which faction set: A (recommended), B or C?
2. Are the cuts in section 2 OK?

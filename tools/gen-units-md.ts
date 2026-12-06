/** Generates docs/UNITS.md from src/data (the single source of truth). Run: npm run units-md */
import { writeFileSync } from 'node:fs';
import { RACES, RACE_IDS } from '../src/data/races';
import { UNITS, unitTags } from '../src/data/units';
import { RESONANCE_THRESHOLDS } from '../src/data/balance';

const lines: string[] = ['# Units', '', '_Generated from `src/data/units.ts` by `npm run units-md`. Do not edit by hand._', ''];
lines.push(`Resonance thresholds (different unit types on the grid): ${RESONANCE_THRESHOLDS.join(' / ')}.`, '');
for (const r of RACE_IDS) {
  const race = RACES[r];
  lines.push(`## ${race.name}`, '', `**Trait:** ${race.trait}`, '');
  race.resonance.forEach((t, i) => lines.push(`- Resonance ${['I', 'II', 'III'][i]}: ${t}`));
  lines.push('', '| Unit | Phase | Tier | Cost | Move | Body | Attack | HP | Ability | Tags |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const d of UNITS.filter((u) => u.race === r)) {
    const a = d.attack;
    const atk = a
      ? `${a.type} ${a.range <= 0.3 ? 'melee' : a.range}${a.minRange ? ` (min ${a.minRange})` : ''}${a.splash ? `, splash ${a.splash}` : ''}${a.pulse ? ', pulse' : ''}${a.cleave ? ', cleave' : ''}, ${a.hits === 'GA' ? 'G+A' : a.hits} · ${a.damage} / ${a.interval} s`
      : 'none';
    lines.push(`| ${d.name} | ${d.phase === 1 ? '**1**' : '2'} | T${d.tier} | ${d.cost}${d.pack > 1 ? ` (pack ${d.pack})` : ''} | ${d.flying ? 'flying' : 'ground'} | ${d.body} | ${atk} | ${d.hp}${d.pack > 1 ? ' each' : ''} | ${d.abilityText.replace(/\|/g, '/')} | ${unitTags(d).join(', ')} |`);
  }
  lines.push('');
}
writeFileSync(new URL('../docs/UNITS.md', import.meta.url), lines.join('\n'));
console.log('wrote docs/UNITS.md');

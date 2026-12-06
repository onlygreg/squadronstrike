import type { Sim } from '../sim/world';
import type { App } from './app';
import { h } from './dom';
import { saveSettings, settings } from './settings';

const TIPS: Record<string, string> = {
  waves: '<b>Waves.</b> After 20 s of prep, both sides spawn every 20 s. Each card on your grid spawns a copy of its unit on that exact spot, and the army marches at the enemy Bastion.',
  formation: '<b>Formation.</b> Row 1 is the front line. Everyone moves at the same speed, so row order decides who makes contact first, and empty rows are deliberate delays. Tap a shop card, then tap cells. Drag to move, drag onto the sell zone to sell, long-press for info.',
  armour: '<b>Armour.</b> Each armour point blocks 1 damage from every hit, so many small hits can do nothing against armour (watch for the metal sparks). Blast and damage over time crack armour.',
  heroes: '<b>Heroes.</b> Long-press a placed card and Promote to Hero (half the card price): double HP and damage, +3 armour, and it never spawns copies. If it survives a wave it heals 50%; if it dies it respawns with the next wave.',
  cloak: '<b>Cloak & detection.</b> That shimmer is a cloaked enemy. You cannot target it unless a detector (Searchlight Gyro, Truffle Hound, Lantern Bearer) or your Bastion sees it. Splash still hits it.',
};

export class Tips {
  private el: HTMLElement | null = null;
  private queue: string[] = [];
  constructor(private app: App) {}

  show(id: string) {
    if (settings.tipsSeen[id] || this.queue.includes(id)) return;
    this.queue.push(id);
    this.next();
  }

  private next() {
    if (this.el || !this.queue.length) return;
    const id = this.queue[0];
    this.el = h('div', { class: 'tip', html: TIPS[id] });
    this.el.append(h('button', { onclick: () => {
      settings.tipsSeen[id] = true;
      saveSettings();
      this.el?.remove();
      this.el = null;
      this.queue.shift();
      this.next();
    } }, 'Got it'));
    this.app.ui.append(this.el);
  }

  check(sim: Sim) {
    if (sim.wave >= 3) this.show('armour');
    if (sim.wave >= 5) this.show('heroes');
    if (sim.units.some((u) => u.side === 1 && u.cloaked && !sim.visibleTo(u, 0))) this.show('cloak');
  }
}

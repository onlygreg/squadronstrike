import type { Sim } from '../sim/world';
import type { App } from './app';
import { h, toast } from './dom';

/**
 * Coaching hints for a match. Never modal: one line above the unit bar that does not block taps, plus toasts for
 * unlocks. Phase 3 replaced the old "Got it" tip boxes, which covered the screen and swallowed taps.
 */
export class Tips {
  private el: HTMLElement | null = null;
  private boughtAny = false;
  private lastBuyTime = 0;
  private tech = 1;
  private shown = new Set<string>();
  private hideAt = 0;
  constructor(private app: App) {}

  start() {
    this.boughtAny = false;
    this.lastBuyTime = 0;
    this.tech = 1;
    this.shown.clear();
    this.el?.remove();
    this.el = h('div', { class: 'hint' });
    this.app.ui.append(this.el);
    this.say('👇 Pick a unit in the panel, then tap a tile on your grid', true);
  }

  picked() {
    if (!this.boughtAny) this.say('Now tap an empty tile on your grid (the blue tiles)', true);
  }

  bought() {
    this.lastBuyTime = this.app.ctrl?.sim.time ?? 0;
    if (!this.boughtAny) {
      this.boughtAny = true;
      this.say('Placed! Every 20 s each unit on your grid sends a soldier into battle. Keep filling tiles!', false, 7);
    }
  }

  private say(text: string, sticky: boolean, secs = 6) {
    if (!this.el) return;
    this.el.textContent = text;
    this.el.classList.add('on');
    this.el.classList.toggle('pulse', sticky);
    this.hideAt = sticky ? Infinity : performance.now() + secs * 1000;
  }

  private once(id: string, text: string, secs = 7) {
    if (this.shown.has(id)) return;
    this.shown.add(id);
    this.say(text, false, secs);
  }

  check(sim: Sim) {
    if (!this.el) return;
    if (performance.now() > this.hideAt) this.el.classList.remove('on', 'pulse');
    const me = sim.sides[0];
    if (me.tech > this.tech) {
      this.tech = me.tech;
      toast(`New units unlocked: Tier ${me.tech === 2 ? 'II' : 'III'}!`, 3000);
    }
    if (!this.boughtAny) return;
    const cheapest = 60;
    if (me.gold >= 250 + cheapest && sim.time - this.lastBuyTime > 25) this.once(`gold${Math.floor(sim.wave / 6)}`, '💰 You have gold to spend. Add more units!');
    if (sim.units.some((u) => u.side === 1 && u.cloaked && !sim.visibleTo(u, 0)))
      this.once('camo', 'Shimmering enemies are camouflaged. Units with a scanner or dog (spotters) reveal them.', 8);
    const a = sim.armyValue(0);
    const b = sim.armyValue(1);
    if (sim.wave >= 4 && b > 1.6 * a + 200) this.once(`behind${Math.floor(sim.wave / 5)}`, '⚠ The enemy army is bigger. Spend your gold on more units!');
  }

  stop() {
    this.el?.remove();
    this.el = null;
  }

  /** Kept for the Lab: the old tip ids do nothing now. */
  show(_id: string) {}
}

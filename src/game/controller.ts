import { DT } from '../data/balance';
import { Bot, type Difficulty, incomeMultFor, PERSONALITIES, type Personality } from '../ai/bot';
import { Sim } from '../sim/world';
import { RACE_IDS } from '../data/races';
import type { RaceId } from '../data/types';

export type Mode = 'match' | 'lab';

export interface EventSink {
  onSimEvents(sim: Sim): void;
}

/** Owns the sim and the fixed-step loop; the renderer and UI read from it. */
export class Controller {
  sim: Sim;
  bot: Bot | null = null;
  mode: Mode;
  speed = 1;
  paused = false;
  acc = 0;
  alpha = 0;
  sinks: EventSink[] = [];
  personality: Personality | null = null;
  /** The army each side plays (Phase 3: one army per side). */
  armies: [RaceId, RaceId] = ['cog', 'bloom'];
  difficulty: Difficulty = 'Normal';
  seed: number;
  /** Lab: per-step callback count. */
  private stepRequests = 0;

  constructor(mode: Mode, opts: { seed?: number; difficulty?: Difficulty; personality?: Personality; army?: RaceId } = {}) {
    this.mode = mode;
    this.seed = opts.seed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    if (mode === 'match') {
      this.difficulty = opts.difficulty ?? 'Normal';
      this.sim = new Sim({ seed: this.seed, incomeMult: [1, incomeMultFor(this.difficulty)] });
      const p = opts.personality ?? PERSONALITIES[this.seed % PERSONALITIES.length];
      this.personality = p;
      this.bot = new Bot(this.sim, 1, p, this.difficulty, this.seed, true);
      const mine = opts.army ?? 'cog';
      const others = RACE_IDS.filter((r) => r !== mine);
      this.armies = [mine, others[this.seed % others.length]];
      this.bot.race = this.armies[1];
    } else {
      this.sim = new Sim({ seed: this.seed, lab: true });
    }
  }

  /** Advance by real milliseconds; returns number of sim steps. */
  frame(ms: number): number {
    let steps = 0;
    if (this.stepRequests > 0) {
      while (this.stepRequests > 0) {
        this.stepOne();
        this.stepRequests--;
        steps++;
      }
      this.alpha = 1;
      return steps;
    }
    if (this.paused || this.sim.winner !== -1) {
      this.alpha = 1;
      return 0;
    }
    this.acc += Math.min(ms, 250) / 1000 * this.speed;
    const maxSteps = 8 * this.speed;
    while (this.acc >= DT && steps < maxSteps) {
      this.stepOne();
      this.acc -= DT;
      steps++;
    }
    if (steps >= maxSteps) this.acc = 0;
    this.alpha = Math.min(1, this.acc / DT);
    return steps;
  }

  stepOne(): void {
    this.bot?.update();
    this.sim.step();
    for (const s of this.sinks) s.onSimEvents(this.sim);
  }

  requestStep(n = 1): void {
    this.stepRequests += n;
  }
}

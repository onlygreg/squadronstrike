// FPS counter overlay (Settings → FPS counter). Runs its own rAF loop only while shown.
let el: HTMLDivElement | null = null;
let raf = 0;

export function setFpsCounter(on: boolean): void {
  if (!on) {
    cancelAnimationFrame(raf);
    raf = 0;
    el?.remove();
    el = null;
    return;
  }
  if (el) return;
  el = document.createElement('div');
  el.className = 'fps';
  el.textContent = '-- fps';
  document.body.appendChild(el);
  let last = performance.now();
  let windowStart = last;
  let frames = 0;
  let worst = 0;
  const tick = (now: number) => {
    const dt = now - last;
    last = now;
    frames++;
    if (dt > worst) worst = dt;
    if (now - windowStart >= 500) {
      const fps = (frames * 1000) / (now - windowStart);
      if (el) {
        el.textContent = `${Math.round(fps)} fps · worst ${Math.round(worst)} ms`;
        el.classList.toggle('low', fps < 50);
      }
      windowStart = now;
      frames = 0;
      worst = 0;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

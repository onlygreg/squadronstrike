type Attrs = Record<string, any>;
/** Tiny hyperscript helper. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') on(el, k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, String(v));
  }
  for (const c of kids) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}
// Handlers live in a per-element map behind one shared listener per event type, so patch() can swap them on a
// node that stays in the DOM (a tap that starts on a button must still land on the same button).
type OnMap = Record<string, (e: Event) => void>;
function dispatch(this: Element, e: Event) {
  (this as unknown as { __on?: OnMap }).__on?.[e.type]?.call(this, e);
}
function on(el: Element, type: string, fn: (e: Event) => void) {
  const x = el as unknown as { __on?: OnMap };
  if (!x.__on) x.__on = {};
  if (!x.__on[type]) el.addEventListener(type, dispatch);
  x.__on[type] = fn;
}

function morph(a: Node, b: Node): void {
  if (a.nodeType === Node.TEXT_NODE) {
    if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
    return;
  }
  const ea = a as HTMLElement;
  const eb = b as HTMLElement;
  for (const at of [...ea.attributes]) if (!eb.hasAttribute(at.name)) ea.removeAttribute(at.name);
  for (const at of [...eb.attributes]) if (ea.getAttribute(at.name) !== at.value) ea.setAttribute(at.name, at.value);
  const ob = (eb as unknown as { __on?: OnMap }).__on;
  const oa = (ea as unknown as { __on?: OnMap }).__on;
  if (oa) for (const t of Object.keys(oa)) if (!ob?.[t]) delete oa[t];
  if (ob) for (const [t, fn] of Object.entries(ob)) on(ea, t, fn);
  patchChildren(ea, [...eb.childNodes]);
}

function sameShape(a: Node, b: Node): boolean {
  return a.nodeType === b.nodeType && (a.nodeType !== Node.ELEMENT_NODE || (a as Element).tagName === (b as Element).tagName);
}

function patchChildren(el: HTMLElement, kids: Node[]): void {
  const old = [...el.childNodes];
  if (old.length !== kids.length || old.some((n, i) => !sameShape(n, kids[i]))) {
    el.replaceChildren(...kids);
    return;
  }
  for (let i = 0; i < old.length; i++) morph(old[i], kids[i]);
}

/** Replace el's children with kids, but keep existing nodes (updated in place) where the structure matches. */
export function patch(el: HTMLElement, ...kids: (Node | string | null | undefined | false)[]): void {
  const nodes: Node[] = [];
  for (const k of kids) if (k !== null && k !== undefined && k !== false) nodes.push(typeof k === 'string' ? document.createTextNode(k) : k);
  patchChildren(el, nodes);
}

export function clear(el: HTMLElement): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}
let toastTimer = 0;
export function toast(msg: string, ms = 1600): void {
  let t = document.getElementById('toast');
  if (!t) {
    t = h('div', { id: 'toast' });
    document.getElementById('ui')!.append(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t!.classList.remove('show'), ms);
}

/** Long-press (0.45 s) on an element calls fn instead of its click handler. Uses the same handler map, so patch() keeps it. */
export function longPress(el: HTMLElement, fn: () => void) {
  const x = el as unknown as { __on?: OnMap; __lpT?: number; __lpFired?: boolean };
  const click = x.__on?.click;
  const cancel = () => window.clearTimeout(x.__lpT);
  on(el, 'pointerdown', () => {
    x.__lpFired = false;
    cancel();
    x.__lpT = window.setTimeout(() => {
      x.__lpFired = true;
      fn();
    }, 450);
  });
  on(el, 'pointerup', cancel);
  on(el, 'pointerleave', cancel);
  on(el, 'pointercancel', cancel);
  on(el, 'contextmenu', (e) => e.preventDefault());
  on(el, 'click', (e) => {
    if (x.__lpFired) {
      x.__lpFired = false;
      return;
    }
    click?.call(el, e);
  });
}

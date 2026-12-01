/**
 * Occasional heading glitch: every 3 seconds there's a 30% chance one visible heading
 * breaks up for a moment — sliced, shifted, letters swapped for junk — then snaps back.
 * The effect is drawn on overlay layers, so the real heading never changes size (no layout shift).
 */
const SELECTOR = 'main.page .display, main.page .name, main.page .h2';
const EVERY = 3000;
const CHANCE = 0.3;
const JUNK = '!<>-_\\/[]{}=+*^?#%&$01░▒▓█ΛΣΞΨ';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function scramble(root: Node, amount: number) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    n.nodeValue = [...(n.nodeValue ?? '')]
      .map((ch) => (ch.trim() && Math.random() < amount ? JUNK[Math.floor(Math.random() * JUNK.length)] : ch))
      .join('');
  }
}

function inView(el: Element) {
  const r = el.getBoundingClientRect();
  return r.bottom > 60 && r.top < innerHeight - 60 && r.width > 0;
}

let busy = false;
export function glitch(el: HTMLElement) {
  if (busy) return;
  busy = true;
  el.classList.add('gl-host');
  const colors = ['var(--acc)', 'var(--acc2)', 'var(--ink)'];
  const layers = colors.map((c) => {
    const d = document.createElement('div');
    d.className = 'gl-layer';
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML = el.innerHTML;
    d.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
    d.style.color = c;
    el.appendChild(d);
    return { d, html: d.innerHTML };
  });
  const frames = 6 + Math.floor(Math.random() * 5);
  let f = 0;
  const tick = () => {
    if (f++ >= frames) {
      layers.forEach(({ d }) => d.remove());
      el.classList.remove('gl-host', 'gl-hide');
      busy = false;
      return;
    }
    el.classList.toggle('gl-hide', Math.random() < 0.55);
    layers.forEach(({ d, html }, i) => {
      d.innerHTML = html;
      scramble(d, i === 2 ? 0.12 : 0.35);
      const top = Math.random() * 80, h = 6 + Math.random() * 30;
      d.style.clipPath = `inset(${top}% 0 ${Math.max(0, 100 - top - h)}% 0)`;
      d.style.transform = `translateX(${(Math.random() - 0.5) * 18}px)`;
      d.style.opacity = Math.random() < 0.15 ? '0' : '1';
    });
    setTimeout(tick, 40 + Math.random() * 40);
  };
  tick();
}

export function startGlitches() {
  setInterval(() => {
    if (reduce() || document.hidden || busy || Math.random() >= CHANCE) return;
    const root = document.documentElement;
    if (root.classList.contains('pre-intro') || root.classList.contains('booting')) return;
    // skip headings still mid reveal-animation (SplitText wraps their words)
    const pool = [...document.querySelectorAll<HTMLElement>(SELECTOR)].filter((el) => inView(el) && !el.querySelector('.wd-mask, [class*="split"], div[style]'));
    if (pool.length) glitch(pool[Math.floor(Math.random() * pool.length)]);
  }, EVERY);
}

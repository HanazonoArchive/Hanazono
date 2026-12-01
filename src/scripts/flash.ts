import { gsap } from 'gsap';

/**
 * A mini version of the page transition, inside a button:
 * hover → the patterned card sweeps in from the bottom-left and stays, its rows scrolling;
 * hover out → it cuts away diagonally and the button is back to normal.
 * Only one at a time: the button under the mouse wins, any other card is removed instantly.
 */
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const MASK = 'linear-gradient(to top right, transparent 0 50%, #000 50% 100%)';

type Flash = { host: HTMLElement; kill: () => void; exit: () => void };
let active: Flash | null = null;

function play(host: HTMLElement, label: string): Flash {
  active?.kill();
  const h = host.clientHeight;
  const card = document.createElement('div');
  card.className = 'fc';
  card.setAttribute('aria-hidden', 'true');
  const rows = document.createElement('div');
  rows.className = 'fc-rows';
  const rowSize = Math.max(14, Math.min(64, h * 0.32));
  rows.style.fontSize = rowSize + 'px';
  const unit = `${label} ✦ `.repeat(6);
  const loops: gsap.core.Tween[] = [];
  for (let i = 0; i < Math.ceil(h / rowSize) + 3; i++) {
    const r = document.createElement('div');
    r.textContent = unit + unit; // two identical halves → moving by exactly half loops with no snap
    r.style.marginLeft = `${-((i * 37) % 60)}%`;
    rows.appendChild(r);
  }
  const name = document.createElement('div');
  name.className = 'fc-name';
  name.textContent = label;
  name.style.fontSize = Math.max(14, Math.min(72, h * 0.34, (host.clientWidth - 36) / (label.length * 0.66))) + 'px';
  const line = document.createElement('i');
  line.className = 'fc-line';
  card.append(rows, name, line);
  host.appendChild(card);

  // endless, seamless scroll while hovered; rows alternate direction
  [...rows.children].forEach((r, i) => {
    const left = i % 2 === 0;
    loops.push(gsap.fromTo(r, { xPercent: left ? 0 : -50 }, { xPercent: left ? -50 : 0, duration: 9 + (i % 3) * 3, ease: 'none', repeat: -1 }));
  });

  const enter = gsap.timeline();
  enter.fromTo(card, { clipPath: 'polygon(0% 0%, -25% 0%, 0% 100%, 0% 100%)' },
    { clipPath: 'polygon(0% 0%, 100% 0%, 125% 100%, 0% 100%)', duration: 0.3, ease: 'power3.inOut' })
    .fromTo(name, { x: -24, opacity: 0 }, { x: 0, opacity: 1, duration: 0.3, ease: 'power3.out' }, 0.12)
    .fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'power1.inOut' }, 0.22);

  let leaving: gsap.core.Tween | null = null;
  const kill = () => {
    enter.kill(); leaving?.kill(); loops.forEach((t) => t.kill());
    card.remove();
    if (active === me) active = null;
  };
  const exit = () => {
    if (leaving) return;
    enter.progress(1).kill(); // finish the sweep so the mask starts from a full card
    Object.assign(card.style, { clipPath: 'none', maskImage: MASK, webkitMaskImage: MASK, maskSize: '300% 300%', webkitMaskSize: '300% 300%', maskRepeat: 'no-repeat', webkitMaskRepeat: 'no-repeat' });
    const pos = { x: 100, y: 0 };
    leaving = gsap.to(pos, {
      x: 0, y: 100, duration: 0.38, ease: 'power3.inOut',
      onUpdate: () => { card.style.maskPosition = card.style.webkitMaskPosition = `${pos.x}% ${pos.y}%`; },
      onComplete: kill,
    });
  };
  const me: Flash = { host, kill, exit };
  active = me;
  return me;
}

/** Hover / keyboard-focus trigger. Returns a cleanup function. */
export function attachFlash(el: HTMLElement, label: string) {
  let mine: Flash | null = null;
  const enter = () => {
    if (reduce() || (mine && active === mine)) return;
    mine = play(el, label);
  };
  const leave = () => {
    if (mine && active === mine) mine.exit();
    mine = null;
  };
  el.addEventListener('pointerenter', enter);
  el.addEventListener('pointerleave', leave);
  el.addEventListener('focus', enter);
  el.addEventListener('blur', leave);
  return () => {
    if (mine && active === mine) mine.kill();
    el.removeEventListener('pointerenter', enter);
    el.removeEventListener('pointerleave', leave);
    el.removeEventListener('focus', enter);
    el.removeEventListener('blur', leave);
  };
}

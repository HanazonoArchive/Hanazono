import { gsap } from 'gsap';
import { engine } from './audio';
import { flag } from './state';
import { site } from '../site.config';
import { playlist } from './playlist';

const KEY = 'hz:intro-seen';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];
const W = () => innerWidth, H = () => innerHeight;

let queue: { beat: number; fn: () => void }[] = [];
let offFrame: (() => void) | null = null;

function schedule(events: { beat: number; fn: () => void }[]) {
  queue = events.sort((a, b) => a.beat - b.beat);
  offFrame?.();
  offFrame = engine.onFrame(() => {
    while (queue.length && engine.beat >= queue[0].beat - 0.02) queue.shift()!.fn();
    if (!queue.length) { offFrame?.(); offFrame = null; }
  });
}

/* ---------------- words ---------------- */
// each hit shows a different word from the same family; the last one is always site.intro.word
const WORDS = site.intro.words;
let wi = 0;
let EN = WORDS[0];
const nextWord = () => WORDS[wi++ % WORDS.length];
const ALL = [site.intro.word, ...WORDS].join(' ');
function word(L: HTMLElement, text = EN, cls = '') {
  const w = document.createElement('div');
  w.className = 'w ' + cls;
  w.textContent = text;
  L.appendChild(w);
  return w;
}
function look(w: HTMLElement, size: number, weight: number, ls = 0) {
  w.style.fontSize = size + 'vw';
  w.style.fontWeight = String(weight);
  w.style.letterSpacing = ls + 'em';
}
const at = (w: HTMLElement, x: number, y: number) => { w.style.left = x + 'px'; w.style.top = y + 'px'; };
const box = (w: HTMLElement) => w.getBoundingClientRect();
function pop(el: Element, extra: gsap.TweenVars = {}) {
  gsap.fromTo(el, { scale: 1.12, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.07, ease: 'power2.out', ...extra });
}
function lines(L: HTMLElement, n: number) {
  for (let i = 0; i < n; i++) {
    const b = document.createElement('div');
    b.className = 'bar';
    b.style.top = rnd(5, 95) + '%';
    if (Math.random() < 0.3) b.style.background = 'var(--acc)';
    L.appendChild(b);
    gsap.fromTo(b, { scaleX: 0, transformOrigin: pick(['left', 'right']) }, { scaleX: 1, duration: 0.2, ease: 'power3.out' });
  }
}

const variants: Record<string, (L: HTMLElement) => void> = {
  // one big word, random weight
  big(L) {
    const w = word(L); look(w, rnd(14, 26), pick([300, 500, 900]), rnd(-0.03, 0.12));
    const r = box(w); at(w, rnd(-0.1, 1) * (W() - r.width * 0.8), rnd(0.05, 0.75) * H()); pop(w);
  },
  // thin outline, half off the screen
  outline(L) {
    const w = word(L, EN, 'o' + (Math.random() < 0.5 ? ' a' : '')); look(w, rnd(32, 42), 900, -0.02);
    const r = box(w); at(w, Math.random() < 0.5 ? -r.width * 0.45 : W() - r.width * 0.55, rnd(0.1, 0.55) * H()); pop(w);
  },
  // turned sideways down one edge
  tate(L) {
    const w = word(L, EN, Math.random() < 0.5 ? 'o a' : ''); look(w, rnd(16, 22), 900);
    w.style.transformOrigin = '0 0';
    const left = Math.random() < 0.5;
    at(w, left ? W() * 0.04 : W() * 0.96, left ? H() * 0.96 : H() * 0.04);
    gsap.fromTo(w, { rotate: left ? -90 : 90, opacity: 0 }, { rotate: left ? -90 : 90, opacity: 1, duration: 0.07 });
    const s = word(L, nextWord()); look(s, 1.2, 500, 0.6); at(s, W() / 2 - box(s).width / 2, H() * 0.88); pop(s);
  },
  // tiny label + huge thin word — the minimal one
  thin(L) {
    const w = word(L); look(w, 22, 300, 0.2);
    const r = box(w); at(w, (W() - r.width) / 2, (H() - r.height) / 2); pop(w);
    const k = word(L, nextWord()); look(k, 1.1, 500, 0.6); at(k, (W() - r.width) / 2, (H() - r.height) / 2 - 30);
  },
  // weight stack: 300 → 900
  stack(L) {
    const x = rnd(0.04, 0.4) * W();
    [300, 400, 500, 700, 900].forEach((wt, i) => {
      const w = word(L, i ? nextWord() : EN); look(w, 6.4, wt, 0.02); at(w, x, H() * 0.12 + i * W() * 0.062);
      gsap.fromTo(w, { x: i % 2 ? 60 : -60, opacity: 0 }, { x: 0, opacity: 1, duration: 0.12, delay: i * 0.025, ease: 'power3.out' });
    });
  },
  // half visible at the top or bottom edge
  half(L) {
    const w = word(L); look(w, rnd(28, 36), 900, -0.03);
    const r = box(w), top = Math.random() < 0.5;
    at(w, (W() - r.width) / 2, top ? -r.height * 0.5 : H() - r.height * 0.5); pop(w);
    lines(L, 1);
  },
  // inverted blocks
  block(L) {
    [EN, nextWord()].forEach((t, i) => {
      const w = word(L, t, 'inv' + (i ? ' s' : '')); look(w, rnd(5, 8), 900, 0.08);
      at(w, rnd(0.05, 0.65) * W(), rnd(0.15, 0.75) * H()); pop(w, { delay: i * 0.04 });
    });
    lines(L, 2);
  },
  // letters scattered, mixed weights
  scatter(L) {
    [...EN].forEach((ch, i) => {
      const s = word(L, ch, Math.random() < 0.3 ? 'o a' : ''); s.lang = '';
      look(s, rnd(6, 20), pick([300, 500, 900]));
      at(s, (i / EN.length) * W() * 0.86 + rnd(0, 30), rnd(0.05, 0.7) * H()); pop(s, { delay: i * 0.015 });
    });
  },
  // full white screen, dark word
  invert(L) {
    const f = document.createElement('div'); f.className = 'flash'; L.appendChild(f);
    const w = word(L, EN); w.style.color = 'var(--bg)'; look(w, rnd(10, 18), pick([300, 900]));
    const r = box(w); at(w, (W() - r.width) * rnd(0.1, 0.9), (H() - r.height) * rnd(0.1, 0.9));
  },
  // repeated row, spacing opens up
  repeat(L) {
    const y = rnd(0.2, 0.7) * H();
    for (let i = 0; i < 4; i++) {
      const w = word(L, i % 2 ? nextWord() : EN, i === 1 ? 'o a' : ''); look(w, 4.2, i % 2 ? 300 : 900, 0.05);
      at(w, W() * 0.06, y + i * W() * 0.05);
      gsap.fromTo(w, { letterSpacing: '0.05em', opacity: 0 }, { letterSpacing: '0.4em', opacity: 1, duration: 0.3, ease: 'power2.out', delay: i * 0.03 });
    }
  },
};
const quarterDeck = ['thin', 'big', 'tate', 'outline', 'stack', 'half', 'repeat', 'block', 'big', 'scatter'];
const eighthDeck = ['block', 'invert', 'half', 'big', 'invert', 'scatter', 'tate'];

function burst(L: HTMLElement, name: string) {
  gsap.killTweensOf(L.querySelectorAll('*'));
  L.innerHTML = '';
  EN = nextWord();
  variants[name](L);
}

/* ---------------- reveal ---------------- */
function revealSite(fast = false) {
  flag('pre-intro', false);
  try { sessionStorage.setItem(KEY, '1'); } catch {}
  document.querySelector<HTMLElement>('.skip')?.setAttribute('hidden', '');
  window.dispatchEvent(new CustomEvent('hz:revealed', { detail: { fast } }));
}

function finale(L: HTMLElement) {
  gsap.killTweensOf(L.querySelectorAll('*'));
  L.innerHTML = '';
  const w = word(L, site.intro.word); look(w, 15, 300, 0.3);
  Object.assign(w.style, { left: '50%', top: '50%' });
  gsap.set(w, { xPercent: -50, yPercent: -50 });
  gsap.to(w, { fontWeight: 900, letterSpacing: '-0.02em', duration: 0.16, ease: 'power3.out' });
}

function drop(L: HTMLElement) {
  const f = document.createElement('div'); f.className = 'flash'; L.appendChild(f);
  gsap.to(f, { opacity: 0, duration: 0.7, ease: 'power2.out' });
  gsap.to(L.querySelectorAll('.w'), { scale: 1.5, opacity: 0, duration: 0.8, ease: 'power3.in' });
  revealSite();
  setTimeout(() => { L.innerHTML = ''; }, 900);
}

/** Kinetic sequence on the music's beat clock: 10 quarter hits, 7 eighth hits, then the drop. */
export async function runKinetic(startBeat: number) {
  const L = document.querySelector<HTMLElement>('.kin')!;
  const skip = document.querySelector<HTMLElement>('.skip');
  if (reduce()) { revealSite(true); return; }
  // measure words only with the real fonts loaded, or they jump when the font swaps in
  try {
    await Promise.all([
      document.fonts.load(`900 64px "Zen Kaku Gothic New"`, ALL),
      document.fonts.load(`300 64px "Zen Kaku Gothic New"`, ALL),
      document.fonts.load(`500 64px "Zen Kaku Gothic New"`, ALL),
    ]);
  } catch {}
  wi = 0;
  skip?.removeAttribute('hidden');
  const ev: { beat: number; fn: () => void }[] = [];
  for (let k = 0; k < 10; k++) ev.push({ beat: startBeat + 2 + k, fn: () => burst(L, quarterDeck[k]) });
  for (let j = 0; j < 7; j++) ev.push({ beat: startBeat + 12 + j / 2, fn: () => burst(L, eighthDeck[j]) });
  ev.push({ beat: startBeat + 15.5, fn: () => finale(L) });
  ev.push({ beat: startBeat + 16, fn: () => drop(L) });
  schedule(ev);
  if (skip) skip.onclick = () => skipIntro();
}

export function skipIntro() {
  queue = [];
  const L = document.querySelector<HTMLElement>('.kin');
  if (L) { gsap.killTweensOf(L.querySelectorAll('*')); L.innerHTML = ''; }
  revealSite(true);
}

/** Full replay: loading screen → theme restarts from the top → intro on the beat. */
export function replayIntro() {
  runBoot(true);
}

/* ---------------- boot loader (first visit only) ---------------- */
export function needsIntro() {
  try { return !(site.intro.oncePerSession && sessionStorage.getItem(KEY)); } catch { return true; }
}

let booting = false;
/**
 * The loading screen.
 * First visit: waits for PRESS START (browsers need a click before audio).
 * Replay: the audio is already unlocked, so it runs straight through.
 */
export function runBoot(replay = false) {
  if (booting) return;
  booting = true;
  const boot = document.querySelector<HTMLElement>('.boot')!;
  const pctEl = boot.querySelector<HTMLElement>('[data-pct]')!;
  const bar = boot.querySelector<HTMLElement>('.line i')!;
  const log = boot.querySelector<HTMLElement>('.bootlog')!;
  const bx = boot.querySelector<HTMLElement>('.bootbox')!;
  const theme = playlist[0];

  // reset everything (the same elements are reused for every replay)
  queue = [];
  const L = document.querySelector<HTMLElement>('.kin');
  if (L) { gsap.killTweensOf(L.querySelectorAll('*')); L.innerHTML = ''; }
  gsap.killTweensOf([boot, bx]);
  gsap.set(boot, { opacity: 1 });
  gsap.set(bx, { opacity: 1 });
  log.innerHTML = '';
  pctEl.textContent = '0';
  bar.style.transform = 'scaleX(0)';
  flag('pre-intro', true);
  flag('booting', true);
  if (replay) engine.stop(); // silence while loading; the theme restarts with the intro

  const msgs: [number, string][] = [
    [0, 'audio engine'],
    [30, `stream · ${theme.title}`],
    [60, `clock · ${theme.bpm} BPM`],
    [90, 'ready'],
  ];
  let mi = 0, net = 0, ready = false, went = false;
  engine.load((p) => { net = p; }).then(() => { net = 1; });
  const t0 = performance.now();
  const MIN = reduce() ? 300 : replay ? 1100 : 1800;

  const go = async () => {
    if (!ready || went) return;
    went = true;
    if (replay) await engine.restart();
    else if (engine.canAutoplay()) await engine.start();
    else { engine.startClock(); engine.armUnlock(); } // silent until the first click, then the music joins in sync
    gsap.to(boot, {
      opacity: 0, duration: 1.1, ease: 'power1.inOut',
      onComplete: () => { flag('booting', false); booting = false; },
    });
    runKinetic(site.dropBeat - 16);
  };

  const tick = (now: number) => {
    const time = Math.min(1, (now - t0) / MIN);
    const p = net >= 1 && time >= 1 ? 100 : Math.min(99, Math.round(100 * (time * 0.4 + net * 0.6)));
    pctEl.textContent = String(p);
    bar.style.transform = `scaleX(${p / 100})`;
    while (mi < msgs.length && p >= msgs[mi][0]) {
      log.insertAdjacentHTML('beforeend', `<div>— ${msgs[mi][1]}</div>`);
      log.scrollTop = log.scrollHeight;
      mi++;
    }
    if (p < 100) { requestAnimationFrame(tick); return; }
    ready = true;
    setTimeout(go, replay ? 250 : 450);
  };
  requestAnimationFrame(tick);

}

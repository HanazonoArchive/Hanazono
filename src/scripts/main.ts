import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { engine } from './audio';
import { flag, has } from './state';
import { startBackground } from './background';
import { startVisualizer } from './visualizer';
import { setupTransitions } from './transitions';
import { attachFlash } from './flash';
import { startGlitches } from './glitch';
import { needsIntro, runBoot, replayIntro, skipIntro } from './intro';
import { site } from '../site.config';

gsap.registerPlugin(SplitText);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fontsReady = document.fonts?.ready ?? Promise.resolve();

/* ---------- once per visit (these elements are persisted) ---------- */
startBackground(document.querySelector<HTMLCanvasElement>('#bg')!);
setupTransitions();
startGlitches();


/* ---------- disc player badge ---------- */
const dj = document.querySelector<HTMLElement>('.dj')!;
const djState = dj.querySelector<HTMLElement>('[data-dj-state]')!;
const djBar = dj.querySelector<HTMLElement>('.bar i')!;
const muteBtn = dj.querySelector<HTMLButtonElement>('[data-mute]')!;
const discBtn = dj.querySelector<HTMLButtonElement>('[data-play]')!;
let peekTimer = 0;
const peek = (ms = 4500) => {
  dj.classList.add('open');
  clearTimeout(peekTimer);
  peekTimer = window.setTimeout(() => dj.classList.remove('open'), ms);
};
engine.onFrame(() => { if (engine.playing) djBar.style.transform = `scaleX(${engine.loopProgress})`; });

let muted = false;
try { muted = localStorage.getItem('hz:muted') === '1'; } catch {}
const paintMute = () => {
  muteBtn.setAttribute('aria-pressed', String(muted));
  muteBtn.setAttribute('aria-label', muted ? 'Unmute music' : 'Mute music');
  muteBtn.querySelector<SVGElement>('.on')!.style.display = muted ? 'none' : '';
  muteBtn.querySelector<SVGElement>('.off')!.style.display = muted ? '' : 'none';
  if (engine.playing) djState.textContent = engine.paused ? 'PAUSED' : muted ? 'MUTED' : 'NOW PLAYING';
};
engine.setMuted(muted);
paintMute();
muteBtn.addEventListener('click', () => {
  muted = !muted;
  engine.setMuted(muted);
  try { localStorage.setItem('hz:muted', muted ? '1' : '0'); } catch {}
  paintMute();
});

const startMusic = () => engine.start();
window.addEventListener('hz:audio-start', () => {
  dj.classList.remove('idle');
  discBtn.setAttribute('aria-label', 'Open playlist');
  paintMute();
  peek();
});

/* ---------- transport: prev / play-pause / next ---------- */
const toggleBtn = dj.querySelector<HTMLButtonElement>('[data-toggle]')!;
// bind once, even if this module were ever evaluated twice (e.g. dev hot reload) — a double
// listener would pause and instantly resume
const once = (el: Element, fn: () => void) => {
  const e = el as HTMLElement;
  if (e.dataset.bound) return;
  e.dataset.bound = '1';
  e.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); });
};
once(toggleBtn, () => engine.toggle());
once(dj.querySelector('[data-next]')!, () => engine.next());
once(dj.querySelector('[data-prev]')!, () => engine.prev());
// media keys / headset buttons / OS media controls
if ('mediaSession' in navigator) {
  navigator.mediaSession.setActionHandler('play', () => engine.resume());
  navigator.mediaSession.setActionHandler('pause', () => engine.pause());
  navigator.mediaSession.setActionHandler('nexttrack', () => engine.next());
  navigator.mediaSession.setActionHandler('previoustrack', () => engine.prev());
}
addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (e.key.toLowerCase() === 'k' && !t.closest('input, textarea, [contenteditable]') && engine.playing) engine.toggle();
});
window.addEventListener('hz:paused', (e) => {
  const p = (e as CustomEvent).detail as boolean;
  toggleBtn.setAttribute('aria-label', p ? 'Play' : 'Pause');
  if (engine.playing) djState.textContent = p ? 'PAUSED' : muted ? 'MUTED' : 'NOW PLAYING';
});

/* ---------- playlist ---------- */
const pl = document.querySelector<HTMLElement>('.pl')!;
const trackBtns = [...pl.querySelectorAll<HTMLButtonElement>('[data-track]')];
const setPl = (open: boolean) => { flag('pl-open', open); discBtn.setAttribute('aria-expanded', String(open)); };
window.addEventListener('hz:track', (e) => {
  const { index, track } = (e as CustomEvent).detail;
  dj.querySelector('[data-dj-title]')!.textContent = track.title;
  dj.querySelector('[data-dj-meta]')!.textContent = [track.artist, `${track.bpm} BPM`].filter(Boolean).join(' · ');
  trackBtns.forEach((b, i) => b.classList.toggle('cur', i === index));
  peek();
});
discBtn.addEventListener('click', () => {
  if (!engine.playing) { startMusic(); return; }
  setPl(!has('pl-open'));
});
trackBtns.forEach((b) => b.addEventListener('click', () => { engine.play(Number(b.dataset.track)); }));
addEventListener('pointerdown', (e) => {
  if (has('pl-open') && !(e.target as Element).closest('.pl, .dj')) setPl(false);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && has('pl-open')) setPl(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && has('pre-intro') && !has('booting') && (engine.playing || engine.clock)) skipIntro(); });

// first visit: boot → press start → intro.   later visits: straight in, music on first interaction.
if (needsIntro() && !reduce) {
  fontsReady.then(() => runBoot());
} else {
  flag('pre-intro', false);
  flag('booting', false);
  engine.armUnlock();
  setTimeout(() => { if (!engine.playing) peek(6000); }, 1200);
}
engine.load();

/* ---------- per page ---------- */
let cleanups: (() => void)[] = [];

async function revealPage() {
  const main = document.querySelector('main.page');
  if (!main || reduce) return;
  await fontsReady; // split + measure only with final fonts, so nothing jumps
  main.querySelectorAll<HTMLElement>('[data-split]').forEach((el) => {
    if (el.dataset.splitDone) return;
    el.dataset.splitDone = '1';
    const split = SplitText.create(el, { type: 'words', mask: 'words', maskClass: 'wd-mask' });
    gsap.from(split.words, {
      yPercent: 110, duration: 0.9, ease: 'power4.out', stagger: 0.06, delay: 0.2,
      onComplete: () => split.revert(),
    });
  });
  gsap.from(main.querySelectorAll('[data-reveal]'), {
    y: 18, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.05, delay: 0.3, clearProps: 'transform,opacity',
  });
}

function initPage() {
  const here = location.pathname.replace(/\/?$/, '/');
  document.querySelectorAll<HTMLAnchorElement>('.nav a').forEach((a) => {
    const h = a.getAttribute('href')!;
    const on = h === '/' ? here === '/' : here.startsWith(h);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });

  const vis = document.querySelector<HTMLCanvasElement>('#viz');
  if (vis) {
    const core = document.querySelector<HTMLElement>('.core');
    cleanups.push(startVisualizer(vis, core));
    core?.addEventListener('click', () => {
      setPl(false);
      if (!engine.playing) engine.start().then(() => replayIntro());
      else replayIntro();
    });
  }

  document.querySelectorAll<HTMLElement>('[data-flash]').forEach((el) => cleanups.push(attachFlash(el, el.dataset.flash!)));

  const list = document.querySelector<HTMLElement>('[data-select]');
  if (list) cleanups.push(initSelect(list));

  if (!has('pre-intro')) revealPage();
}

/** Track select: hover / arrow keys update the preview. */
function initSelect(list: HTMLElement) {
  const rows = [...list.querySelectorAll<HTMLAnchorElement>('[data-card]')];
  const pv = document.querySelector<HTMLElement>('[data-preview]');
  let idx = 0;
  const show = (i: number) => {
    idx = (i + rows.length) % rows.length;
    rows.forEach((c, k) => c.classList.toggle('sel', k === idx));
    if (!pv) return;
    const d = rows[idx].dataset;
    pv.querySelectorAll<HTMLElement>('[data-pv]').forEach((el) => { el.textContent = d[el.dataset.pv!] ?? ''; });
    const img = pv.querySelector<HTMLImageElement>('[data-pv-img]');
    if (img && d.img) { img.src = d.img; img.alt = d.title ?? ''; }
    const open = pv.querySelector<HTMLAnchorElement>('[data-pv-open]');
    if (open) { open.href = rows[idx].href; open.dataset.label = d.label; }
    if (!reduce) gsap.fromTo(pv.querySelectorAll('[data-pv-anim]'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.03, ease: 'power2.out' });
  };
  const enter = (e: Event) => { const i = rows.indexOf(e.currentTarget as HTMLAnchorElement); if (i !== idx) show(i); };
  rows.forEach((c) => { c.addEventListener('mouseenter', enter); c.addEventListener('focus', enter); });
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    show(idx + (e.key === 'ArrowDown' ? 1 : -1));
    rows[idx].focus();
  };
  addEventListener('keydown', key);
  show(0);
  return () => removeEventListener('keydown', key);
}

document.addEventListener('astro:before-swap', () => { cleanups.forEach((f) => f()); cleanups = []; });
document.addEventListener('astro:page-load', initPage);
window.addEventListener('hz:revealed', () => revealPage());
console.info(`%c${site.handle} · system online`, 'color:var(--acc);font-weight:bold');

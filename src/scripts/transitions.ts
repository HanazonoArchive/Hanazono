import { gsap } from 'gsap';
import { site } from '../site.config';

/**
 * Full-screen page transition, hooked into Astro's client router.
 * 1. a cover sweeps across the whole screen, its leading edge running along the bottom (bottom-left → bottom-right)
 * 2. the destination name shows with a loading underline (it also waits for the real fetch)
 * 3. the cover is cut away diagonally, from the bottom-left corner to the top-right, revealing the new page
 */
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function labelsFor(to: URL, source?: Element | null) {
  const el = source?.closest<HTMLElement>('[data-label]');
  const parts = to.pathname.split('/').filter(Boolean);
  const section = site.nav.find((n) => n.href !== '/' && to.pathname.startsWith(n.href)) ?? site.nav[0];
  const en = el?.dataset.label
    ?? (parts.length ? decodeURIComponent(parts[parts.length - 1]).replace(/[-_]+/g, ' ').toUpperCase() : 'HOME');
  return { en, sub: el?.dataset.sub ?? section.sub };
}

export function setupTransitions() {
  const cover = document.querySelector<HTMLElement>('.cover')!;
  const t = cover.querySelector<HTMLElement>('.t')!;
  const jp = cover.querySelector<HTMLElement>('.jp')!;
  const pattern = cover.querySelector<HTMLElement>('.pattern')!;
  // repeating rows of the destination name, scrolling in alternate directions
  const fillPattern = (label: string) => {
    gsap.killTweensOf(pattern.children);
    pattern.innerHTML = '';
    const unit = `${label} ✦ `.repeat(6);
    const drift = innerWidth * 0.08;
    for (let i = 0; i < 9; i++) {
      const row = document.createElement('div');
      row.textContent = unit;
      row.style.marginLeft = `${-((i * 23) % 60) - 20}vw`;
      pattern.appendChild(row);
      // one slow glide per transition (no looping → no snap back), alternating direction
      const dir = i % 2 ? 1 : -1;
      gsap.fromTo(row, { x: -dir * drift }, { x: dir * drift, duration: 2.6, ease: 'none', force3D: true });
    }
  };
  const u = cover.querySelector<HTMLElement>('.u i')!;
  const p = cover.querySelector<HTMLElement>('.p')!;
  let active = false;

  const setProg = (v: number, path: string) => {
    gsap.set(u, { scaleX: v });
    p.textContent = `NOW LOADING  ${path}  ${String(Math.round(v * 100)).padStart(3, ' ')}%`;
  };

  document.addEventListener('astro:before-preparation', (e: any) => {
    if (e.to.pathname === location.pathname && e.to.hash) return;
    if (reduce()) return;
    active = true;
    const { en, sub } = labelsFor(e.to, e.sourceElement);
    t.textContent = en; jp.textContent = sub; fillPattern(en);
    const original = e.loader;
    e.loader = async () => {
      gsap.killTweensOf([cover, u, t, jp]);
      cover.style.webkitMaskImage = cover.style.maskImage = 'none';
      cover.classList.add('on');
      setProg(0, e.to.pathname);
      const fetching = original();
      // leading edge runs along the bottom first, so it travels bottom-left → bottom-right
      const sweep = gsap.fromTo(cover,
        { clipPath: 'polygon(0% 0%, -25% 0%, 0% 100%, 0% 100%)' },
        { clipPath: 'polygon(0% 0%, 100% 0%, 125% 100%, 0% 100%)', duration: 0.55, ease: 'power3.inOut' });
      gsap.fromTo([jp, t], { x: -50, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, stagger: 0.05, ease: 'power3.out', delay: 0.2 });
      gsap.fromTo(pattern, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power2.out', delay: 0.05 });
      await sweep;
      const prog = { v: 0 };
      await Promise.all([
        fetching,
        gsap.to(prog, { v: 0.86, duration: 0.5, ease: 'power1.out', onUpdate: () => setProg(prog.v, e.to.pathname) }),
      ]);
      await gsap.to(prog, { v: 1, duration: 0.16, ease: 'power2.in', onUpdate: () => setProg(prog.v, e.to.pathname) });
    };
  });

  document.addEventListener('astro:after-swap', () => { if (active) window.scrollTo(0, 0); });

  document.addEventListener('astro:page-load', () => {
    if (!active) return;
    active = false;
    // diagonal cut: a hard-edged gradient mask slides so the transparent part grows from the bottom-left corner
    const mask = 'linear-gradient(to top right, transparent 0 50%, #000 50% 100%)';
    Object.assign(cover.style, {
      clipPath: 'none', maskImage: mask, webkitMaskImage: mask,
      maskSize: '300% 300%', webkitMaskSize: '300% 300%',
      maskRepeat: 'no-repeat', webkitMaskRepeat: 'no-repeat',
    });
    const pos = { x: 100, y: 0 };
    const apply = () => { cover.style.maskPosition = cover.style.webkitMaskPosition = `${pos.x}% ${pos.y}%`; };
    apply();
    gsap.to(pos, {
      x: 0, y: 100, duration: 0.85, ease: 'power3.inOut', onUpdate: apply,
      onComplete: () => {
        cover.classList.remove('on');
        Object.assign(cover.style, { maskImage: 'none', webkitMaskImage: 'none', clipPath: '' });
      },
    });
  });
}

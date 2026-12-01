import { engine } from './audio';

/** Minimal backdrop: a soft accent glow that breathes with the bass, and a few thin rising triangles. */
export function startBackground(cv: HTMLCanvasElement) {
  const g = cv.getContext('2d')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = getComputedStyle(document.documentElement);
  const acc = css.getPropertyValue('--acc').trim() || '#f5d440';
  let W = 0, H = 0, dpr = 1, kick = 0;
  type Tri = { x: number; y: number; s: number; v: number; a: number; r: number };
  let tris: Tri[] = [];
  const spawn = (y?: number): Tri => ({
    x: Math.random() * W, y: y ?? H + 60, s: 14 + Math.random() ** 2 * 60,
    v: 0.12 + Math.random() * 0.3, a: 0.04 + Math.random() * 0.05, r: Math.random() * Math.PI,
  });
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    tris = Array.from({ length: Math.round(Math.min(16, (W * H) / 90000)) }, () => spawn(Math.random() * H));
  };
  resize();
  addEventListener('resize', resize);
  engine.onBeat((b) => { kick = b % 4 === 0 ? 1 : 0.5; });

  engine.onFrame(() => {
    if (document.hidden) return;
    kick *= 0.9;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const glow = g.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.6);
    g.globalAlpha = 0.05 + engine.bass * 0.08 + kick * 0.03;
    glow.addColorStop(0, acc);
    glow.addColorStop(1, 'transparent');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
    g.lineWidth = 1;
    for (const p of tris) {
      p.y -= reduce ? 0 : p.v * (1 + kick * 2.5);
      p.r += reduce ? 0 : 0.0015;
      if (p.y < -p.s * 2) Object.assign(p, spawn());
      g.strokeStyle = `rgba(238,237,232,${p.a * (1 + kick)})`;
      g.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = p.r + (k * Math.PI * 2) / 3;
        const x = p.x + Math.cos(a) * p.s * 0.58, y = p.y + Math.sin(a) * p.s * 0.58;
        k ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
      g.stroke();
    }
  });
}

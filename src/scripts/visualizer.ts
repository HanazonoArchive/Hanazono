import { engine } from './audio';

/** Minimal ring visualizer around the beat core. Returns a cleanup function. */
export function startVisualizer(cv: HTMLCanvasElement, core: HTMLElement | null) {
  const g = cv.getContext('2d')!;
  const acc = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#f5d440';
  let rot = 0, pulse = 0, prevBass = 0;
  const rings: { r: number; a: number }[] = [];
  const N = 144;
  const bars = new Float32Array(N);
  const offBeat = engine.onBeat((b) => { pulse = b % 4 === 0 ? 1 : 0.5; });

  const off = engine.onFrame(() => {
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.25;
    const bass = engine.bass;
    pulse *= 0.86;
    rot += 0.001 + bass * 0.004;
    if (core) core.style.transform = `scale(${1 + pulse * 0.035 + bass * 0.02})`;
    if (bass > 0.72 && bass - prevBass > 0.05) rings.push({ r: R, a: 0.5 });
    prevBass = bass;

    // orbit: one hairline + 4 ticks
    g.strokeStyle = 'rgba(238,237,232,.16)';
    g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, R * 1.78, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * R * 1.74, cy + Math.sin(a) * R * 1.74);
      g.lineTo(cx + Math.cos(a) * R * 1.84, cy + Math.sin(a) * R * 1.84);
      g.stroke();
    }
    // loop progress: thin accent arc on the orbit
    if (engine.playing) {
      g.strokeStyle = acc; g.lineWidth = 2;
      g.beginPath(); g.arc(cx, cy, R * 1.78, -Math.PI / 2, -Math.PI / 2 + engine.loopProgress * Math.PI * 2); g.stroke();
    }

    // spectrum bars, mirrored left/right
    g.lineCap = 'round';
    g.lineWidth = Math.max(1.5, ((Math.PI * 2 * R) / N) * 0.38);
    const half = N / 2;
    for (let i = 0; i < N; i++) {
      const k = i < half ? i : N - 1 - i;
      const bin = 2 + Math.floor(Math.pow(k / half, 1.6) * 180);
      const v = engine.playing ? engine.freq[bin] / 255 : 0.05 + 0.03 * Math.sin(rot * 30 + i * 0.4);
      bars[i] += (v * v - bars[i]) * 0.4;
      const len = 2 + bars[i] * R * 0.62;
      const a = -Math.PI / 2 + rot + (i / N) * Math.PI * 2;
      g.strokeStyle = k < half * 0.18 ? acc : `rgba(238,237,232,${0.28 + bars[i] * 0.6})`;
      g.globalAlpha = k < half * 0.18 ? 0.6 + bars[i] * 0.4 : 1;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (R + 10), cy + Math.sin(a) * (R + 10));
      g.lineTo(cx + Math.cos(a) * (R + 10 + len), cy + Math.sin(a) * (R + 10 + len));
      g.stroke();
    }
    g.globalAlpha = 1;

    // waveform ring
    g.strokeStyle = 'rgba(238,237,232,.45)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= 128; i++) {
      const k = i % 128, v = engine.playing ? (engine.wave[k * 8] - 128) / 128 : 0;
      const a = (k / 128) * Math.PI * 2, r = R * 1.02 + v * R * 0.16;
      i ? g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.stroke();

    for (let i = rings.length - 1; i >= 0; i--) {
      const o = rings[i];
      g.strokeStyle = acc; g.globalAlpha = o.a; g.lineWidth = 1;
      g.beginPath(); g.arc(cx, cy, o.r, 0, Math.PI * 2); g.stroke();
      o.r += R * 0.025; o.a -= 0.018;
      if (o.a <= 0) rings.splice(i, 1);
    }
    g.globalAlpha = 1;
  });
  return () => { off(); offBeat(); };
}

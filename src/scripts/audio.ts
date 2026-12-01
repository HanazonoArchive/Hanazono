import type { Track } from '../site.config';
import { playlist } from './playlist';
import { flag } from './state';

type BeatFn = (beat: number) => void;
type FrameFn = (e: Engine) => void;

/**
 * Persistent audio engine. Lives for the whole visit (the shell is persisted
 * across page navigations, so the music never restarts on its own).
 * Plays from AudioBuffers so loops and the beat clock are sample-accurate.
 */
export class Engine {
  ctx?: AudioContext;
  gain?: GainNode;
  analyser?: AnalyserNode;
  freq = new Uint8Array(512);
  wave = new Uint8Array(1024);
  startedAt = 0;
  playing = false;
  paused = false;
  muted = false;
  volume = 0.75;
  bass = 0;
  level = 0;
  index = 0;
  track: Track = playlist[0];
  duration = 0;
  private src?: AudioBufferSourceNode;
  private token = 0;
  private lastBeat = -1;
  private raws = new Map<string, Promise<ArrayBuffer | undefined>>();
  private buffers = new Map<string, AudioBuffer>();
  private beatFns = new Set<BeatFn>();
  private frameFns = new Set<FrameFn>();
  private starting?: Promise<void>;
  /** silent beat clock used when the browser won't allow sound yet */
  clock = false;
  private vStart = 0;

  constructor() {
    const loop = () => {
      requestAnimationFrame(loop);
      if (this.analyser) {
        this.analyser.getByteFrequencyData(this.freq);
        this.analyser.getByteTimeDomainData(this.wave);
        let b = 0;
        for (let i = 1; i < 6; i++) b += this.freq[i];
        this.bass = b / 5 / 255;
      }
      if (this.playing || this.clock) {
        const beat = Math.floor(this.beat);
        if (beat !== this.lastBeat && beat >= 0) {
          this.lastBeat = beat;
          this.beatFns.forEach((f) => f(beat));
        }
      }
      this.frameFns.forEach((f) => f(this));
    };
    requestAnimationFrame(loop);
  }

  /** Download a track (the first one by default) with real progress. */
  load(onProgress?: (p: number) => void, t: Track = playlist[0]): Promise<ArrayBuffer | undefined> {
    const cached = this.raws.get(t.src);
    if (cached) { cached.then(() => onProgress?.(1)); return cached; }
    const job = (async () => {
      const res = await fetch(t.src);
      if (!res.ok) throw new Error(`${res.status} ${t.src}`);
      const total = Number(res.headers.get('content-length')) || 0;
      if (!res.body || !total) { const b = await res.arrayBuffer(); onProgress?.(1); return b; }
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); got += value.length;
        onProgress?.(Math.min(1, got / total));
      }
      const all = new Uint8Array(got);
      let o = 0;
      for (const c of chunks) { all.set(c, o); o += c.length; }
      onProgress?.(1);
      return all.buffer;
    })().catch((err) => { console.warn('[audio] load failed', err); this.raws.delete(t.src); return undefined; });
    this.raws.set(t.src, job);
    return job;
  }

  private async decode(t: Track) {
    const hit = this.buffers.get(t.src);
    if (hit) return hit;
    const raw = await this.load(undefined, t);
    if (!raw || !this.ctx) return undefined;
    const buf = await this.ctx.decodeAudioData(raw.slice(0));
    this.buffers.set(t.src, buf);
    return buf;
  }

  /**
   * Must be called from a user gesture (click / key) the first time.
   * Safe to call many times: every caller shares one start, so music can never play twice.
   */
  start(): Promise<void> {
    if (this.playing) return Promise.resolve();
    this.starting ??= (async () => {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx ??= new Ctx();
      const resumed = this.ctx.resume(); // resume inside the gesture for Safari
      if (!this.gain) {
        this.gain = this.ctx.createGain();
        this.gain.gain.value = this.muted ? 0 : this.volume;
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 1024;
        this.analyser.smoothingTimeConstant = 0.78;
        this.freq = new Uint8Array(this.analyser.frequencyBinCount);
        this.wave = new Uint8Array(this.analyser.fftSize);
        this.analyser.connect(this.gain);
        this.gain.connect(this.ctx.destination);
      }
      await resumed;
      // if the silent clock was running (intro already going), join in at the same spot
      await this.play(this.index, 0, this.clock);
    })().catch((err) => { console.warn('[audio] start failed', err); }).finally(() => { this.starting = undefined; });
    return this.starting;
  }

  /** True if this browser already lets the page make sound without a click. */
  canAutoplay() {
    try {
      const nav = navigator as any;
      if (nav.getAutoplayPolicy) return nav.getAutoplayPolicy('audiocontext') === 'allowed';
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx ??= new Ctx();
      return this.ctx.state === 'running';
    } catch { return false; }
  }

  /** Run the beat clock without sound (intro keeps time; music joins on the first click). */
  startClock() {
    if (this.playing || this.clock) return;
    this.clock = true;
    this.vStart = performance.now() / 1000;
    this.lastBeat = -1;
  }

  /** Start the music on the first click / key anywhere (browsers block sound before that). */
  armUnlock() {
    const go = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('[data-mute], [data-toggle], [data-next], [data-prev]')) return;
      removeEventListener('pointerdown', go, true);
      removeEventListener('keydown', go, true);
      this.start();
    };
    addEventListener('pointerdown', go, true);
    addEventListener('keydown', go, true);
  }

  /** Play a playlist entry (stops whatever is playing). `at` = seconds into the song. */
  async play(i: number, at = 0, join = false) {
    if (!this.ctx || !this.analyser) { this.index = i; return this.start(); }
    const my = ++this.token;
    const t = playlist[(i + playlist.length) % playlist.length];
    if (this.ctx.state === 'suspended') await this.ctx.resume(); // e.g. after pause
    this.setPaused(false);
    const buf = await this.decode(t);
    if (!buf || my !== this.token) return;
    if (join && this.clock) at = this.elapsed + 0.05; // measured after decoding, so the music lands exactly on the clock
    if (this.src) { this.src.onended = null; try { this.src.stop(); } catch {} this.src.disconnect(); }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const loop = t.loop ?? false; // tracks play once; when one ends the next starts (wrapping back to Intro)
    src.loop = loop;
    let pos = Math.min(at, buf.duration - 0.01);
    if (loop) {
      const ls = (src.loopStart = t.loopStart ?? 0);
      const le = (src.loopEnd = Math.min(t.loopEnd ?? buf.duration, buf.duration));
      if (at > le) pos = ls + ((at - ls) % (le - ls));
    }
    src.onended = () => { if (this.src === src) this.play(this.index + 1); };
    src.connect(this.analyser);
    this.src = src;
    this.track = t;
    this.index = playlist.indexOf(t);
    this.duration = buf.duration;
    const when = this.ctx.currentTime + 0.05;
    this.startedAt = when - at; // keeps `elapsed` continuous when joining a running clock
    this.lastBeat = at ? Math.floor(((at - (t.offset ?? 0)) * t.bpm) / 60) : -1;
    this.clock = false;
    src.start(when, pos);
    if (this.gain) { this.gain.gain.cancelScheduledValues(when); this.gain.gain.setValueAtTime(this.muted ? 0 : this.volume, when); }
    const first = !this.playing;
    this.playing = true;
    flag('playing', true);
    window.dispatchEvent(new CustomEvent('hz:track', { detail: { index: this.index, track: t } }));
    if (first) window.dispatchEvent(new CustomEvent('hz:audio-start'));
  }

  private setPaused(p: boolean) {
    this.paused = p;
    flag('paused', p);
    window.dispatchEvent(new CustomEvent('hz:paused', { detail: p }));
  }

  /**
   * Pause: silence immediately (gain → 0), then freeze the audio clock so the beat visuals hold too.
   * Resume does the reverse. Both are safe to call repeatedly.
   */
  async pause() {
    if (!this.ctx || !this.playing || this.paused) return;
    this.setPaused(true);
    const t = this.ctx.currentTime;
    this.gain?.gain.cancelScheduledValues(t);
    this.gain?.gain.setTargetAtTime(0, t, 0.015);
    await new Promise((r) => setTimeout(r, 80));
    if (this.paused && this.ctx.state === 'running') await this.ctx.suspend();
  }
  async resume() {
    if (!this.ctx || !this.playing) return this.start();
    if (!this.paused && this.ctx.state === 'running') return;
    this.setPaused(false);
    await this.ctx.resume();
    const t = this.ctx.currentTime;
    this.gain?.gain.cancelScheduledValues(t);
    this.gain?.gain.setTargetAtTime(this.muted ? 0 : this.volume, t, 0.03);
  }
  toggle() { return this.paused || !this.playing ? this.resume() : this.pause(); }
  next() { return this.play(this.index + 1); }
  /** like most players: restart the song if we're more than 3s in, otherwise go back one */
  prev() { return this.play(this.elapsed > 3 ? this.index : this.index - 1); }

  /** Fade out and stop (used while the replay's loading screen is up). */
  stop() {
    if (!this.ctx || !this.src || !this.gain) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.setPaused(false);
    ++this.token;
    const src = this.src;
    this.src = undefined;
    src.onended = null;
    const t = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setTargetAtTime(0, t, 0.06);
    try { src.stop(t + 0.3); } catch {}
    this.playing = false;
    flag('playing', false);
  }

  /** Back to the theme, from the top (used by the intro replay). */
  restart() { this.clock = false; return this.play(0); }

  /** seconds since the current track started (keeps counting through loops) */
  get elapsed() {
    if (this.ctx && this.playing) return this.ctx.currentTime - this.startedAt;
    if (this.clock) return performance.now() / 1000 - this.vStart;
    return 0;
  }
  /** continuous beat counter for the current track */
  get beat() { return ((this.elapsed - (this.track.offset ?? 0)) * this.track.bpm) / 60; }
  /** 0..1 through the song (or through its loop once it is looping) */
  get loopProgress() {
    const t = this.elapsed, d = this.duration || 1;
    if (!this.track.loop) return Math.min(1, t / d);
    const ls = this.track.loopStart ?? 0, le = Math.min(this.track.loopEnd ?? d, d);
    if (t < ls) return t / le;
    return (ls + ((t - ls) % (le - ls))) / le;
  }

  setMuted(m: boolean) {
    this.muted = m;
    flag('muted-on', m);
    if (this.gain && this.ctx && !this.paused) this.gain.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  onBeat(f: BeatFn) { this.beatFns.add(f); return () => this.beatFns.delete(f); }
  onFrame(f: FrameFn) { this.frameFns.add(f); return () => this.frameFns.delete(f); }
}

declare global { interface Window { __hz?: Engine } }
export const engine: Engine = (window.__hz ??= new Engine());

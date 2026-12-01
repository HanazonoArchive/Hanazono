"""Render the demo theme: 150 BPM, 4-bar build + 16-bar drop (loop region = drop)."""
import numpy as np, sys
from scipy.signal import butter, lfilter, lfilter_zi

SR = 44100
BPM = 180
BEAT = SR * 60 / BPM
BAR = BEAT * 4
BUILD, DROP = 4, 16
N = int(BAR * (BUILD + DROP))
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)

def at(beat): return int(round(beat * BEAT))
def add(sig, start, gain=1.0, pan=0.0):
    if start >= N: return
    end = min(N, start + len(sig)); sig = sig[:end - start]
    L[start:end] += sig * gain * (1 - max(0, pan)); R[start:end] += sig * gain * (1 + min(0, pan))
def note(m): return 440.0 * 2 ** ((m - 69) / 12)

def kick():
    t = np.arange(int(.38 * SR)) / SR
    f = 45 + 115 * np.exp(-t / .03)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t / .16)
    s[:200] += rng.uniform(-1, 1, 200) * np.linspace(.6, 0, 200)
    return np.tanh(s * 2.4)

def noise_hit(d, lo, hi, tau):
    n = int(d * SR); t = np.arange(n) / SR
    b, a = butter(2, [lo / (SR / 2), min(hi, SR / 2 - 100) / (SR / 2)], 'band')
    return lfilter(b, a, rng.uniform(-1, 1, n)) * np.exp(-t / tau)

def clap():
    s = noise_hit(.25, 900, 3500, .07)
    for k in (1, 2):
        o = int(k * .011 * SR); h = noise_hit(.25, 900, 3500, .02)[: len(s) - o]; s[o:o + len(h)] += h
    return s * 1.4

def saw(freq, n, phase=0.0):
    p = (phase + np.arange(n) * freq / SR) % 1.0
    return 2 * p - 1

def supersaw(m, n):
    out = np.zeros(n)
    for d in (-.19, -.11, -.04, 0, .05, .12, .2):
        out += saw(note(m + d * .5), n, rng.random())
    return out / 7

def sweep_lp(x, f0, f1, block=512):
    y = np.zeros_like(x); zi = None
    for i in range(0, len(x), block):
        k = i / len(x); fc = f0 * (f1 / f0) ** k
        b, a = butter(2, fc / (SR / 2))
        if zi is None: zi = lfilter_zi(b, a) * 0
        y[i:i + block], zi = lfilter(b, a, x[i:i + block], zi=zi)
    return y

# chord progression Am F C G (midi)
prog = [[57, 60, 64, 69], [53, 57, 60, 65], [55, 60, 64, 67], [55, 59, 62, 67]]
roots = [45, 41, 48, 43]

# sidechain envelope (kick on every beat)
side = np.ones(N)
for b in range((BUILD + DROP) * 4):
    s = at(b); t = np.arange(min(int(BEAT), N - s)) / SR
    side[s:s + len(t)] = 1 - .85 * np.exp(-t / .09)

K, C = kick(), clap()
for bar in range(BUILD + DROP):
    drop = bar >= BUILD
    for q in range(4):
        add(K, at(bar * 4 + q), .95)
    if drop:
        for q in (1, 3): add(C, at(bar * 4 + q), .55)
        for e in range(4):
            add(noise_hit(.12, 7000, 16000, .035), at(bar * 4 + e + .5), .35, .3)
        for s16 in range(16):
            if s16 % 2: add(noise_hit(.05, 9000, 18000, .012), at(bar * 4 + s16 / 4), .14, -.3)
    else:
        if bar >= 2:  # snare roll build
            div = 4 if bar == 2 else 8 if bar == 3 else 4
            steps = 16 if bar == 3 else 8
            for k in range(steps):
                g = .15 + .45 * (k / steps) * (bar - 1) / 2
                add(noise_hit(.1, 1200, 5000, .04), at(bar * 4 + k * 4 / steps), g)

# chords
chord_bus = np.zeros(N)
for bar in range(BUILD + DROP):
    ch = prog[bar % 4]; s = at(bar * 4); n = int(BAR)
    seg = sum(supersaw(m, n) for m in ch + [ch[0] + 12]) / 3
    chord_bus[s:s + n] += seg[: N - s]
build_end = at(BUILD * 4)
chord_out = np.concatenate([sweep_lp(chord_bus[:build_end], 300, 5000), sweep_lp(chord_bus[build_end:], 6500, 6500)])
chord_out *= side * np.concatenate([np.linspace(.25, .55, build_end), np.full(N - build_end, .55)])
L += chord_out; R += np.roll(chord_out, 220)  # haas width

# bass (offbeats) + arp (drop only)
for bar in range(BUILD, BUILD + DROP):
    r = roots[bar % 4]
    for q in range(4):
        n = int(BEAT / 2); t = np.arange(n) / SR
        b = (saw(note(r), n) * .6 + np.sin(2 * np.pi * note(r - 12) * t)) * np.exp(-t / .12)
        add(sweep_lp(b, 1400, 250), at(bar * 4 + q + .5), .45)
    ch = prog[bar % 4]; pat = [0, 1, 2, 3, 4, 3, 2, 1]
    tones = ch + [ch[0] + 12]
    for s16 in range(16):
        m = tones[pat[s16 % 8]] + 12 + (12 if s16 >= 8 and bar % 2 else 0)
        n = int(.16 * SR); t = np.arange(n) / SR
        p = (np.sign(np.sin(2 * np.pi * note(m) * t)) * .5 + saw(note(m + .07), n) * .5) * np.exp(-t / .045)
        st = at(bar * 4 + s16 / 4); pan = .35 if s16 % 2 else -.35
        add(p, st, .13, pan)
        add(p, st + int(BEAT * .75), .05, -pan)  # echo

# riser into drop
n = int(BAR * 2); t = np.arange(n) / SR
riser = sweep_lp(rng.uniform(-1, 1, n), 400, 12000) * np.linspace(0, .35, n)
add(riser, at((BUILD - 2) * 4))

mix = np.stack([L, R], 1)
mix = np.tanh(mix * 1.1) * .89
from scipy.io import wavfile
wavfile.write(sys.argv[1], SR, (mix * 32767).astype(np.int16))
print('seconds', N / SR, 'loopStart', BUILD * 4 * 60 / BPM, 'loopEnd', N / SR)

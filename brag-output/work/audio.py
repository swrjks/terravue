"""Ambient score for the TERRAVUE video: pad + drone + sparse plucks, UI ticks and swells in the same room."""
import json
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile

SR = 48000
ev = json.load(open('events.json'))
D = ev['duration']
N = int(D * SR) + SR
t = np.arange(N) / SR
rng = np.random.default_rng(7)
hz = lambda m: 440.0 * 2 ** ((m - 69) / 12)

def lp(x, f, order=2):
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)
def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)

# ---------------- pad ----------------
CHORDS = [
    [50, 57, 61, 64, 66],   # Dmaj9
    [47, 54, 57, 61, 62],   # Bm9
    [43, 50, 54, 57, 59],   # Gmaj7
    [45, 52, 54, 59, 62],   # A6sus
]
HOP, LEN = 8.0, 11.5
pad = np.zeros((N, 2))
bass = np.zeros(N)
k = 0
start = -1.5
while start < D:
    notes = CHORDS[k % 4]
    i0 = max(0, int(start * SR)); i1 = min(N, int((start + LEN) * SR))
    if i1 > i0:
        tt = t[i0:i1] - start
        env = np.sin(np.pi * np.clip(tt / LEN, 0, 1)) ** 1.6
        for j, m in enumerate(notes):
            f = hz(m)
            for ch, det in ((0, -1), (1, 1)):
                v = np.zeros(len(tt))
                for c in (-5, 0, 5):
                    ff = f * 2 ** ((c + det * 2) / 1200)
                    ph = rng.uniform(0, 2 * np.pi)
                    v += np.sin(2 * np.pi * ff * tt + ph) + 0.22 * np.sin(4 * np.pi * ff * tt + ph) + 0.06 * np.sin(6 * np.pi * ff * tt + ph)
                lfo = 0.8 + 0.2 * np.sin(2 * np.pi * (0.07 + 0.02 * j) * tt + j)
                pad[i0:i1, ch] += v * env * lfo * (0.9 if j else 1.0)
        f0 = hz(notes[0] - 12)
        bass[i0:i1] += (np.sin(2 * np.pi * f0 * tt) + 0.15 * np.sin(4 * np.pi * f0 * tt)) * env
    start += HOP
    k += 1
pad = np.stack([lp(pad[:, 0], 2200), lp(pad[:, 1], 2200)], 1)
pad /= np.abs(pad).max()
bass /= np.abs(bass).max()

# ---------------- plucks ----------------
plk = np.zeros((N, 2))
BPM = 76
step = 60 / BPM / 2
TONES = [[74, 78, 81, 85, 86], [74, 78, 81, 83, 85], [74, 78, 79, 81, 83], [76, 78, 81, 83, 86]]
tt0 = 5.0
last = None
while tt0 < D - 5:
    chord = int((tt0 + 1.5) // HOP) % 4
    if rng.random() < 0.38:
        choices = [m for m in TONES[chord] if m != last]
        m = choices[rng.integers(len(choices))]
        last = m
        f = hz(m)
        i0 = int(tt0 * SR); L = int(1.8 * SR)
        tt = np.arange(L) / SR
        env = (1 - np.exp(-tt / 0.006)) * np.exp(-tt / 0.45)
        v = (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt) * np.exp(-tt / 0.15)) * env
        pan = rng.uniform(0.3, 0.7)
        vel = rng.uniform(0.55, 1.0)
        seg = slice(i0, min(N, i0 + L))
        n = seg.stop - seg.start
        plk[seg, 0] += v[:n] * (1 - pan) * vel
        plk[seg, 1] += v[:n] * pan * vel
    tt0 += step
plk = np.stack([lp(plk[:, 0], 3500), lp(plk[:, 1], 3500)], 1)
plk /= np.abs(plk).max() + 1e-9

# ---------------- air ----------------
air = np.stack([bp(rng.standard_normal(N), 3000, 7000), bp(rng.standard_normal(N), 3000, 7000)], 1)
air /= np.abs(air).max()
air *= (0.6 + 0.4 * np.sin(2 * np.pi * 0.05 * t))[:, None]

# ---------------- UI ticks, swells, chimes ----------------
fx = np.zeros((N, 2))
for e in ev['events']:
    i0 = int(e['t'] * SR)
    if e['type'] == 'click':
        L = int(0.12 * SR); tt = np.arange(L) / SR
        f = hz(86)  # D6, in key
        v = np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.018) * 0.8 + lp(rng.standard_normal(L), 4000) * np.exp(-tt / 0.004) * 0.25
        v = lp(v, 5000)
        n = min(L, N - i0)
        fx[i0:i0 + n] += v[:n, None] * 0.5
    elif e['type'] in ('dip', 'intro', 'outro'):
        # soft filtered-noise swell centred on the dip
        L = int(2.2 * SR); tt = np.arange(L) / SR
        s0 = max(0, i0 - int(0.9 * SR))
        env = np.sin(np.pi * tt / 2.2) ** 3
        v = np.stack([bp(rng.standard_normal(L), 220, 1400, 4), bp(rng.standard_normal(L), 220, 1400, 4)], 1) * env[:, None]
        v /= np.abs(v).max()
        n = min(L, N - s0)
        fx[s0:s0 + n] += v[:n] * (0.11 if e['type'] == 'dip' else 0.07)
        if e['type'] in ('intro', 'outro'):
            L2 = int(4 * SR); tt2 = np.arange(L2) / SR
            bell = sum(a * np.sin(2 * np.pi * hz(m) * tt2) * np.exp(-tt2 / d) for m, a, d in ((74, 0.6, 1.6), (81, 0.4, 1.3), (86, 0.25, 0.9)))
            bell *= (1 - np.exp(-tt2 / 0.01))
            s1 = i0 + int((0.25 if e['type'] == 'intro' else 0.15) * SR)
            n = min(L2, N - s1)
            fx[s1:s1 + n] += bell[:n, None] * 0.35

# ---------------- mix + room ----------------
dry = pad * 0.42 + bass[:, None] * 0.2 + plk * 0.17 + air * 0.012 + fx * 0.5
L = int(3.8 * SR); tt = np.arange(L) / SR
ir = np.stack([lp(rng.standard_normal(L), 5000) * np.exp(-tt / 0.9), lp(rng.standard_normal(L), 5000) * np.exp(-tt / 0.9)], 1)
ir[: int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))[:, None]
ir /= np.sqrt((ir ** 2).sum(0))
wet = np.stack([fftconvolve(dry[:, 0], ir[:, 0])[:N], fftconvolve(dry[:, 1], ir[:, 1])[:N]], 1)
mix = dry * 0.72 + wet * 0.55

# gentle high-pass on the bus and fades
mix = np.stack([sosfilt(butter(2, 35, 'high', fs=SR, output='sos'), mix[:, c]) for c in range(2)], 1)
n_out = int(D * SR)
mix = mix[:n_out]
fade_in = np.clip(np.arange(n_out) / (1.5 * SR), 0, 1)
fade_out = np.clip((D - np.arange(n_out) / SR) / 3.0, 0, 1)
mix *= (fade_in * fade_out ** 1.5)[:, None]
mix /= np.abs(mix).max()
mix *= 10 ** (-3 / 20)
wavfile.write('score.wav', SR, (mix * 32767).astype(np.int16))
print('ok', D)

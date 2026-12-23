"""Original 120 bpm bed for the roast video, so every cut lands on a beat. Usage: make_music.py out.wav"""
import sys, wave
import numpy as np
SR, D, B = 48000, 25.0, 0.5
n = int(SR * D); mix = np.zeros((n, 2)); rng = np.random.default_rng(4)
def put(x, t, g=1.0, pan=0.0):
    i = int(t * SR)
    if i >= n: return
    x = x[: n - i]
    mix[i:i + len(x), 0] += x * g * np.cos((pan + 1) * np.pi / 4)
    mix[i:i + len(x), 1] += x * g * np.sin((pan + 1) * np.pi / 4)
def T(d): return np.arange(int(d * SR)) / SR
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def kick():
    t = T(.28); return np.sin(2 * np.pi * np.cumsum(48 + 120 * np.exp(-t * 34)) / SR) * np.exp(-t * 13)
def hp(x): return np.diff(x, prepend=0)
def clap():
    t = T(.2); e = sum(np.where(t >= o, np.exp(-(t - o) * 60), 0) for o in (0, .011, .022)) + np.exp(-t * 22) * .5
    return hp(rng.standard_normal(len(t))) * e * .35
def hat(d=.05):
    t = T(d); return hp(hp(rng.standard_normal(len(t)))) * np.exp(-t * 80) * .2
def bass(m, d):
    t = T(d); f = hz(m)
    x = sum(np.sin(2 * np.pi * f * k * t) / k * np.exp(-t * k * 3.2) for k in range(1, 7))
    return np.tanh(1.5 * x) * np.exp(-t * 3) * np.minimum(1, (d - t) * 60)
def pluck(m):
    t = T(.45); f = hz(m)
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 9) + .35 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 28)) * np.minimum(1, t * 900)
# one bar = 2 s. Am, F, C, G style loop with a cheeky off-beat bass.
roots = [45, 41, 48, 43]; chords = [(69, 72, 76), (69, 72, 77), (67, 72, 76), (67, 71, 74)]
steps = [(0, 0), (.75, 0), (1.5, 12), (2, 0), (2.75, 7), (3.5, 10)]
mel = [0, None, 2, 1, None, 2, None, 1]
def quiet(t): return 13.0 <= t < 14.0
for bar in range(13):
    t0 = bar * 2.0; r = roots[bar % 4] - 12; c = chords[bar % 4]
    for s, o in steps:
        t = t0 + s * B
        if t < 24 and not quiet(t): put(bass(r + 12 + o, .3), t, .30)
    for k in range(8):
        t = t0 + k * .25
        if t >= 24 or quiet(t): continue
        if k % 2: put(hat(), t, .5, .25)
        if t >= 3.5 and mel[k] is not None: put(pluck(c[mel[k]] + 12), t, .17, -.3 if k % 4 else .3)
        if k in (1, 3, 6):
            for m in c: put(pluck(m), t, .10, .1)
    for b in range(4):
        t = t0 + b * B
        if t >= 24 or quiet(t): continue
        put(kick(), t, .5)
        if b % 2: put(clap(), t, .8)
for k in range(16): put(clap(), 13 + k / 16, .12 + .035 * k)          # drum roll into the card
for t, g in ((14.0, .9), (24.0, .9)):
    put(kick(), t, g); put(clap(), t, g)
    for m in (57, 64, 69, 72, 76): put(pluck(m) , t, .3)
    put(bass(33, .9), t, .5)
for ch in (0, 1):                                                    # soften the top end so peaks stay low after encoding
    F = np.fft.rfft(mix[:, ch]); fr = np.fft.rfftfreq(n, 1 / SR)
    mix[:, ch] = np.fft.irfft(F / np.sqrt(1 + (fr / 7000) ** 4), n)
mix = np.tanh(mix * 2.4) * .6
w = wave.open(sys.argv[1], "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((mix * 32767).astype("<i2").tobytes()); w.close()

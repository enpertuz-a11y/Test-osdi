"""Original soundtrack and sound design, synthesised from the same timeline as the picture."""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve
import acting as A

SR = 48000
N = int(A.DUR * SR)
r = np.random.default_rng(4)
bus = {k: np.zeros((N + SR * 4, 2)) for k in ('music', 'pad', 'fx', 'amb')}
BEAT = .75


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def put(b, t, x, g=1., pan=0.):
    i = int(t * SR)
    a = (pan + 1) * np.pi / 4
    n = min(len(x), len(bus[b]) - i)
    bus[b][i:i + n] += g * x[:n, None] * np.array([np.cos(a), np.sin(a)]) * 1.2


def tt(d):
    return np.arange(int(d * SR)) / SR


def filt(x, f, kind='low', o=2):
    return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x, axis=0)


def box(m, v=1.):
    """Music box / celesta."""
    t = tt(2.6); f = hz(m)
    x = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * d) for k, a, d in ((1, 1, 2.1), (2.0, .30, 3.6), (3.01, .16, 6), (5.41, .13, 13), (8.9, .05, 24)))
    return v * x * np.minimum(1, t * 900) * .30


def keys(m, v=1.):
    """Soft felt piano."""
    t = tt(3.2); f = hz(m)
    x = sum(np.exp(-k * .85) * np.sin(2 * np.pi * f * k * np.sqrt(1 + .0004 * k * k) * t) * np.exp(-t * (1.0 + .55 * k)) for k in range(1, 8))
    x += filt(r.normal(size=len(t)), 900) * np.exp(-t * 55) * .25
    return v * x * np.minimum(1, t * 260) * .8


def strings(m, d, v=1., att=.9, rel=1.2, bright=1900):
    t = tt(d + rel); out = np.zeros((len(t), 2)); f = hz(m)
    for det, ch in ((-.07, 0), (.05, 1), (.0, 0), (-.03, 1), (.09, 0), (-.10, 1)):
        vib = .0022 * np.sin(2 * np.pi * (4.7 + det * 4) * t + det * 40) * np.minimum(1, t / 1.2)
        ph = 2 * np.pi * np.cumsum(f * 2 ** (det / 12) * (1 + vib)) / SR
        saw = sum(np.sin(k * ph + det * 90 * k) / k for k in range(1, 13) if k * f < 9000)
        out[:, ch] += saw
    env = np.minimum(1, t / att) ** 1.5 * np.clip((d + rel - t) / rel, 0, 1) ** 1.5
    return filt(out, bright) * env[:, None] * v * .10


def padput(t, x, g=1.):
    i = int(t * SR); n = min(len(x), len(bus['pad']) - i)
    bus['pad'][i:i + n] += g * x[:n]


def bell(f, d=2.5, v=1.):
    t = tt(d)
    return v * sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * q) for k, a, q in ((1, .6, 2), (2.76, .4, 3.4), (5.4, .25, 5.5), (8.93, .12, 9))) * np.minimum(1, t * 2000)


def sweep(d, f0, f1, q=1.6, shape=1.):
    """Band-passed noise whoosh, block-wise moving filter."""
    n = int(d * SR); x = r.normal(size=n); out = np.zeros(n)
    t = np.arange(n) / SR; B = 1024; w = np.hanning(2 * B)
    for i in range(0, n - 2 * B, B):
        u = (i / n) ** shape; f = f0 * (f1 / f0) ** u
        out[i:i + 2 * B] += w * sosfilt(butter(2, [f / q, min(f * q, 22000)], 'band', fs=SR, output='sos'), x[i:i + 2 * B])
    return out


def boing(f0, f1, d=.2, v=1.):
    t = tt(d); u = t / d
    f = f0 + (f1 - f0) * u ** .6
    return v * np.sin(2 * np.pi * np.cumsum(f) / SR + .5 * np.sin(2 * np.pi * np.cumsum(f * 2) / SR)) * np.sin(np.pi * u) ** .6


def thud(v=1., f=95):
    t = tt(.35)
    x = np.sin(2 * np.pi * (f * t + 1.6 * (1 - np.exp(-t * 38)))) * np.exp(-t * 17)
    g = filt(r.normal(size=len(t)), [500, 3800], 'band') * np.exp(-t * 30) * .5     # grass
    return v * (x + g)


def voice(notes, d=.16, v=1., vib=0.):
    """Pip: a little hummed vowel. notes = [(midi)] glided through."""
    n = len(notes); t = tt(d * n)
    p = np.interp(t / d, np.arange(n) + .3, notes)
    ph = 2 * np.pi * np.cumsum(hz(p + vib * np.sin(2 * np.pi * 7 * t))) / SR
    x = sum(np.sin(k * ph) / k ** 1.1 * (1 / (1 + ((hz(p) * k - 950) / 420) ** 2) + .5 / (1 + ((hz(p) * k - 2500) / 500) ** 2) + .12) for k in range(1, 10))
    e = np.minimum(1, t * 40) * np.clip((d * n - t) * 14, 0, 1)
    return v * x * e


# ------------------------------------------------------------- harmony: F major, one chord per bar (3 s)
CH = {0: (41, 57, 60, 64), 3: (46, 58, 62, 65), 6: (38, 57, 60, 65), 9: (46, 58, 62, 69), 12: (43, 58, 62, 65),
      15: (41, 57, 60, 65), 16.5: (43, 58, 62, 65), 18: (46, 58, 65, 70), 19.5: (48, 60, 64, 67), 21.75: (41, 60, 65, 69), 24: (46, 62, 65, 69), 25.5: (48, 60, 64, 70), 27: (41, 57, 60, 67)}
ts = sorted(CH) + [30]
for a, b in zip(ts, ts[1:]):
    big = 18 <= a < 24
    for m in CH[a][1:]:
        padput(a, strings(m, b - a, .62 if a < 6 else .75 if not big else 1.25, .35 if a in (18, 21.75) else .9, bright=1500 if not big else 3400))
        if big:
            padput(a, strings(m + 12, b - a, .6, .3, bright=4500))
    padput(a, strings(CH[a][0], b - a, .9 if not big else 1.3, .5, bright=700))
    put('music', a, keys(CH[a][0], .5))

# melody (beat, note, velocity): music box, doubled by piano when the sky opens
E8 = BEAT / 2
mel = [(.75, 72, .6), (1.125, 77, .6), (1.5, 76, .7), (2.25, 72, .5),
       (6.75, 65, .5), (7.5, 69, .55), (8.25, 72, .6), (9.0, 74, .5), (9.375, 72, .5), (9.75, 69, .5),
       (12.0, 77, .9), (12.1, 81, .7), (12.375, 82, .7), (12.75, 81, .8), (13.5, 74, .55), (13.875, 70, .5), (14.4, 77, .7), (14.625, 82, .8),
       (15.0, 72, .6), (15.375, 77, .6), (15.75, 81, .7), (16.125, 77, .6), (16.5, 74, .65), (16.875, 82, .75),
       (19.5, 79, .8), (19.875, 76, .7), (20.25, 79, .8), (20.625, 84, .9), (21.0, 83, .8), (21.375, 84, .8),
       (21.75, 89, 1.), (22.5, 88, .7), (22.875, 84, .7), (23.25, 81, .6),
       (24.0, 81, .6), (24.375, 82, .55), (24.75, 86, .6), (25.5, 84, .6), (25.875, 82, .5), (26.25, 79, .55),
       (27.0, 77, .7), (27.375, 84, .55), (28.5, 89, .6)]
for t, m, v in mel:
    put('music', t, box(m, v), .85, .15)
    if t >= 19.5:
        put('music', t, keys(m - 12, v * .6), .8, -.15)
for i, t in enumerate(np.arange(18.0, 24, E8 / 2)):       # harp arpeggio while the star flies
    c = CH[max(k for k in CH if k <= t + 1e-6)]
    seq = [c[1], c[2], c[3], c[1] + 12, c[2] + 12, c[3] + 12, c[2] + 12, c[1] + 12]
    put('music', t, keys(seq[i % 8] + 12 * (t > 19.4), .24), .9, .5 * np.sin(i))
for i, t in enumerate(np.arange(24.0, 28.4, E8)):
    c = CH[max(k for k in CH if k <= t + 1e-6)]
    put('music', t, keys([c[1], c[2], c[3], c[2]][i % 4] + 12, .16), .8, -.3)

# ------------------------------------------------------------- effects, all placed from the acting timeline
x = sweep(A.IMPACT - A.METEOR_IN + .25, 5200, 700, 1.7)
t = np.arange(len(x)) / len(x)
i0 = int(A.METEOR_IN * SR)
pan = np.interp(t, [0, 1], [-.4, .75]); a = (pan + 1) * np.pi / 4
bus['fx'][i0:i0 + len(x)] += (x * (t ** 1.6) * (1 - t ** 14) * .9)[:, None] * np.c_[np.cos(a), np.sin(a)]
for k in range(18):
    put('fx', A.METEOR_IN + k * .08, bell(3600 - 110 * k + r.uniform(-90, 90), .5, .03), 1, -.4 + k * .06)
t = tt(1.8)
put('fx', A.IMPACT, np.sin(2 * np.pi * (46 * t + 3 * (1 - np.exp(-t * 14)))) * np.exp(-t * 3.4) * .95 + filt(r.normal(size=len(t)), 420) * np.exp(-t * 5) * 1.3, .8, .45)
for k in range(14):
    put('fx', A.IMPACT + .03 + k * .045, bell(r.choice([1397, 1760, 2093, 2637, 3520]), 1.2, .06 * (1 - k / 16)), 1, r.uniform(.1, .8))
hops = [((3.92, 4.27), .34, -.3), ((5.02, 5.42), .42, -.1), ((5.58, 5.98), .42, .3)] + [(h, .45, -.5 + .25 * i) for i, h in enumerate(A.HOPS_B)] + \
       [(A.HOPS_C[0], .26, -.2), ((15.75, 16.125), .2, 0), ((16.5, 16.875), .2, 0), ((28.1, 28.45), .24, -.15)]
for (a, b), h, p in hops:
    put('fx', a, boing(260, 260 + 700 * h, .17, .16), 1, p)
    put('fx', b, thud(.34 + .3 * h), 1, p)
put('fx', 2.45, voice([72, 79], .17, .11), 1, -.2)                 # ooh
put('fx', 3.9, voice([80, 86, 78], .08, .12), 1, -.25)             # eep!
put('fx', 9.35, voice([69, 68, 74], .13, .10), 1, -.2)             # hm?
put('fx', A.POKE, boing(900, 420, .13, .22), 1, .1); put('fx', A.POKE, box(84, .5), .8, .1)
for k, m in enumerate((77, 81, 84, 89, 93)):
    put('fx', A.WAKE - .12 + k * .035, bell(hz(m + 12), 1.8, .085), 1, .25)
put('fx', 12.08, voice([76, 84, 88], .10, .12), 1, -.2)            # wow
put('fx', 13.4, voice([88, 86, 81], .17, .045), 1, .25)            # star sighs
put('fx', 14.42, voice([79, 86], .09, .11), 1, -.2)                # ah-ha
put('fx', 17.05, voice([60, 61, 62, 64, 66, 68], .15, .085, .5), 1, 0)   # strain
x = sweep(.95, 260, 2400, 1.5); put('fx', 17.03, x * np.linspace(0, 1, len(x)) ** 2 * (np.arange(len(x)) < len(x) - 2600), .30)
t = tt(1.6)
put('fx', A.LAUNCH, boing(170, 1050, .34, .42)); put('fx', A.LAUNCH, thud(.9, 70))
x = sweep(1.6, 700, 6500, 1.8); put('fx', A.LAUNCH, x * np.exp(-np.arange(len(x)) / SR * 1.9) * np.minimum(1, np.arange(len(x)) / 900) * np.linspace(1, 0, len(x)) ** .7, .85)
put('fx', 18.05, voice([84, 91, 93, 91], .12, .11), 1, 0)          # wheee
put('fx', 18.85, thud(.55), 1, 0)
for k, q in enumerate(np.linspace(19.5, 21.6, 40)):
    put('fx', q, bell(r.choice([1397, 1568, 1760, 2093, 2349, 2794, 3136]), .9, .032), 1, np.sin(k * .4) * .7)
for m, g in ((77, .16), (84, .13), (89, .13), (93, .11), (96, .09), (101, .06)):
    put('fx', A.ARRIVE, bell(hz(m), 4., g), 1.2, r.uniform(-.5, .5))
t = tt(2.4); put('fx', A.ARRIVE, np.sin(2 * np.pi * 43.65 * t) * np.exp(-t * 2) * np.minimum(1, t * 200), .55)
for k in range(46):                                                # the ripple through the sky
    q = 21.85 + 1.9 * (k / 46) ** .8
    put('fx', q, bell(hz(r.choice([89, 93, 96, 98, 101, 105])), 1.1, .035 * (1 - k / 60)), 1, r.uniform(-.95, .95))
put('fx', 26.2, voice([76, 81], .13, .07), 1, -.2); put('fx', 28.62, voice([79, 84], .14, .08), 1, -.15)
for q in (27.0, 27.375, 28.5):
    put('fx', q, bell(hz(101), 2., .06), 1, .1); put('fx', q + .06, bell(hz(108), 1.6, .035), 1, .2)

# ambience: breeze and crickets, absent up in the sky
t = np.arange(N) / SR
wind = filt(filt(r.normal(size=(N, 2)), 480), 90, 'high') * (.5 + .3 * np.sin(t * .9) + .2 * np.sin(t * 2.3 + 1))[:, None]
ground = np.interp(t, [0, 18.4, 19.4, 23.9, 24.3, 30], [1, 1, .25, .25, 1, 1])
bus['amb'][:N] += wind * .10 * ground[:, None]
for f, rate, p, g in ((4300, 2.1, -.7, .010), (4750, 1.7, .8, .008), (3900, 2.6, .3, .005)):
    chirp = np.sin(2 * np.pi * f * t) * (np.sin(2 * np.pi * 27 * t) > 0) * (((t * rate) % 1) < .34)
    hush = np.interp(t, [0, 2.2, 3.7, 5.5, 7, 30], [1, 1, 0, 0, 1, 1])
    a = (p + 1) * np.pi / 4
    bus['amb'][:N] += (filt(chirp, 6500) * g * ground * hush)[:, None] * [np.cos(a), np.sin(a)]

# ------------------------------------------------------------- mix: hall reverb, soft limiter
L = int(3.2 * SR); q = np.arange(L) / SR
ir = filt(r.normal(size=(L, 2)), 5200) * (np.exp(-q * 2.3) * np.minimum(1, q / .02))[:, None]
ir /= np.sqrt((ir ** 2).sum(0))
wet = lambda x: np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], 1)
G = {'music': .62, 'pad': .30, 'fx': .85, 'amb': .9}
SEND = {'music': .30, 'pad': .28, 'fx': .24, 'amb': 0}
dry = sum(G[k] * bus[k] for k in bus)
mix = dry + wet(sum(G[k] * SEND[k] * bus[k] for k in bus))
hold = np.interp(np.arange(len(mix)) / SR, [0, 17.55, 17.9, 17.985, 18.0, 40], [1, 1, .12, .06, 1, 1])     # held breath before the jump
mix = filt(mix * hold[:, None], 28, 'high')[:N]
mix *= np.interp(np.arange(N) / SR, [0, .4, 29.2, 29.98], [0, 1, 1, 0])[:, None]
mix = np.tanh(mix * float(sys.argv[2]) if len(sys.argv) > 2 else mix)
mix *= .84
wavfile.write(sys.argv[1], SR, (mix * 32767).astype(np.int16))
for a, b in zip(A.CUTS, A.CUTS[1:] + [30]):
    s = mix[int(a * SR):int(b * SR)]
    print(f'{a:5.1f}-{b:4.1f}  rms {20 * np.log10(np.sqrt((s ** 2).mean())):6.1f} dB  peak {np.abs(s).max():.2f}')
for k in bus:
    print(k, round(20 * np.log10(np.sqrt((G[k] * bus[k]) ** 2).mean()), 1))

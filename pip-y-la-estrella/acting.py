"""Pip y la estrella: timeline and acting. Every value is a pure function of time (seconds)."""
import math
import numpy as np

FPS, DUR = 24, 30.0
CUTS = [0.0, 6.0, 10.5, 15.0, 19.5, 24.0]
HOME = (0.0, 0.0)
SITE = (5.0, 3.0)
METEOR_IN, IMPACT = 2.25, 3.75
POKE, WAKE, LAUNCH, ARRIVE = 11.25, 12.0, 18.0, 21.75
WAVE = 26.25
HOPS_B = [(6.2, 6.75), (6.95, 7.5), (7.7, 8.25)]
HOPS_C = [(12.375, 12.75)]


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def sm(a, b, t):
    """Smootherstep from a to b."""
    x = clamp((t - a) / (b - a))
    return x * x * x * (x * (6 * x - 15) + 10)


def back(a, b, t, s=1.9):
    """Ease-out with overshoot."""
    x = clamp((t - a) / (b - a)) - 1
    return 1 + (s + 1) * x ** 3 + s * x * x


def bump(a, b, t):
    """0 -> 1 -> 0 across [a, b]."""
    x = clamp((t - a) / (b - a))
    return math.sin(math.pi * x) ** 2


def mix(a, b, k):
    return a + (b - a) * k


def ring(t, t0, amp, freq=3.0, decay=5.0):
    """Damped oscillation after t0."""
    d = t - t0
    return 0.0 if d < 0 else amp * math.exp(-decay * d) * math.cos(2 * math.pi * freq * d)


def wobble(t, seed=0.0):
    return (math.sin(t * 1.3 + seed) + .6 * math.sin(t * 2.17 + seed * 2.1) + .35 * math.sin(t * 3.7 + seed * .7)) / 1.95


def shot(t):
    return max(i for i, c in enumerate(CUTS) if t >= c - 1e-6)


def height(x, y):
    """Terrain height; works on scalars and arrays."""
    r = np.hypot(x, y)
    k = np.clip((r - 13) / 32, 0, 1)
    k = k * k * (3 - 2 * k)
    ridge = 3.2 + 2.2 * np.sin(np.arctan2(y, x) * 5 + 1.2) + 1.3 * np.sin(np.arctan2(y, x) * 11 + r * .08)
    return 1.1 * np.exp(-r ** 2 / 15) + .22 * np.sin(.45 * x + 1) * np.cos(.4 * y) - .5 * np.clip(r / 12, 0, 1) + k * ridge


def hop(t, t0, t1, h):
    """(progress, height, vertical scale delta) for one hop with anticipation, stretch and settle."""
    p = clamp((t - t0) / (t1 - t0))
    z = 4 * h * p * (1 - p)
    s = 0.0
    if t < t0:
        s -= .2 * sm(t0 - .16, t0 - .02, t)
    elif t < t1:
        s += .17 * abs(1 - 2 * p) ** .8 * (1 if p < .5 else .75) - .2 * (1 - sm(t0, t0 + .06, t))
    else:
        s -= ring(t, t1, .26, 2.9, 7.5)
    return p, z, s


BLINKS = [.9, 1.75, 4.35, 5.05, 7.6, 9.1, 9.35, 10.95, 13.1, 14.2, 15.6, 16.8, 25.0, 28.27, 29.05]


def pip(t):
    i = shot(t)
    P = dict(x=0., y=0., air=0., yaw=0., lean=0., roll=0., s=0., lx=0., ly=0., eye=1., smile=.35, open=0.,
             aL=0., aR=0., fL=0., fR=0., shake=0.)
    P['s'] = .013 * math.sin(t * 2 * math.pi / 2.4)  # breathing
    for b in BLINKS:
        P['eye'] = min(P['eye'], 1 - .94 * bump(b - .09, b + .11, t))

    if i == 0:
        P['yaw'] = math.radians(44)
        P['ly'] = .62 - .25 * sm(3.2, 3.7, t)
        P['lx'] = -.45 + 1.0 * sm(2.35, 3.6, t)
        P['lean'] = -.13 * (1 - sm(3.5, 3.75, t))
        P['roll'] = .05 * wobble(t * .8)
        P['open'] = .9 * sm(2.4, 2.65, t) * (1 - .35 * sm(4.3, 4.6, t))
        P['eye'] *= 1 + .16 * sm(2.35, 2.55, t)
        _, z, s = hop(t, 3.92, 4.27, .34)     # the startle
        P['air'] = z
        P['s'] += s if t > 3.7 else 0
        for k in ('aL', 'aR'):
            P[k] = 1.5 * sm(3.88, 4.02, t) * (1 - sm(4.3, 4.6, t))
        P['yaw'] += math.radians(24) * sm(3.95, 4.25, t)
        P['ly'] -= .3 * sm(4.2, 4.5, t)
        for a, b in ((5.02, 5.42), (5.58, 5.98)):     # off to investigate
            p, z, s = hop(t, a, b, .42)
            P['x'] += 1.45 * p
            P['air'] += z
            if t > a - .2:
                P['s'] += s
        P['lean'] += .14 * sm(4.75, 4.95, t)
    elif i in (1, 2):
        sx, sy = SITE
        x = sx - 4.35
        P['yaw'] = math.radians(50)
        for n, (a, b) in enumerate(HOPS_B):
            p, z, s = hop(t, a, b, (.36, .36, .3)[n])
            x += (1.15, 1.1, .92)[n] * p
            P['air'] += z
            if t > a - .2 and (n == 2 or t < HOPS_B[n + 1][0] - .15):
                P['s'] += s
            P['aL'] += .9 * bump(a, b, t)
            P['aR'] += .9 * bump(a, b, t)
        P['open'] = .55 * (1 - sm(8.8, 9.2, t))
        P['smile'] = .2
        P['ly'] = -.25 - .2 * sm(8.4, 8.9, t)
        P['lx'] = .35
        P['lean'] = .06 + .15 * sm(8.7, 9.2, t)       # leans in, curious
        P['roll'] = .22 * back(9.3, 9.7, t) * sm(9.3, 9.45, t)
        if i == 2:
            P['yaw'] = math.radians(40)
            P['lean'] = .16
            P['roll'] = .2 * (1 - sm(10.7, 11.0, t))
            reach = sm(10.8, 11.05, t)
            jab = bump(11.12, 11.4, t)
            P['aL'] = (.9 * reach + .75 * jab) * (1 - sm(11.6, 11.9, t))
            P['lean'] += .13 * jab
            P['reachL'] = P['aL'] * .5
            jump = back(12.0, 12.25, t) * sm(12.0, 12.1, t)
            P['lean'] -= .33 * jump * (1 - sm(12.9, 13.2, t)) + .02
            P['eye'] *= 1 + .18 * sm(12.0, 12.12, t) * (1 - sm(12.6, 13.0, t))
            P['open'] = .85 * sm(12.0, 12.12, t) * (1 - .3 * sm(13.0, 13.3, t))
            P['smile'] = .2 + .8 * sm(12.2, 12.5, t) - .6 * sm(13.3, 13.6, t) + .6 * sm(14.35, 14.55, t)
            _, z, s = hop(t, *HOPS_C[0], .26)
            P['air'] = z
            if t > 12.2:
                P['s'] += s
            for k in ('aL', 'aR'):
                P[k] += 1.7 * sm(12.36, 12.46, t) * (1 - sm(12.85, 13.1, t))
            up = sm(13.4, 13.75, t) * (1 - sm(14.0, 14.25, t))
            P['ly'] = -.35 + 1.05 * up
            P['lx'] = .4 - .25 * up
            P['lean'] -= .12 * up
            P['open'] *= 1 - .75 * sm(13.4, 13.6, t) * (1 - sm(14.4, 14.55, t))
            P['s'] += ring(t, 14.42, -.12, 3.0, 6.0)    # the idea lands
            P['aL'] += 1.2 * back(14.4, 14.6, t) * sm(14.4, 14.5, t)
        P['x'], P['y'] = x, sy - .12
    elif i == 3:
        P['x'], P['y'] = SITE[0] - 1.0, SITE[1] - .12
        P['yaw'] = math.radians(20)
        P['smile'] = .8
        for a, b in ((15.75, 16.125), (16.5, 16.875)):   # two warm-up bounces
            _, z, s = hop(t, a, b, .2)
            P['air'] += z
            if a - .2 < t < b + .37:
                P['s'] += s * .9
        load = sm(17.0, 17.6, t)
        P['ly'] = .1 + .5 * sm(15.2, 15.6, t) - .35 * load
        P['shake'] = load * (t < LAUNCH) * sm(17.3, 17.9, t)
        P['eye'] *= 1 - .62 * load * (t < LAUNCH)
        P['s'] -= .4 * load if t < LAUNCH else 0
        for k in ('aL', 'aR'):
            P[k] = 1.9 - 1.1 * load if t < LAUNCH else mix(.8, 2.6, sm(18.0, 18.1, t))
        if t >= LAUNCH:
            p = clamp((t - LAUNCH) / .85)
            P['air'] = 4 * 1.25 * p * (1 - p)
            P['s'] += mix(-.4, .3, sm(18.0, 18.07, t)) * (1 - sm(18.1, 18.45, t)) - ring(t, 18.85, .3, 2.8, 6.5)
            P['ly'] = mix(.25, .85, sm(18.0, 18.15, t))
            P['open'] = .9 * sm(18.0, 18.1, t)
        P['fL'] = P['fR'] = 0
    elif i == 4:
        P['x'], P['y'], P['ly'] = SITE[0] - 1.0, SITE[1], .8
    else:
        turn = sm(28.1, 28.45, t)
        P['yaw'] = math.radians(mix(152, 6, turn))
        P['ly'] = mix(.6, .1, turn)
        P['lx'] = -.15 * (1 - turn)
        P['lean'] = -.1 * (1 - turn)
        _, z, s = hop(t, 28.1, 28.45, .24)       # turns round to us
        P['air'] += z
        if t > 27.9:
            P['s'] += s
        P['roll'] = .05 * wobble(t * .9) + .10 * sm(28.6, 29.0, t)
        P['smile'] = 1.
        w = back(25.85, 26.2, t) * sm(25.85, 26.0, t) * (1 - sm(27.7, 28.0, t))
        P['aR'] = 1.75 * w + .42 * w * math.sin(2 * math.pi * (t - WAVE) / .5)
        P['roll'] -= .06 * w * math.sin(2 * math.pi * (t - WAVE) / .5 - .7)
        P['s'] += ring(t, 25.85, .05, 2, 5) if t > 25.85 else 0
        P['reach'] = w
    P['shake'] *= .012 * math.sin(t * 2 * math.pi * 11)
    P['g'] = float(height(P['x'], P['y']))
    return P


SKY_CAM = np.array([5., -4., 15.])
E_SPOT = SKY_CAM + np.array([.35, 8.5, 3.6])
HOME_STAR = np.array([13., 62., 33.])


def star(t):
    """Star character: position, scale, spin, glow, squash, eyes (1 open), gaze, smile."""
    i = shot(t)
    gx, gy = SITE
    g = float(height(gx, gy))
    S = dict(p=np.array([gx, gy, g + .3]), k=1., rx=0., rz=0., spin=0., glow=.0, s=0., eye=0., gy=0., gx=0., smile=.5, tail=0.,
             tdir=np.array([0, 0, 1.]))
    if i == 0:
        a, b = np.array([-3.6, 13., 13.8]), np.array([5.6, 9.0, .1])
        def path(u):
            p = a + (b - a) * u
            p[2] += 2.4 * u * (1 - u)
            return p
        u = (t - METEOR_IN) / (IMPACT - METEOR_IN)
        u = max(0, u) ** 1.25
        S['p'] = path(min(u, 1.0))
        d = path(min(u, 1.) + .01) - path(min(u, 1.) - .01)
        S['tdir'] = -d / np.linalg.norm(d)
        vis = METEOR_IN < t < IMPACT + .04
        S['k'] = .9 if vis else 0.
        S['glow'] = 2.2 if vis else 0.
        S['tail'] = 5.5 * sm(METEOR_IN, METEOR_IN + .4, t) if vis else 0
        S['spin'] = t * 9
    elif i in (1, 2):
        S['rx'], S['spin'], S['rz'] = -.62, .24, .05
        S['p'][2] -= .07
        S['glow'] = .30 + .07 * math.sin(t * 2.1)
        if i == 2:
            w = sm(WAKE - .1, WAKE + .15, t)
            S['s'] = ring(t, POKE, -.2, 3.2, 6) - .16 * bump(11.8, 12.02, t) + ring(t, WAKE, .2, 3, 6)
            S['spin'] = .24 + ring(t, POKE, .16, 2.4, 5) - .24 * w
            S['rx'] = mix(-.62, -.08, back(11.85, 12.2, t) if t > 11.85 else 0)
            S['p'][2] += .1 * w + .3 * 4 * (lambda q: q * (1 - q))(clamp((t - 12.42) / .36))
            sad = sm(13.35, 13.8, t)
            S['glow'] = mix(S['glow'], 1.05, w) - .5 * sad + .55 * sm(14.45, 14.75, t)
            S['eye'] = w * (1 - .95 * bump(12.9, 13.08, t)) * (1 - .95 * bump(14.3, 14.48, t))
            up = sm(13.2, 13.5, t) * (1 - sm(14.05, 14.35, t))
            S['gx'] = -.6 * w + .6 * up
            S['gy'] = .1 * w + .8 * up
            S['smile'] = mix(.3, 1, w) - 1.15 * sad + 1.15 * sm(14.45, 14.7, t)
            S['rx'] -= .2 * up
            S['s'] -= .07 * sad * (1 - sm(14.4, 14.6, t))
            S['s'] += ring(t, 14.45, .1, 3, 6)
    elif i == 3:
        P = pip(t)
        top = P['g'] + P['air'] + .06 + 1.08 * (1 + P['s'])
        S['eye'] = 1 - .95 * bump(16.2, 16.38, t)
        S['smile'] = 1.
        S['gy'] = .5 * sm(16.9, 17.3, t)
        S['glow'] = .85 + .5 * sm(17, 18, t)
        S['rz'] = math.radians(12)
        lag = pip(max(15.0, t - .05))
        S['s'] = .6 * (lag['s'] if t < LAUNCH else 0)
        S['p'] = np.array([P['x'] - .02 + P['shake'] * 1.5, P['y'], top + .27 + .02])
        if t >= LAUNCH:
            d = t - LAUNCH
            base = float(height(P['x'], P['y'])) + 1.4
            S['p'] = np.array([P['x'] + .35 * d * d, P['y'] + .4 * d, base + 5.0 * d + 1.6 * d * d])
            S['s'] = .28 * math.exp(-3 * d)
            S['spin'] = -6.5 * d * d
            S['tail'] = 2.4 * sm(0, .35, d)
            S['tdir'] = np.array([0, 0, -1.])
            S['glow'] = 1.5
    elif i == 4:
        def path(q):
            u = clamp((q - 19.5) / (ARRIVE - 19.5))
            e = 1 - (1 - u) ** 2.2
            r = 2.5 * (1 - e) ** .9
            an = -1.2 + 2 * math.pi * 1.45 * e
            return E_SPOT + np.array([r * math.cos(an), r * .8 * math.sin(an), -4.4 * (1 - e)])
        S['p'] = path(t)
        d = path(t) - path(t - .02)
        sp = np.linalg.norm(d) / .02
        if sp > 1e-3:
            v = -d / np.linalg.norm(d)
            v[1] = abs(v[1]) + .3      # keep the tail behind the face
            S['tdir'] = v / np.linalg.norm(v)
        S['tail'] = min(3.6, .5 * sp) * (1 - sm(21.4, 21.75, t))
        S['spin'] = 2 * math.pi * 1.0 * (1 - sm(19.5, ARRIVE, t))
        S['glow'] = 1.0 + .7 * bump(21.6, 22.5, t)
        S['s'] = -.2 * bump(21.45, 21.78, t) + ring(t, ARRIVE, .24, 2.7, 4.5)
        S['eye'] = 1 - .97 * sm(21.45, 21.6, t) * (1 - sm(21.75, 21.85, t))
        S['smile'] = 1.
        S['k'] = 1.75 + .4 * (back(21.7, 22.0, t) if t > 21.7 else 0)
        go = sm(22.7, 24.0, t) ** 1.3
        S['p'] = S['p'] + (HOME_STAR - S['p']) * go * .55
        S['glow'] += .4 * go
    else:
        S['p'] = HOME_STAR.copy()
        S['k'] = 7.6 * (1 + .03 * math.sin(t * 3))
        S['eye'] = 1
        S['smile'] = 1
        S['glow'] = 1.35
        for q in (27.0, 27.375, 28.5):       # winks back
            S['glow'] += 1.8 * math.exp(-6 * (t - q)) if t > q else 0
            S['k'] *= 1 + (.3 * math.exp(-6 * (t - q)) if t > q else 0)
    return S


def camera(t):
    """(position, target, focal mm, f-stop)"""
    i = shot(t)
    n = np.array([wobble(t * .7, 1), wobble(t * .6, 5), wobble(t * .8, 9)]) * .02
    gx, gy = SITE
    g = float(height(gx, gy))
    if i == 0:
        k = sm(-1.5, 7.5, t)
        pos = np.array([mix(1.0, .7, k), mix(-8.8, -6.6, k), mix(1.75, 1.6, k)])
        tgt = np.array([mix(1.35, 1.5, k), 0, mix(2.75, 2.15, k)])
        q = ring(t, IMPACT, .05, 7, 5)
        return pos + n, tgt + n * .5 + np.array([0, 0, q]), 33, 1.6
    if i == 1:
        k = sm(5.5, 11, t)
        return (np.array([gx + mix(.5, .1, k), gy - mix(4.3, 3.4, k), g + mix(1.0, .95, k)]) + n,
                np.array([gx - mix(.95, .62, k), gy, g + mix(.78, .58, k)]) + n, 40, 1.4)
    if i == 2:
        k = sm(10, 15.5, t)
        return (np.array([gx - mix(.15, .5, k), gy - mix(3.2, 3.0, k), g + mix(1.12, 1.02, k)]) + n * .6,
                np.array([gx - .56, gy, g + mix(.60, .72, k)]) + n * .6, 32, 1.6)
    if i == 3:
        k = sm(14.5, 18, t)
        s = star(t)['p'][2]
        up = sm(17.98, 18.7, t)
        base = float(height(gx - 1, gy))
        z = mix(base + 1.06, s - .1, up)
        squeeze = sm(17.0, 17.9, t)
        return (np.array([gx - .75, gy - mix(4.6, 4.1, k) + .35 * -squeeze, base + mix(1.5, 1.25, k)]) + n,
                np.array([gx - 1.0, gy, z]) + n, mix(38, 28, up), 2.0)
    if i == 4:
        s = star(min(t, 22.7))['p']
        k = sm(19.5, 21.75, t)
        aim = SKY_CAM + np.array([.1, 8.5, 2.7])
        aim = aim + (s - aim) * np.array([.12, .3, .3])
        back_ = .9 * sm(21.6, 23.5, t)
        go = sm(22.7, 24.0, t)
        aim = aim + np.array([.5, 0, .2]) * go
        return SKY_CAM + np.array([0, .6 * k - back_, 0]) + n * 2, aim + n, 36, 2.0
    k = sm(23, 31, t)
    pos = np.array([-.35, mix(-3.9, -5.6, k), mix(1.5, 1.35, k)])
    return pos + n, np.array([mix(.75, 1.0, k), 0, mix(2.35, 2.9, k)]) + n, 30, 2.4

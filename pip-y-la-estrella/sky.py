"""Analytic night sky at output resolution: gradient, milky way, stars with twinkle and ripple, moon."""
import os
import numpy as np
from scipy.ndimage import map_coordinates
import acting as A

STOPS = ([0, .10, .24, .5, 1], np.array([(.030, .062, .135), (.052, .085, .175), (.028, .048, .135), (.010, .018, .070), (.004, .007, .034)]) * 1.15)
MOON = np.array([-22, 78, 30.]) / np.linalg.norm([-22, 78, 30.])
MOON_R = .031
AIM = np.array([.04, .92, .39])
TEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'milky.npy')


def fbm(p, seed, octaves, warp=None):
    r = np.random.default_rng(seed)
    out, amp = 0, .5
    for o in range(octaves):
        lat = r.random((24, 24, 24))
        q = (p * 2 ** o * 1.9 + 50.3 + o * 3.7)
        out = out + amp * map_coordinates(lat, q.reshape(-1, 3).T, order=3 if o < 2 else 1, mode='grid-wrap').reshape(p.shape[:-1])
        amp *= .55
    return out / (1 - .55 ** octaves) * .9


def build_tex():
    el, az = np.meshgrid(np.linspace(-.3, 1.55, 900), np.linspace(-2.4, 2.4, 2400), indexing='ij')
    d = np.stack([np.cos(el) * np.sin(az), np.cos(el) * np.cos(az), np.sin(el)], -1)
    w = fbm(d * 1.4, 5, 3)[..., None]
    n, dust = fbm(d * 2.3 + w * .9, 1, 7), fbm(d * 2.9 - w * .8, 2, 7)
    ax = np.array([.80, -.18, .55]); ax = ax / np.linalg.norm(ax)
    s = d @ ax - .30
    band = np.exp(-s * s * 20)
    lane = np.exp(-(s + .05 * (n - .5)) ** 2 * 260)
    m = band * np.clip((n - .30) / .38, 0, 1.4) * (1 - .8 * lane * np.clip((dust - .30) / .25, 0, 1))
    np.save(TEX, m.astype(np.float32))


def basis(t):
    p, g, foc, _ = A.camera(t)
    f = g - p; f = f / np.linalg.norm(f)
    r = np.cross(f, [0, 0, 1.]); r /= np.linalg.norm(r)
    return r, np.cross(r, f), f, foc / 18.0


_r = np.random.default_rng(21)
_d = _r.normal(size=(24000, 3)); _d /= np.linalg.norm(_d, axis=1, keepdims=True)
_d = _d[(_d[:, 2] > -.02) & (_d[:, 1] > -.35) & (_d @ MOON < .9988)]
_n = len(_d)
_mag = .10 * (1 - _r.random(_n)) ** -.95          # many faint, few bright
_mag = np.minimum(_mag, 6.5)
_w = _r.random((_n, 1))
_tint = np.where(_w > .78, [[1, .76, .5]], np.where(_w > .4, [[1, .97, .92]], [[.62, .78, 1.]]))
_ph, _sp = _r.uniform(0, 6.28, _n), _r.uniform(2, 6, _n)
_dst = np.arccos(np.clip(_d @ (AIM / np.linalg.norm(AIM)), -1, 1))


def sky(t, w, h):
    R, U, F, k = basis(t)
    asp = h / w
    x = (np.arange(w) + .5) / w * 2 - 1
    y = -((np.arange(h) + .5) / h * 2 - 1) * asp
    d = F + (x[None, :, None] * R + y[:, None, None] * U) / k
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    z = np.maximum(d[..., 2], 0)
    img = np.stack([np.interp(z, STOPS[0], STOPS[1][:, c]) for c in range(3)], -1).astype(np.float32)
    tex = np.load(TEX, mmap_mode='r')
    el, az = np.arcsin(d[..., 2]), np.arctan2(d[..., 0], d[..., 1])
    m = map_coordinates(tex, [(el + .3) / 1.85 * 899, (az + 2.4) / 4.8 * 2399], order=1, mode='nearest')
    m *= np.clip(z * 4 + .1, 0, 1)
    img += m[..., None] * np.array([.125, .085, .21]) + (m[..., None] ** 3) * np.array([.09, .05, .05])
    # stars, integrated over the open shutter
    wave = (t - A.ARRIVE) * .62
    lit = 1 + 6 * np.exp(-((_dst - wave) / .10) ** 2) if A.ARRIVE < t < 24 else np.ones(_n)
    mag = _mag * lit * (.72 + .28 * np.sin(t * _sp + _ph)) * np.clip(_d[:, 2] * 7 + .15, 0, 1)
    S = w / 1920
    layer = np.zeros_like(img)
    end = min(t + .5 / A.FPS, max(c for c in A.CUTS + [A.DUR] if c <= t + 1e-6) + 99)
    f0, f1 = basis(t)[2], basis(t + .5 / A.FPS)[2]
    travel = np.arccos(np.clip(f0 @ f1, -1, 1)) * basis(t)[3] * w / 2
    nsub = int(np.clip(np.ceil(travel / (1.3 * max(S, .55))), 1, 70))      # sub-steps closer than a star's width
    for q in range(nsub):
        R, U, F, k = basis(t + (end - t) * q / nsub)
        f = _d @ F
        ok = f > .2
        px = ((_d[ok] @ R) / f[ok] * k * .5 + .5) * w - .5
        py = (.5 - (_d[ok] @ U) / f[ok] * k * .5 / asp) * h - .5
        c = _tint[ok] * mag[ok][:, None] / nsub
        rad = (.55 + .42 * np.sqrt(_mag[ok])) * max(S, .55)
        ix, iy = np.round(px).astype(int), np.round(py).astype(int)
        for oy in range(-6, 7):
            for ox in range(-6, 7):
                jx, jy = ix + ox, iy + oy
                g = (jx >= 0) & (jx < w) & (jy >= 0) & (jy < h)
                a = np.exp(-((jx - px) ** 2 + (jy - py) ** 2) / (2 * rad ** 2))
                np.add.at(layer, (jy[g], jx[g]), (c * a[:, None])[g])
    img += layer
    # moon
    c = d @ MOON
    ang = np.arccos(np.clip(c, -1, 1))
    img += (np.exp(-ang / .055) * .17 + np.exp(-ang / .2) * .035)[..., None] * np.array([1, .86, .66])
    box = ang < MOON_R * 1.1
    if box.any():
        dd = d[box]
        mu, mv = dd @ np.cross(MOON, [0, 0, 1]) / MOON_R, dd @ np.array([0, -.36, .93]) / MOON_R
        rr = ang[box] / MOON_R
        n = fbm(np.stack([mu, mv, np.zeros_like(mu)], -1) * .8, 9, 5)
        v = (1.35 - .55 * np.clip((n - .40) / .22, 0, 1)) * (1 - .22 * rr ** 3)
        cov = np.clip((1 - rr) * MOON_R * k * w / 2 + .5, 0, 1)[:, None]
        img[box] = img[box] * (1 - cov) + cov * v[:, None] * np.array([1, .90, .72])
    return img.astype(np.float32)


if not os.path.exists(TEX):
    build_tex()

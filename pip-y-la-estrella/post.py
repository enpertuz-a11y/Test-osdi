"""Grade: bloom, filmic curve, vignette, grain, title.  usage: post.py in out frame|all"""
import glob, os, sys
import numpy as np, OpenEXR
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, zoom
import acting as A
from sky import sky

OUT_W = int(os.environ.get('OUT_W', 1920))
HERE = os.path.dirname(os.path.abspath(__file__))


def load(p):
    with OpenEXR.File(p) as f:
        ch = f.channels()
        return np.nan_to_num(ch['RGBA'].pixels.astype(np.float32))


def bloom(x):
    h, w, _ = x.shape
    l = x.max(-1, keepdims=True)
    b = x * np.minimum(np.maximum(l - .8, 0) / np.maximum(l, 1e-4), 1)
    out = np.zeros_like(x)
    for sig, k in ((.0022, .30), (.008, .22), (.025, .15), (.07, .10)):
        ds = max(1, int(sig * w / 4))
        hh, ww = h // ds, w // ds
        s = b[:hh * ds, :ww * ds].reshape(hh, ds, ww, ds, 3).mean((1, 3))
        s = gaussian_filter(s, (sig * w / ds, sig * w / ds, 0), mode='constant')
        s = np.asarray([np.asarray(Image.fromarray(s[..., c]).resize((w, h), Image.BICUBIC)) for c in range(3)]).transpose(1, 2, 0)
        out += k * s
    return x + out


def tone(x):
    """ACES-style fit with a little highlight desaturation."""
    x = x * EXPOSURE
    l = x.max(-1, keepdims=True)
    x = x + (l - x) * np.clip((l - 1.2) / 9, 0, .75)
    a, b, c, d, e = 2.51, .03, 2.43, .59, .14
    return np.clip((x * (a * x + b)) / (x * (c * x + d) + e), 0, 1)


EXPOSURE = 1.9
AXES = [600, 100]


def title(img, t):
    k = A.sm(26.6, 27.8, t)
    if k <= 0:
        return img
    h, w, _ = img.shape
    S = w / 1920
    L = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(L)
    f = ImageFont.truetype(f'{HERE}/title.ttf', int(116 * S))
    f.set_variation_by_axes(AXES)
    y = h * .13 + 14 * S * (1 - k)
    for n, line in enumerate(('Pip y la', 'estrella')):
        d.text((w * .60, y + n * 116 * S), line, font=f, fill=255)
    m = np.asarray(L, np.float32)[..., None] / 255 * k
    glow = gaussian_filter(m, (16 * S, 16 * S, 0)) * .5
    col = np.array([1, .93, .78])
    img = img + glow * np.array([1, .62, .25]) * (1 - img)
    return img * (1 - m) + col * m


def clean_alpha(x, sharp):
    """The denoiser skips alpha: guided filter (guide = denoised luminance) removes its sampling noise."""
    a = np.clip(x[..., 3], 0, 1)
    l = x[..., :3].mean(-1)
    # defocused shots: saturating guide, so near-black trees still separate from empty sky
    # sharp shots: linear guide (premultiplied luminance is proportional to coverage), small radius
    g = l if sharp else l / (l + .012)
    f = a
    for s in ((1.5,) if sharp else (3.5, 1.6)):
        s = s * x.shape[1] / 1280
        B = lambda v: gaussian_filter(v, s)
        mg, ma = B(g), B(f)
        k = (B(g * f) - mg * ma) / (B(g * g) - mg * mg + (2e-3 * mg * mg + 1e-9 if sharp else 1e-4))
        f = np.clip(B(k) * g + B(ma - k * mg), 0, 1)
    y = x.copy()
    y[..., 3] = np.clip((f - .02) / .95, 0, 1)
    return y


def upscale(x, w, h):
    if x.shape[1] == w:
        return x
    # resize in log space so highlights do not ring
    y = np.log1p(np.maximum(x, 0) * 8)
    y = np.stack([np.asarray(Image.fromarray(y[..., c]).resize((w, h), Image.LANCZOS)) for c in range(x.shape[2])], -1)
    return np.maximum(np.expm1(y) / 8, 0)


def grade(x, t, f):
    h, w, _ = x.shape
    y = tone(bloom(x))
    y = np.where(y <= .0031308, 12.92 * y, 1.055 * np.maximum(y, 1e-6) ** (1 / 2.4) - .055)
    yy, xx = np.mgrid[-1:1:h * 1j, -1:1:w * 1j]
    y = y * (1 - .26 * np.clip(xx ** 2 * .7 + yy ** 2 * .6, 0, 1.3) ** 1.5)[..., None]
    y = title(y, t)
    g = np.random.default_rng(f).normal(0, 1, (h, w, 1)).astype(np.float32)
    y = y + g * .010 * (1 - .5 * y)
    y = y * A.sm(0, .9, t) * (1 - A.sm(29.35, 29.95, t))
    return (np.clip(y, 0, 1) * 255 + np.random.default_rng(f + 9999).random((h, w, 1))).clip(0, 255).astype(np.uint8)


def one(a):
    i, o = a
    f = int(os.path.basename(i)[:4])
    x, t = load(i), f / A.FPS
    w = OUT_W
    x = upscale(clean_alpha(x, A.shot(t) not in (1, 2, 3)), w, w * 9 // 16)
    x = x[..., :3] + sky(t, w, w * 9 // 16) * (1 - np.clip(x[..., 3:], 0, 1))
    Image.fromarray(grade(x, t, f)).save(o)


if __name__ == '__main__':
    from multiprocessing import Pool
    src, dst = sys.argv[1:3]
    os.makedirs(dst, exist_ok=True)
    jobs = [(p, f'{dst}/{os.path.basename(p)[:4]}.png') for p in sorted(glob.glob(src + '/????.exr'))]
    with Pool(4) as p:
        p.map(one, jobs)

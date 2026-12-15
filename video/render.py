"""Render the 30 s Demodex Instagram Reel (1080x1920, 30 fps) frame by frame.

Usage: python3 render.py WORKDIR OUT.mp4 [--preview t1,t2,...]
WORKDIR must contain segs.json (narration timing) and voz.wav.
"""
import json, math, subprocess, sys, os
from multiprocessing import Pool
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS, DUR = 1080, 1920, 30, 30.0
WORK = sys.argv[1]
SEGS = json.load(open(os.path.join(WORK, "segs.json"), encoding="utf-8"))

FD = "/usr/share/fonts/opentype/inter/"
def F(w, s): return ImageFont.truetype(FD + f"Inter-{w}.otf", s)
F_CAP = F("ExtraBold", 54)
F_CHIP = F("Bold", 46)
F_H1 = F("Black", 120)
F_H2 = F("ExtraBold", 72)
F_BODY = F("SemiBold", 50)
F_TAG = F("Bold", 34)

NAVY1, NAVY2 = (9, 30, 46), (16, 58, 79)
WHITE = (255, 255, 255)
CORAL = (255, 107, 91)
MINT = (61, 220, 151)
SAND = (232, 211, 176)
SAND_D = (176, 146, 100)
SKIN = (240, 182, 160)
SKIN_D = (200, 120, 105)

# ---------- helpers ----------
def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def prog(t, t0, d): return clamp((t - t0) / d)
def ease_out(x): return 1 - (1 - x) ** 3
def ease_back(x, s=1.7):
    x -= 1
    return x * x * ((s + 1) * x + s) + 1

def seg_time(i, keyword):
    """Approximate moment the narrator says `keyword` in segment i."""
    s = SEGS[i]
    pos = s["text"].find(keyword)
    return s["start"] + s["dur"] * pos / len(s["text"])

def scene_bounds(i):
    t0 = SEGS[i]["start"] - 0.25 if i else 0.0
    t1 = SEGS[i + 1]["start"] - 0.25 if i + 1 < len(SEGS) else DUR + 1
    return t0, t1

def paste_alpha(base, layer, xy, alpha):
    if alpha <= 0: return
    if alpha < 1:
        a = layer.getchannel("A").point(lambda v: int(v * alpha))
        layer = layer.copy(); layer.putalpha(a)
    base.alpha_composite(layer, (int(xy[0]), int(xy[1])))

def text_layer(text, font, fill, stroke=0, stroke_fill=None):
    l, t, r, b = font.getbbox(text, stroke_width=stroke)
    im = Image.new("RGBA", (r - l + 4, b - t + 4), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((2 - l, 2 - t), text, font=font, fill=fill,
                            stroke_width=stroke, stroke_fill=stroke_fill)
    return im

def put_text(base, text, font, cx, cy, fill=WHITE, alpha=1.0, scale=1.0, dy=0):
    im = text_layer(text, font, fill)
    if scale != 1.0 and scale > 0.01:
        im = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.LANCZOS)
    paste_alpha(base, im, (cx - im.width / 2, cy - im.height / 2 + dy), alpha)

def pill(text, font, fg, bg, outline=None, padx=40, pady=22):
    tl = text_layer(text, font, fg)
    w, h = tl.width + 2 * padx, tl.height + 2 * pady
    ss = 3
    im = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w * ss - 1, h * ss - 1), radius=h * ss // 2, fill=bg,
                        outline=outline, width=4 * ss if outline else 0)
    im = im.resize((w, h), Image.LANCZOS)
    im.alpha_composite(tl, (padx, pady))
    return im

# ---------- background ----------
_BG = Image.new("RGBA", (W, H))
_d = ImageDraw.Draw(_BG)
for y in range(H):
    k = y / H
    _d.line([(0, y), (W, y)], fill=tuple(int(NAVY1[c] + (NAVY2[c] - NAVY1[c]) * k) for c in range(3)) + (255,))
BOKEH = [(180, 420, 160, 0.13, 0.7), (900, 300, 120, 0.10, 1.1), (820, 1250, 220, 0.08, 0.5),
         (140, 1500, 140, 0.09, 0.9), (560, 860, 300, 0.05, 0.3)]

def background(t):
    im = _BG.copy()
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    for x, y, r, a, sp in BOKEH:
        xx = x + 40 * math.sin(t * sp); yy = y + 30 * math.cos(t * sp * 0.8)
        d.ellipse((xx - r, yy - r, xx + r, yy + r), fill=(120, 200, 230, int(255 * a)))
    lay = lay.filter(ImageFilter.GaussianBlur(40))
    im.alpha_composite(lay)
    return im

# ---------- illustrations (drawn at SS x then downscaled for antialiasing) ----------
SS = 2

def eye_layer(w, red=0.0, crust=0.0, open_=1.0, t=0.0, look=0.0):
    """Stylised eye. red: 0..1 irritation, crust: 0..1 lash-base debris."""
    W2, H2 = int(w * 1.25) * SS, int(w * 0.95) * SS
    im = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = W2 / 2, H2 * 0.58
    ew, eh = w * SS, w * 0.30 * SS * open_
    up, lo = [], []
    for k in range(61):
        u = k / 60
        x = cx - ew / 2 + ew * u
        up.append((x, cy - eh * math.sin(math.pi * u)))
        lo.append((x, cy + eh * 0.75 * math.sin(math.pi * u)))
    almond = up + lo[::-1]
    sclera = (255, int(255 - 70 * red), int(255 - 80 * red))
    # lid / skin halo
    d.polygon([(x, y - 18 * SS) if y < cy else (x, y + 14 * SS) for x, y in almond],
              fill=(int(220 + 30 * red), int(170 - 40 * red), int(150 - 40 * red), 255))
    mask = Image.new("L", (W2, H2), 0)
    ImageDraw.Draw(mask).polygon(almond, fill=255)
    inner = Image.new("RGBA", (W2, H2), sclera + (255,))
    di = ImageDraw.Draw(inner)
    if red > 0:
        for k, (a0, ln) in enumerate([(0.15, 0.22), (0.2, 0.18), (0.8, 0.2), (0.85, 0.16), (0.12, 0.12), (0.9, 0.13)]):
            x0 = cx - ew / 2 + ew * (0.04 if a0 < 0.5 else 0.96)
            y0 = cy + (k % 3 - 1) * eh * 0.35
            pts = [(x0, y0)]
            for s in range(5):
                dirx = 1 if a0 < 0.5 else -1
                pts.append((pts[-1][0] + dirx * ew * ln / 5, pts[-1][1] + math.sin(s * 1.7 + k) * 7 * SS))
            di.line(pts, fill=(215, 40, 50, int(220 * red)), width=int(3 * SS))
    ir = eh * 0.95
    ix = cx + look * ew * 0.12
    di.ellipse((ix - ir, cy - ir, ix + ir, cy + ir), fill=(46, 120, 150, 255))
    di.ellipse((ix - ir * 0.72, cy - ir * 0.72, ix + ir * 0.72, cy + ir * 0.72), fill=(30, 90, 115, 255))
    di.ellipse((ix - ir * 0.42, cy - ir * 0.42, ix + ir * 0.42, cy + ir * 0.42), fill=(10, 18, 24, 255))
    di.ellipse((ix + ir * 0.12, cy - ir * 0.5, ix + ir * 0.42, cy - ir * 0.2), fill=(255, 255, 255, 230))
    im.paste(inner, (0, 0), mask)
    d.line(up, fill=(70, 40, 35, 255), width=7 * SS, joint="curve")
    d.line(lo, fill=(150, 90, 80, 255), width=3 * SS, joint="curve")
    # lashes
    for k in range(4, 58, 3):
        x, y = up[k]
        u = k / 60
        nx, ny = -math.cos(math.pi * u) * 0.9, -1.0
        n = math.hypot(nx, ny); nx, ny = nx / n, ny / n
        L = (38 + 14 * math.sin(math.pi * u)) * SS
        d.line([(x, y), (x + nx * L * 0.6 + nx * 4, y + ny * L * 0.6), (x + nx * L + (nx * 18 * SS), y + ny * L - 6 * SS)],
               fill=(35, 22, 20, 255), width=int(4 * SS), joint="curve")
        if crust > 0 and k % 6 == 1:
            r = 7 * SS * crust
            d.ellipse((x + nx * 9 * SS - r, y + ny * 9 * SS - r * 1.4, x + nx * 9 * SS + r, y + ny * 9 * SS + r * 1.4),
                      fill=SAND + (255,), outline=SAND_D + (255,), width=SS)
    return im.resize((W2 // SS, H2 // SS), Image.LANCZOS)

def mite_r(u, L):
    if u < 0.4:
        sm = clamp(u / 0.2); sm = sm * sm * (3 - 2 * sm)
        return L * (0.05 + 0.055 * sm)
    return L * (0.105 - 0.07 * ((u - 0.4) / 0.6) ** 1.2)

def draw_mite(d, x, y, L, ang, t, s=SS, alpha=255):
    """Demodex-like mite: elongated striated body, 4 short leg pairs near the head."""
    ca, sa = math.cos(ang), math.sin(ang)
    def P(u, v):  # u along body (0 head .. 1 tail), v across
        return (x + (u * L) * ca - v * sa, y + (u * L) * sa + v * ca)
    wig = math.sin(t * 6) * 0.06
    # legs
    for k in range(4):
        u = 0.12 + k * 0.075
        for side in (-1, 1):
            r0 = P(u, side * L * 0.075)
            r1 = P(u - 0.04 + wig * side, side * L * 0.14)
            d.line([r0, r1], fill=SAND_D + (alpha,), width=int(3.5 * s))
    pts_top, pts_bot = [], []
    for k in range(41):
        u = k / 40
        r = mite_r(u, L)
        bend = math.sin(u * 3 + t * 3) * L * 0.015 * u
        pts_top.append(P(u, -r + bend)); pts_bot.append(P(u, r + bend))
    d.polygon(pts_top + pts_bot[::-1], fill=SAND + (alpha,), outline=SAND_D + (alpha,), width=int(2.5 * s))
    tx, ty = P(1.0, math.sin(3 + t * 3) * L * 0.015)
    rt = mite_r(1.0, L)
    d.ellipse((tx - rt, ty - rt, tx + rt, ty + rt), fill=SAND + (alpha,), outline=SAND_D + (alpha,), width=int(2.5 * s))
    d.line([pts_top[-2], pts_top[-1]], fill=SAND + (alpha,), width=int(3 * s))
    d.line([pts_bot[-2], pts_bot[-1]], fill=SAND + (alpha,), width=int(3 * s))
    for k in range(12):  # striations on the tail
        u = 0.46 + k * 0.042
        r = mite_r(u, L)
        d.line([P(u, -r * 0.85), P(u + 0.01, r * 0.85)], fill=SAND_D + (int(alpha * 0.7),), width=int(1.6 * s))
    hx, hy = P(0.02, 0)
    d.ellipse((hx - L * 0.035, hy - L * 0.035, hx + L * 0.035, hy + L * 0.035), fill=SAND_D + (alpha,))

def mite_layer(L, ang, t, size):
    im = Image.new("RGBA", (size * SS, size * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = size * SS / 2
    draw_mite(d, c - math.cos(ang) * L * SS / 2, c - math.sin(ang) * L * SS / 2, L * SS, ang, t)
    return im.resize((size, size), Image.LANCZOS)

def follicle_layer(t, n_mites=3, grow=1.0):
    w, h = 820, 860
    im = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    S = SS
    skin_top = 300 * S
    d.rounded_rectangle((20 * S, skin_top, (w - 20) * S, (h - 20) * S), radius=60 * S, fill=SKIN + (255,))
    d.rounded_rectangle((20 * S, skin_top, (w - 20) * S, skin_top + 26 * S), radius=12 * S, fill=(250, 205, 185, 255))
    cx = w / 2 * S
    # follicle canal
    fw, fb = 120 * S, skin_top + 430 * S
    d.rounded_rectangle((cx - fw / 2, skin_top - 6 * S, cx + fw / 2, fb), radius=fw / 2, fill=SKIN_D + (255,))
    d.rounded_rectangle((cx - fw / 2 + 14 * S, skin_top - 6 * S, cx + fw / 2 - 14 * S, fb - 14 * S), radius=fw / 2, fill=(225, 150, 135, 255))
    d.ellipse((cx - 50 * S, fb - 120 * S, cx + 50 * S, fb - 20 * S), fill=(90, 55, 45, 255))  # bulb
    # lash shaft
    d.line([(cx, fb - 70 * S), (cx, skin_top), (cx + 70 * S, 40 * S)], fill=(45, 28, 24, 255), width=26 * S, joint="curve")
    # collarette (cylindrical dandruff) around lash base
    d.rounded_rectangle((cx - 30 * S, skin_top - 70 * S, cx + 34 * S, skin_top - 8 * S), radius=14 * S,
                        fill=SAND + (int(235 * clamp(grow * 2 - 1)),), outline=SAND_D + (int(255 * clamp(grow * 2 - 1)),), width=2 * S)
    # mites inside follicle, heads down
    for k in range(n_mites):
        a = clamp(grow * 3 - k)
        if a <= 0: continue
        side = (-1, 1, 0)[k % 3]
        mx = cx + side * 40 * S + math.sin(t * 2 + k) * 3 * S
        my = fb - 150 * S - k * 40 * S
        ml = Image.new("RGBA", im.size, (0, 0, 0, 0))
        draw_mite(ImageDraw.Draw(ml), mx, my + (1 - a) * 40 * S, 175 * S, -math.pi / 2 + side * 0.08, t + k, s=S)
        if a < 1: ml.putalpha(ml.getchannel("A").point(lambda v: int(v * a)))
        im.alpha_composite(ml)
    return im.resize((w, h), Image.LANCZOS)

def check_layer(p, size=360):
    S = 3
    im = Image.new("RGBA", (size * S, size * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    pad = 12 * S
    d.ellipse((pad, pad, size * S - pad, size * S - pad), fill=MINT + (int(255 * clamp(p * 2)),))
    q = clamp(p * 2 - 0.6)
    a, b, c = (size * S * 0.28, size * S * 0.52), (size * S * 0.44, size * S * 0.68), (size * S * 0.74, size * S * 0.36)
    if q > 0:
        k1 = clamp(q * 2)
        p1 = (a[0] + (b[0] - a[0]) * k1, a[1] + (b[1] - a[1]) * k1)
        pts = [a, p1]
        if q > 0.5:
            k2 = clamp(q * 2 - 1)
            pts.append((b[0] + (c[0] - b[0]) * k2, b[1] + (c[1] - b[1]) * k2))
        d.line(pts, fill=WHITE, width=34 * S, joint="curve")
        for pt in (pts[0], pts[-1]):
            d.ellipse((pt[0] - 17 * S, pt[1] - 17 * S, pt[0] + 17 * S, pt[1] + 17 * S), fill=WHITE)
    return im.resize((size, size), Image.LANCZOS)

def ring_layer(size, color, width):
    S = 3
    im = Image.new("RGBA", (size * S, size * S), (0, 0, 0, 0))
    ImageDraw.Draw(im).ellipse((width * S, width * S, (size - width) * S, (size - width) * S), outline=color, width=width * S)
    return im.resize((size, size), Image.LANCZOS)

# cache static-ish layers
_CACHE = {}
def cached(key, fn):
    if key not in _CACHE: _CACHE[key] = fn()
    return _CACHE[key]

# ---------- captions ----------
def caption_chunks():
    out = []
    for s in SEGS:
        words = s["text"].split()
        chunks, cur = [], []
        for w_ in words:
            cur.append(w_)
            if len(" ".join(cur)) > 18 or w_.endswith((",", ".", ":", "?", "!")):
                chunks.append(" ".join(cur)); cur = []
        if cur: chunks.append(" ".join(cur))
        total = sum(len(c) + 1 for c in chunks)
        t = s["start"]
        for c in chunks:
            d_ = s["dur"] * (len(c) + 1) / total
            out.append((t, t + d_, c)); t += d_
    return out
CAPS = caption_chunks()

def draw_caption(im, t):
    for i, (a, b, c) in enumerate(CAPS):
        nxt = CAPS[i + 1][0] if i + 1 < len(CAPS) else b + 0.6
        if a <= t < max(b, min(nxt, b + 0.3)):
            p = ease_back(prog(t, a, 0.18), 2.2)
            lay = pill(c, F_CAP, WHITE, (0, 0, 0, 150), padx=34, pady=18)
            s = 0.85 + 0.15 * p
            lay = lay.resize((int(lay.width * s), int(lay.height * s)), Image.LANCZOS)
            paste_alpha(im, lay, (W / 2 - lay.width / 2, 1470 - lay.height / 2), clamp(p * 1.5))
            return

# ---------- scenes ----------
def scene_alpha(t, i):
    t0, t1 = scene_bounds(i)
    if t < t0 or t >= t1: return 0.0
    fin = 1.0 if i == 0 else clamp((t - t0) / 0.2)
    return fin * clamp((t1 - t) / 0.18)

def scene1(im, t, A):
    t0, _ = scene_bounds(0)
    e = cached("eye_red", lambda: eye_layer(700, red=0.85, crust=1.0))
    p = ease_out(prog(t, t0, 0.6))
    blink = 1.0
    bt = (t - 1.9) % 100
    if 0 < bt < 0.25: blink = abs(bt - 0.125) / 0.125
    eye = e if blink > 0.97 else eye_layer(700, red=0.85, crust=1.0, open_=max(0.08, blink))
    paste_alpha(im, eye, (W / 2 - eye.width / 2, 640 - eye.height / 2 + (1 - p) * 60), A * p)
    put_text(im, "¿Te pasa esto?", F_H2, W / 2, 300, alpha=A * ease_out(prog(t, t0 + 0.1, 0.5)))
    chips = [("Comezón en párpados", "comezón", 1010), ("Ojos rojos", "ojos rojos", 1130), ("Costras en pestañas", "costras", 1250)]
    for label, kw, y in chips:
        ts = seg_time(0, kw) - 0.1
        q = prog(t, ts, 0.35)
        if q <= 0: continue
        lay = cached("chip" + label, lambda: pill(label, F_CHIP, WHITE, (255, 107, 91, 60), outline=CORAL + (255,)))
        x = W / 2 - lay.width / 2 + (1 - ease_back(q)) * 120
        paste_alpha(im, lay, (x, y - lay.height / 2), A * clamp(q * 2))

def scene2(im, t, A):
    t0, _ = scene_bounds(1)
    q = prog(t, t0, 0.5)
    s = ease_back(q, 2.0)
    ring = cached("ring", lambda: ring_layer(620, CORAL + (255,), 14))
    rs = ring.resize((max(1, int(620 * s)), max(1, int(620 * s))), Image.LANCZOS) if s > 0.02 else None
    if rs: paste_alpha(im, rs, (W / 2 - rs.width / 2, 640 - rs.height / 2), A)
    m = mite_layer(470, -0.6 + 0.08 * math.sin(t * 1.5), t, 600)
    paste_alpha(im, m, (W / 2 - 300, 640 - 300), A * clamp(q * 1.6))
    put_text(im, "¿Demodex?", F_H1, W / 2, 1110, fill=CORAL, alpha=A * clamp(q * 2), scale=0.6 + 0.4 * s)
    put_text(im, "Visto al microscopio", F_TAG, W / 2, 300, fill=(180, 215, 230), alpha=A * clamp(q * 2))

def scene3(im, t, A):
    t0, _ = scene_bounds(2)
    q = prog(t, t0, 0.6)
    g = prog(t, seg_time(2, "vive") - 0.3, 1.4)
    f = follicle_layer(t, grow=g)
    paste_alpha(im, f, (W / 2 - f.width / 2, 370 + (1 - ease_out(q)) * 80), A * clamp(q * 2))
    put_text(im, "Ácaro microscópico", F_H2, W / 2, 300, alpha=A * ease_out(prog(t, t0, 0.4)))
    put_text(im, "vive en el folículo de la pestaña", F_BODY, W / 2, 1300, fill=(200, 228, 240), alpha=A * ease_out(prog(t, seg_time(2, "folículos") - 0.3, 0.4)))

def scene4(im, t, A):
    t0, _ = scene_bounds(3)
    put_text(im, "Blefaritis por Demodex", F_H2, W / 2, 300, fill=CORAL, alpha=A * ease_out(prog(t, seg_time(3, "blefaritis") - 0.4, 0.4)))
    e = cached("eye_mid", lambda: eye_layer(520, red=0.6, crust=0.8, open_=0.75))
    q = ease_out(prog(t, t0, 0.5))
    paste_alpha(im, e, (W / 2 - e.width / 2, 560 - e.height / 2), A * q)
    put_text(im, "Se multiplica de más", F_BODY, W / 2, 400, fill=(200, 228, 240), alpha=A * q)
    items = [("Ardor", "ardor"), ("Sensación de arena", "arena"), ("Caída de pestañas", "caída")]
    for k, (lab, kw) in enumerate(items):
        p = prog(t, seg_time(3, kw) - 0.15, 0.35)
        if p <= 0: continue
        y = 870 + k * 130
        lay = cached("it" + lab, lambda: pill("✕  " + lab if False else lab, F_CHIP, WHITE, (255, 107, 91, 230)))
        paste_alpha(im, lay, (W / 2 - lay.width / 2, y - lay.height / 2 + (1 - ease_back(p)) * 40), A * clamp(p * 2))

def scene5(im, t, A):
    t0, _ = scene_bounds(4)
    p = prog(t, t0 + 0.1, 1.0)
    c = check_layer(ease_out(p), 380)
    paste_alpha(im, c, (W / 2 - 190, 620 - 190), A)
    put_text(im, "La buena noticia:", F_BODY, W / 2, 300, fill=(200, 228, 240), alpha=A * ease_out(prog(t, t0, 0.4)))
    q = prog(t, seg_time(4, "tiene") - 0.1, 0.4)
    put_text(im, "¡Tiene tratamiento!", F_H2, W / 2, 1000, fill=MINT, alpha=A * clamp(q * 2), scale=0.8 + 0.2 * ease_back(q))

def scene6(im, t, A):
    t0, _ = scene_bounds(5)
    q = ease_out(prog(t, t0, 0.6))
    e = cached("eye_ok", lambda: eye_layer(440, red=0.0, crust=0.0))
    paste_alpha(im, e, (W / 2 - e.width / 2, 470 - e.height / 2), A * q)
    put_text(im, "Centro de", F_BODY, W / 2, 760, fill=(200, 228, 240), alpha=A * q, dy=(1 - q) * 30)
    put_text(im, "Ojos Lomas", F_H1, W / 2, 870, alpha=A * q, dy=(1 - q) * 30)
    put_text(im, "Revisión de párpados y pestañas", F_TAG, W / 2, 990, fill=(200, 228, 240), alpha=A * q)
    b = prog(t, seg_time(5, "Agenda") - 0.2, 0.4)
    if b > 0:
        btn = cached("btn", lambda: pill("Agenda tu cita hoy", F_H2.font_variant(size=58), NAVY1, MINT + (255,), padx=60, pady=32))
        pulse = 1 + 0.04 * math.sin((t - seg_time(5, "Agenda")) * 6) * clamp(b * 2 - 1)
        s = ease_back(b) * pulse
        bl = btn.resize((max(1, int(btn.width * s)), max(1, int(btn.height * s))), Image.LANCZOS)
        paste_alpha(im, bl, (W / 2 - bl.width / 2, 1170 - bl.height / 2), A * clamp(b * 2))

SCENES = [scene1, scene2, scene3, scene4, scene5, scene6]

def frame(n):
    t = n / FPS
    im = background(t)
    for i, fn in enumerate(SCENES):
        A = scene_alpha(t, i)
        if A > 0: fn(im, t, A)
    draw_caption(im, t)
    return im.convert("RGB")

def render_bytes(n): return frame(n).tobytes()

if __name__ == "__main__":
    out = sys.argv[2]
    if "--preview" in sys.argv:
        ts = [float(x) for x in sys.argv[sys.argv.index("--preview") + 1].split(",")]
        for t in ts:
            frame(int(t * FPS)).resize((540, 960), Image.LANCZOS).save(f"{out}_{t:05.2f}.png")
        sys.exit()
    N = int(DUR * FPS)
    ff = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                           "-i", "-", "-i", os.path.join(WORK, "voz.wav"), "-c:v", "libx264", "-preset", "medium", "-crf", "18",
                           "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out],
                          stdin=subprocess.PIPE)
    with Pool(4) as pool:
        for k, b in enumerate(pool.imap(render_bytes, range(N), chunksize=8)):
            ff.stdin.write(b)
            if k % 150 == 0: print("frame", k, flush=True)
    ff.stdin.close(); ff.wait()
    print("done", out)

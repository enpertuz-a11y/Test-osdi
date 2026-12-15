"""Demodex treatment reel, 30 s, 1080x1920, styled after the reference reel:
purple glow background, chapter tabs, typewriter headline synced to the voice,
illustration, label pill and source pill.

Usage: python3 render2.py WORKDIR OUT.mp4 [--preview t1,t2,...]
WORKDIR must contain voz.wav (voice already sped up by TEMPO and delayed by LEAD).
"""
import math, os, subprocess, sys
from multiprocessing import Pool
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS, DUR = 1080, 1920, 30, 30.0
TEMPO, LEAD = 1.12, 0.2
WORK = sys.argv[1]

FD = "/usr/share/fonts/opentype/inter/"
def F(w, s): return ImageFont.truetype(FD + f"Inter-{w}.otf", s)
F_TITLE = F("ExtraBold", 74)
F_TAB = F("Bold", 23)
F_PILL = F("Bold", 31)
F_SRC = F("SemiBold", 27)
F_SMALL = F("Bold", 30)
F_TINY = F("SemiBold", 24)
F_BIG = F("Black", 70)

BG = (21, 16, 43)
GLOW = (70, 44, 150)
WHITE = (243, 239, 255)
YELLOW = (255, 200, 69)
DARK = (28, 20, 40)
PINK = (255, 92, 122)
LIME = (196, 240, 90)
BLUE = (92, 184, 255)
LILAC = (160, 140, 230)
PEACH = (252, 206, 176)
PEACH_D = (214, 140, 120)
MUTED = (150, 140, 190)

TABS = ["EL PROBLEMA", "EL MÉTODO", "EL FÁRMACO", "LA EVIDENCIA", "EN CLÍNICA"]

# (display word, spoken start, spoken end) from ElevenLabs word timings (take 2)
SEGS = [
    dict(tab=0, words=[("¿Sabías", 0, .48), ("que", .52, .56), ("el", .6, .64), ("Demodex", .72, 1.36), ("ya", 1.44, 1.52),
                       ("tiene", 1.6, 1.84), ("un", 1.88, 1.92), ("tratamiento", 1.96, 2.4), ("aprobado?", 2.48, 3.04)],
         keys={"Demodex", "aprobado?"}),
    dict(tab=0, words=[("Sus", 3.52, 3.76), ("ácaros", 3.8, 4.16), ("dejan", 4.24, 4.48), ("collaretes", 4.6, 5.04), ("en", 5.12, 5.2),
                       ("la", 5.24, 5.28), ("base", 5.36, 5.6), ("de", 5.64, 5.68), ("las", 5.76, 5.84), ("pestañas:", 5.92, 6.8),
                       ("el", 6.88, 6.96), ("signo", 7.12, 7.44), ("clave.", 7.52, 8.12)],
         keys={"collaretes", "signo", "clave."}),
    dict(tab=1, words=[("Durante", 8.32, 8.72), ("años", 8.76, 9.12), ("solo", 9.28, 9.52), ("hubo", 9.6, 9.76), ("higiene", 9.8, 10.16),
                       ("palpebral", 10.24, 10.8), ("y", 10.84, 10.88), ("aceite", 11.0, 11.36), ("de", 11.4, 11.44), ("árbol", 11.52, 11.76),
                       ("de", 11.84, 11.92), ("té.", 12.0, 12.36)],
         keys={"higiene", "palpebral"}),
    dict(tab=2, words=[("Hoy", 12.56, 12.8), ("existe", 12.88, 13.28), ("lotilaner", 13.36, 13.92), ("al", 14.04, 14.16), ("0.25%,", 14.2, 16.24),
                       ("el", 16.36, 16.48), ("primero", 16.6, 16.88), ("aprobado", 16.96, 17.44), ("por", 17.52, 17.6), ("la", 17.68, 17.76),
                       ("FDA.", 17.84, 18.48)],
         keys={"lotilaner", "FDA."}),
    dict(tab=2, words=[("Paraliza", 18.8, 19.36), ("al", 19.44, 19.6), ("ácaro:", 19.64, 20.24), ("1", 20.32, 20.4), ("gota", 20.48, 20.72),
                       ("por", 20.8, 20.88), ("ojo,", 20.96, 21.44), ("2", 21.52, 21.6), ("veces", 21.68, 21.92), ("al", 22.0, 22.08),
                       ("día,", 22.2, 22.4), ("6", 22.88, 23.04), ("semanas.", 23.12, 23.84)],
         keys={"Paraliza", "1", "2", "6"}),
    dict(tab=3, words=[("En", 24.0, 24.08), ("los", 24.16, 24.24), ("ensayos", 24.36, 24.8), ("Saturn", 25.04, 25.36), ("eliminó", 25.44, 25.84),
                       ("más", 25.92, 26.16), ("ácaros", 26.24, 26.56), ("y", 26.6, 26.64), ("collaretes", 26.72, 27.2), ("que", 27.28, 27.32),
                       ("el", 27.36, 27.44), ("vehículo.", 27.52, 28.2)],
         keys={"ácaros", "collaretes"}),
    dict(tab=4, words=[("Busca", 28.4, 28.64), ("collaretes", 28.72, 29.28), ("en", 29.32, 29.36), ("tu", 29.44, 29.52), ("próxima", 29.6, 30.0),
                       ("lámpara", 30.08, 30.4), ("de", 30.48, 30.51), ("hendidura.", 30.53, 31.36)],
         keys={"collaretes"}),
]
def T(x): return LEAD + x / TEMPO
for s in SEGS:
    s["words"] = [(w, T(a), T(b)) for w, a, b in s["words"]]
    s["start"] = s["words"][0][1]
for i, s in enumerate(SEGS):
    s["t0"] = 0.0 if i == 0 else s["start"] - 0.12
    s["t1"] = SEGS[i + 1]["start"] - 0.12 if i + 1 < len(SEGS) else DUR + 1

# ---------- helpers ----------
def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def prog(t, t0, d): return clamp((t - t0) / d)
def ease_out(x): return 1 - (1 - x) ** 3
def ease_back(x, s=1.7):
    x -= 1
    return x * x * ((s + 1) * x + s) + 1

def paste_alpha(base, layer, xy, alpha=1.0):
    if alpha <= 0: return
    if alpha < 1:
        layer = layer.copy()
        layer.putalpha(layer.getchannel("A").point(lambda v: int(v * alpha)))
    base.alpha_composite(layer, (int(xy[0]), int(xy[1])))

def text_layer(text, font, fill):
    l, t, r, b = font.getbbox(text)
    im = Image.new("RGBA", (r - l + 4, b - t + 4), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((2 - l, 2 - t), text, font=font, fill=fill)
    return im

def pill(text, font, fg, bg, outline=None, padx=30, pady=16, ow=3):
    tl = text_layer(text, font, fg)
    w, h = tl.width + 2 * padx, max(tl.height + 2 * pady, 10)
    ss = 3
    im = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle((0, 0, w * ss - 1, h * ss - 1), radius=h * ss // 2, fill=bg,
                                         outline=outline, width=ow * ss if outline else 0)
    im = im.resize((w, h), Image.LANCZOS)
    im.alpha_composite(tl, (padx, (h - tl.height) // 2))
    return im

def center_paste(base, layer, cx, cy, alpha=1.0, scale=1.0):
    if scale != 1.0:
        layer = layer.resize((max(1, int(layer.width * scale)), max(1, int(layer.height * scale))), Image.LANCZOS)
    paste_alpha(base, layer, (cx - layer.width / 2, cy - layer.height / 2), alpha)

_CACHE = {}
def cached(key, fn):
    if key not in _CACHE: _CACHE[key] = fn()
    return _CACHE[key]

# ---------- background ----------
def make_bg():
    im = Image.new("RGBA", (W, H), BG + (255,))
    g = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(g).ellipse((W / 2 - 520, 900 - 650, W / 2 + 520, 900 + 650), fill=GLOW + (200,))
    g = g.filter(ImageFilter.GaussianBlur(220))
    im.alpha_composite(g)
    return im
_BG = make_bg()

# ---------- chrome ----------
def draw_tabs(im, active, t):
    pills = []
    for i, name in enumerate(TABS):
        if i == active:
            pills.append(cached("tabA" + name, lambda: pill(name, F_TAB, DARK, YELLOW + (255,), padx=16, pady=11)))
        else:
            pills.append(cached("tab" + name, lambda: pill(name, F_TAB, (190, 180, 230), (40, 30, 80, 140), outline=(110, 95, 170, 255), padx=16, pady=11, ow=2)))
    gap = 10
    total = sum(p.width for p in pills) + gap * (len(pills) - 1)
    x = (W - total) / 2
    for p in pills:
        paste_alpha(im, p, (x, 207 - p.height / 2))
        x += p.width + gap

def layout_title(words, maxw=960):
    lines, cur, curw = [], [], 0
    sp = F_TITLE.getlength(" ")
    for i, (w, *_r) in enumerate(words):
        ww = F_TITLE.getlength(w)
        if cur and curw + sp + ww > maxw:
            lines.append((cur, curw)); cur, curw = [], 0
        cur.append(i); curw += (sp if len(cur) > 1 else 0) + ww
    if cur: lines.append((cur, curw))
    return lines

ASC, DESC = F_TITLE.getmetrics()
def word_layer(w, col):
    im = Image.new("RGBA", (int(F_TITLE.getlength(w)) + 8, ASC + DESC), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((0, ASC), w, font=F_TITLE, fill=col, anchor="ls")
    return im

def draw_title(im, seg, t, A):
    words = seg["words"]
    lines = cached(("lay", id(seg)), lambda: layout_title(words))
    lh = 104
    y0 = 350
    sp = F_TITLE.getlength(" ")
    for li, (idxs, lw) in enumerate(lines):
        x = (W - lw) / 2
        y = y0 + li * lh
        for i in idxs:
            w, a, b = words[i]
            appear = a - 0.05
            if t >= appear:
                p = prog(t, appear, 0.22)
                col = YELLOW if w in seg["keys"] else WHITE
                lay = cached(("w", w, col), lambda: word_layer(w, col))
                paste_alpha(im, lay, (x, y - ASC + 26 + (1 - ease_out(p)) * 14), A * (0.35 + 0.65 * p))
            x += F_TITLE.getlength(w) + sp

def label(im, text, fg, bg, t, t0, A, y=1418, outline=None):
    p = prog(t, t0, 0.35)
    if p <= 0: return
    lay = cached(("lab", text, bg), lambda: pill(text, F_PILL, fg, bg, outline=outline, padx=34, pady=20))
    center_paste(im, lay, W / 2, y, A * clamp(p * 2), 0.85 + 0.15 * ease_back(p))

def source(im, text, t, t0, A):
    p = prog(t, t0, 0.4)
    if p <= 0: return
    lay = cached(("src", text), lambda: pill(text, F_SRC, (225, 218, 250), (60, 45, 110, 150), outline=(130, 115, 190, 255), padx=26, pady=13, ow=2))
    center_paste(im, lay, W / 2, 1625, A * p)

# ---------- illustrations (drawn at 2x) ----------
SS = 2
def canvas(w, h):
    im = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)
def done(im): return im.resize((im.width // SS, im.height // SS), Image.LANCZOS)

def mite_top(size, t, color=PEACH, stroke=(232, 170, 120), leg=(230, 170, 120), halo=(55, 40, 110)):
    im, d = canvas(size, size)
    S = SS * size / 300
    c = size * SS / 2
    d.ellipse((c - 140 * S, c - 140 * S, c + 140 * S, c + 140 * S), fill=halo + (255,))
    wig = math.sin(t * 7) * 6 * S
    for k in range(4):
        y = c - 70 * S + k * 26 * S
        for side in (-1, 1):
            x0 = c + side * 34 * S
            pts = [(x0, y), (x0 + side * 55 * S, y - 22 * S + (wig if k % 2 else -wig)), (x0 + side * 88 * S, y - 6 * S + (wig if k % 2 else -wig))]
            d.line(pts, fill=leg + (255,), width=int(7 * S), joint="curve")
    d.ellipse((c - 52 * S, c - 40 * S, c + 52 * S, c + 125 * S), fill=color + (255,), outline=stroke + (255,), width=int(4 * S))
    for k in range(5):
        yy = c + 30 * S + k * 18 * S
        hw = 44 * S * math.sqrt(max(0.05, 1 - ((yy - (c + 42 * S)) / (85 * S)) ** 2))
        d.line([(c - hw * 0.8, yy), (c + hw * 0.8, yy)], fill=stroke + (255,), width=int(3 * S))
    d.ellipse((c - 44 * S, c - 108 * S, c + 44 * S, c - 10 * S), fill=color + (255,), outline=stroke + (255,), width=int(4 * S))
    for side in (-1, 1):
        d.ellipse((c + side * 16 * S - 7 * S, c - 75 * S, c + side * 16 * S + 7 * S, c - 61 * S), fill=(60, 40, 60, 255))
    return done(im)

def lashes(t, grow):
    im, d = canvas(860, 420)
    S = SS
    d.rounded_rectangle((30 * S, 220 * S, 830 * S, 400 * S), radius=90 * S, fill=PEACH + (255,), outline=PEACH_D + (255,), width=4 * S)
    xs = [95, 155, 210, 265, 330, 395, 450, 520, 580, 640, 700, 760]
    for k, x in enumerate(xs):
        lean = (k % 3 - 1) * 6
        d.line([(x * S, 222 * S), ((x + lean) * S, (60 + (k * 37) % 40) * S)], fill=(70, 45, 40, 255), width=8 * S)
    coll = [155, 265, 330, 520, 580, 700]
    for k, x in enumerate(coll):
        a = clamp(grow * 3 - k * 0.4)
        if a <= 0: continue
        r = 22 * S * ease_back(min(1, a))
        cy = 185 * S
        d.ellipse((x * S - r, cy - r, x * S + r, cy + r), fill=(255, 250, 230, 255), outline=(220, 210, 170, 255), width=3 * S)
        d.ellipse((x * S - r * 0.4, cy - r * 0.4, x * S + r * 0.4, cy + r * 0.4), fill=(225, 215, 180, 255))
    if grow > 0.6:
        q = ease_out(clamp((grow - 0.6) / 0.4))
        ax, ay = 640 * S, 160 * S
        bx, by = ax + 90 * S * q, ay - 110 * S * q
        d.line([(bx, by), (ax, ay)], fill=YELLOW + (255,), width=7 * S)
        d.line([(ax, ay), (ax + 40 * S, ay - 3 * S)], fill=YELLOW + (255,), width=7 * S)
        d.line([(ax, ay), (ax + 6 * S, ay - 40 * S)], fill=YELLOW + (255,), width=7 * S)
    return done(im)

def card(icon, text, border):
    im, d = canvas(300, 330)
    S = SS
    d.rounded_rectangle((4 * S, 4 * S, 296 * S, 326 * S), radius=34 * S, fill=(50, 36, 100, 235), outline=border + (255,), width=4 * S)
    if icon == "leaf":
        d.ellipse((85 * S, 45 * S, 215 * S, 155 * S), fill=(80, 200, 110, 255))
        d.line([(95 * S, 145 * S), (205 * S, 55 * S)], fill=(40, 120, 70, 255), width=6 * S)
    else:
        for k in range(3):
            d.rounded_rectangle(((98 + k * 40) * S, 45 * S, (126 + k * 40) * S, 135 * S), radius=8 * S, fill=BLUE + (255,))
        d.ellipse((90 * S, 145 * S, 210 * S, 170 * S), fill=(240, 240, 255, 255))
    y = 210 * S
    for line in text.split("\n"):
        tw = F_SMALL.getlength(line) * S
        d.text((150 * S - tw / 2, y), line, font=F_SMALL.font_variant(size=30 * S), fill=WHITE)
        y += 40 * S
    return done(im)

def bottle(t, drop_p):
    im, d = canvas(360, 560)
    S = SS
    c = 180 * S
    d.rounded_rectangle((c - 110 * S, 200 * S, c + 110 * S, 540 * S), radius=50 * S, fill=(246, 246, 252, 255))
    d.polygon([(c - 70 * S, 205 * S), (c + 70 * S, 205 * S), (c + 45 * S, 150 * S), (c - 45 * S, 150 * S)], fill=(246, 246, 252, 255))
    d.rounded_rectangle((c - 50 * S, 95 * S, c + 50 * S, 160 * S), radius=14 * S, fill=LIME + (255,))
    d.polygon([(c - 26 * S, 95 * S), (c + 26 * S, 95 * S), (c + 10 * S, 55 * S), (c - 10 * S, 55 * S)], fill=LIME + (255,))
    d.rounded_rectangle((c - 82 * S, 290 * S, c + 82 * S, 470 * S), radius=24 * S, fill=(120, 95, 230, 255))
    for txt, fnt, yy in (("0.25%", F("Black", 46 * S), 335 * S), ("lotilaner", F("Bold", 24 * S), 410 * S)):
        tw = fnt.getlength(txt)
        d.text((c - tw / 2, yy), txt, font=fnt, fill=(240, 236, 255, 255))
    dy = 50 * S - 40 * S * (1 - drop_p)
    yy = dy - 10 * S
    d.polygon([(c, yy - 24 * S), (c - 15 * S, yy + 2 * S), (c + 15 * S, yy + 2 * S)], fill=BLUE + (255,))
    d.ellipse((c - 15 * S, yy - 12 * S, c + 15 * S, yy + 16 * S), fill=BLUE + (255,))
    return done(im)

def bolts_layer(t, size=480):
    im, d = canvas(size, size)
    S = SS
    c = size * S / 2
    for k, (dx, dy) in enumerate([(-1, -0.55), (1, -0.55), (-1.05, 0.35), (1.05, 0.35)]):
        on = (math.sin(t * 9 + k * 1.7) > -0.2)
        if not on: continue
        x, y = c + dx * size * 0.4 * S, c + dy * size * 0.4 * S
        sc = 1.6 * S
        pts = [(x - 6 * sc, y - 22 * sc), (x + 10 * sc, y - 22 * sc), (x + 2 * sc, y - 4 * sc), (x + 12 * sc, y - 4 * sc), (x - 10 * sc, y + 24 * sc), (x - 2 * sc, y + 4 * sc), (x - 12 * sc, y + 4 * sc)]
        d.polygon(pts, fill=YELLOW + (255,))
    return done(im)

def weeks(t, t0):
    im, d = canvas(900, 190)
    S = SS
    cols = [(150, 110, 250), BLUE, (150, 110, 250), BLUE, (150, 110, 250), BLUE]
    bw, gap = 118, 20
    x0 = (900 - (6 * bw + 5 * gap)) / 2
    for k in range(6):
        p = prog(t, t0 + k * 0.12, 0.25)
        if p <= 0: continue
        x = x0 + k * (bw + gap)
        top = 20 + (1 - ease_back(p)) * 40
        d.rounded_rectangle((x * S, top * S, (x + bw) * S, (top + 150) * S), radius=20 * S, fill=cols[k] + (255,))
        for txt, fnt, yy in ((str(k + 1), F("Black", 54 * S), top + 22), ("sem", F("Bold", 24 * S), top + 100)):
            tw = fnt.getlength(txt)
            d.text(((x + bw / 2) * S - tw / 2, yy * S), txt, font=fnt, fill=(255, 255, 255, 255))
    return done(im)

def bars(t, t0):
    im, d = canvas(900, 520)
    S = SS
    d.rounded_rectangle((0, 0, 900 * S, 520 * S), radius=40 * S, fill=(50, 36, 100, 200))
    ttl = "Saturn-1 · día 43 · % de pacientes"
    f = F("SemiBold", 28 * S)
    d.text((450 * S - f.getlength(ttl) / 2, 30 * S), ttl, font=f, fill=(200, 190, 240, 255))
    groups = [("Sin ácaros", 67.9, 17.6), ("Sin collaretes", 44.0, 7.4)]
    base = 430
    for g, (name, a, b) in enumerate(groups):
        gx = 120 + g * 400
        for k, (v, col) in enumerate(((a, LIME), (b, PINK))):
            p = ease_out(prog(t, t0 + g * 0.3 + k * 0.1, 0.6))
            hpx = 300 * v / 70 * p
            x = gx + k * 140
            d.rounded_rectangle((x * S, (base - hpx) * S, (x + 110) * S, base * S), radius=14 * S, fill=col + (255,))
            if p > 0.5:
                lab = f"{v:.0f}%"
                fl = F("ExtraBold", 32 * S)
                d.text(((x + 55) * S - fl.getlength(lab) / 2, (base - hpx - 44) * S), lab, font=fl, fill=col + (255,))
        fn = F("Bold", 28 * S)
        d.text(((gx + 125) * S - fn.getlength(name) / 2, (base + 22) * S), name, font=fn, fill=WHITE + (255,))
    return done(im)

def legend():
    im, d = canvas(520, 50)
    S = SS
    f = F("SemiBold", 26 * S)
    x = 10
    for col, txt in ((LIME, "Lotilaner 0.25%"), (PINK, "Vehículo")):
        d.rounded_rectangle((x * S, 12 * S, (x + 26) * S, 38 * S), radius=6 * S, fill=col + (255,))
        d.text(((x + 36) * S, 8 * S), txt, font=f, fill=WHITE + (255,))
        x += 36 + f.getlength(txt) / S + 40
    return done(im)

def eye(size=420):
    im, d = canvas(size, size)
    S = SS * size / 420
    c = size * SS / 2
    d.ellipse((c - 200 * S, c - 200 * S, c + 200 * S, c + 200 * S), fill=(55, 40, 110, 255))
    pts_u = [(c - 150 * S + 300 * S * u, c - 80 * S * math.sin(math.pi * u)) for u in [k / 40 for k in range(41)]]
    pts_l = [(c - 150 * S + 300 * S * u, c + 80 * S * math.sin(math.pi * u)) for u in [k / 40 for k in range(41)]]
    d.polygon(pts_u + pts_l[::-1], fill=(250, 250, 255, 255))
    d.ellipse((c - 62 * S, c - 62 * S, c + 62 * S, c + 62 * S), fill=(70, 170, 240, 255))
    d.ellipse((c - 34 * S, c - 34 * S, c + 34 * S, c + 34 * S), fill=(20, 24, 50, 255))
    d.ellipse((c + 8 * S, c - 30 * S, c + 26 * S, c - 12 * S), fill=(255, 255, 255, 255))
    return done(im)

def icon_btn(kind, color, text):
    im, d = canvas(220, 230)
    S = SS
    c = 110 * S
    d.ellipse((c - 75 * S, 10 * S, c + 75 * S, 160 * S), outline=color + (255,), width=6 * S)
    cy = 85 * S
    if kind == "star":
        pts = []
        for k in range(10):
            r = (42 if k % 2 == 0 else 18) * S
            a = -math.pi / 2 + k * math.pi / 5
            pts.append((c + r * math.cos(a), cy + r * math.sin(a)))
        d.polygon(pts, fill=color + (255,))
    else:
        d.polygon([(c - 38 * S, cy - 32 * S), (c + 42 * S, cy), (c - 38 * S, cy + 32 * S), (c - 22 * S, cy)], fill=color + (255,))
    f = F("Bold", 30 * S)
    d.text((c - f.getlength(text) / 2, 180 * S), text, font=f, fill=WHITE + (255,))
    return done(im)

# ---------- scenes ----------
def sc0(im, t, s, A):
    p = ease_out(prog(t, s["t0"] + 0.1, 0.6))
    center_paste(im, mite_top(430, t), W / 2, 990, A * p, 0.8 + 0.2 * ease_back(prog(t, s["t0"] + 0.1, 0.5)))
    label(im, "BLEFARITIS POR DEMODEX", DARK, PINK + (255,), t, s["words"][3][1], A)

def sc1(im, t, s, A):
    g = prog(t, s["words"][3][1] - 0.2, 1.4)
    center_paste(im, lashes(t, g), W / 2, 1060, A * ease_out(prog(t, s["t0"], 0.4)))
    label(im, "collaretes = signo patognomónico", DARK, YELLOW + (255,), t, s["words"][11][1], A)

def sc2(im, t, s, A):
    p1 = prog(t, s["words"][4][1] - 0.1, 0.4)
    p2 = prog(t, s["words"][7][1] - 0.1, 0.4)
    c1 = cached("card_h", lambda: card("bars", "Higiene\npalpebral", BLUE))
    c2 = cached("card_t", lambda: card("leaf", "Aceite de\nárbol de té", LILAC))
    if p1 > 0: center_paste(im, c1, W / 2 - 175, 1080 + (1 - ease_back(p1)) * 60, A * clamp(p1 * 2))
    if p2 > 0: center_paste(im, c2, W / 2 + 175, 1080 + (1 - ease_back(p2)) * 60, A * clamp(p2 * 2))
    label(im, "Uso off-label · evidencia limitada", WHITE, (110, 90, 190, 255), t, s["words"][10][1], A)

def sc3(im, t, s, A):
    p = prog(t, s["t0"], 0.5)
    drop = ((t - s["t0"]) % 1.4) / 1.4
    center_paste(im, bottle(t, ease_out(drop)), W / 2, 1060 + (1 - ease_out(p)) * 80, A * clamp(p * 2))
    label(im, "Xdemvy · 1.º aprobado por la FDA", DARK, LIME + (255,), t, s["words"][6][1], A)
    source(im, "FDA · Xdemvy (lotilaner 0.25%) · 2023", t, s["words"][8][1], A)

def sc4(im, t, s, A):
    p = prog(t, s["t0"], 0.4)
    m = mite_top(300, t * 0.15, color=(200, 190, 245), stroke=(150, 130, 220), leg=(150, 130, 220))
    center_paste(im, m, W / 2, 900, A * p)
    center_paste(im, bolts_layer(t, 420), W / 2, 900, A * p)
    center_paste(im, weeks(t, s["words"][3][1]), W / 2, 1200, A)
    label(im, "Bloquea canales GABA-Cl → parálisis", LIME, (40, 30, 80, 220), t, s["words"][11][1], A, outline=LIME + (255,))
    source(im, "Gupta et al. · Skinmed 2024", t, s["words"][11][1] + 0.2, A)

def sc5(im, t, s, A):
    p = prog(t, s["t0"], 0.4)
    center_paste(im, bars(t, s["words"][4][1]), W / 2, 1050, A * clamp(p * 2))
    center_paste(im, cached("legend", legend), W / 2, 1370, A * clamp(p * 2))
    label(im, "p < 0.0001 vs vehículo", DARK, YELLOW + (255,), t, s["words"][9][1], A, y=1480)
    source(im, "Yeu et al. Cornea 2023 · Gaddie et al. Ophthalmology 2023", t, s["words"][3][1], A)

def sc6(im, t, s, A):
    p = prog(t, s["t0"], 0.5)
    center_paste(im, cached("eye", eye), W / 2, 940, A * clamp(p * 2), 0.85 + 0.15 * ease_back(p))
    tg = T(31.44)
    for k, (kind, col, txt) in enumerate((("star", LIME, "Guárdalo"), ("send", YELLOW, "Compártelo"))):
        q = prog(t, tg + k * 0.25 - 0.15, 0.35)
        if q <= 0: continue
        b = cached("btn" + kind, lambda: icon_btn(kind, col, txt))
        center_paste(im, b, W / 2 + (-140 if k == 0 else 140), 1310, A * clamp(q * 2), 0.6 + 0.4 * ease_back(q))
    source(im, "Contenido educativo · no sustituye la consulta", t, s["t0"] + 0.3, A)
    q = prog(t, tg + 0.6, 0.5)
    if q > 0:
        center_paste(im, cached("brand", lambda: text_layer("Centro de Ojos Lomas", F("Bold", 34), (210, 200, 245))), W / 2, 1720, A * q)

SCENES = [sc0, sc1, sc2, sc3, sc4, sc5, sc6]

def frame(n):
    t = n / FPS
    im = _BG.copy()
    for i, s in enumerate(SEGS):
        if not (s["t0"] <= t < s["t1"]): continue
        A = (1.0 if i == 0 else clamp((t - s["t0"]) / 0.15)) * clamp((s["t1"] - t) / 0.15)
        draw_tabs(im, s["tab"], t)
        draw_title(im, s, t, A)
        SCENES[i](im, t, s, A)
    return im.convert("RGB")

def render_bytes(n): return frame(n).tobytes()

if __name__ == "__main__":
    out = sys.argv[2]
    if "--preview" in sys.argv:
        for t in [float(x) for x in sys.argv[sys.argv.index("--preview") + 1].split(",")]:
            frame(int(t * FPS)).resize((540, 960), Image.LANCZOS).save(f"{out}_{t:05.2f}.png")
        sys.exit()
    N = int(DUR * FPS)
    ff = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                           "-i", "-", "-i", os.path.join(WORK, "voz.wav"), "-c:v", "libx264", "-preset", "medium", "-crf", "18",
                           "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-t", str(DUR), "-movflags", "+faststart", out],
                          stdin=subprocess.PIPE)
    with Pool(4) as pool:
        for k, b in enumerate(pool.imap(render_bytes, range(N), chunksize=8)):
            ff.stdin.write(b)
    ff.stdin.close(); ff.wait()
    print("done", out)

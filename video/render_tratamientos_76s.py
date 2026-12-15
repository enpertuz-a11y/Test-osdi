"""Full-length (76 s) Demodex treatment reel, rebuilt scene by scene from the
reference reel, with the ElevenLabs narration.

Usage: python3 render3.py WORKDIR OUT.mp4 [--preview t1,t2,...]
WORKDIR must contain voz.wav and timeline.json ([{start, end}] per sentence).
Reuses the drawing helpers from render2.py.
"""
import json, math, os, subprocess, sys
from multiprocessing import Pool
from PIL import Image, ImageDraw
import render2 as R
from render2 import (W, H, FPS, F, cached, center_paste, paste_alpha, pill, text_layer, prog, clamp,
                     ease_out, ease_back, canvas, done, SS, YELLOW, WHITE, DARK, PINK, LIME, BLUE, LILAC,
                     PEACH, PEACH_D, draw_tabs, label, source, mite_top, lashes, card, bottle, bolts_layer,
                     weeks, eye, icon_btn, word_layer, F_TITLE, ASC)

WORK = sys.argv[1]
DUR = 76.0
TL = json.load(open(os.path.join(WORK, "timeline.json")))

SCENES = [
    dict(tab=0, title="El demodex ya tiene un tratamiento aprobado.", keys={"demodex"}),
    dict(tab=0, title="Los ácaros dejan collaretes en la base de las pestañas.", keys={"collaretes"}),
    dict(tab=1, title="Antes: higiene palpebral y aceite de árbol de té.", keys={"higiene", "palpebral"}),
    dict(tab=2, title="Llega lotilaner 0.25%, el primero aprobado por la FDA.", keys={"lotilaner"}),
    dict(tab=2, title="Su mecanismo: paraliza al ácaro.", keys={"paraliza"}),
    dict(tab=2, title="Pauta: 2 veces al día durante 6 semanas.", keys={"2", "día", "6"}),
    dict(tab=3, title="Vs vehículo: menos ácaros, collaretes y eritema.", keys={"ácaros", "collaretes"}),
    dict(tab=3, title="El aceite de árbol de té no superó al placebo.", keys={"no", "superó"}),
    dict(tab=3, title="Hoy es la primera línea según los expertos.", keys={"primera", "línea"}),
    dict(tab=4, title="Y si hay MGD con demodex, también mejora.", keys={"MGD"}),
    dict(tab=4, title="Busca collaretes en tu próxima lámpara de hendidura.", keys={"collaretes"}),
]
for i, s in enumerate(SCENES):
    a, b = TL[i]["start"], TL[i]["end"]
    s["a"], s["b"] = a, b
    s["t0"] = 0.0 if i == 0 else a - 0.35
    s["t1"] = TL[i + 1]["start"] - 0.35 if i + 1 < len(SCENES) else DUR + 1
    ws = s["title"].split()
    span = max(1.0, (b - a) * 0.85)
    s["words"] = [(w, a + span * k / len(ws), 0) for k, w in enumerate(ws)]
    s["at"] = lambda frac, s=s: s["a"] + (s["b"] - s["a"]) * frac   # moment at a fraction of the narration

def clean(w): return w.strip(".,:;¿?¡!")

def layout(words, maxw=960):
    lines, cur, curw = [], [], 0
    sp = F_TITLE.getlength(" ")
    for i, (w, *_r) in enumerate(words):
        ww = F_TITLE.getlength(w)
        if cur and curw + sp + ww > maxw:
            lines.append((cur, curw)); cur, curw = [], 0
        cur.append(i); curw += (sp if len(cur) > 1 else 0) + ww
    if cur: lines.append((cur, curw))
    return lines

def draw_title(im, s, t, A):
    lines = cached(("lay3", s["title"]), lambda: layout(s["words"]))
    sp = F_TITLE.getlength(" ")
    for li, (idxs, lw) in enumerate(lines):
        x = (W - lw) / 2
        y = 350 + li * 104
        for i in idxs:
            w, ta, _ = s["words"][i]
            if t >= ta:
                p = prog(t, ta, 0.22)
                col = YELLOW if clean(w) in s["keys"] else WHITE
                lay = cached(("w", w, col), lambda: word_layer(w, col))
                paste_alpha(im, lay, (x, y - ASC + 26 + (1 - ease_out(p)) * 14), A * (0.35 + 0.65 * p))
            x += F_TITLE.getlength(w) + sp

# ---------- extra illustrations ----------
def box(lines, border, w=620, fill=(40, 30, 80, 220)):
    """Rounded outlined box with centred lines [(text, font, colour)]."""
    hh = sum(f.size * 1.35 for _, f, _ in lines) + 44
    im, d = canvas(w, int(hh))
    S = SS
    d.rounded_rectangle((3 * S, 3 * S, (w - 3) * S, (hh - 3) * S), radius=30 * S, fill=fill, outline=border + (255,), width=4 * S)
    y = 22
    for txt, f, col in lines:
        fs = f.font_variant(size=f.size * S)
        d.text((w * S / 2 - fs.getlength(txt) / 2, y * S), txt, font=fs, fill=col + (255,))
        y += f.size * 1.35
    return done(im)

def result_row(arrow_col, title, sub, sub_col):
    w, h = 760, 132
    im, d = canvas(w, h)
    S = SS
    d.rounded_rectangle((3 * S, 3 * S, (w - 3) * S, (h - 3) * S), radius=22 * S, fill=(45, 32, 90, 235), outline=arrow_col + (255,), width=4 * S)
    cx, cy = 66 * S, 66 * S
    d.rectangle((cx - 9 * S, cy - 34 * S, cx + 9 * S, cy + 6 * S), fill=arrow_col + (255,))
    d.polygon([(cx - 30 * S, cy + 2 * S), (cx + 30 * S, cy + 2 * S), (cx, cy + 36 * S)], fill=arrow_col + (255,))
    f1, f2 = F("ExtraBold", 40 * S), F("Bold", 27 * S)
    d.text((124 * S, 22 * S), title, font=f1, fill=WHITE + (255,))
    d.text((124 * S, 76 * S), sub, font=f2, fill=sub_col + (255,))
    return done(im)

def density_chart(t, t0):
    im, d = canvas(720, 470)
    S = SS
    d.rounded_rectangle((0, 0, 720 * S, 470 * S), radius=36 * S, fill=(50, 36, 100, 200))
    f = F("SemiBold", 27 * S)
    ttl = "Densidad de ácaros vs control"
    d.text((360 * S - f.getlength(ttl) / 2, 28 * S), ttl, font=f, fill=(200, 190, 240, 255))
    base = 390
    for k, (name, hv, col, tag) in enumerate((("Lotilaner", 230, LIME, "significativo"), ("Árbol de té", 55, PINK, "no signif."))):
        p = ease_out(prog(t, t0 + k * 0.3, 0.6))
        x = 120 + k * 330
        hp = hv * p
        d.rounded_rectangle((x * S, (base - hp) * S, (x + 150) * S, base * S), radius=14 * S, fill=col + (255,))
        if p > 0.6:
            ft = F("Bold", 26 * S)
            d.text(((x + 75) * S - ft.getlength(tag) / 2, (base - hp - 40) * S), tag, font=ft, fill=col + (255,))
        fn = F("Bold", 28 * S)
        d.text(((x + 75) * S - fn.getlength(name) / 2, (base + 18) * S), name, font=fn, fill=WHITE + (255,))
    return done(im)

def first_line(size=330):
    im, d = canvas(size, size)
    S = SS
    c = size * S / 2
    d.ellipse((6 * S, 6 * S, (size - 6) * S, (size - 6) * S), fill=(150, 115, 250, 255))
    f1, f2, f3 = F("Black", 110 * S), F("Black", 54 * S), F("ExtraBold", 50 * S)
    d.text((c - 50 * S, c - 115 * S), "1.", font=f1, fill=WHITE + (255,))
    d.text((c + 38 * S, c - 112 * S), "a", font=f2, fill=WHITE + (255,))
    d.text((c - f3.getlength("línea") / 2, c + 20 * S), "línea", font=f3, fill=WHITE + (255,))
    return done(im)

def glands(t):
    w, h = 640, 290
    im, d = canvas(w, h)
    S = SS
    d.rounded_rectangle((4 * S, 4 * S, (w - 4) * S, (h - 4) * S), radius=60 * S, fill=PEACH + (255,), outline=(255, 170, 150, 255), width=8 * S)
    for k in range(11):
        x = 70 + k * 50
        col = (255, 225, 130) if k % 2 == 0 else (200, 160, 120)
        hh = 170 + (10 * math.sin(t * 3 + k) if k % 2 == 0 else 0)
        d.rounded_rectangle((x * S, (145 - hh / 2) * S, (x + 24) * S, (145 + hh / 2) * S), radius=12 * S, fill=col + (255,))
    return done(im)

def text_center(im, txt, font, col, y, A):
    center_paste(im, cached(("tc", txt, col, font.size), lambda: text_layer(txt, font, col)), W / 2, y, A)

# ---------- scenes ----------
def s0(im, t, s, A):
    p = prog(t, s["a"], 0.6)
    center_paste(im, mite_top(430, t), W / 2, 990, A * ease_out(p), 0.8 + 0.2 * ease_back(p))
    label(im, "BLEFARITIS POR DEMODEX", DARK, PINK + (255,), t, s["at"](0.3), A)
    source(im, "Blefaritis por Demodex · novedades 2026", t, s["at"](0.4), A)

def s1(im, t, s, A):
    center_paste(im, lashes(t, prog(t, s["at"](0.35), 1.4)), W / 2, 1060, A * ease_out(prog(t, s["t0"], 0.4)))
    label(im, "collaretes = signo patognomónico", DARK, YELLOW + (255,), t, s["at"](0.6), A)
    source(im, "Consenso DEPTH · Clin Optom 2026", t, s["at"](0.7), A)

def s2(im, t, s, A):
    p1, p2 = prog(t, s["at"](0.45), 0.4), prog(t, s["at"](0.15), 0.4)
    c1 = cached("card_t", lambda: card("leaf", "Aceite de\nárbol de té", LILAC))
    c2 = cached("card_h", lambda: card("bars", "Higiene\npalpebral", BLUE))
    if p1 > 0: center_paste(im, c1, W / 2 - 175, 1060 + (1 - ease_back(p1)) * 60, A * clamp(p1 * 2))
    if p2 > 0: center_paste(im, c2, W / 2 + 175, 1060 + (1 - ease_back(p2)) * 60, A * clamp(p2 * 2))
    label(im, "Uso off-label · evidencia heterogénea", WHITE, (110, 90, 190, 255), t, s["at"](0.75), A, y=1330)
    source(im, "Uso off-label · Ophthalmology Times 2026", t, s["at"](0.8), A)

def s3(im, t, s, A):
    p = prog(t, s["t0"], 0.5)
    drop = ((t - s["t0"]) % 1.4) / 1.4
    center_paste(im, bottle(t, ease_out(drop)), W / 2, 1040 + (1 - ease_out(p)) * 80, A * clamp(p * 2))
    label(im, "Xdemvy · 1.º aprobado por la FDA", DARK, LIME + (255,), t, s["at"](0.6), A)
    source(im, "FDA · Xdemvy (lotilaner 0.25%)", t, s["at"](0.7), A)

def s4(im, t, s, A):
    p = prog(t, s["t0"], 0.4)
    center_paste(im, mite_top(340, t * 0.15, color=(200, 190, 245), stroke=(150, 130, 220), leg=(150, 130, 220)), W / 2, 960, A * p)
    if t > s["at"](0.2):
        center_paste(im, bolts_layer(t, 470), W / 2, 960, A * p)
    q = prog(t, s["at"](0.5), 0.35)
    if q > 0:
        b = cached("gaba", lambda: box([("Bloquea canales de cloro", F("Bold", 32), WHITE),
                                         ("(GABA-Cl) del ácaro → parálisis", F("Bold", 32), LIME)], LIME, w=620))
        center_paste(im, b, W / 2, 1360, A * clamp(q * 2), 0.85 + 0.15 * ease_back(q))
    source(im, "Ensayos Saturn-1 y Saturn-2", t, s["at"](0.6), A)

def s5(im, t, s, A):
    center_paste(im, weeks(t, s["at"](0.25)), W / 2, 980, A)
    q = prog(t, s["at"](0.55), 0.4)
    text_center(im, "1 gota por ojo", F("ExtraBold", 40), WHITE, 1150, A * q)
    text_center(im, "2 veces al día · 6 semanas", F("Bold", 32), LIME, 1205, A * q)
    label(im, "Adherencia = clave", DARK, YELLOW + (255,), t, s["at"](0.75), A, y=1300)
    source(im, "Periman et al. · Clin Optom 2026", t, s["at"](0.8), A)

def s6(im, t, s, A):
    rows = [(LIME, "Ácaros", "erradicados vs vehículo", LIME, 0.2), (BLUE, "Collaretes", "reducidos vs vehículo", BLUE, 0.35),
            (PINK, "Eritema", "menor vs vehículo", PINK, 0.5)]
    for k, (ac, ti, su, sc, fr) in enumerate(rows):
        q = prog(t, s["at"](fr), 0.35)
        if q <= 0: continue
        r = cached(("row", ti), lambda: result_row(ac, ti, su, sc))
        paste_alpha(im, r, (W / 2 - r.width / 2 + (1 - ease_back(q)) * 80, 850 + k * 155 - r.height / 2), A * clamp(q * 2))
    q = prog(t, s["at"](0.75), 0.35)
    if q > 0:
        center_paste(im, cached("sae", lambda: pill("Sin eventos adversos graves", F("Bold", 27), WHITE, (110, 90, 190, 255), padx=26, pady=12)), W / 2, 1300, A * q)
    source(im, "Metaanálisis lotilaner 0.25% · PMC", t, s["at"](0.8), A)

def s7(im, t, s, A):
    p = prog(t, s["t0"], 0.4)
    center_paste(im, density_chart(t, s["at"](0.3)), W / 2, 1020, A * clamp(p * 2))
    label(im, "Metaanálisis 2026 · Front. Ophthalmol.", DARK, YELLOW + (255,), t, s["at"](0.6), A, y=1340)
    source(im, "Gaddie et al. · Front Ophthalmol 2026", t, s["at"](0.7), A)

def s8(im, t, s, A):
    q = prog(t, s["at"](0.3), 0.5)
    if q > 0: center_paste(im, cached("1l", first_line), W / 2, 930, A * clamp(q * 2), 0.6 + 0.4 * ease_back(q))
    for k, (txt, col, dx) in enumerate((("Panel DEPTH", BLUE, -175), ("China · NMPA 2026", LIME, 175))):
        r = prog(t, s["at"](0.45 + k * 0.1), 0.35)
        if r > 0:
            pl = cached(("p8", txt), lambda: pill(txt, F("Bold", 30), WHITE, (40, 30, 80, 230), outline=col + (255,), padx=30, pady=18))
            center_paste(im, pl, W / 2 + dx, 1180, A * clamp(r * 2))
    label(im, "Consenso de expertos", DARK, YELLOW + (255,), t, s["at"](0.7), A, y=1300)
    source(im, "Panel DEPTH · NMPA China, marzo 2026", t, s["at"](0.8), A)

def s9(im, t, s, A):
    p = prog(t, s["t0"], 0.5)
    center_paste(im, glands(t), W / 2, 1000, A * clamp(p * 2), 0.9 + 0.1 * ease_back(p))
    q = prog(t, s["at"](0.55), 0.4)
    text_center(im, "Con MGD concomitante:", F("Bold", 34), WHITE, 1220, A * q)
    text_center(im, "mejora función glandular", F("ExtraBold", 38), LIME, 1272, A * q)
    label(im, "y síntomas reportados", DARK, BLUE + (255,), t, s["at"](0.7), A, y=1370)
    source(im, "Clin Ophthalmol · ene 2026", t, s["at"](0.8), A)

def s10(im, t, s, A):
    p = prog(t, s["t0"], 0.5)
    center_paste(im, cached("eye", eye), W / 2, 960, A * clamp(p * 2), 0.85 + 0.15 * ease_back(p))
    tg = TL[-1].get("save", s["at"](0.7))
    for k, (kind, col, txt) in enumerate((("star", LIME, "Guárdalo"), ("send", YELLOW, "Compártelo"))):
        q = prog(t, tg + k * 0.3 - 0.15, 0.35)
        if q <= 0: continue
        b = cached("btn" + kind, lambda: icon_btn(kind, col, txt))
        center_paste(im, b, W / 2 + (-150 if k == 0 else 150), 1320, A * clamp(q * 2), 0.6 + 0.4 * ease_back(q))
    source(im, "Contenido educativo · no sustituye la consulta", t, s["at"](0.5), A)

FNS = [s0, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10]

def frame(n):
    t = n / FPS
    im = R._BG.copy()
    for i, s in enumerate(SCENES):
        if not (s["t0"] <= t < s["t1"]): continue
        A = (1.0 if i == 0 else clamp((t - s["t0"]) / 0.15)) * clamp((s["t1"] - t) / 0.15)
        draw_tabs(im, s["tab"], t)
        draw_title(im, s, t, A)
        FNS[i](im, t, s, A)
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
        for b in pool.imap(render_bytes, range(N), chunksize=8):
            ff.stdin.write(b)
    ff.stdin.close(); ff.wait()
    print("done", out)

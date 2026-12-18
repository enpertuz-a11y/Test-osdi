"""Genera un video educativo animado sobre la queratitis marginal.

Uso:  python3 make_video.py [salida.mp4]
Requisitos: pycairo, numpy, ffmpeg en el PATH.
"""
import math
import os
import random
import subprocess
import sys
import wave
from multiprocessing import Pool

import cairo
import numpy as np

W, H, FPS = 1920, 1080, 30
SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "queratitis_marginal.mp4")

FONT = "Inter"
TITLE_FONT = "Inter Display"


# ---------------------------------------------------------------- utilidades
def hexc(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


BG = hexc("0B1626")
BG2 = hexc("13284A")
WHITE = (1, 1, 1)
MUTED = hexc("A9B8CC")
TEAL = hexc("2EC4B6")
ORANGE = hexc("FF9F1C")
RED = hexc("E63946")
GREEN = hexc("7BD389")
CARD = hexc("162B47")


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def ease_io(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def appear(lt, t0, d=0.6):
    return ease((lt - t0) / d)


def rgba(ctx, c, a=1.0):
    ctx.set_source_rgba(c[0], c[1], c[2], a)


def font(ctx, size, bold=False, family=FONT):
    ctx.select_font_face(family, cairo.FONT_SLANT_NORMAL,
                         cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(size)


def text(ctx, s, x, y, size, color=WHITE, alpha=1.0, bold=False, align="left", family=FONT):
    if alpha <= 0:
        return 0
    font(ctx, size, bold, family)
    adv = ctx.text_extents(s).x_advance
    if align == "center":
        x -= adv / 2
    elif align == "right":
        x -= adv
    ctx.new_path()
    ctx.move_to(x, y)
    rgba(ctx, color, alpha)
    ctx.show_text(s)
    ctx.new_path()
    return adv


def wrap(ctx, s, maxw, size, bold=False):
    font(ctx, size, bold)
    lines, cur = [], ""
    for word in s.split():
        trial = (cur + " " + word).strip()
        if ctx.text_extents(trial).x_advance <= maxw or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def para(ctx, s, x, y, maxw, size, color=WHITE, alpha=1.0, bold=False, lh=1.35, align="left"):
    lines = wrap(ctx, s, maxw, size, bold)
    for i, ln in enumerate(lines):
        text(ctx, ln, x, y + i * size * lh, size, color, alpha, bold, align)
    return len(lines) * size * lh


def rrect(ctx, x, y, w, h, r):
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def card(ctx, x, y, w, h, alpha=1.0, color=CARD, border=None, r=22):
    rrect(ctx, x, y, w, h, r)
    rgba(ctx, color, 0.92 * alpha)
    ctx.fill_preserve()
    rgba(ctx, border or (1, 1, 1), (0.55 if border else 0.08) * alpha)
    ctx.set_line_width(2)
    ctx.stroke()


def hour_angle(h):
    """Ángulo cairo (0 = derecha, sentido horario) para una posición horaria."""
    return -math.pi / 2 + h * (2 * math.pi / 12)


# ---------------------------------------------------------------- fondo
RNG = random.Random(7)
PARTICLES = [(RNG.random() * W, RNG.random() * H, RNG.uniform(1, 3.2), RNG.uniform(6, 22),
              RNG.random() * 6.28) for _ in range(70)]


def draw_background(ctx, t):
    g = cairo.RadialGradient(W * 0.3, H * 0.25, 50, W * 0.5, H * 0.5, W * 0.85)
    g.add_color_stop_rgb(0, *BG2)
    g.add_color_stop_rgb(1, *BG)
    ctx.set_source(g)
    ctx.paint()
    for x, y, r, sp, ph in PARTICLES:
        yy = (y - t * sp) % H
        xx = x + 12 * math.sin(t * 0.3 + ph)
        ctx.arc(xx, yy, r, 0, 2 * math.pi)
        rgba(ctx, TEAL, 0.06 + 0.05 * math.sin(t + ph))
        ctx.fill()


# ---------------------------------------------------------------- el ojo
VESSEL_RNG = random.Random(11)
VESSELS = []
for _ in range(34):
    side = VESSEL_RNG.choice([-1, 1])
    ang = VESSEL_RNG.uniform(-0.75, 0.75) + (0 if side > 0 else math.pi)
    pts = []
    r = VESSEL_RNG.uniform(1.55, 1.7)
    a = ang
    while r > 1.03:
        pts.append((r, a))
        r -= VESSEL_RNG.uniform(0.06, 0.12)
        a += VESSEL_RNG.uniform(-0.07, 0.07)
    VESSELS.append((pts, VESSEL_RNG.uniform(0.6, 1.6)))

FIBER_RNG = random.Random(5)
FIBERS = [(FIBER_RNG.uniform(0, 2 * math.pi), FIBER_RNG.uniform(0.15, 0.45),
           FIBER_RNG.uniform(0.42, 0.62), FIBER_RNG.uniform(0.82, 0.97)) for _ in range(230)]


def bez(p0, p1, p2, p3, t):
    u = 1 - t
    return (u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
            u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1])


def eye_curves(cx, cy, R):
    L, Rt = (cx - 1.7 * R, cy + 0.05 * R), (cx + 1.7 * R, cy - 0.02 * R)
    up = (L, (cx - 0.95 * R, cy - 1.36 * R), (cx + 0.95 * R, cy - 1.36 * R), Rt)
    lo = (Rt, (cx + 0.95 * R, cy + 1.24 * R), (cx - 0.95 * R, cy + 1.24 * R), L)
    return up, lo


def almond_path(ctx, up, lo):
    ctx.move_to(*up[0])
    ctx.curve_to(*up[1], *up[2], *up[3])
    ctx.curve_to(*lo[1], *lo[2], *lo[3])
    ctx.close_path()


def draw_infiltrate(ctx, cx, cy, R, hour, amt, span=0.24):
    if amt <= 0:
        return
    phi = hour_angle(hour)
    r = 0.80 * R
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    for wdt, al in ((0.15, 0.10), (0.11, 0.18), (0.075, 0.35), (0.045, 0.65)):
        ctx.set_line_width(wdt * R)
        rgba(ctx, (0.97, 0.95, 0.88), al * amt)
        ctx.arc(cx, cy, r, phi - span, phi + span)
        ctx.stroke()
    rng = random.Random(hour * 31)
    for _ in range(9):
        a = phi + rng.uniform(-span, span)
        rr = r + rng.uniform(-0.05, 0.05) * R
        ctx.arc(cx + rr * math.cos(a), cy + rr * math.sin(a), rng.uniform(0.008, 0.018) * R, 0, 6.3)
        rgba(ctx, (1, 1, 0.95), 0.7 * amt)
        ctx.fill()


def draw_eye(ctx, cx, cy, R, infiltrates=(), injection=0.0, fluor=0.0, periphery=0.0, t=0.0):
    up, lo = eye_curves(cx, cy, R)

    # piel / párpados
    g = cairo.RadialGradient(cx, cy, R * 0.8, cx, cy, R * 2.15)
    g.add_color_stop_rgba(0, 0.87, 0.67, 0.56, 1)
    g.add_color_stop_rgba(0.6, 0.80, 0.58, 0.48, 0.85)
    g.add_color_stop_rgba(1, 0.80, 0.58, 0.48, 0)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1.0, 0.8)
    ctx.arc(0, 0, R * 2.15, 0, 2 * math.pi)
    ctx.restore()
    ctx.set_source(g)
    ctx.fill()
    # pliegue palpebral
    ctx.move_to(cx - 1.55 * R, cy - 0.35 * R)
    ctx.curve_to(cx - 0.9 * R, cy - 1.75 * R, cx + 0.9 * R, cy - 1.75 * R, cx + 1.6 * R, cy - 0.4 * R)
    ctx.set_line_width(0.05 * R)
    rgba(ctx, (0.62, 0.40, 0.33), 0.5)
    ctx.stroke()

    # interior del ojo (clip)
    ctx.save()
    almond_path(ctx, up, lo)
    ctx.clip()
    sg = cairo.RadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.9)
    sg.add_color_stop_rgb(0, 0.98, 0.97, 0.95)
    sg.add_color_stop_rgb(1, 0.86, 0.80, 0.78)
    ctx.set_source(sg)
    ctx.paint()

    # inyección conjuntival sectorial
    for hour, amt in infiltrates:
        a_inj = injection * amt
        if a_inj <= 0:
            continue
        phi = hour_angle(hour)
        ctx.save()
        ctx.move_to(cx, cy)
        ctx.arc(cx, cy, 2.2 * R, phi - 0.55, phi + 0.55)
        ctx.close_path()
        ctx.clip()
        rg = cairo.RadialGradient(cx, cy, R, cx, cy, 1.75 * R)
        rg.add_color_stop_rgba(0, 0.86, 0.18, 0.20, 0.55 * a_inj)
        rg.add_color_stop_rgba(1, 0.86, 0.18, 0.20, 0)
        ctx.set_source(rg)
        ctx.paint()
        ctx.restore()

    # vasos
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    for pts, wdt in VESSELS:
        boost = 0.0
        a_mid = pts[len(pts) // 2][1]
        for hour, amt in infiltrates:
            d = abs((a_mid - hour_angle(hour) + math.pi) % (2 * math.pi) - math.pi)
            if d < 0.6:
                boost = max(boost, injection * amt * (1 - d / 0.6))
        ctx.set_line_width(wdt * (1 + 1.4 * boost))
        rgba(ctx, (0.78 + 0.1 * boost, 0.2, 0.22), 0.22 + 0.6 * boost)
        r0, a0 = pts[0]
        ctx.move_to(cx + r0 * R * math.cos(a0), cy + r0 * R * math.sin(a0))
        for r1, a1 in pts[1:]:
            ctx.line_to(cx + r1 * R * math.cos(a1), cy + r1 * R * math.sin(a1))
        ctx.stroke()

    # iris
    ig = cairo.RadialGradient(cx, cy, 0.35 * R, cx, cy, R)
    ig.add_color_stop_rgb(0, 0.55, 0.40, 0.20)
    ig.add_color_stop_rgb(0.55, 0.42, 0.33, 0.18)
    ig.add_color_stop_rgb(0.92, 0.27, 0.22, 0.14)
    ig.add_color_stop_rgb(1, 0.15, 0.13, 0.12)
    ctx.arc(cx, cy, R, 0, 2 * math.pi)
    ctx.set_source(ig)
    ctx.fill()
    ctx.set_line_width(1.3)
    for a, al, r0, r1 in FIBERS:
        ctx.move_to(cx + r0 * R * math.cos(a), cy + r0 * R * math.sin(a))
        ctx.line_to(cx + r1 * R * math.cos(a + 0.03), cy + r1 * R * math.sin(a + 0.03))
        rgba(ctx, (0.85, 0.72, 0.45), al)
        ctx.stroke()
    ctx.arc(cx, cy, 0.56 * R, 0, 2 * math.pi)
    ctx.set_line_width(0.03 * R)
    rgba(ctx, (0.75, 0.6, 0.35), 0.45)
    ctx.stroke()
    # anillo limbar
    ctx.arc(cx, cy, 0.985 * R, 0, 2 * math.pi)
    ctx.set_line_width(0.05 * R)
    rgba(ctx, (0.12, 0.12, 0.14), 0.6)
    ctx.stroke()
    # pupila
    ctx.arc(cx, cy, 0.36 * R, 0, 2 * math.pi)
    rgba(ctx, (0.03, 0.03, 0.04))
    ctx.fill()

    # resalte de la córnea periférica
    if periphery > 0:
        pul = 0.6 + 0.4 * math.sin(t * 4)
        ctx.arc(cx, cy, 0.83 * R, 0, 2 * math.pi)
        ctx.set_line_width(0.30 * R)
        rgba(ctx, TEAL, 0.35 * periphery * pul)
        ctx.stroke()

    for hour, amt in infiltrates:
        draw_infiltrate(ctx, cx, cy, R, hour, amt)

    # luz azul cobalto + fluoresceína
    if fluor > 0:
        ctx.set_operator(cairo.OPERATOR_MULTIPLY)
        rgba(ctx, (0.18 + 0.82 * (1 - fluor), 0.30 + 0.70 * (1 - fluor), 1.0))
        ctx.paint()
        ctx.set_operator(cairo.OPERATOR_OVER)
        for hour, amt in infiltrates:
            phi = hour_angle(hour)
            ctx.set_line_cap(cairo.LINE_CAP_ROUND)
            for wdt, al in ((0.06, 0.25), (0.03, 0.8)):
                ctx.set_line_width(wdt * R)
                rgba(ctx, (0.45, 1.0, 0.35), al * amt * fluor)
                ctx.arc(cx, cy, 0.80 * R, phi - 0.09, phi + 0.09)
                ctx.stroke()

    # reflejo corneal
    ctx.save()
    ctx.translate(cx - 0.32 * R, cy - 0.36 * R)
    ctx.rotate(-0.5)
    ctx.scale(1, 0.6)
    ctx.arc(0, 0, 0.13 * R, 0, 2 * math.pi)
    ctx.restore()
    rgba(ctx, (1, 1, 1), 0.75)
    ctx.fill()
    ctx.arc(cx + 0.28 * R, cy + 0.3 * R, 0.04 * R, 0, 2 * math.pi)
    rgba(ctx, (1, 1, 1), 0.45)
    ctx.fill()
    # sombra del párpado superior
    shg = cairo.LinearGradient(0, cy - 1.1 * R, 0, cy - 0.6 * R)
    shg.add_color_stop_rgba(0, 0.2, 0.1, 0.08, 0.35)
    shg.add_color_stop_rgba(1, 0.2, 0.1, 0.08, 0)
    ctx.set_source(shg)
    ctx.paint()
    ctx.restore()

    # bordes palpebrales y pestañas
    almond_path(ctx, up, lo)
    ctx.set_line_width(0.05 * R)
    rgba(ctx, (0.55, 0.30, 0.28), 0.95)
    ctx.stroke()
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_line_width(0.022 * R)
    for i in range(1, 30):
        s = i / 30
        x, y = bez(*up, s)
        bend = (s - 0.5) * 0.9
        ctx.move_to(x, y)
        ctx.curve_to(x + bend * 0.1 * R, y - 0.12 * R, x + bend * 0.25 * R, y - 0.2 * R,
                     x + bend * 0.32 * R, y - 0.23 * R)
        rgba(ctx, (0.12, 0.08, 0.07), 0.9)
        ctx.stroke()
    ctx.set_line_width(0.014 * R)
    for i in range(3, 27, 2):
        s = i / 30
        x, y = bez(*lo, s)
        bend = (0.5 - s) * 0.7
        ctx.move_to(x, y)
        ctx.line_to(x + bend * 0.12 * R, y + 0.1 * R)
        rgba(ctx, (0.12, 0.08, 0.07), 0.7)
        ctx.stroke()


def leader(ctx, px, py, tx, ty, label, a, color=WHITE, align="left"):
    if a <= 0:
        return
    ctx.arc(px, py, 7, 0, 2 * math.pi)
    rgba(ctx, TEAL, a)
    ctx.fill()
    ex = px + (tx - px) * a
    ey = py + (ty - py) * a
    ctx.move_to(px, py)
    ctx.line_to(ex, ey)
    ctx.set_line_width(2.5)
    rgba(ctx, TEAL, a)
    ctx.stroke()
    off = 14 if align == "left" else -14
    text(ctx, label, tx + off, ty + 11, 32, color, ease((a - 0.6) / 0.4), bold=True, align=align)


# ---------------------------------------------------------------- iconos
def icon_red_eye(ctx, x, y, s, a):
    ctx.save()
    ctx.translate(x, y)
    ctx.move_to(-s, 0)
    ctx.curve_to(-0.5 * s, -0.8 * s, 0.5 * s, -0.8 * s, s, 0)
    ctx.curve_to(0.5 * s, 0.8 * s, -0.5 * s, 0.8 * s, -s, 0)
    rgba(ctx, (1, 0.9, 0.9), a)
    ctx.fill_preserve()
    rgba(ctx, RED, a)
    ctx.set_line_width(4)
    ctx.stroke()
    for ang in (-0.3, 0.2, 2.9, 3.4):
        ctx.move_to(0.85 * s * math.cos(ang), 0.3 * s * math.sin(ang))
        ctx.line_to(0.5 * s * math.cos(ang), 0.2 * s * math.sin(ang) + 4)
        ctx.set_line_width(3)
        rgba(ctx, RED, a)
        ctx.stroke()
    ctx.arc(0, 0, 0.35 * s, 0, 6.3)
    rgba(ctx, (0.45, 0.32, 0.18), a)
    ctx.fill()
    ctx.arc(0, 0, 0.15 * s, 0, 6.3)
    rgba(ctx, (0, 0, 0), a)
    ctx.fill()
    ctx.restore()


def icon_bolt(ctx, x, y, s, a):
    pts = [(0.15, -1), (-0.55, 0.15), (-0.05, 0.15), (-0.2, 1), (0.55, -0.2), (0.05, -0.2)]
    ctx.move_to(x + pts[0][0] * s, y + pts[0][1] * s)
    for px, py in pts[1:]:
        ctx.line_to(x + px * s, y + py * s)
    ctx.close_path()
    rgba(ctx, ORANGE, a)
    ctx.fill()


def icon_sun(ctx, x, y, s, a):
    ctx.arc(x, y, 0.42 * s, 0, 6.3)
    rgba(ctx, (1, 0.85, 0.3), a)
    ctx.fill()
    ctx.set_line_width(6)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    for i in range(8):
        ang = i * math.pi / 4
        ctx.move_to(x + 0.6 * s * math.cos(ang), y + 0.6 * s * math.sin(ang))
        ctx.line_to(x + 0.9 * s * math.cos(ang), y + 0.9 * s * math.sin(ang))
        ctx.stroke()


def icon_drop(ctx, x, y, s, a):
    ctx.move_to(x, y - s)
    ctx.curve_to(x + 0.2 * s, y - 0.5 * s, x + 0.65 * s, y - 0.1 * s, x + 0.65 * s, y + 0.3 * s)
    ctx.arc(x, y + 0.3 * s, 0.65 * s, 0, math.pi)
    ctx.curve_to(x - 0.65 * s, y - 0.1 * s, x - 0.2 * s, y - 0.5 * s, x, y - s)
    rgba(ctx, (0.45, 0.75, 1), a)
    ctx.fill()


def icon_check_eye(ctx, x, y, s, a):
    ctx.move_to(x - s, y)
    ctx.curve_to(x - 0.5 * s, y - 0.8 * s, x + 0.5 * s, y - 0.8 * s, x + s, y)
    ctx.curve_to(x + 0.5 * s, y + 0.8 * s, x - 0.5 * s, y + 0.8 * s, x - s, y)
    ctx.set_line_width(5)
    rgba(ctx, GREEN, a)
    ctx.stroke()
    ctx.move_to(x - 0.3 * s, y)
    ctx.line_to(x - 0.05 * s, y + 0.25 * s)
    ctx.line_to(x + 0.35 * s, y - 0.25 * s)
    ctx.set_line_width(7)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.stroke()


def icon_bacteria(ctx, x, y, s, a, t):
    rng = random.Random(3)
    for i in range(14):
        ang = rng.uniform(0, 6.3)
        r = rng.uniform(0, 0.8) * s
        bx = x + r * math.cos(ang) + 3 * math.sin(t * 2 + i)
        by = y + r * math.sin(ang) + 3 * math.cos(t * 2 + i)
        ctx.arc(bx, by, 0.12 * s, 0, 6.3)
        rgba(ctx, (0.98, 0.78, 0.25), a)
        ctx.fill_preserve()
        rgba(ctx, (0.75, 0.5, 0.1), a)
        ctx.set_line_width(2)
        ctx.stroke()


def icon_tear(ctx, x, y, s, a, t):
    ctx.save()
    ctx.translate(x, y)
    ctx.move_to(-s, 0.35 * s)
    for i in range(41):
        xx = -s + i * 2 * s / 40
        ctx.line_to(xx, 0.2 * s + 0.08 * s * math.sin(xx / s * 6 + t * 3))
    ctx.line_to(s, 0.9 * s)
    ctx.line_to(-s, 0.9 * s)
    ctx.close_path()
    rgba(ctx, (0.45, 0.75, 1), 0.55 * a)
    ctx.fill()
    for i in range(7):
        px = -0.8 * s + i * 0.27 * s
        py = 0.55 * s + 0.15 * s * math.sin(t * 2 + i * 1.7)
        ctx.arc(px, py, 0.07 * s, 0, 6.3)
        rgba(ctx, ORANGE, a)
        ctx.fill()
    ctx.restore()


def icon_antibody(ctx, x, y, s, a, t):
    def ab(px, py, rot):
        ctx.save()
        ctx.translate(px, py)
        ctx.rotate(rot)
        ctx.set_line_width(7)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        rgba(ctx, TEAL, a)
        ctx.move_to(0, 0.45 * s)
        ctx.line_to(0, 0)
        ctx.line_to(-0.3 * s, -0.35 * s)
        ctx.move_to(0, 0)
        ctx.line_to(0.3 * s, -0.35 * s)
        ctx.stroke()
        ctx.restore()

    ab(x - 0.35 * s, y + 0.1 * s, 0.5 + 0.05 * math.sin(t * 2))
    ab(x + 0.35 * s, y + 0.1 * s, -0.5 - 0.05 * math.sin(t * 2))
    ctx.arc(x, y - 0.35 * s, 0.16 * s, 0, 6.3)
    rgba(ctx, ORANGE, a)
    ctx.fill()


def icon_neutrophil(ctx, x, y, s, a, t):
    for i, (dx, dy) in enumerate(((-0.45, -0.25), (0.4, -0.3), (0.0, 0.4))):
        cx_, cy_ = x + dx * s + 3 * math.sin(t * 1.5 + i), y + dy * s
        ctx.arc(cx_, cy_, 0.36 * s, 0, 6.3)
        rgba(ctx, (0.85, 0.85, 0.95), 0.9 * a)
        ctx.fill()
        for lx, ly in ((-0.12, -0.05), (0.1, -0.1), (0.02, 0.12)):
            ctx.arc(cx_ + lx * s, cy_ + ly * s, 0.09 * s, 0, 6.3)
            rgba(ctx, (0.45, 0.25, 0.6), a)
            ctx.fill()


# ---------------------------------------------------------------- cromo común
def header(ctx, num, title, a):
    rgba(ctx, TEAL, a)
    ctx.rectangle(90, 78, 8, 54)
    ctx.fill()
    text(ctx, f"{num:02d}", 118, 112, 26, TEAL, a, bold=True)
    text(ctx, title, 170, 118, 46, WHITE, a, bold=True, family=TITLE_FONT)


def chrome(ctx, t, total):
    text(ctx, "Queratitis marginal", W - 90, 112, 24, MUTED, 0.8, align="right")
    rgba(ctx, (1, 1, 1), 0.08)
    ctx.rectangle(0, H - 6, W, 6)
    ctx.fill()
    rgba(ctx, TEAL, 0.9)
    ctx.rectangle(0, H - 6, W * t / total, 6)
    ctx.fill()


def bullets(ctx, items, x, y, maxw, lt, t0, step, size=34, gap=26, dot=TEAL):
    for i, s in enumerate(items):
        a = appear(lt, t0 + i * step)
        if a <= 0:
            break
        off = (1 - a) * 30
        ctx.arc(x + 10 - off, y - size * 0.33, 8, 0, 6.3)
        rgba(ctx, dot, a)
        ctx.fill()
        hgt = para(ctx, s, x + 40 - off, y, maxw - 40, size, WHITE, a)
        y += hgt + gap
    return y


# ---------------------------------------------------------------- escenas
INF4 = [2, 4, 8, 10]


def s_title(ctx, lt, d):
    a = appear(lt, 0.2, 1.0)
    draw_eye(ctx, 1400, 540, 210, [(h, appear(lt, 1.5 + i * 0.4, 1.0)) for i, h in enumerate(INF4)],
             injection=appear(lt, 1.5, 2.0), t=lt)
    text(ctx, "OFTALMOLOGÍA · CÓRNEA", 140, 380, 28, TEAL, a, bold=True)
    text(ctx, "Queratitis", 135, 500, 120, WHITE, appear(lt, 0.4, 0.8), bold=True, family=TITLE_FONT)
    text(ctx, "marginal", 135, 625, 120, ORANGE, appear(lt, 0.7, 0.8), bold=True, family=TITLE_FONT)
    para(ctx, "Queratitis catarral por hipersensibilidad estafilocócica", 140, 710, 760, 34,
         MUTED, appear(lt, 1.2))
    text(ctx, "Guía visual: causa, clínica, diagnóstico y tratamiento", 140, 820, 26, WHITE,
         0.7 * appear(lt, 1.8))


def s_que_es(ctx, lt, d):
    header(ctx, 1, "¿Qué es?", appear(lt, 0))
    items = [
        "Inflamación ESTÉRIL (no infecciosa) de la córnea periférica.",
        "Reacción de hipersensibilidad frente a antígenos de Staphylococcus aureus.",
        "Muy asociada a blefaritis anterior y a disfunción de glándulas de Meibomio.",
        "Frecuente en adultos; tiende a recurrir si no se controla la blefaritis.",
    ]
    bullets(ctx, items, 120, 260, 860, lt, 0.6, 1.6, size=36, gap=34)
    amt = appear(lt, 2.0, 1.5)
    draw_eye(ctx, 1430, 560, 200, [(h, amt) for h in INF4], injection=amt, t=lt)
    text(ctx, "Infiltrados periféricos estériles", 1430, 950, 28, MUTED, amt, align="center")


def s_anatomia(ctx, lt, d):
    header(ctx, 2, "Anatomía: ¿por qué en la periferia?", appear(lt, 0))
    cx, cy, R = 960, 530, 205
    per = appear(lt, 5.0, 1.0)
    draw_eye(ctx, cx, cy, R, periphery=per, t=lt)
    leader(ctx, cx - 0.1 * R, cy - 0.15 * R, cx - 580, cy - 220, "Córnea central", appear(lt, 0.8, 0.8),
           align="right")
    leader(ctx, cx + 0.83 * R * math.cos(-0.35), cy + 0.83 * R * math.sin(-0.35), cx + 580, cy - 220,
           "Córnea periférica", appear(lt, 1.6, 0.8))
    leader(ctx, cx + R * math.cos(0.45), cy + R * math.sin(0.45), cx + 580, cy + 20, "Limbo esclerocorneal",
           appear(lt, 2.4, 0.8))
    leader(ctx, cx + 1.4 * R, cy + 0.05 * R, cx + 580, cy + 220, "Conjuntiva / esclera", appear(lt, 3.2, 0.8))
    x0, y0 = bez(*eye_curves(cx, cy, R)[1], 0.62)
    leader(ctx, x0, y0, cx - 580, cy + 220, "Borde palpebral", appear(lt, 4.0, 0.8), align="right")
    a = appear(lt, 5.6)
    card(ctx, 310, 905, 1300, 100, a, border=TEAL)
    text(ctx, "La periferia está junto a los vasos limbares: llegan anticuerpos, complemento y neutrófilos.",
         W / 2, 965, 28, WHITE, a, align="center")


def s_fisio(ctx, lt, d):
    header(ctx, 3, "Fisiopatología", appear(lt, 0))
    boxes = [
        ("Blefaritis", "S. aureus coloniza el borde palpebral.", icon_bacteria),
        ("Antígenos", "Toxinas y antígenos pasan a la película lagrimal.", icon_tear),
        ("Complejos inmunes", "Se unen a anticuerpos de los vasos limbares (hipersensibilidad tipo III ± IV).",
         icon_antibody),
        ("Infiltrado estéril", "Neutrófilos se acumulan en la córnea periférica.", icon_neutrophil),
    ]
    bw, bh, gap = 380, 440, 60
    x0, y0 = 110, 300
    for i, (ttl, desc, ic) in enumerate(boxes):
        a = appear(lt, 0.6 + i * 2.6, 0.8)
        if a <= 0:
            continue
        x = x0 + i * (bw + gap)
        y = y0 + (1 - a) * 40
        card(ctx, x, y, bw, bh, a)
        ctx.arc(x + 40, y + 40, 22, 0, 6.3)
        rgba(ctx, TEAL, a)
        ctx.fill()
        text(ctx, str(i + 1), x + 40, y + 50, 26, BG, a, bold=True, align="center")
        ic(ctx, x + bw / 2, y + 140, 70, a, lt)
        text(ctx, ttl, x + bw / 2, y + 265, 34, ORANGE, a, bold=True, align="center")
        para(ctx, desc, x + bw / 2, y + 315, bw - 50, 25, WHITE, a, align="center")
        if i < 3:
            aa = appear(lt, 0.6 + i * 2.6 + 1.4, 0.8)
            if aa > 0:
                ax, ay = x + bw + 8, y0 + bh / 2
                ctx.move_to(ax, ay)
                ctx.line_to(ax + (gap - 16) * aa, ay)
                ctx.set_line_width(5)
                rgba(ctx, TEAL, aa)
                ctx.stroke()
                ctx.move_to(ax + gap - 16, ay - 12)
                ctx.line_to(ax + gap - 2, ay)
                ctx.line_to(ax + gap - 16, ay + 12)
                ctx.close_path()
                ctx.fill()
                for k in range(3):
                    p = ((lt * 0.8 + k / 3) % 1)
                    ctx.arc(ax + p * (gap - 16), ay, 4, 0, 6.3)
                    rgba(ctx, ORANGE, aa)
                    ctx.fill()
    a = appear(lt, 11.5)
    text(ctx, "No es una infección de la córnea: es una respuesta inmune → cultivo habitualmente negativo.",
         W / 2, 820, 32, MUTED, a, align="center")


def s_localizacion(ctx, lt, d):
    header(ctx, 4, "Localización típica", appear(lt, 0))
    cx, cy, R = 640, 600, 230
    clock = appear(lt, 0.6, 1.0)
    amts = {h: appear(lt, 2.0 + i * 0.9, 0.9) for i, h in enumerate(INF4)}
    draw_eye(ctx, cx, cy, R, [(h, amts[h]) for h in INF4], injection=appear(lt, 3.0, 3.0), t=lt)
    for h in range(1, 13):
        phi = hour_angle(h)
        px, py = cx + 1.95 * R * math.cos(phi), cy + 1.62 * R * math.sin(phi)
        hot = h in INF4
        col = ORANGE if hot else MUTED
        ctx.arc(px, py, 30, 0, 6.3)
        rgba(ctx, BG, 0.75 * clock)
        ctx.fill()
        if hot:
            ctx.arc(px, py, 30, 0, 6.3)
            ctx.set_line_width(3)
            rgba(ctx, ORANGE, clock * (0.4 + 0.6 * amts[h]))
            ctx.stroke()
        text(ctx, str(h), px, py + 11, 30, col, clock, bold=hot, align="center")

    # detalle ampliado: zona clara
    za = appear(lt, 6.2, 1.0)
    if za > 0:
        zx, zy, zs = 1450, 520, 300
        card(ctx, zx - zs - 30, zy - zs + 10, 2 * zs + 60, 2 * zs - 20, za)
        ctx.save()
        rrect(ctx, zx - zs - 30, zy - zs + 10, 2 * zs + 60, 2 * zs - 20, 22)
        ctx.clip()
        k = 3.2
        ctx.translate(zx, zy)
        ctx.scale(k, k)
        phi = hour_angle(2)
        ex, ey = math.cos(phi) * 0.9 * R, math.sin(phi) * 0.9 * R
        ctx.translate(-ex, -ey)
        draw_eye(ctx, 0, 0, R, [(2, 1.0)], injection=1.0, t=lt)
        ctx.restore()
        ctx.set_line_width(4)
        # marcas de la zona clara (dibujadas en coordenadas de pantalla)
        def scr(r):
            return zx + (math.cos(phi) * r - ex) * k, zy + (math.sin(phi) * r - ey) * k
        p1, p2 = scr(0.86 * R), scr(0.985 * R)
        ctx.move_to(*p1)
        ctx.line_to(*p2)
        rgba(ctx, TEAL, za)
        ctx.stroke()
        for p in (p1, p2):
            ctx.arc(*p, 7, 0, 6.3)
            ctx.fill()
        text(ctx, "Zona clara ≈ 1 mm", zx, zy + zs - 50, 30, TEAL, za, bold=True, align="center")
    bt = appear(lt, 8.0)
    para(ctx, "Infiltrados donde el borde palpebral toca la córnea (≈ 2, 4, 8 y 10 h), paralelos al "
              "limbo y separados de él por una zona transparente.",
         1150, 900, 640, 28, WHITE, bt)


def s_sintomas(ctx, lt, d):
    header(ctx, 5, "Síntomas", appear(lt, 0))
    items = [
        (icon_red_eye, "Ojo rojo", "sectorial, junto al infiltrado"),
        (icon_bolt, "Dolor", "leve a moderado"),
        (icon_sun, "Fotofobia", "molestia con la luz"),
        (icon_drop, "Lagrimeo", "y sensación de cuerpo extraño"),
        (icon_check_eye, "Visión", "generalmente conservada"),
    ]
    cw, ch, gap = 320, 400, 30
    x0 = (W - (5 * cw + 4 * gap)) / 2
    for i, (ic, ttl, sub) in enumerate(items):
        a = appear(lt, 0.6 + i * 1.1)
        if a <= 0:
            continue
        x, y = x0 + i * (cw + gap), 330 + (1 - a) * 40
        card(ctx, x, y, cw, ch, a)
        ic(ctx, x + cw / 2, y + 120, 60, a)
        text(ctx, ttl, x + cw / 2, y + 250, 38, WHITE, a, bold=True, align="center")
        para(ctx, sub, x + cw / 2, y + 300, cw - 40, 26, MUTED, a, align="center")
    a = appear(lt, 7.0)
    text(ctx, "Suele haber antecedente de blefaritis: picor, costras y ardor palpebral.", W / 2, 850, 32,
         ORANGE, a, align="center")


def s_exploracion(ctx, lt, d):
    header(ctx, 6, "Exploración con lámpara de hendidura", appear(lt, 0))
    items = [
        "Infiltrado subepitelial blanco-grisáceo, ovalado o en arco.",
        "Zona clara entre el infiltrado y el limbo.",
        "Hiperemia conjuntival sectorial adyacente.",
        "Blefaritis: collaretes en pestañas, telangiectasias, glándulas de Meibomio taponadas.",
        "Cámara anterior tranquila o con reacción mínima.",
    ]
    bullets(ctx, items, 120, 250, 900, lt, 0.5, 1.2, size=32, gap=26)
    fl = ease_io((lt - 6.5) / 1.5)
    draw_eye(ctx, 1440, 520, 200, [(h, 1.0) for h in (2, 8)], injection=1.0 - 0.3 * fl, fluor=fl, t=lt)
    lab = "Luz blanca" if fl < 0.5 else "Azul cobalto + fluoresceína"
    text(ctx, lab, 1440, 935, 30, TEAL if fl >= 0.5 else MUTED, 1.0, bold=True, align="center")
    a = appear(lt, 8.0)
    card(ctx, 120, 860, 900, 130, a, border=GREEN)
    para(ctx, "Fluoresceína: el epitelio suele estar íntegro; si tiñe, el defecto es MENOR que el infiltrado.",
         150, 912, 840, 28, WHITE, a)


def s_diferencial(ctx, lt, d):
    header(ctx, 7, "Diagnóstico diferencial clave", appear(lt, 0))
    rows = [
        ("Localización", "Periférica, con zona clara", "Central o paracentral"),
        ("Dolor", "Leve – moderado", "Intenso"),
        ("Defecto epitelial", "Ausente o menor que el infiltrado", "Igual o mayor que el infiltrado"),
        ("Cámara anterior", "Tranquila", "Reacción, posible hipopión"),
        ("Secreción", "Escasa, acuosa", "Mucopurulenta"),
    ]
    x0, y0, cw = 150, 230, (520, 560, 560)
    rh = 92
    a = appear(lt, 0.4)
    heads = ("", "Queratitis marginal", "Queratitis infecciosa")
    cols = (MUTED, GREEN, RED)
    x = x0
    for j, hd in enumerate(heads):
        text(ctx, hd, x + 20, y0 + 50, 34, cols[j], a, bold=True)
        x += cw[j]
    rgba(ctx, (1, 1, 1), 0.25 * a)
    ctx.rectangle(x0, y0 + 75, sum(cw), 2)
    ctx.fill()
    for i, row in enumerate(rows):
        ra = appear(lt, 1.2 + i * 1.3)
        if ra <= 0:
            continue
        y = y0 + 80 + i * rh
        if i % 2 == 0:
            rgba(ctx, (1, 1, 1), 0.04 * ra)
            ctx.rectangle(x0, y, sum(cw), rh)
            ctx.fill()
        x = x0
        for j, cell in enumerate(row):
            text(ctx, cell, x + 20, y + 58, 29, WHITE if j else MUTED, ra, bold=(j == 0))
            x += cw[j]
    a2 = appear(lt, 8.5)
    card(ctx, 150, 830, 1640, 150, a2, border=ORANGE)
    text(ctx, "Considerar también:", 185, 880, 28, ORANGE, a2, bold=True)
    para(ctx, "úlcera de Mooren · queratitis ulcerativa periférica (AR, granulomatosis con poliangeítis) · "
              "flictenulosis · queratitis herpética · infiltrados por lentes de contacto",
         185, 925, 1570, 27, WHITE, a2)


def s_tratamiento(ctx, lt, d):
    header(ctx, 8, "Tratamiento", appear(lt, 0))
    steps = [
        ("Higiene palpebral", "Compresas tibias y limpieza del borde palpebral a diario (base del tratamiento)."),
        ("Antibiótico tópico", "Eritromicina o azitromicina sobre el borde palpebral para reducir la carga bacteriana."),
        ("Corticoide tópico suave", "Ciclo corto (p. ej. fluorometolona, loteprednol) o combinación "
                                    "antibiótico-esteroide, SOLO tras descartar infección."),
        ("Casos crónicos / rosácea", "Doxiciclina o azitromicina oral (evitar tetraciclinas en niños y embarazo)."),
    ]
    y = 240
    for i, (ttl, desc) in enumerate(steps):
        a = appear(lt, 0.6 + i * 2.2)
        if a <= 0:
            break
        off = (1 - a) * 30
        ctx.arc(150 - off, y + 10, 30, 0, 6.3)
        rgba(ctx, TEAL, a)
        ctx.fill()
        text(ctx, str(i + 1), 150 - off, y + 22, 32, BG, a, bold=True, align="center")
        text(ctx, ttl, 205 - off, y + 22, 34, ORANGE, a, bold=True)
        hh = para(ctx, desc, 205 - off, y + 66, 920, 27, WHITE, a)
        y += 60 + hh + 28
    a = appear(lt, 10.0)
    card(ctx, 120, 880, 1040, 115, a, border=RED)
    para(ctx, "⚠ Lentes de contacto, úlcera, dolor intenso o infiltrado atípico → raspado/cultivo y "
              "tratar como queratitis infecciosa.", 150, 927, 980, 27, WHITE, a)

    # evolución
    prog = ease_io((lt - 2.0) / (d - 4.0))
    day = int(round(prog * 14))
    amt = 1.0 - 0.95 * prog
    draw_eye(ctx, 1530, 540, 170, [(h, amt) for h in INF4], injection=amt, t=lt)
    text(ctx, "Evolución con tratamiento", 1530, 900, 28, MUTED, 1.0, align="center")
    text(ctx, f"Día {day}", 1530, 960, 46, TEAL, 1.0, bold=True, align="center")


def s_claves(ctx, lt, d):
    header(ctx, 9, "Puntos clave", appear(lt, 0))
    items = [
        "Infiltrado periférico estéril con ZONA CLARA respecto al limbo.",
        "Causa: hipersensibilidad a antígenos estafilocócicos en pacientes con blefaritis.",
        "Descartar siempre queratitis infecciosa antes de usar corticoides.",
        "Tratamiento: higiene palpebral + antibiótico ± corticoide suave de corta duración.",
        "Buen pronóstico: resuelve en 1–3 semanas; recurrente si no se controla la blefaritis.",
    ]
    y = 270
    for i, s in enumerate(items):
        a = appear(lt, 0.5 + i * 1.3)
        if a <= 0:
            break
        off = (1 - a) * 30
        ctx.move_to(140 - off, y - 10)
        ctx.line_to(155 - off, y + 5)
        ctx.line_to(182 - off, y - 25)
        ctx.set_line_width(6)
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        rgba(ctx, GREEN, a)
        ctx.stroke()
        hh = para(ctx, s, 215 - off, y, 1550, 38, WHITE, a)
        y += hh + 40


REFS = [
    "1. Mondino BJ. Inflammatory diseases of the peripheral cornea. Ophthalmology. 1988;95(4):463-72. doi:10.1016/s0161-6420(88)33164-7",
    "2. Lin A, Ahmad S, Amescua G, et al. Blepharitis Preferred Practice Pattern. Ophthalmology. 2024;131(4):P50-P86. doi:10.1016/j.ophtha.2023.12.036",
    "3. Jayamanne DG, Dayan M, Jenkins D, Porter R. The role of staphylococcal superantigens in the pathogenesis of marginal keratitis. Eye (Lond). 1997;11(Pt 5):618-21. doi:10.1038/eye.1997.165",
    "4. Liu X, Ye X, Bi Y. Staphylococcus-associated marginal keratitis secondary to pterygium surgery: a case report. BMC Ophthalmol. 2021;21(1):157. doi:10.1186/s12886-021-01914-6",
    "5. Viswalingam M, Rauz S, Morlet N, Dart JKG. Blepharokeratoconjunctivitis in children: diagnosis and treatment. Br J Ophthalmol. 2005;89(4):400-3. doi:10.1136/bjo.2004.052134",
    "6. Donshik PC, Suchecki JK, Ehlers WH. Peripheral corneal infiltrates associated with contact lens wear. Trans Am Ophthalmol Soc. 1995;93:49-60.",
]


def s_cierre(ctx, lt, d):
    header(ctx, 10, "Referencias", appear(lt, 0))
    y = 240
    for k, ref in enumerate(REFS):
        y += para(ctx, ref, 120, y, 1680, 27, WHITE, appear(lt, 0.3 + k * 0.25), lh=1.3) + 22


SCENES = [
    (s_title, 8.0), (s_que_es, 11.0), (s_anatomia, 12.0), (s_fisio, 15.0), (s_localizacion, 15.0),
    (s_sintomas, 11.0), (s_exploracion, 13.0), (s_diferencial, 15.0), (s_tratamiento, 16.0),
    (s_claves, 11.0), (s_cierre, 14.0),
]
STARTS = []
_acc = 0.0
for _fn, _d in SCENES:
    STARTS.append(_acc)
    _acc += _d
TOTAL = _acc
FADE_IN, FADE_OUT = 0.6, 0.5


def render_frame(i):
    t = i / FPS
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    draw_background(ctx, t)
    for (fn, d), st in zip(SCENES, STARTS):
        if st <= t < st + d:
            lt = t - st
            alpha = min(ease_io(lt / FADE_IN), ease_io((d - lt) / FADE_OUT))
            ctx.push_group()
            fn(ctx, lt, d)
            ctx.pop_group_to_source()
            ctx.paint_with_alpha(alpha)
            if fn is not s_title:
                chrome(ctx, t, TOTAL)
            break
    surf.flush()
    return bytes(surf.get_data())


# ---------------------------------------------------------------- música
def make_music(path):
    n = int(TOTAL * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)

    def note(m):
        return 440.0 * 2 ** ((m - 69) / 12)

    chords = [[45, 52, 57, 60, 64], [41, 48, 57, 60, 65], [48, 55, 60, 64, 67], [43, 50, 59, 62, 67]]
    clen = 8.0
    for k in range(int(TOTAL / clen) + 2):
        ch = chords[k % 4]
        st = k * clen - 1.5
        env = np.clip((t - st) / 2.0, 0, 1) * np.clip((st + clen + 3.0 - t) / 2.5, 0, 1)
        env = np.sin(env * np.pi / 2) ** 2
        mask = env > 0
        if not mask.any():
            continue
        tt = t[mask]
        sig = np.zeros(mask.sum())
        for m in ch:
            f = note(m)
            for det in (-0.12, 0.0, 0.13):
                sig += np.sin(2 * np.pi * (f + det) * tt + m)
            sig += 0.2 * np.sin(2 * np.pi * 2 * f * tt)
        out[mask] += 0.025 * env[mask] * sig
    # arpegio suave
    arp_rng = np.random.default_rng(1)
    for b in np.arange(0, TOTAL - 2, 1.0):
        ch = chords[int(b // clen) % 4]
        m = ch[arp_rng.integers(2, 5)] + 12
        s0 = int(b * SR)
        ln = int(2.5 * SR)
        tt = np.arange(ln) / SR
        tone = np.sin(2 * np.pi * note(m) * tt) * np.exp(-tt * 2.2) * (1 - np.exp(-tt * 200))
        e = min(n, s0 + ln)
        out[s0:e] += 0.035 * tone[:e - s0]
    # campanita en cada transición
    for st in STARTS[1:]:
        s0 = int(st * SR)
        ln = int(3 * SR)
        tt = np.arange(ln) / SR
        tone = (np.sin(2 * np.pi * note(84) * tt) + 0.5 * np.sin(2 * np.pi * note(91) * tt)) * np.exp(-tt * 2.5)
        e = min(n, s0 + ln)
        out[s0:e] += 0.05 * tone[:e - s0]
    # reverberación por convolución
    ir_len = int(2.5 * SR)
    ir = np.random.default_rng(2).standard_normal(ir_len) * np.exp(-np.arange(ir_len) / SR * 2.4)
    ir /= np.sqrt((ir ** 2).sum())
    size = 1 << int(np.ceil(np.log2(n + ir_len)))
    wet = np.fft.irfft(np.fft.rfft(out, size) * np.fft.rfft(ir, size), size)[:n]
    mix = 0.7 * out + 0.45 * wet
    fade = np.clip((TOTAL - t) / 3.0, 0, 1) * np.clip(t / 1.5, 0, 1)
    mix *= fade
    mix = mix / (np.abs(mix).max() + 1e-9) * 0.5
    pcm = (mix * 32767).astype(np.int16)
    stereo = np.stack([pcm, pcm], axis=1)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(stereo.tobytes())


def main():
    wav = OUT.replace(".mp4", "_music.wav")
    make_music(wav)
    nframes = int(TOTAL * FPS)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav,
           "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", OUT]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    with Pool(os.cpu_count()) as pool:
        for k, data in enumerate(pool.imap(render_frame, range(nframes), chunksize=4)):
            proc.stdin.write(data)
            if k % 300 == 0:
                print(f"frame {k}/{nframes}", flush=True)
    proc.stdin.close()
    proc.wait()
    os.remove(wav)
    if proc.returncode != 0:
        raise SystemExit("ffmpeg falló")
    print("OK", OUT, f"{TOTAL:.0f}s")


if __name__ == "__main__":
    main()

"""Builds the scene procedurally and renders frames with Cycles.  usage: build.py out W H SPP frame..."""
import math, os, sys, time
import bpy
import numpy as np
from mathutils import Vector, Quaternion, Euler
from scipy.spatial import cKDTree
import acting as A

rng = np.random.default_rng(7)
D = bpy.data
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
NF = int(A.DUR * A.FPS)


def link(o, parent=None):
    scene.collection.objects.link(o)
    if parent:
        o.parent = parent
    return o


def empty(name, parent=None):
    return link(D.objects.new(name, None), parent)


def mesh_obj(name, v, f, mat=None, parent=None, smooth=True, subsurf=0):
    m = D.meshes.new(name)
    m.from_pydata([tuple(p) for p in v], [], f)
    if smooth:
        m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    if mat:
        m.materials.append(mat)
    o = link(D.objects.new(name, m), parent)
    if subsurf:
        s = o.modifiers.new('s', 'SUBSURF')
        s.levels = s.render_levels = subsurf
    return o


def grid_faces(nu, nv, wrap=True):
    f = []
    for j in range(nv - 1):
        for i in range(nu if wrap else nu - 1):
            k = (i + 1) % nu
            f.append((j * nu + i, j * nu + k, (j + 1) * nu + k, (j + 1) * nu + i))
    return f


def ball(name, r, mat, parent=None, nu=32, nv=18):
    v = []
    for j in range(nv):
        e = -math.pi / 2 + math.pi * (j + .001) / (nv - 1 + .002)
        for i in range(nu):
            a = 2 * math.pi * i / nu
            v.append((r[0] * math.cos(e) * math.cos(a), r[1] * math.cos(e) * math.sin(a), r[2] * math.sin(e)))
    return mesh_obj(name, v, grid_faces(nu, nv), mat, parent)


def tube(name, pts, rad, mat, parent=None, n=10):
    pts = np.array(pts, float)
    v = []
    for i, p in enumerate(pts):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        d /= np.linalg.norm(d)
        a = np.cross(d, [0, 1, 0.01]); a /= np.linalg.norm(a)
        b = np.cross(d, a)
        r = rad[i] if hasattr(rad, '__len__') else rad
        for k in range(n):
            q = 2 * math.pi * k / n
            v.append(p + r * (math.cos(q) * a + math.sin(q) * b))
    f = grid_faces(n, len(pts)) + [tuple(range(n))[::-1], tuple(range(len(v) - n, len(v)))]
    return mesh_obj(name, v, f, mat, parent)


def curves_obj(name, P, R, col, mat, parent=None):
    """P: (n, k, 3) strand points, R: (n, k) radii, col: (n, 3)."""
    n, k, _ = P.shape
    h = D.hair_curves.new(name)
    h.add_curves([k] * n)
    h.position_data.foreach_set('vector', P.astype(np.float32).ravel())
    a = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT')
    a.data.foreach_set('value', R.astype(np.float32).ravel())
    c = h.attributes.new('col', 'FLOAT_COLOR', 'CURVE')
    c.data.foreach_set('color', np.c_[col, np.ones(n)].astype(np.float32).ravel())
    h.materials.append(mat)
    return link(D.objects.new(name, h), parent)


# ---------------------------------------------------------------- materials
HAZE = (.030, .062, .135)


class Mat:
    def __init__(self, name):
        self.m = D.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.out = self.t.nodes.new('ShaderNodeOutputMaterial')

    def n(self, kind, **kw):
        x = self.t.nodes.new('ShaderNode' + kind)
        for k, v in kw.items():
            if k.startswith('_'):
                setattr(x, k[1:], v)
            else:
                x.inputs[k.replace('_', ' ')].default_value = v
        return x

    def l(self, a, b):
        self.t.links.new(a, b)

    def finish(self, sh, haze=False):
        if haze:
            cam = self.n('CameraData')
            mr = self.n('MapRange', _interpolation_type='SMOOTHSTEP')
            for k, v in zip(('From Min', 'From Max', 'To Min', 'To Max'), (9, 62, 0, .93)):
                mr.inputs[k].default_value = v
            self.l(cam.outputs['View Distance'], mr.inputs['Value'])
            em = self.n('Emission', Color=(*HAZE, 1), Strength=1.)
            mx = self.n('MixShader')
            self.l(mr.outputs['Result'], mx.inputs[0]); self.l(sh, mx.inputs[1]); self.l(em.outputs[0], mx.inputs[2])
            sh = mx.outputs[0]
        self.l(sh, self.out.inputs[0])
        return self.m


def principled(name, col, rough=.5, sss=0., coat=0., haze=False, spec=.5):
    M = Mat(name)
    p = M.n('BsdfPrincipled', Base_Color=(*col, 1), Roughness=rough)
    p.inputs['Subsurface Weight'].default_value = sss
    p.inputs['Subsurface Radius'].default_value = (.1, .05, .03)
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Specular IOR Level'].default_value = spec
    return M.finish(p.outputs[0], haze)


def fuzz(name, haze=False, trans=.35, gloss=.06):
    M = Mat(name)
    at = M.n('Attribute', _attribute_name='col')
    d, tr, g = M.n('BsdfDiffuse'), M.n('BsdfTranslucent'), M.n('BsdfAnisotropic', Roughness=.45)
    M.l(at.outputs['Color'], d.inputs['Color']); M.l(at.outputs['Color'], tr.inputs['Color'])
    m1, m2 = M.n('MixShader', Fac=trans), M.n('MixShader', Fac=gloss)
    M.l(d.outputs[0], m1.inputs[1]); M.l(tr.outputs[0], m1.inputs[2])
    M.l(m1.outputs[0], m2.inputs[1]); M.l(g.outputs[0], m2.inputs[2])
    return M.finish(m2.outputs[0], haze)


def emissive(name, col, strength=1.):
    M = Mat(name)
    e = M.n('Emission', Color=(*col, 1), Strength=strength)
    M.finish(e.outputs[0])
    return M.m, e.inputs['Strength']


black = principled('eye', (.008, .007, .012), .06, coat=1.)
glint, _ = emissive('glint', (1, .97, .9), 3.2)
mouth_m = principled('mouth', (.09, .012, .018), .5)
FUR = fuzz('fur', trans=.3, gloss=.05)
GRASS = fuzz('grass', haze=True, trans=.45, gloss=.05)

# ---------------------------------------------------------------- keyframing
tracks = {}


def key(db, path, idx, f, val):
    tracks.setdefault((db, path, idx), np.zeros(NF + 1))[f] = val


def key3(o, path, f, v):
    for i, x in enumerate(v):
        key(o, path, i, f, x)


CUT_FRAMES = {round(c * A.FPS) - 1 for c in A.CUTS[1:]}


def flush():
    acts = {}
    fr = np.arange(NF + 1)
    linear, const = 1, 0
    interp = np.array([const if f in CUT_FRAMES else linear for f in fr], dtype=np.int32)
    for (db, path, idx), v in tracks.items():
        a = acts.get(db)
        if a is None:
            a = acts[db] = D.actions.new(db.name)
            db.animation_data_create().action = a
        fc = a.fcurve_ensure_for_datablock(db, path, index=max(idx, 0))
        fc.keyframe_points.add(NF + 1)
        fc.keyframe_points.foreach_set('co', np.c_[fr, v].ravel())
        fc.keyframe_points.foreach_set('interpolation', interp)
        fc.update()


# ---------------------------------------------------------------- Pip
def surf(az, el):
    """Body surface: egg, slightly pear-shaped. az=0 faces -Y."""
    r = .5 * np.cos(el) * (1 - .13 * np.sin(el))
    return np.stack([r * np.sin(az), -r * np.cos(az), .5 + .5 * np.sin(el)], -1)


def surf_n(az, el, e=1e-3):
    n = np.cross(surf(az + e, el) - surf(az - e, el), surf(az, el + e) - surf(az, el - e))
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)


def strands(p, n, length, comb, k=5, clumps=1500, clump=.45, jitter=.25, gravity=.35):
    N = len(p)
    c = p[rng.choice(N, min(clumps, N), replace=False)]
    _, ci = cKDTree(c).query(p)
    d = n + comb + rng.normal(0, jitter, (N, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    L = length * rng.uniform(.65, 1.15, N)
    s = np.linspace(0, 1, k)
    P = p[:, None] + d[:, None] * (L[:, None] * s)[..., None]
    P[..., 2] -= gravity * (L[:, None] * s ** 2)
    P = P + (c[ci][:, None] - p[:, None]) * (np.broadcast_to(clump, (N,))[:, None] * s ** 1.5)[..., None]
    return P


pip_root, pip_body = empty('pip'), None
pip_body = empty('pip_body', pip_root)
skin = principled('skin', (.55, .22, .09), .9)
NU, NV = 96, 64
EL = np.linspace(-math.pi / 2 + .001, math.pi / 2 - .001, NV)
v = surf(np.tile(np.linspace(0, 2 * np.pi, NU, endpoint=False), NV), np.repeat(EL, NU))
body_m = mesh_obj('body', v, grid_faces(NU, NV), FUR, pip_body)
N, M = 62000, NU * NV
# the last M samples are the mesh vertices, so skin and fur share one colour map
az = np.r_[rng.uniform(-np.pi, np.pi, N), (np.tile(np.linspace(0, 2 * np.pi, NU, endpoint=False), NV) + np.pi) % (2 * np.pi) - np.pi]
el = np.r_[np.arcsin(rng.uniform(-1, 1, N)), np.repeat(EL, NU)]
p, n = surf(az, el), surf_n(az, el)
comb = np.array([[0, 0, -.55]])
patch = np.clip(1.35 - np.hypot(az / .95, (el + .18) / .72), 0, 1)
patch = np.clip(patch * 3.2, 0, 1)[:, None]
base = np.array([.93, .37, .11]) * (1 + .18 * np.sin(el))[:, None]
cream = np.array([1.0, .74, .43])
col = base * (1 - patch) + cream * patch
for sx in (-1, 1):     # blush
    b = np.exp(-(((az - sx * .74) / .17) ** 2 + ((el - .02) / .13) ** 2))[:, None]
    col = col * (1 - .75 * b) + np.array([.95, .24, .20]) * .75 * b
body_m.data.attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[col[N:] * .8, np.ones(M)].astype(np.float32).ravel())
p, n, el, patch, col = p[:N], n[:N], el[:N], patch[:N], col[:N]
col = np.clip(col * rng.uniform(.84, 1.1, (N, 1)), 0, 1)
length = .062 + .05 * np.clip((el - .7) / .8, 0, 1) - .028 * patch[:, 0]
P = strands(p, n, length, comb, clump=.42 * (1 - patch[:, 0]))
R = .0027 * np.linspace(1, .25, 5)[None] * np.ones((N, 1))
curves_obj('fur', P, R, col, FUR, pip_body)


def fuzzy_blob(name, r, colr, parent, N=6000, L=.04, offset=(0, 0, 0)):
    """Ellipsoid limb with fur; origin at `offset` from centre."""
    o = ball(name, r, skin, parent, 24, 14)
    o.data.transform(__import__('mathutils').Matrix.Translation(offset))
    d = rng.normal(size=(N, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True)
    r = np.array(r)
    q, nn = d * r, d / r
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    P = strands(q + np.array(offset), nn, np.full(N, L), np.zeros(3), clumps=300, gravity=.25)
    c = np.clip(np.array(colr) * rng.uniform(.8, 1.12, (N, 1)), 0, 1)
    curves_obj(name + '_fur', P, .0026 * np.linspace(1, .25, 5)[None] * np.ones((N, 1)), c, FUR, o)
    return o


arms = {s: fuzzy_blob('arm' + s, (.075, .085, .18), (.84, .30, .09), pip_body, offset=(0, 0, -.11)) for s in 'LR'}
feet = {s: fuzzy_blob('foot' + s, (.125, .175, .085), (.70, .22, .07), pip_root) for s in 'LR'}

eyes, glints = {}, {}
for s in 'LR':
    eyes[s] = ball('eye' + s, (.074, .045, .092), black, pip_body)
    g1 = ball('g1' + s, (.019, .008, .023), glint, eyes[s], 14, 10); g1.location = (.022, -.041, .036)
    g2 = ball('g2' + s, (.009, .005, .010), glint, eyes[s], 12, 8); g2.location = (-.026, -.039, -.032); glints[s] = (g1, g2)

# mouth: smile line + open mouth
w = np.linspace(-1, 1, 17)
smile_pts = np.c_[w * .058, np.zeros(17), .026 * w ** 2 - .013]
smile = tube('smile', smile_pts, .0085 * np.sqrt(1.02 - w ** 4 * .75), mouth_m, pip_body)
mouth_o = ball('mouth_o', (.05, .022, .052), mouth_m, pip_body, 24, 14)
tongue = ball('tongue', (.030, .012, .020), principled('tongue', (.85, .16, .14), .4), mouth_o, 16, 10)
tongue.location = (0, -.013, -.024)

# sprout with bend shape keys
leaf_m = principled('leaf', (.16, .50, .09), .45, sss=.25)
stem = tube('stem', [(0, 0, z) for z in np.linspace(0, .30, 12)], np.linspace(.017, .011, 12), leaf_m, pip_body)
lv, lf = [], []
for sgn in (-1, 1):
    b0 = len(lv)
    U, W = 13, 7
    for i in range(U):
        u = i / (U - 1)
        wd = .078 * math.sin(math.pi * u ** .8) ** .8 + .001
        for j in range(W):
            q = j / (W - 1) * 2 - 1
            lv.append((sgn * (.005 + .21 * u), q * wd, .295 + .11 * math.sin(u * 2.2) - .02 * u + .028 * q * q - .02 * (1 - abs(q)) * (u < .97)))
    for i in range(U - 1):
        for j in range(W - 1):
            k = b0 + i * W + j
            lf.append((k, k + 1, k + W + 1, k + W))
leaves = mesh_obj('leaves', lv, lf, leaf_m, pip_body, subsurf=1)
sol = leaves.modifiers.new('t', 'SOLIDIFY'); sol.thickness = .012
for o in (stem, leaves):
    o.shape_key_add(name='Basis')
    for nm, ax in (('bx', 0), ('by', 1)):
        sk = o.shape_key_add(name=nm)
        sk.slider_min, sk.slider_max = -3, 3
        for i, vv in enumerate(o.data.vertices):
            c = vv.co.copy()
            h = max(c.z, 0) / .3
            c[ax] += .16 * h * h
            c.z -= .035 * h * h
            sk.data[i].co = c


def drive_pip():
    vel = np.zeros(2); ben = np.zeros(2); prev = None; pv = np.zeros(2)
    for f in range(NF + 1):
        t = min(f / A.FPS, A.DUR - 1e-3)
        q = A.pip(t)
        sz = 1 + q['s']; sx = 1 / math.sqrt(max(sz, .3))
        key3(pip_root, 'location', f, (q['x'], q['y'], q['g'] - .01))
        key3(pip_root, 'rotation_euler', f, (0, 0, q['yaw']))
        key3(pip_body, 'location', f, (q['shake'], 0, .055 + q['air']))
        key3(pip_body, 'scale', f, (sx, sx, sz))
        key3(pip_body, 'rotation_euler', f, (q['lean'], q['roll'], 0))
        dang = A.sm(.02, .2, q['air'])
        for s, sg in (('L', 1), ('R', -1)):
            key3(feet[s], 'location', f, (sg * .185 * (1 + .35 * (sx - 1)), -.13 + .05 * dang, .07 + max(0, q['air'] - .035 * dang)))
            key3(feet[s], 'rotation_euler', f, (.65 * dang, 0, sg * .25))
            # arms hang at the sides; angle 0 = down, pi = up (swing outwards and forwards)
            a = .32 + q['a' + s]
            base = surf(np.array(sg * 1.42), np.array(.06 + .12 * min(a, 2)))
            key3(arms[s], 'location', f, base * np.array([.98, 1, 1]))
            ln = 1 + .4 * (q.get('reach', 0) + q.get('reachL', 0) * (s == 'L'))
            key3(arms[s], 'scale', f, (1, 1, ln))
            key3(arms[s], 'rotation_euler', f, (.30 + .30 * math.sin(min(a, 3.1)), -sg * a, 0))
            ea, ee = sg * .40 + q['lx'] * .42, .17 + q['ly'] * .36
            pp, nn = surf(np.array(ea), np.array(ee)), surf_n(np.array(ea), np.array(ee))
            key3(eyes[s], 'location', f, pp + nn * .024)
            key3(eyes[s], 'rotation_euler', f, (-(ee - .02), 0, ea))
            bl = q['eye']
            key3(eyes[s], 'scale', f, (1 + .10 * (1 - min(bl, 1)), 1, max(bl, .07)))
            for g_ in glints[s]:
                key3(g_, 'scale', f, (A.sm(.3, .6, bl),) * 3)
        ea, ee = q['lx'] * .42, -.09 + q['ly'] * .36
        pp, nn = surf(np.array(ea), np.array(ee)), surf_n(np.array(ea), np.array(ee))
        op = A.clamp(q['open'])
        key3(smile, 'location', f, pp + nn * .036)
        key3(smile, 'rotation_euler', f, (-ee, 0, ea))
        k = 0 if op > .12 else 1
        key3(smile, 'scale', f, (k * (.7 + .55 * q['smile']), k, k * (.25 + 1.0 * q['smile'])))
        key3(mouth_o, 'location', f, pp + nn * .028 + np.array([0, 0, -.012 * op]))
        key3(mouth_o, 'rotation_euler', f, (-ee, 0, ea))
        k = op if op > .12 else 0
        key3(mouth_o, 'scale', f, (k * (.75 + .5 * q['smile']), min(1, k * 2), k))
        # sprout: spring-damper chasing the acceleration of the head
        top = np.array([q['x'] * math.sin(q['yaw']) + q['lean'] * 1.0, (q['air'] + q['s'] * 1.0)])
        if prev is None or (f - 1) in CUT_FRAMES:
            prev, pv, vel, ben = top, np.zeros(2), np.zeros(2), np.zeros(2)
        nv = (top - prev) * A.FPS
        acc = (nv - pv) * A.FPS
        prev, pv = top, nv
        drive = np.array([np.clip(-acc[0] * .028, -.9, .9), np.clip(-acc[1] * .017, -1, 1)])
        for _ in range(8):
            h = 1 / A.FPS / 8
            vel = vel + h * ((drive - ben) * 210 - vel * 9)
            ben = ben + h * vel
        held = 1.0 if A.shot(t) == 3 and t < A.LAUNCH else 0
        by = np.clip(-ben[0] + ben[1] * .55, -1.6, 1.6) + .10 * A.wobble(t * 1.2) + .95 * held
        bx = np.clip(ben[1] * .4, -1, 1) + .12 * A.wobble(t, 3) + q['roll'] * .8
        for o in (stem, leaves):
            ks = o.data.shape_keys
            key(ks, 'key_blocks["bx"].value', -1, f, bx)
            key(ks, 'key_blocks["by"].value', -1, f, by)


stem.location = leaves.location = (0, .10, .985)

# ---------------------------------------------------------------- star
star_root = empty('star'); star_root.rotation_mode = 'XYZ'
star_in = empty('star_in', star_root)      # spin about its own facing axis
sm_mat = Mat('star')
geo = sm_mat.n('LayerWeight', Blend=.35)
ramp = sm_mat.n('MixRGB', Color1=(1, .52, .09, 1), Color2=(1, .22, .015, 1))
sm_mat.l(geo.outputs['Facing'], ramp.inputs[0])
sem = sm_mat.n('Emission'); sm_mat.l(ramp.outputs[0], sem.inputs['Color'])
spb = sm_mat.n('BsdfPrincipled', Base_Color=(.95, .50, .10, 1), Roughness=.35)
spb.inputs['Subsurface Weight'].default_value = .3
add = sm_mat.n('AddShader'); sm_mat.l(sem.outputs[0], add.inputs[0]); sm_mat.l(spb.outputs[0], add.inputs[1])
star_mat = sm_mat.finish(add.outputs[0])
star_glow_sock = sem.inputs['Strength']

nu, nv_ = 100, 26
sv = []
for j in range(nv_):
    e = -math.pi / 2 + math.pi * (j + .001) / (nv_ - 1 + .002)
    for i in range(nu):
        a = 2 * math.pi * i / nu
        lobe = (.5 + .5 * math.cos(5 * a)) ** 1.15
        rr = .20 + .135 * lobe
        ce = abs(math.cos(e)) ** .85
        th = .125 * (1 - .28 * lobe * ce)
        sv.append((rr * ce * math.sin(a), th * math.sin(e), rr * ce * math.cos(a)))
star_m = mesh_obj('star_mesh', sv, grid_faces(nu, nv_), star_mat, star_in)
star_m.visible_shadow = False
seyes, sclosed = {}, {}
for s, sg in (('L', 1), ('R', -1)):
    e = seyes[s] = ball('se' + s, (.027, .016, .037), black, star_in, 20, 12)
    g = ball('sg' + s, (.008, .004, .010), glint, e, 10, 8); g.location = (.008, -.0145, .014)
    ww = np.linspace(-1, 1, 11)
    c = sclosed[s] = tube('sc' + s, np.c_[ww * .032, np.zeros(11), .015 * ww ** 2 - .008], .0065, black, star_in, 8)
ssmile = tube('ssmile', np.c_[w * .034, np.zeros(17), .017 * w ** 2 - .008], .0062, black, star_in, 8)
sl = D.lights.new('starlight', 'POINT'); sl.color = (1, .56, .20); sl.shadow_soft_size = .16
sl_o = link(D.objects.new('starlight', sl), star_root)
sl_o.location = (0, -.05, 0)

# tail (cone with fading emission)
TM = Mat('tail')
tc = TM.n('TexCoord'); sep = TM.n('SeparateXYZ'); TM.l(tc.outputs['Generated'], sep.inputs[0])
pw = TM.n('Math', _operation='POWER'); inv = TM.n('Math', _operation='SUBTRACT'); inv.inputs[0].default_value = 1
TM.l(sep.outputs['Z'], inv.inputs[1]); TM.l(inv.outputs[0], pw.inputs[0]); pw.inputs[1].default_value = 1.8
lw = TM.n('LayerWeight', Blend=.5); inv2 = TM.n('Math', _operation='SUBTRACT'); inv2.inputs[0].default_value = 1
TM.l(lw.outputs['Facing'], inv2.inputs[1])
mu = TM.n('Math', _operation='MULTIPLY'); TM.l(pw.outputs[0], mu.inputs[0]); TM.l(inv2.outputs[0], mu.inputs[1])
mu2 = TM.n('Math', _operation='MULTIPLY'); TM.l(mu.outputs[0], mu2.inputs[0]); mu2.inputs[1].default_value = 1.1
te = TM.n('Emission', Color=(1, .50, .13, 1)); TM.l(mu2.outputs[0], te.inputs['Strength'])
ta = TM.n('AddShader'); TM.l(te.outputs[0], ta.inputs[0]); TM.l(TM.n('BsdfTransparent').outputs[0], ta.inputs[1])
zs = np.linspace(0, 1, 24)
tail = tube('tail', [(0, 0, z) for z in zs], .25 * (1 - zs) ** .8 * np.sqrt(np.minimum(1, .02 + zs * 7)) + .001, TM.finish(ta.outputs[0]), n=24)
tail.rotation_mode = 'QUATERNION'; tail.visible_shadow = False; tail.visible_diffuse = False


def drive_star():
    for f in range(NF + 1):
        t = min(f / A.FPS, A.DUR - 1e-3)
        q = A.star(t)
        k = q['k']; sz = 1 + q['s']; sx = 1 / math.sqrt(max(sz, .3))
        key3(star_root, 'location', f, q['p'])
        key3(star_root, 'rotation_euler', f, (q['rx'], 0, q['rz']))
        key3(star_root, 'scale', f, (k * sx, k * sx, k * sz))
        key3(star_in, 'rotation_euler', f, (0, q['spin'], 0))
        for s, sg in (('L', 1), ('R', -1)):
            x, z = sg * .078 + q['gx'] * .03, .028 + q['gy'] * .035
            y = -.118 + .5 * (x * x + z * z)
            key3(seyes[s], 'location', f, (x, y, z)); key3(sclosed[s], 'location', f, (x, y - .008, z))
            op = q['eye']
            key3(seyes[s], 'scale', f, (1, 1, op) if op > .15 else (0, 0, 0))
            key3(sclosed[s], 'scale', f, (0, 0, 0) if op > .15 else (1, 1, 1))
        key3(ssmile, 'location', f, (q['gx'] * .03, -.126, -.034 + q['gy'] * .03))
        key3(ssmile, 'scale', f, (1, 1, q['smile'] if abs(q['smile']) > .08 else .08))
        key(star_mat.node_tree, f'nodes["{sem.name}"].inputs[1].default_value', -1, f, .16 + .50 * q['glow'])
        flash = 0
        key(sl, 'energy', -1, f, (26 * q['glow'] + flash) * (1 if k else 0) * min(k, 1.3) ** 2)
        key3(tail, 'location', f, q['p'] + np.array([0, .16 * k, 0]) + .04 * q['tdir'])
        key3(tail, 'scale', f, (1.15 * k * (q['tail'] > .02), 1.15 * k * (q['tail'] > .02), q['tail']))
        qq = Vector((0, 0, 1)).rotation_difference(Vector(q['tdir']))
        key3(tail, 'rotation_quaternion', f, qq)


# ---------------------------------------------------------------- sparkles
def drive_sparkles():
    r = np.random.default_rng(3)
    spark_m, _ = emissive('spark', (1, .62, .22), 9.)
    src = ball('spark', (1, 1, 1), spark_m, None, 8, 6).data
    D.objects.remove(D.objects['spark'])
    births = []
    births += [(b, .5, .18) for b in np.linspace(2.4, 3.72, 34)]
    births += [(3.76 + r.uniform(0, .05), 1.0, 3.2) for _ in range(34)]
    births += [(A.WAKE + r.uniform(0, .06), .8, 1.3) for _ in range(20)]
    births += [(b, .9, .35) for b in np.linspace(18.02, 19.45, 46)]
    births += [(b, 1.0, .35) for b in np.linspace(19.5, 21.7, 56)]
    births += [(A.ARRIVE + r.uniform(0, .05), 1.3, 3.0) for _ in range(46)]
    for i, (b, life, spd) in enumerate(births):
        o = link(D.objects.new(f'sp{i}', src))
        o.visible_shadow = False
        d = r.normal(size=3); d /= np.linalg.norm(d)
        if abs(b - A.WAKE) < .1 or abs(b - 3.78) < .06:
            d[2] = abs(d[2]) + .35
        p0 = A.star(b)['p'] + r.normal(size=3) * .07
        v = d * spd * r.uniform(.45, 1)
        size, L, ph = r.uniform(.009, .024), life * r.uniform(.6, 1.1), r.uniform(0, 6)
        for f in range(NF + 1):
            a = f / A.FPS - b
            on = 0 <= a < L and A.shot(f / A.FPS) == A.shot(b)
            u = a / L if on else 0
            sc = size * (1 - u) ** .7 * min(1, a * 20) * (.7 + .3 * math.sin(a * 34 + ph)) if on else 0
            aa = max(a, 0)
            drag = (1 - math.exp(-2.6 * aa)) / 2.6
            key3(o, 'location', f, p0 + v * drag + np.array([0, 0, -.35 * min(aa, L) ** 2]))
            key3(o, 'scale', f, (sc, sc, sc))


def drive_fireflies():
    r = np.random.default_rng(12)
    ffm, _ = emissive('firefly', (.85, 1, .25), 16.)
    src = ball('ff', (1, 1, 1), ffm, None, 10, 8).data
    D.objects.remove(D.objects['ff'])
    for i in range(34):
        o = link(D.objects.new(f'ff{i}', src)); o.visible_shadow = False
        site = i % 2
        c = np.array(A.SITE if site else A.HOME) + r.uniform(-1, 1, 2) * np.array([4.2, 3.6]) + np.array([0, 1.7])
        z, ph, sp = r.uniform(.35, 1.9), r.uniform(0, 40), r.uniform(.5, 1.1)
        for f in range(NF + 1):
            t = f / A.FPS
            x = c[0] + .7 * A.wobble(t * .55 * sp, ph); y = c[1] + .5 * A.wobble(t * .45 * sp, ph + 9)
            key3(o, 'location', f, (x, y, float(A.height(x, y)) + z + .3 * A.wobble(t * .7 * sp, ph + 4)))
            s = .013 * (.12 + .88 * max(0, math.sin(t * 1.5 * sp + ph)) ** 1.5)
            key3(o, 'scale', f, (s, s, s))


# ---------------------------------------------------------------- landscape
def rand_disc(n, r0, r1, c=(0, 0)):
    r = np.sqrt(rng.uniform(r0 ** 2, r1 ** 2, n)); a = rng.uniform(0, 2 * np.pi, n)
    return c[0] + r * np.cos(a), c[1] + r * np.sin(a)


gm = principled('ground', (.018, .045, .016), 1., haze=True, spec=0.)
rs = np.concatenate([np.linspace(.01, 14, 60), np.linspace(14.5, 75, 60)])
aa = np.linspace(0, 2 * np.pi, 160, endpoint=False)
gx, gy = np.outer(rs, np.cos(aa)).ravel(), np.outer(rs, np.sin(aa)).ravel()
ground = mesh_obj('ground', np.c_[gx, gy, A.height(gx, gy)], grid_faces(160, 120), gm)


def patchn(x, y):
    return .5 + .25 * np.sin(x * 1.7 + 1.3 * np.sin(y * 1.1)) + .25 * np.sin(y * 2.1 + 1.7 * np.sin(x * .9 + 2))


def grass(name, x, y, L, rad, k=4):
    n = len(x)
    z = A.height(x, y)
    q = patchn(x, y)
    L = L * (.55 + .75 * q) * rng.uniform(.55, 1.25, n)
    a = rng.uniform(0, 2 * np.pi, n); lean = rng.uniform(.05, .75, n)
    s = np.linspace(0, 1, k)
    P = np.zeros((n, k, 3))
    P[..., 0] = x[:, None] + (np.cos(a) * lean * L)[:, None] * s ** 1.8
    P[..., 1] = y[:, None] + (np.sin(a) * lean * L)[:, None] * s ** 1.8
    P[..., 2] = z[:, None] - .02 + L[:, None] * s * (1 - .22 * lean[:, None] * s)
    c1, c2 = np.array([.045, .17, .045]), np.array([.16, .33, .055])
    m = np.clip(q[:, None] + rng.normal(0, .22, (n, 1)), 0, 1)
    col = (c1 * (1 - m) + c2 * m) * rng.uniform(.75, 1.2, (n, 1))
    R = rad * np.array([1, .9, .6, .08])[None] * rng.uniform(.7, 1.25, (n, 1))
    return curves_obj(name, P, R, col, GRASS)


x1, y1 = rand_disc(48000, 0, 6.2, (1.5, -.6))
x2, y2 = rand_disc(30000, 0, 4.2, A.SITE)
x3, y3 = rand_disc(34000, 6, 15, (1.5, 0))
x4, y4 = rand_disc(22000, 14, 34)
keep = np.hypot(x2 - A.SITE[0], y2 - A.SITE[1]) > .20
near = grass('g1', np.r_[x1, x2[keep]], np.r_[y1, y2[keep]], .22, .0125)
mid = grass('g2', x3, y3, .32, .026)
grass('g3', x4, y4, .5, .06)


def wind(objs):
    g = D.node_groups.new('wind', 'GeometryNodeTree')
    g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N = lambda k: g.nodes.new(k)
    L = g.links.new
    i, o, sp = N('NodeGroupInput'), N('NodeGroupOutput'), N('GeometryNodeSetPosition')
    pos, tm, par = N('GeometryNodeInputPosition'), N('GeometryNodeInputSceneTime'), N('GeometryNodeSplineParameter')
    cx = N('ShaderNodeCombineXYZ'); mt = N('ShaderNodeMath'); mt.operation = 'MULTIPLY'; mt.inputs[1].default_value = -.75
    L(tm.outputs['Seconds'], mt.inputs[0]); L(mt.outputs[0], cx.inputs[0]); L(mt.outputs[0], cx.inputs[2])
    ad = N('ShaderNodeVectorMath'); ad.operation = 'ADD'; L(pos.outputs[0], ad.inputs[0]); L(cx.outputs[0], ad.inputs[1])
    nz = N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = .75; nz.inputs['Detail'].default_value = 1.5
    L(ad.outputs[0], nz.inputs['Vector'])
    sb = N('ShaderNodeVectorMath'); sb.operation = 'SUBTRACT'; sb.inputs[1].default_value = (.42, .5, .5)
    L(nz.outputs['Color'], sb.inputs[0])
    pw = N('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 1.7; L(par.outputs['Factor'], pw.inputs[0])
    sc = N('ShaderNodeVectorMath'); sc.operation = 'SCALE'; L(sb.outputs[0], sc.inputs[0])
    m3 = N('ShaderNodeMath'); m3.operation = 'MULTIPLY'; m3.inputs[1].default_value = .42
    L(pw.outputs[0], m3.inputs[0]); L(m3.outputs[0], sc.inputs['Scale'])
    fl = N('ShaderNodeVectorMath'); fl.operation = 'MULTIPLY'; fl.inputs[1].default_value = (1, 1, .12); L(sc.outputs[0], fl.inputs[0])
    L(i.outputs[0], sp.inputs['Geometry']); L(fl.outputs[0], sp.inputs['Offset']); L(sp.outputs[0], o.inputs[0])
    for ob in objs:
        m = ob.modifiers.new('wind', 'NODES'); m.node_group = g
        ob.cycles.use_deform_motion = False


wind([near, mid])

# fuzzy pines (3 prototypes, instanced)
bark = principled('bark', (.05, .028, .018), .9, haze=True)


def pine(name, seed):
    r = np.random.default_rng(seed)
    H, n = 3.2, 13000
    h = 1 - np.sqrt(r.uniform(0, 1, n)); a = r.uniform(0, 2 * np.pi, n)
    tier = 7.0
    fr = (h * tier) % 1
    rad = (1 - h) ** .9 * (.62 + .55 * (1 - fr)) * .95
    lob = 1 + .12 * np.sin(a * 5 + np.floor(h * tier) * 2.1 + seed)
    rr = rad * lob * np.sqrt(r.uniform(.25, 1, n))
    p = np.c_[rr * np.cos(a), rr * np.sin(a), .45 + h * H - .10 * rr]
    d = np.c_[np.cos(a), np.sin(a), np.full(n, -.45)] + r.normal(0, .3, (n, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    s = np.linspace(0, 1, 4); L = .21 * r.uniform(.6, 1.2, n)
    P = p[:, None] + d[:, None] * (L[:, None] * s)[..., None]; P[..., 2] -= .05 * s ** 2
    c = np.array([.028, .115, .075]) * r.uniform(.6, 1.35, (n, 1)) + np.array([.02, .04, .0]) * h[:, None]
    o = curves_obj(name, P, .016 * np.array([1, .9, .6, .15])[None] * np.ones((n, 1)), c, GRASS)
    tr = tube(name + 't', [(0, 0, z) for z in np.linspace(-.3, 3.3, 8)], np.linspace(.13, .02, 8), bark)
    return o, tr


protos = [pine(f'pine{i}', i) for i in range(3)]
for o, tr in protos:
    o.location.z = tr.location.z = -50
spots = [(-3.6, 3.0, 1.25), (-4.9, 1.6, .85), (-3.2, 5.2, 1.6), (8.4, 6.8, 1.3), (9.6, 4.9, 1.0), (7.3, 8.8, 1.55), (1.2, 11.5, 1.1),
         (-7.5, 7, 1.7), (3.2, 13.2, 1.3), (-1.2, 14.5, 1.5), (11.5, 10, 1.8)]
tries = 0
while len(spots) < 120 and tries < 9000:
    tries += 1
    x, y = (float(q[0]) for q in rand_disc(1, 13, 55))
    if y < 3 or any(math.hypot(x - a, y - b) < 1.3 * c for a, b, c in spots):
        continue
    spots.append((x, y, rng.uniform(1.0, 2.3)))
for i, (x, y, k) in enumerate(spots):
    pr = protos[i % 3]
    rot, tilt = rng.uniform(0, 6.28), rng.normal(0, .04)
    for part in pr:
        o = link(D.objects.new(f'tree{i}', part.data))
        o.location = (x, y, float(A.height(x, y)) - .05); o.rotation_euler = (tilt, 0, rot); o.scale = (k * .95, k * .95, k)

# mushrooms, flowers, stones
cap_m = principled('cap', (.62, .035, .03), .3, sss=.15, coat=.4)
dot_m = principled('dot', (.9, .84, .72), .6)
stalk_m = principled('stalk', (.78, .66, .5), .6, sss=.2)


def lathe(name, prof, mat, parent):
    n = 28
    v = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z) for r, z in prof for i in range(n)]
    return mesh_obj(name, v, grid_faces(n, len(prof)), mat, parent)


def mushroom(x, y, k, tilt):
    e = empty('mush'); e.location = (x, y, float(A.height(x, y)) - .02); e.scale = (k, k, k); e.rotation_euler = (tilt, tilt * .6, x * 3)
    lathe('st', [(.055, 0), (.045, .1), (.04, .2), (.05, .3)], stalk_m, e)
    lathe('cp', [(.02, .27), (.10, .265), (.17, .25), (.19, .265), (.18, .31), (.14, .37), (.08, .41), (.001, .425)], cap_m, e)
    for a, el in ((0, .9), (1.3, .5), (2.5, .85), (3.6, .45), (4.7, .8), (5.5, .4)):
        rr = .185 * math.cos(el * 1.1)
        d = ball('d', (.022, .022, .012), dot_m, e, 12, 8)
        d.location = (rr * math.cos(a), rr * math.sin(a), .285 + .14 * math.sin(el * 1.25))
        d.rotation_euler = (0, math.pi / 2 - el * 1.25, a)


gx0, gy0 = A.SITE
for m in ((-1.15, -.35, .95, .10), (-1.42, -.12, .62, -.12), (2.5, .9, .8, .08), (gx0 + .78, gy0 + .55, 1.15, -.1), (gx0 + 1.08, gy0 + .35, .7, .14),
          (gx0 - 2.1, gy0 + 1.0, 1.0, .05), (gx0 + .55, gy0 - .75, .42, .1)):
    mushroom(*m)
pet = [principled('pet%d' % i, c, .7, sss=.2) for i, c in enumerate(((.80, .78, .92), (.55, .38, .85), (.92, .70, .30)))]
cen = principled('cen', (.95, .55, .05), .7)
flower_src = []
for i in range(3):
    v, f = [], []
    for a in range(5):
        an = a * 2 * math.pi / 5; b0 = len(v)
        for u in range(5):
            for wv in (-1, 0, 1):
                r_ = .012 + .05 * u / 4; wd = .024 * math.sin(math.pi * (.12 + .8 * u / 4)) * wv
                v.append((r_ * math.cos(an) - wd * math.sin(an), r_ * math.sin(an) + wd * math.cos(an), .012 * (u / 4) ** 2 + .006 * abs(wv)))
        for u in range(4):
            for q in range(2):
                k = b0 + u * 3 + q; f.append((k, k + 1, k + 4, k + 3))
    fo = mesh_obj('fl%d' % i, v, f, pet[i], None, subsurf=1); fo.location.z = -50
    flower_src.append(fo.data)
cen_src = ball('cen', (.014, .014, .010), cen, None, 10, 8); cen_src.location.z = -50
fxy = np.r_[np.c_[rand_disc(90, .75, 6, (1, -.4))], np.c_[rand_disc(60, .85, 4, A.SITE)]]
for i, (x, y) in enumerate(fxy):
    if math.hypot(x - (gx0 - .9), y - gy0) < .7 or patchn(x, y) < .42:
        continue
    z = float(A.height(x, y)) + rng.uniform(.15, .27)
    rot = (rng.normal(.45, .25), rng.normal(0, .25), rng.uniform(0, 6)) if i % 3 else (rng.normal(.8, .2), 0, rng.normal(0, .4))
    k = rng.uniform(.8, 1.35)
    for dt in (flower_src[i % 3], cen_src.data):
        o = link(D.objects.new('f', dt)); o.location = (x, y, z); o.rotation_euler = rot; o.scale = (k, k, k)
        if dt is flower_src[i % 3]:
            m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 1
stone = principled('stone', (.11, .12, .15), .85)
for x, y, k in ((1.9, -1.2, .24), (2.25, -1.05, .15), (-2.3, .5, .32), (gx0 - 1.9, gy0 + 1.9, .4), (gx0 + 1.7, gy0 + 1.3, .3)):
    s = ball('stone', (k, k * .8, k * .6), stone, None, 24, 14)
    for vv in s.data.vertices:
        c = vv.co / k
        vv.co *= 1 + .10 * math.sin(c.x * 4 + x * 7) * math.cos(c.y * 5 + y) + .06 * math.sin(c.z * 9 + c.x * 6)
    s.location = (x, y, float(A.height(x, y)) + k * .12)

# ---------------------------------------------------------------- sky
wd = scene.world = D.worlds.new('w'); wd.use_nodes = True
nt = wd.node_tree; nt.nodes.clear()
N_ = lambda k: nt.nodes.new('ShaderNode' + k); L_ = nt.links.new
tc, sp, rp, bg, ou = N_('TexCoord'), N_('SeparateXYZ'), N_('ValToRGB'), N_('Background'), N_('OutputWorld')
L_(tc.outputs['Generated'], sp.inputs[0]); L_(sp.outputs['Z'], rp.inputs[0])
cr = rp.color_ramp
stops = [(0, (.030, .062, .135)), (.10, (.052, .085, .175)), (.24, (.028, .048, .135)), (.5, (.010, .018, .070)), (1, (.004, .007, .034))]
cr.elements[0].position, cr.elements[0].color = stops[0][0], (*stops[0][1], 1)
cr.elements[1].position, cr.elements[1].color = stops[-1][0], (*stops[-1][1], 1)
for p_, c_ in stops[1:-1]:
    e = cr.elements.new(p_); e.color = (*c_, 1)
# milky way: noise modulated band
dot = N_('VectorMath'); dot.operation = 'DOT_PRODUCT'; dot.inputs[1].default_value = tuple(Vector((.80, -.18, .55)).normalized()); L_(tc.outputs['Generated'], dot.inputs[0])
sq = N_('Math'); sq.operation = 'SUBTRACT'; sq.inputs[1].default_value = .30; L_(dot.outputs['Value'], sq.inputs[0])
p2 = N_('Math'); p2.operation = 'MULTIPLY'; L_(sq.outputs[0], p2.inputs[0]); L_(sq.outputs[0], p2.inputs[1])
gs = N_('Math'); gs.operation = 'MULTIPLY'; gs.inputs[1].default_value = -22; L_(p2.outputs[0], gs.inputs[0])
ex = N_('Math'); ex.operation = 'EXPONENT'; L_(gs.outputs[0], ex.inputs[0])
nz = N_('TexNoise'); nz.inputs['Scale'].default_value = 3.6; nz.inputs['Detail'].default_value = 7; nz.inputs['Distortion'].default_value = .6; L_(tc.outputs['Generated'], nz.inputs['Vector'])
mr = N_('MapRange'); mr.inputs['From Min'].default_value = .38; mr.inputs['From Max'].default_value = .75; L_(nz.outputs[0], mr.inputs[0])
mm = N_('Math'); mm.operation = 'MULTIPLY'; L_(ex.outputs[0], mm.inputs[0]); L_(mr.outputs[0], mm.inputs[1])
mc = N_('MixRGB'); mc.blend_type = 'ADD'; mc.inputs[2].default_value = (.105, .075, .19, 1); L_(mm.outputs[0], mc.inputs[0]); L_(rp.outputs[0], mc.inputs[1])
L_(mc.outputs[0], bg.inputs[0]); L_(bg.outputs[0], ou.inputs[0]); bg.inputs[1].default_value = 1.15

# ---------------------------------------------------------------- lights
ml = D.lights.new('moonlight', 'SUN'); ml.color = (.50, .68, 1); ml.energy = 2.8; ml.angle = .06
mo = link(D.objects.new('moonlight', ml)); mo.rotation_euler = Vector((.55, -.62, -.62)).to_track_quat('-Z', 'Y').to_euler()
fl_ = D.lights.new('fill', 'AREA'); fl_.color = (1, .86, .80); fl_.size = 5; fl_.energy = 170
fo = link(D.objects.new('fill', fl_))
boom = D.lights.new('boom', 'POINT'); boom.color = (1, .62, .26); boom.shadow_soft_size = .5
bo = link(D.objects.new('boom', boom)); bo.location = (5.6, 9, 1.3)

cam_d = D.cameras.new('cam'); cam = link(D.objects.new('cam', cam_d)); scene.camera = cam
cam_d.dof.use_dof = True; cam_d.sensor_width = 36; cam_d.clip_end = 300; cam_d.dof.aperture_blades = 0
cam.rotation_mode = 'QUATERNION'


def drive_rest():
    pq = None
    for f in range(NF + 1):
        t = min(f / A.FPS, A.DUR - 1e-3)
        pos, tgt, foc, fst = A.camera(t)
        q = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y')
        if pq is not None and q.dot(pq) < 0:
            q.negate()
        pq = q
        key3(cam, 'location', f, pos); key3(cam, 'rotation_quaternion', f, q)
        key(cam_d, 'lens', -1, f, foc)
        i = A.shot(t); p, s = A.pip(t), A.star(t)['p']
        body = np.array([p['x'], p['y'] - .4, p['g'] + .5])
        fd = np.linalg.norm(body - pos)
        if i == 1:
            fd = A.mix(np.linalg.norm(s - pos), fd, A.sm(6.3, 7.4, t))
        if i == 3:
            fd = A.mix(fd, np.linalg.norm(s - pos), A.sm(18.1, 18.8, t))
        if i == 4:
            fd = np.linalg.norm(A.star(min(t, 22.7))['p'] - pos)
        # aperture in scene scale (1 unit reads as ~10 cm of miniature)
        key(cam_d.dof, 'focus_distance', -1, f, fd) if False else key(cam_d, 'dof.focus_distance', -1, f, fd)
        key(cam_d, 'dof.aperture_fstop', -1, f, fst * (.40 if i in (1, 2, 3) else 1.3))
        side = {0: (-3, -6, 4), 1: (-3, -4, 3.2), 2: (-2.5, -4, 3.), 3: (-3, -4, 3), 4: (0, -4, 3), 5: (-2, -5, 4)}[i]
        lp = body + np.array(side)
        key3(fo, 'location', f, lp)
        key3(fo, 'rotation_euler', f, (Vector(body) - Vector(lp)).to_track_quat('-Z', 'Y').to_euler())
        d = t - A.IMPACT
        key(boom, 'energy', -1, f, 5200 * math.exp(-4.2 * d) if 0 <= d < 2 else 0)


drive_pip(); drive_star(); drive_sparkles(); drive_fireflies(); drive_rest()
flush()

for m_ in D.materials:      # purely visual emitters: real light comes from lamps
    if m_.name in ('spark', 'firefly', 'glint', 'tail', 'star'):
        m_.cycles.emission_sampling = 'NONE'

# ---------------------------------------------------------------- render
out, W, H, spp, *frames = sys.argv[1:]
r = scene.render
scene.render.engine = 'CYCLES'
c = scene.cycles
c.device = 'CPU'; c.samples = int(spp); c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.adaptive_min_samples = 12
c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'
c.max_bounces = 3; c.diffuse_bounces = 1; c.glossy_bounces = 1; c.transmission_bounces = 2; c.transparent_max_bounces = 8
c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 3; c.use_light_tree = True
scene.cycles_curves.shape = 'RIBBONS'
r.use_motion_blur = True; r.motion_blur_shutter = .5; r.motion_blur_position = 'START'
if os.environ.get('ANIMATIC'):
    r.use_motion_blur = False
    for o in list(D.objects):
        if o.type == 'CURVES' or o.name.startswith(('tree', 'pine')):
            D.objects.remove(o)
r.use_persistent_data = True; r.film_transparent = True
r.resolution_x, r.resolution_y, r.resolution_percentage = int(W), int(H), 100
r.fps = A.FPS
scene.view_settings.view_transform = 'Raw'
r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'; r.image_settings.exr_codec = 'DWAA'
scene.frame_start, scene.frame_end = 0, NF
os.makedirs(out, exist_ok=True)
if len(frames) == 1 and ':' in frames[0]:
    a, b, st = map(int, frames[0].split(':'))
    frames = list(range(a, b, st))
for f in map(int, frames):
    path = f'{out}/{f:04d}.exr'
    if os.path.exists(path):
        continue
    t0 = time.time()
    scene.frame_set(f)
    r.filepath = path + '.tmp.exr'
    bpy.ops.render.render(write_still=True)
    os.replace(path + '.tmp.exr', path)
    print(f'FRAME {f} {time.time() - t0:.1f}s', flush=True)

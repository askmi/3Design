"""Верхняя одежда на плечиках и обувь прихожей.

    blender -b -P scripts/blender/wardrobe.py            # всё, минуты две
    blender -b -P scripts/blender/wardrobe.py -- coat    # только названное, без упаковки
Итог assets/models/hallway/wardrobe.bin (промежуточное .preview/wardrobe/work/).
Одежда: x — ширина по плечам, y — толщина (лицо к −y), z — вверх, ноль на оси штанги.
Обувь: x — ширина, y — от пятки к носку, z — вверх, ноль под пяткой.
Имя сетки «вещь.отделка», отделку даёт сайт: src/rooms/hallway/wardrobe.js.
"""
import json, math, os, random, subprocess, sys, time
import bpy, bmesh
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
import numpy as np
from mathutils import Vector, noise

ROOT = __file__.rsplit('/scripts/', 1)[0]
WORK = ROOT + '/.preview/wardrobe/work/'
os.makedirs(WORK, exist_ok=True)
ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PI = math.pi
start = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
parts = {}          # имя → [(точки, грани)]


def clamp(v, a=0.0, b=1.0):
    return np.minimum(np.maximum(v, a), b)


def smooth(a, b, v):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def add(name, points, faces):
    parts.setdefault(name, []).append((np.asarray(points, float), [list(f) for f in faces]))


def normals(P, closed):
    """Нормали сетки rows × cols × 3."""
    du = np.roll(P, -1, 1) - np.roll(P, 1, 1)
    if not closed:
        du[:, 0] = P[:, 1] - P[:, 0]; du[:, -1] = P[:, -1] - P[:, -2]
    dv = np.gradient(P, axis=0)
    n = np.cross(du, dv)
    return n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-12)


def grid(name, P, closed=False, flip=False, caps=(False, False), where=None):
    """Полотно rows × cols. where: (rows−1, cols) → другое имя для грани.
    Лицо грани смотрит туда же, куда normals(P); flip переворачивает."""
    rows, cols, _ = P.shape
    ids = np.arange(rows * cols).reshape(rows, cols)
    made = {}
    for i in range(rows - 1):
        for j in range(cols if closed else cols - 1):
            k = (j + 1) % cols
            f = [ids[i, j], ids[i, k], ids[i + 1, k], ids[i + 1, j]]
            if flip:
                f = f[::-1]
            made.setdefault(where(i, j) if where else name, []).append(f)
    for on, row, turn in ((caps[0], 0, False), (caps[1], rows - 1, True)):
        if on:
            f = list(ids[row])
            if turn == flip:
                f = f[::-1]
            made.setdefault(name, []).append(f)
    pts = P.reshape(-1, 3)
    for key, faces in made.items():
        used = sorted({v for f in faces for v in f})
        back = {v: i for i, v in enumerate(used)}
        add(key, pts[used], [[back[v] for v in f] for f in faces])


def spline(points, n):
    """Гладкая линия через точки, n точек по длине."""
    p = np.array(points, float)
    if len(p) == 2:
        t = np.linspace(0, 1, n)[:, None]
        return p[0] * (1 - t) + p[1] * t
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, 40, endpoint=False):
            a, b, c, d = q[i - 1:i + 3]
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(p[-1])
    out = np.array(out)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))])
    at = np.linspace(0, length[-1], n)
    return np.stack([np.interp(at, length, out[:, k]) for k in range(3)], 1)


def tube(name, path, radius, sides=8, flat=1.0, up=(0, 0, 1), caps=True, closed=False):
    """Труба по точкам; radius число или список по длине; flat сжимает сечение вдоль up."""
    path = np.array(path, float); n = len(path)
    r = np.broadcast_to(np.asarray(radius, float), (n,))
    t = np.gradient(path, axis=0)
    if closed:
        t = np.roll(path, -1, 0) - np.roll(path, 1, 0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-12)
    u = np.array(up, float)
    e1 = np.cross(t, u); bad = np.linalg.norm(e1, axis=1) < 1e-6
    e1[bad] = np.cross(t[bad], (1, 0, 0))
    e1 /= np.linalg.norm(e1, axis=1, keepdims=True)
    e2 = np.cross(e1, t)
    a = np.linspace(0, 2 * PI, sides, endpoint=False)
    P = path[:, None, :] + r[:, None, None] * (np.cos(a)[None, :, None] * e1[:, None, :] + flat * np.sin(a)[None, :, None] * e2[:, None, :])
    if closed:
        P = np.vstack([P, P[:1]])
    grid(name, P, closed=True, flip=True, caps=(caps and not closed, caps and not closed))


def box(name, centre, size, r=.001, axes=None):
    """Брусок с фаской; axes: три орта его сторон."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if r:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, min(size) * .45), segments=1, affect='EDGES', profile=.5)
    bm.verts.index_update()
    m = np.array(axes, float).T if axes is not None else np.eye(3)
    pts = np.array([v.co for v in bm.verts]) @ m.T + np.array(centre)
    add(name, pts, [[v.index for v in f.verts] for f in bm.faces]); bm.free()


def disc(name, centre, normal, r, thick, sides=14):
    """Пуговица или люверс: выпуклый край, вдавленная середина."""
    n = np.array(normal, float); n /= np.linalg.norm(n)
    e1 = np.cross(n, (0, 0, 1) if abs(n[2]) < .9 else (1, 0, 0)); e1 /= np.linalg.norm(e1); e2 = np.cross(n, e1)
    profile = [(r * .62, -.2), (r, .1), (r * .97, .75), (r * .80, 1), (r * .55, .72), (r * .02, .66)]
    a = np.linspace(0, 2 * PI, sides, endpoint=False)
    P = np.array([[np.array(centre) + rr * (math.cos(q) * e1 + math.sin(q) * e2) + n * (h * thick) for q in a] for rr, h in profile])
    grid(name, P, closed=True, caps=(False, True))


def sheet(name, A, B, cross, thick, lift=None):
    """Накладная деталь между линиями A и B (списки точек), толщиной thick вдоль −нормали; cross — точек поперёк."""
    A, B = np.array(A), np.array(B)
    w = np.linspace(0, 1, cross)[None, :, None]
    P = A[:, None, :] * (1 - w) + B[:, None, :] * w
    if lift is not None:
        P = P + lift(np.linspace(0, 1, len(A))[:, None], w[0, :, 0][None, :])
    n = normals(P, False)
    Q = P - n * thick
    grid(name, Q, flip=True)
    grid(name, P)
    for a, b, f in ((P[0], Q[0], True), (P[-1], Q[-1], False), (P[:, 0], Q[:, 0], False), (P[:, -1], Q[:, -1], True)):
        grid(name, np.stack([a, b]), flip=f)


# ————— Плечики —————

def hanger():
    # Изогнутые деревянные плечики: толще в середине, концы скруглены, чуть выгнуты вперёд.
    n = 41; x = np.linspace(-.212, .212, n); u = np.abs(x) / .212
    z = -.068 - .040 * u ** 2.1
    y = -.012 * u ** 2
    high = .019 - .006 * u - .012 * smooth(.9, 1.0, u)
    wide = .0085 - .001 * u - .004 * smooth(.9, 1.0, u)
    a = np.linspace(0, 2 * PI, 14, endpoint=False)
    sc, ss = np.cos(a), np.sin(a)
    P = np.stack([np.repeat(x[:, None], 14, 1),
                  y[:, None] + wide[:, None] * np.sign(sc) * np.abs(sc) ** .6,
                  z[:, None] + high[:, None] * np.sign(ss) * np.abs(ss) ** .6], 2)
    grid('hanger.wood', P, closed=True, caps=(True, True))
    # Крюк: дуга вокруг штанги Ø28, открыта вперёд, и ножка в дерево.
    arc = [(0, .0172 * math.cos(q), .0172 * math.sin(q)) for q in np.linspace(math.radians(195), math.radians(-40), 34)]
    stem = spline([arc[-1], (0, .005, -.024), (0, 0, -.033), (0, 0, -.055)], 16)
    tube('hanger.steel', list(arc) + list(stem[1:]), .0021, sides=8, up=(1, 0, 0))
    disc('hanger.steel', (0, 0, -.0500), (0, 0, 1), .0048, .004, 12)


# ————— Одежда —————

WELD = set()


class Garment:
    def __init__(s, name, **k):
        s.name = name
        s.__dict__.update(dict(hem=-1.08, sw=.210, slope=.050, neck=.062, top=-.046,
                               half=[(0, .222), (.08, .230), (.25, .222), (.45, .208), (.75, .228), (1.1, .245)],
                               deep=[(0, .012), (.06, .030), (.16, .044), (.40, .038), (.75, .042), (1.1, .046)],
                               vee=0, vd=.30, placket=.022, side=-1, flute=.006, flutes=9, ripple=.0016,
                               quilt=0, pitch=.085, seed=1, reach=.66, arm=(.046, .036)))
        s.__dict__.update(k)
        g = random.Random(s.seed); s.rnd = g
        # Складки: (x0, d0, x1, d1, изгиб, ширина, высота, сторона)
        f = []
        for side in (-1, 1):
            for sx in (-1, 1):
                f.append((sx * .17, .10, sx * g.uniform(.04, .11), g.uniform(.42, .62), g.uniform(-.08, .08) * sx, .020, .011, side))
                f.append((sx * .20, .17, sx * g.uniform(.12, .17), g.uniform(.34, .46), g.uniform(-.1, .1), .012, .006, side))
            for k in range(9):
                x = g.uniform(-.17, .17); d = g.uniform(.34, .58); a = g.uniform(-.45, .45) + PI / 2 * (g.random() < .15)
                long = g.uniform(.07, .17)
                f.append((x, d, x + long * math.cos(a), d + long * math.sin(a) * .6, g.uniform(-.16, .16), g.uniform(.009, .017), g.uniform(.0015, .0042), side))
            for k in range(6):
                x = g.uniform(-.2, .2); d = g.uniform(.6, -s.hem - .15)
                f.append((x, d, x + g.uniform(-.05, .05), min(d + g.uniform(.2, .42), -s.hem - .02), g.uniform(-.06, .06), g.uniform(.016, .030), g.uniform(.004, .010), side))
        s.folds = f
        # Длинные складки пол: (угол по обхвату, ширина, высота) — наружу или внутрь.
        g2 = random.Random(s.seed + 100)
        s.pleats = [(a0 + g2.uniform(-.22, .22), g2.uniform(.09, .24), sign * g2.uniform(.010, .019)) for a0, sign in ((-.40, -1), (.45, 1), (1.9, -1), (2.75, 1), (3.55, -1), (4.6, 1), (5.65, -1))]

    def S(s, x):
        return s.top - s.slope * (np.abs(x) / s.sw) ** 2.0

    def width(s, d):
        return np.interp(d, *zip(*s.half))

    def depth(s, d):
        return np.interp(d, *zip(*s.deep))

    def fold(s, x, d, front):
        """Насколько ткань выходит наружу от гладкой формы в точке (x, d)."""
        x, d = np.asarray(x, float), np.asarray(d, float)
        total = np.zeros(np.broadcast(x, d).shape)
        side = np.where(front, -1, 1)
        for x0, d0, x1, d1, bend, wide, high, which in s.folds:
            dx, dd = x1 - x0, d1 - d0; long = math.hypot(dx, dd); dx, dd = dx / long, dd / long
            t = ((x - x0) * dx + (d - d0) * dd) / long
            u = clamp(t)
            across = (x - x0) * -dd + (d - d0) * dx - bend * long * np.sin(PI * u)
            end = np.where((t > 0) & (t < 1), np.sin(PI * u) ** .8, 0)
            w = np.where(across > 0, wide, wide * 2.0) * (.6 + .4 * end)
            total = total + np.where(side == which, high * end * (np.exp(-(across / w) ** 2) - .32 * np.exp(-((across - wide * 1.9) / wide / 1.2) ** 2)), 0)
        if s.quilt:
            f = ((d - .11) / s.pitch) % 1.0
            puff = (np.abs(np.sin(PI * f))) ** .42
            there = smooth(.07, .13, d) * (1 - smooth(-s.hem - .05, -s.hem - .01, d))
            k = np.floor((d - .11) / s.pitch)
            # Отсеки набиты неровно.
            total = total * .45 + s.quilt * (puff - .62) * there
            # Строчка канавкой и мелкая сборка ткани по обе стороны от неё.
            gap = np.minimum(f, 1 - f) * s.pitch
            total -= .0028 * np.exp(-(gap / .0058) ** 2) * there
            total += .0007 * np.exp(-((gap - .010) / .009) ** 2) * np.sin(x * 300 + 5 * np.sin(x * 37 + k * 1.7) + k * 2.3) * there
        return total

    def surface(s, x, d, front=True, lift=0.0):
        """Точка на поверхности по месту (x, d) спереди или сзади."""
        x, d = np.broadcast_arrays(np.asarray(x, float), np.asarray(d, float))
        a = s.width(d); b = s.depth(d)
        c = clamp(np.abs(x) / a, 0, .998) ** (1 / .72)
        unit = np.sqrt(1 - c * c) ** .6
        y = b * unit * smooth(0, .11, d - (s.top - s.S(x))) ** .6 + .006
        if front:
            y = y + np.where((x * s.side > s.side * s.placket * s.side) & (d > s.vd), .0, .0)
            y = y + .0065 * smooth(-.002, .002, (x - s.placket)) * (d > s.vd * .6)
        y = y + s.fold(x, d, front) + lift
        return np.stack([x, -y if front else y, s.top - d], -1)

    def torso(s):
        cols, rows = 208, int(-s.hem / .0056)
        # Столбцы на равном расстоянии по обхвату, а не по углу: иначе посередине груди они по 18 мм.
        fine = np.linspace(0, 2 * PI, 4001)
        ring = np.stack([.23 * np.sign(np.cos(fine)) * np.abs(np.cos(fine)) ** .72, .045 * np.sign(np.sin(fine)) * np.abs(np.sin(fine)) ** .6], 1)
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))])
        a = np.interp((np.arange(cols) + .5) / cols * run[-1], run, fine)
        c, q = np.cos(a), np.sin(a)
        ux = np.sign(c) * np.abs(c) ** .72
        uy = np.sign(q) * np.abs(q) ** .6          # +1 спина, −1 лицо
        v = np.linspace(0, 1, rows)
        v = v ** 1.18
        x0 = ux * s.width(0)
        top = s.S(x0)
        z = top[None, :] + (s.hem - top[None, :]) * v[:, None]
        d = s.top - z
        A = s.width(d); B = s.depth(d)
        X = ux[None, :] * A
        front = uy < 0
        if s.vee:
            # Край выреза идёт по точкам сетки, иначе он ступеньками.
            V = s.vee * (1 - d / s.vd); mid = s.placket * d / s.vd
            near = front[None, :] & (d < s.vd) & (np.abs(np.abs(X - mid) - V) < .0030)
            X = np.where(near, mid + np.sign(X - mid) * np.maximum(V, 0), X)
        # Верх сходится в плечевой шов, только у горловины остаётся отверстие.
        open_ = smooth(0, .11, d - (s.top - s.S(X))) ** .6
        neck = clamp(1 - (np.abs(X) / s.neck) ** 2)
        Y = uy[None, :] * (B * open_ + .006 + .010 * clamp(np.abs(X) / s.sw) ** 2 * (1 - open_) + .026 * neck * (1 - open_))
        base = np.stack([X, Y, z], 2)
        N = normals(base, True)
        if np.mean(N[rows // 2, :, 1] * uy) < 0:
            N = -N
        off = s.fold(X, d, front[None, :])
        # Волны по подолу: трубчатые складки растут книзу.
        grow = smooth(.30, -s.hem, d)
        ph = s.rnd.uniform(0, 6)
        low = smooth(.34, min(-s.hem - .04, .88), d)
        for a0, wide, high in s.pleats:
            gap = np.angle(np.exp(1j * (a[None, :] - a0 - .11 * np.sin(d * 3.1 + a0))))
            off = off + min(s.flute / .008, 1.7) * high * low * np.exp(-(gap / wide) ** 2)
        # Мелкая мятость.
        flat = base.reshape(-1, 3)
        ripple = np.array([noise.fractal(Vector((p[0] * 24 + s.seed, p[1] * 24, p[2] * 15)), 1.0, 2.0, 3) for p in flat]).reshape(rows, cols)
        off = off + .55 * s.ripple * ripple
        # Под рукавом бок гладкий, иначе складки выходят сквозь него.
        under = smooth(.80, .98, np.abs(ux))[None, :] * (1 - smooth(s.reach - .08, s.reach + .04, d))
        off = np.where(off > 0, off * (1 - .85 * under), off)
        # Швы: боковые, плечевые, средний и рельефные сзади.
        seam = np.exp(-(Y / .0045) ** 2) * (np.abs(X) > A * .9) + (~front[None, :]) * (np.exp(-(X / .004) ** 2) + np.exp(-((np.abs(X) - .105 - .02 * d) / .004) ** 2)) * smooth(.06, .14, d)
        off = off - .0022 * clamp(seam)
        # Левая пола лежит на правой.
        off = off + front[None, :] * .0065 * smooth(-.003, .003, X - s.placket) * (d > s.vd * .6)
        # Низ подшит и чуть подвёрнут внутрь.
        off = off - .004 * smooth(-s.hem - .012, -s.hem, d) + .0018 * np.exp(-((d - (-s.hem - .030)) / .004) ** 2) * -1
        P = base + N * off[..., None]
        # Неровный край подола.
        P[:, :, 2] += .0012 * grow * np.sin(a * 5 + ph)[None, :] * (v[:, None] ** 3)
        inside = np.zeros((rows, cols), bool)
        if s.vee:
            V = s.vee * (1 - d / s.vd)
            away = np.abs(X - s.placket * d / s.vd)
            inside = front[None, :] & (d < s.vd) & (away < V + 1e-5)
            P[:, :, 1] = np.where(inside & (away < V - 1e-4), -.004 + P[:, :, 1] * .12, P[:, :, 1])
        closed = lambda i, j: s.name + ('.lining' if inside[i, j] and inside[i + 1, j] and inside[i, (j + 1) % cols] and inside[i + 1, (j + 1) % cols] else '.shell')
        flip = np.mean(normals(P, True)[rows // 2, :, 1] * uy) < 0
        grid(s.name + '.shell', P, closed=True, flip=flip, where=closed)
        # Изнанка по подолу: видно снизу, что вещь полая.
        hem = P[-1].copy(); inner = hem * np.array([.93, .68, 1]); inner[:, 2] += .012
        up = inner.copy(); up[:, 2] += .09
        grid(s.name + '.lining', np.stack([hem, inner, up]), closed=True, flip=flip)
        theta = np.linspace(0, PI, 11)[None, :, None]
        for sign in (1, -1):
            js = [j for j in range(cols // 2) if sign * P[0, j, 0] > s.neck - .006]
            back = P[0, js]; front_ = P[0, [cols - 1 - j for j in js]]
            centre = (back + front_)[:, None, :] / 2; half = (back - front_)[:, None, :] / 2
            high = np.minimum(np.linalg.norm(half[..., :2], axis=2), .011) * smooth(s.neck - .006, s.neck + .022, np.abs(centre[..., 0])) + .0004
            Q = centre + half * np.cos(theta)
            Q[..., 2] += high * np.sin(theta[..., 0])
            Q[:, 0] = back; Q[:, -1] = front_
            grid(s.name + '.shell', Q, flip=np.mean(normals(Q, False)[:, 5, 2]) < 0)
        s.weld = getattr(s, 'weld', set()) | {tuple(np.round(q, 5)) for q in P[0]}
        WELD.update(s.weld)
        s.P = P

    def sleeve(s, side):
        """Рукав висит почти отвесно: плоский (сбоку широкий, в толщину тонкий), ровно сужается к манжете."""
        L = s.reach; g = s.rnd
        top = s.S(s.sw)
        n = int(L / .0048); sides = 72
        t = np.linspace(0, 1, n)
        dist = t * L
        a0_, a1_ = s.arm
        rx = np.interp(t, [0, .04, .10, .22, .50, 1], [.004, .012, .022, a0_ * .72, a0_ * .64, a1_ * .62])
        ry = np.interp(t, [0, .04, .10, .22, .50, 1], [.005, .017, .033, a0_ * 1.24, a0_ * 1.18, a1_ * 1.10])
        head = float(s.S(s.sw - .016)) - .018
        z = head - t * (L - (s.top - head))
        # Наружный край идёт от плечевого шва и лишь чуть выступает за бок: плечо лежит по плечикам, без шара.
        out = np.interp(t, [0, .10, .26, .55, 1], [-.022, .003, .020, .027, .020])
        edge = np.array([float(s.width(min(s.top - zz, .36))) for zz in z])
        path = np.stack([side * (edge + out - rx), np.interp(t, [0, .45, .70, 1], [-.001, -.002, -.009, -.026]), z], 1)
        T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
        e1 = np.array([side, 0, 0], float) - T * (T[:, 0:1] * side); e1 /= np.linalg.norm(e1, axis=1, keepdims=True)
        e2 = np.cross(T, e1)
        a = np.linspace(0, 2 * PI, sides, endpoint=False)
        A = a[None, :]; D = dist[:, None]
        turn = lambda v: np.angle(np.exp(1j * v))
        off = np.zeros((n, sides))
        if s.quilt:
            f = (D / s.pitch) % 1.0
            there = smooth(.03, .10, D) * (1 - smooth(L - .085, L - .060, D))
            off = off + .0048 * (np.abs(np.sin(PI * f)) ** .5 - .72) * there
        else:
            elbow = .34 + g.uniform(-.025, .025)
            # Два-три косых залома у локтя.
            lean = g.uniform(-.7, .7)
            for d0, tilt, deep in ((elbow - .055, .030, .0044), (elbow - .004, .044, .0060), (elbow + .058, .024, .0038)):
                slant = D - d0 - tilt * np.sin(A + lean + g.uniform(-.2, .2))
                most = np.exp(-(turn(A - g.uniform(-.7, .7)) / 1.3) ** 2)
                off += deep * most * (.6 * np.exp(-((slant - .017) / .014) ** 2) - np.exp(-(slant / .011) ** 2))
            # Длинные мягкие складки от плеча вниз.
            for a0, sign, high, swing in ((-.80, 1, .0048, 1.4), (-.10, -1, .0060, -1.0), (.60, 1, .0044, 1.2), (1.60, -1, .0040, -1.3)):
                span = turn(A - a0 - g.uniform(-.2, .2) - swing * D)
                off += sign * high * np.exp(-(span / .27) ** 2) * smooth(.05, .13, D) * (1 - smooth(.36, .54, D))
        if s.name == 'leather':
            # Мелкие заломы кожи у локтя.
            for j in range(8):
                slant = D - (.34 + (j - 3.5) * .016) - g.uniform(-.018, .018) * np.sin(A + g.uniform(0, 6))
                off += .0024 * (.7 * np.exp(-((slant - .007) / .0048) ** 2) - np.exp(-(slant / .0048) ** 2)) * np.exp(-(turn(A - g.uniform(-1.1, 1.1)) / 1.0) ** 2)
        seam_at = lambda v: .042 + .15 * (np.abs(v) / 1.7) ** 1.7
        off -= .0009 * np.exp(-((D - seam_at(turn(A))) / .0080) ** 2) * (np.abs(turn(A)) < 1.75)
        # Шов рукава сзади и подгибка.
        off -= .0016 * np.exp(-(turn(A - PI * .62) * .04 / .0040) ** 2)
        off -= .0014 * np.exp(-((D - L + .028) / .0035) ** 2)
        ripple = np.array([[noise.fractal(Vector((math.cos(q) * 2.2 + s.seed * side, math.sin(q) * 2.2, dd * 16)), 1.0, 2.0, 3) for q in a] for dd in dist])
        off += .30 * s.ripple * ripple * smooth(.04, .12, D)
        R = (rx[:, None] * np.cos(A))[..., None] * e1[:, None, :] + (ry[:, None] * np.sin(A))[..., None] * e2[:, None, :]
        N = R / np.maximum(np.linalg.norm(R, axis=2, keepdims=True), 1e-9)
        P = path[:, None, :] + R + N * off[..., None]
        flip = np.mean(np.sum(normals(P, True) * N, axis=2)[n // 2]) < 0
        grid(s.name + '.shell', P, closed=True, flip=flip, caps=(True, False))
        line = []
        for v in np.linspace(-1.7, 1.7, 60):
            i = int(np.argmin(np.abs(dist - seam_at(v)))); j = int(round((v % (2 * PI)) / (2 * PI) * sides)) % sides
            line.append(P[i, j] + N[i, j] * .0008)
        tube(s.name + '.lining', line, .0008, sides=5, up=(1, 0, 0))
        # Внутри манжеты темно и пусто.
        end = P[-1]; inner = path[-1] + (end - path[-1]) * .84; deep = inner - T[-1] * .075
        grid(s.name + '.lining', np.stack([end, inner, deep]), closed=True, flip=flip, caps=(False, True))
        s.sleeves = getattr(s, 'sleeves', {}); s.sleeves[side] = (path, e1, e2, rx, ry, dist)

    def ring_on_sleeve(s, side, d, wide, lift, name):
        path, e1, e2, rx, ry, dist = s.sleeves[side]
        rows = []
        for dd, l in ((d - wide / 2, 0), (d - wide / 2 + .002, lift), (d + wide / 2 - .002, lift), (d + wide / 2, 0)):
            i = int(np.argmin(np.abs(dist - dd))); a = np.linspace(0, 2 * PI, 48, endpoint=False)
            rows.append(path[i] + np.cos(a)[:, None] * e1[i] * (rx[i] + l + .0015) + np.sin(a)[:, None] * e2[i] * (ry[i] + l + .0015))
        P = np.array(rows)
        flip = np.mean(np.sum(normals(P, True)[1] * (P[1] - P[1].mean(0)), axis=1)) < 0
        grid(name, P, closed=True, flip=flip)

    def on_sleeve(s, side, d, angle, lift=.002):
        path, e1, e2, rx, ry, dist = s.sleeves[side]
        i = int(np.argmin(np.abs(dist - d)))
        n = math.cos(angle) * e1[i] + math.sin(angle) * e2[i]
        return path[i] + math.cos(angle) * e1[i] * (rx[i] + lift) + math.sin(angle) * e2[i] * (ry[i] + lift), n

    # --- детали ---
    def button(s, x, d, name='trim', r=.0105, lift=.0085):
        p = s.surface(x, d, True, lift)
        disc(s.name + '.' + name, p, (0, -1, 0), r, .0045)

    def flap(s, x0, x1, d0, d1, name='shell', lift=.0085, round_=.012, side=True):
        """Клапан или накладной карман: прямоугольник с круглыми нижними углами, лежит по форме."""
        n = 15
        xs = np.linspace(x0, x1, n)
        edge = np.minimum(xs - x0, x1 - xs)
        low = d1 - round_ + np.sqrt(np.maximum(round_ ** 2 - np.maximum(round_ - edge, 0) ** 2, 0))
        A = [s.surface(x, d0, True, lift + .001) for x in xs]
        B = [s.surface(x, v, True, lift) for x, v in zip(xs, low)]
        P = np.array([[s.surface(x, d0 + (v - d0) * w, True, lift + .0012 * math.sin(PI * w)) for w in np.linspace(0, 1, 7)] for x, v in zip(xs, low)])
        Q = np.array([[s.surface(x, d0 + (v - d0) * w, True, lift - .0045) for w in np.linspace(0, 1, 7)] for x, v in zip(xs, low)])
        f = np.mean(normals(P, False)[:, :, 1]) > 0
        grid(s.name + '.' + name, P, flip=f)
        for a, b, g in ((P[0], Q[0], not f), (P[-1], Q[-1], f), (P[:, 0], Q[:, 0], f), (P[:, -1], Q[:, -1], not f)):
            grid(s.name + '.' + name, np.stack([a, b]), flip=g)

    def strip(s, name, line, wide, lift, thick=.003, n=40):
        """Планка по линии [(x, d)…] на лицевой стороне."""
        line = np.array([(x, d, 0) for x, d in line], float)
        pts = spline(line, n)
        t = np.gradient(pts, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True)
        side = np.stack([-t[:, 1], t[:, 0]], 1)
        P = np.array([[s.surface(p[0] + q[0] * wide * w, p[1] + q[1] * wide * w, True, lift + .0008 * (1 - (2 * w) ** 2)) for w in np.linspace(-.5, .5, 5)] for p, q in zip(pts, side)])
        Q = np.array([[s.surface(p[0] + q[0] * wide * w, p[1] + q[1] * wide * w, True, lift - thick) for w in np.linspace(-.5, .5, 5)] for p, q in zip(pts, side)])
        f = np.mean(normals(P, False)[:, :, 1]) > 0
        grid(s.name + '.' + name, P, flip=f)
        for a, b, g in ((P[0], Q[0], not f), (P[-1], Q[-1], f), (P[:, 0], Q[:, 0], f), (P[:, -1], Q[:, -1], not f)):
            grid(s.name + '.' + name, np.stack([a, b]), flip=g)

    def zipper(s, d0, d1, x=None):
        x = s.placket if x is None else x
        s.strip('tape', [(x - .0004, d0), (x, (d0 + d1) / 2), (x + .0004, d1)], .017, .0085, .002, 60)
        d = d0; k = 0
        while d < d1:
            p = s.surface(x + (.0012 if k % 2 else -.0012), d, True, .0102)
            box(s.name + '.metal', p, (.0045, .0026, .0028), 0)
            d += .0042; k += 1
        p = s.surface(x, d0 + .012, True, .015)
        box(s.name + '.metal', p + np.array([0, -.001, -.010]), (.0075, .0022, .024), .0012)
        box(s.name + '.metal', p + np.array([0, .001, .004]), (.010, .005, .009), .0015)

    def lapels(s, wide=.105, breakd=None, up=.030):
        vd = breakd or s.vd
        for sx in (-1, 1):
            base = s.placket * (1 if sx > 0 else .9)
            mid = lambda d: s.placket * d / s.vd
            open_ = lambda d: max(s.vee * (1 - d / s.vd), 0)
            roll = [(sx * .056, .014, 0), *[(mid(d) + sx * (open_(d) + .002), d, 0) for d in (vd * .25, vd * .5, vd * .75)], (base + sx * .002, vd + .01, 0)]
            outer = [(sx * .092, .022, 0), (sx * (wide - .004), .082, 0), (sx * (wide - .034), .103, 0), (sx * (wide + .016), .122, 0), (sx * (wide * .72), vd * .66, 0), (base + sx * .018, vd + .012, 0)]
            R = spline(roll, 46)
            O = spline(outer[:3], 14); O2 = spline(outer[2:4], 6); O3 = spline(outer[3:], 28)
            O = np.vstack([O, O2[1:], O3[1:]])
            O = O[np.linspace(0, len(O) - 1, 46).astype(int)]
            A = [s.surface(p[0], p[1], True, .0045) for p in R]
            B = [s.surface(p[0], p[1], True, .0125) for p in O]
            f = lambda u, w: np.stack([np.zeros(np.broadcast(u, w).shape), -.0075 * np.sin(PI * clamp(w * 1.15)) * np.sin(PI * clamp(u * .9 + .05)), np.zeros(np.broadcast(u, w).shape)], -1)
            P = np.array(A)[:, None, :] * (1 - np.linspace(0, 1, 8))[None, :, None] + np.array(B)[:, None, :] * np.linspace(0, 1, 8)[None, :, None]
            P = P + f(np.linspace(0, 1, 46)[:, None], np.linspace(0, 1, 8)[None, :])
            fl = np.mean(normals(P, False)[:, :, 1]) > 0
            grid(s.name + '.shell', P, flip=fl)
            Q = P + np.array([0, .005, 0])
            for a, b, g in ((P[0], Q[0], not fl), (P[-1], Q[-1], fl), (P[:, 0], Q[:, 0], fl), (P[:, -1], Q[:, -1], not fl)):
                grid(s.name + '.shell', np.stack([a, b]), flip=g)

    def collar(s, high=.030, fall=.060, points=.035, spread=.094, front=.050, name='shell', drop=0):
        """Отложной воротник: стойка вокруг шеи и отворот наружу."""
        t = s.top
        yf = float(s.surface(s.neck * .8, .06, True)[1])
        path = spline([(-spread * .62, yf - .002, t - front - .020), (-.066, -.016, t - .006), (-.048, .022, t + .006), (0, .034, t + .010), (.048, .022, t + .006), (.066, -.016, t - .006), (spread * .62, yf - .002, t - front - .020)], 61)
        if drop:
            path[:, 2] -= drop * np.sin(PI * np.linspace(0, 1, 61)) ** .35
        u = np.linspace(-1, 1, 61)
        tip = np.abs(u) ** 3
        rows = []
        out = path[:, :2].copy(); out[:, 1] -= .002
        out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
        out = np.column_stack([out, np.zeros(61)])
        flat = ((.000, -.012), (.003, high * .6), (.009, high), (.019, high - .001), (.030, high - .007), (.040, high - fall * .6), (.048, high - fall))
        upright = ((.000, -.012), (.002, high * .55), (.006, high), (.013, high + .004), (.022, high - .006), (.028, high - .030), (.032, high - fall))
        for k, (o, z) in enumerate(flat if drop else upright):
            zz = np.full(61, z, float)
            if k >= 5:
                zz = zz - points * tip * (k - 4) / 2
            p = path + out * (o + (.010 * tip * (k >= 5))[:, None])
            p[:, 2] += zz
            p[:, 1] -= .010 * tip * (k >= 4)
            if drop and k:
                # Лежит на плече, а не тонет в нём.
                on = np.abs(p[:, 1]) < .022
                p[:, 2] = np.where(on, np.maximum(p[:, 2], s.S(p[:, 0]) + .0125), p[:, 2])
            rows.append(p)
        P = np.array(rows).transpose(1, 0, 2)
        fl = np.mean(np.sum(normals(P, False)[30, 4:] * out[30], axis=1)) < 0
        grid(s.name + '.' + name, P, flip=fl)
        grid(s.name + '.' + name, P - out[:, None, :] * .0045, flip=not fl)
        for a, b in ((P[0], P[0] - out[0] * .0045), (P[-1], P[-1] - out[-1] * .0045)):
            grid(s.name + '.' + name, np.stack([a, b])); grid(s.name + '.' + name, np.stack([a, b]), flip=True)
        grid(s.name + '.' + name, np.stack([P[:, -1], P[:, -1] - out * .0045]), flip=not fl)

    def stand(s, high=.062, thick=.014, name='shell', quilt=0):
        t = s.top
        yf = float(s.surface(0, .055, True)[1])
        path = spline([(-.004, yf - .006, t - .040), (-.052, yf * .6, t - .022), (-.070, .000, t - .004), (-.048, .030, t - .012), (0, .038, t - .012), (.048, .030, t - .012), (.070, .000, t - .004), (.052, yf * .6, t - .022), (.004, yf - .006, t - .040)], 72)
        out = path[:, :2] / np.maximum(np.linalg.norm(path[:, :2], axis=1, keepdims=True), 1e-9)
        out = np.column_stack([out, np.zeros(72)])
        a = np.linspace(0, 2 * PI, 20, endpoint=False)
        u = np.linspace(0, 1, 72)
        tall = high * (.78 + .22 * np.sin(PI * u))
        rows = []
        for i in range(72):
            bulge = 1 + (quilt * math.sin(a[0]) if False else 0)
            p = path[i] + np.cos(a)[:, None] * out[i] * thick * .62 * bulge + np.sin(a)[:, None] * np.array([0, 0, 1]) * tall[i] * .5
            p[:, 2] += tall[i] * .40
            p += out[i] * (.012 * np.sin(a)[:, None] * (np.sin(a)[:, None] > 0))
            rows.append(p)
        P = np.array(rows)
        fl = np.mean(np.sum(normals(P, True)[36] * (P[36] - P[36].mean(0)), axis=1)) < 0
        grid(s.name + '.' + name, P, closed=True, flip=fl, caps=(True, True))

    def hood(s, name='shell'):
        """Капюшон лежит на спине мягким мешком."""
        t = s.top
        n, m = 44, 40
        u = np.linspace(0, 1, n); w = np.linspace(-1, 1, m)
        U, W = np.meshgrid(u, w, indexing='ij')
        half = .085 + .055 * np.sin(PI * clamp(U * .85)) - .05 * smooth(.75, 1, U)
        X = W * half
        d = .03 + U * .30
        base = s.surface(X, d, False)[..., 1]
        puff = (1 - np.abs(W) ** 2.4) ** .7 * np.sin(PI * clamp(U * .9 + .1)) ** .6
        Y = base + .004 + .040 * puff + .004 * np.sin(W * 9 + U * 5) * puff - .010 * np.exp(-(W / .12) ** 2) * puff
        Z = t - d + .045 * (1 - U) ** 3 - .020 * np.abs(W) ** 2 * U
        P = np.stack([X, Y, Z], -1)
        fl = np.mean(normals(P, False)[:, :, 1]) < 0
        grid(s.name + '.' + name, P, flip=fl)
        Q = P.copy(); Q[:, :, 1] = base - .004
        for a, b, g in ((P[0], Q[0], not fl), (P[-1], Q[-1], fl), (P[:, 0], Q[:, 0], fl), (P[:, -1], Q[:, -1], not fl)):
            grid(s.name + '.' + name, np.stack([a, b]), flip=g)

    def belt(s, d=.49, wide=.046):
        cols = 120
        a = np.linspace(0, 2 * PI, cols, endpoint=False)
        ux = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .72
        rows = []
        for dd, lift in ((-wide / 2, .003), (-wide / 2 + .003, .010), (0, .0115), (wide / 2 - .003, .010), (wide / 2, .003)):
            d2 = d + dd + .010 * np.sin(a * 2)
            x = ux * s.width(d2)
            front = np.sin(a) < 0
            f = s.surface(x, d2, True, lift + .001); b = s.surface(x, d2, False, lift)
            p = np.where(front[:, None], f, b)
            edge = np.abs(np.cos(a)) ** 8
            p[:, 0] += np.sign(ux) * lift * edge
            rows.append(p)
        P = np.array(rows)
        fl = np.mean(np.sum(normals(P, True)[2] * (P[2] - P[2].mean(0)) * np.array([1, 1, 0]), axis=1)) < 0
        grid(s.name + '.shell', P, closed=True, flip=fl)
        # Узел и два свободных конца.
        k = -.035
        p = s.surface(k, d, True, .016)
        tube(s.name + '.shell', spline([p + (-.022, .002, .018), p + (-.004, -.010, .004), p + (.014, -.006, -.018), p + (.004, .002, -.026)], 20), .012, sides=12, flat=.6, up=(0, 1, 0))
        for dx, long, sway in ((-.016, .27, -.022), (.010, .21, .018)):
            line = spline([(k + dx * .3, d, 0), (k + dx, d + long * .35, 0), (k + dx + sway * .4, d + long * .7, 0), (k + dx + sway, d + long, 0)], 40)
            P = np.array([[s.surface(q[0] + wide * .9 * w, q[1], True, .014 + .005 * math.sin(i / 39 * 7 + dx * 100) + .0015 * math.cos(w * 5)) for w in np.linspace(-.5, .5, 6)] for i, q in enumerate(line)])
            fl = np.mean(normals(P, False)[:, :, 1]) > 0
            grid(s.name + '.shell', P, flip=fl); grid(s.name + '.shell', P + np.array([0, .004, 0]), flip=not fl)
        # Пряжка.
        p = s.surface(.060, d, True, .017)
        for dx, dz, sx, sz in ((0, .029, .052, .006), (0, -.029, .052, .006), (.024, 0, .006, .058), (-.024, 0, .006, .058), (.004, 0, .004, .058)):
            box(s.name + '.trim', p + (dx, 0, dz), (sx, .006, sz), .002)

    def epaulettes(s):
        for sx in (-1, 1):
            xs = np.linspace(sx * .078, sx * .192, 18)
            A = [(x, -.018, float(s.S(x)) + .0130) for x in xs]
            B = [(x, .018, float(s.S(x)) + .0130) for x in xs]
            for i, x in enumerate(xs):
                dd = s.top - float(s.S(x)) + .02
                A[i] = (x, A[i][1], A[i][2]); B[i] = (x, B[i][1], B[i][2])
            A, B = np.array(A), np.array(B)
            lift = lambda u, w: np.stack([np.zeros((18, 6)), np.zeros((18, 6)), .004 * np.sin(PI * w) * np.ones((18, 1))], -1)
            sheet(s.name + '.shell', A if sx > 0 else B, B if sx > 0 else A, 6, .004, lift)
            disc(s.name + '.trim', (sx * .092, 0, float(s.S(sx * .092)) + .019), (0, 0, 1), .0085, .004)

    def base(s):
        s.torso(); s.sleeve(-1); s.sleeve(1)


def coat():
    g = Garment('coat', hem=-1.09, seed=3, vee=.066, vd=.34, placket=.026, flute=.012, flutes=8, ripple=.0017, reach=.66)
    g.base(); g.lapels(.112); g.collar(drop=.016, high=.007, fall=.034, points=.010, spread=.10, front=.030)
    for d in (.40, .52, .64):
        g.button(.002, d, r=.013)
    for sx in (-1, 1):
        g.flap(sx * .095 - .070, sx * .095 + .070, .655, .712)
        g.strip('shell', [(sx * .13, .19), (sx * .07, .20)], .022, .006)
        for k in range(3):
            p, n = g.on_sleeve(sx, .575 + k * .022, PI * .5, .003)
            disc('coat.trim', p, n, .0072, .0036)
    return g


def trench():
    g = Garment('trench', hem=-1.075, seed=8, vee=.070, vd=.27, placket=.066, flute=.015, flutes=10, ripple=.0027, reach=.66,
                half=[(0, .220), (.08, .228), (.28, .212), (.49, .176), (.70, .224), (1.1, .262)],
                deep=[(0, .012), (.06, .028), (.16, .040), (.40, .030), (.49, .022), (.62, .036), (1.1, .046)])
    g.base(); g.lapels(.128); g.collar(high=.007, fall=.034, points=.022, spread=.108, front=.045, drop=.016); g.belt(); g.epaulettes()
    for d in (.31, .40, .585, .69):
        g.button(.046, d, r=.0115); g.button(-.052, d, r=.0115)
    for sx in (-1, 1):
        g.strip('shell', [(sx * .15, .60), (sx * .105, .72)], .030, .008)
        g.ring_on_sleeve(sx, .585, .040, .0045, 'trench.shell')
        p, n = g.on_sleeve(sx, .585, PI * .15, .010)
        tube('trench.trim', [p + np.array((0, y, z)) for y, z in ((-.010, -.014), (.010, -.014), (.012, -.012), (.012, .012), (.010, .014), (-.010, .014), (-.012, .012), (-.012, -.012))], .0026, closed=True)
    # Кокетка-клапан на правом плече.
    g.flap(-.185, -.020, .10, .235, round_=.06, lift=.0085)
    return g


def parka():
    g = Garment('puffer', hem=-.99, seed=5, quilt=.009, pitch=.092, flute=.004, flutes=7, ripple=.0030, reach=.65, arm=(.052, .040), sw=.215, placket=.004,
                half=[(0, .232), (.08, .248), (.30, .246), (.55, .228), (.75, .240), (1.0, .236)],
                deep=[(0, .014), (.06, .034), (.16, .050), (.45, .046), (.75, .048), (1.0, .042)])
    g.base(); g.stand(.050, .030); g.hood()
    g.zipper(.055, .93, x=.004)
    for sx in (-1, 1):
        g.strip('tape', [(sx * .135, .56), (sx * .165, .69)], .010, .012, .004, 24)
        g.ring_on_sleeve(sx, .632, .034, .0018, 'puffer.rib')
    return g


def peacoat():
    g = Garment('peacoat', hem=-.88, seed=12, vee=.062, vd=.27, placket=.068, flute=.006, flutes=7, ripple=.0011, reach=.65)
    g.base(); g.lapels(.130); g.collar(drop=.016, high=.007, fall=.034, points=.012, spread=.106, front=.040)
    for d in (.32, .45, .58):
        g.button(.050, d, r=.0135); g.button(-.056, d, r=.0135)
    for sx in (-1, 1):
        g.strip('shell', [(sx * .125, .47), (sx * .16, .585)], .030, .008)
        for k in range(2):
            p, n = g.on_sleeve(sx, .58 + k * .028, PI * .5, .003)
            disc('peacoat.trim', p, n, .0085, .004)
    return g


def blazer():
    g = Garment('blazer', hem=-.82, seed=21, vee=.072, vd=.40, placket=.014, flute=.004, flutes=6, ripple=.0010, reach=.63, arm=(.043, .033),
                half=[(0, .220), (.08, .226), (.25, .214), (.45, .190), (.62, .214), (.85, .222)],
                deep=[(0, .012), (.06, .030), (.16, .038), (.45, .028), (.65, .034), (.85, .038)])
    g.base(); g.lapels(.100); g.collar(high=.017, fall=.040, points=.006, spread=.092, front=.028)
    g.button(0, .43, r=.0105); g.button(0, .52, r=.0105)
    for sx in (-1, 1):
        g.flap(sx * .10 - .058, sx * .10 + .058, .55, .592)
        for k in range(4):
            p, n = g.on_sleeve(sx, .555 + k * .017, PI * .5, .003)
            disc('blazer.trim', p, n, .0062, .0032)
    g.strip('shell', [(.075, .215), (.150, .207)], .020, .006)
    return g


def field():
    g = Garment('field', hem=-.80, seed=31, vee=.030, vd=.14, placket=.004, flute=.005, flutes=6, ripple=.0028, reach=.63, arm=(.048, .036),
                half=[(0, .224), (.08, .234), (.30, .228), (.48, .208), (.65, .230), (.85, .236)],
                deep=[(0, .012), (.06, .032), (.16, .046), (.48, .032), (.65, .044), (.85, .042)])
    g.base(); g.collar(high=.017, fall=.060, points=.030, spread=.100, front=.040)
    g.zipper(.15, .77, x=.004)
    g.strip('shell', [(.022, .14), (.024, .45), (.024, .78)], .030, .0125, .004)
    for d in (.17, .34, .52, .70):
        g.button(.026, d, 'metal', .0078, .0155)
    for sx in (-1, 1):
        g.flap(sx * .115 - .062, sx * .115 + .062, .215, .335, round_=.018, lift=.0075)
        g.flap(sx * .115 - .066, sx * .115 + .066, .205, .255, round_=.022, lift=.0115)
        g.flap(sx * .120 - .076, sx * .120 + .076, .545, .715, round_=.022, lift=.0080)
        g.flap(sx * .120 - .080, sx * .120 + .080, .530, .590, round_=.026, lift=.0125)
        g.button(sx * .115, .235, 'metal', .0068, .0145); g.button(sx * .120, .568, 'metal', .0068, .0155)
        g.ring_on_sleeve(sx, .60, .038, .0035, 'field.shell')
    return g


def leather():
    g = Garment('leather', hem=-.71, seed=44, vee=.045, vd=.20, placket=.052, flute=.003, flutes=5, ripple=.0022, reach=.63, arm=(.045, .034),
                half=[(0, .220), (.08, .228), (.28, .212), (.50, .190), (.65, .202), (.75, .200)],
                deep=[(0, .012), (.06, .032), (.16, .042), (.45, .032), (.75, .036)])
    g.base(); g.lapels(.108, up=.02); g.collar(high=.022, fall=.048, points=.038, spread=.102, front=.028)
    g.zipper(.20, .66, x=.052)
    for sx in (-1, 1):
        g.strip('metal', [(sx * .085, .40), (sx * .15, .515)], .006, .010, .003, 24)
        g.ring_on_sleeve(sx, .605, .045, .002, 'leather.shell')
        g.strip('shell', [(sx * .185, .16), (sx * .07, .155)], .008, .007)
    g.strip('shell', [(-.19, .665), (0, .668), (.19, .665)], .048, .006, .004, 40)
    p = g.surface(-.03, .667, True, .012)
    for dx, dz, sx, sz in ((0, .017, .040, .005), (0, -.017, .040, .005), (.018, 0, .005, .034), (-.018, 0, .005, .034)):
        box('leather.metal', p + (dx, 0, dz), (sx, .005, sz), .0015)
    return g


def shortdown():
    g = Garment('down', hem=-.73, seed=55, quilt=.008, pitch=.078, flute=.003, flutes=6, ripple=.0027, reach=.63, arm=(.050, .038), sw=.214, placket=.004,
                half=[(0, .228), (.08, .244), (.30, .240), (.55, .224), (.75, .218)],
                deep=[(0, .016), (.06, .042), (.16, .062), (.45, .056), (.75, .048)])
    g.base(); g.stand(.050, .030)
    g.zipper(.03, .70, x=.004)
    for sx in (-1, 1):
        g.strip('tape', [(sx * .13, .47), (sx * .165, .59)], .010, .012, .004, 24)
        g.ring_on_sleeve(sx, .613, .034, .0018, 'down.rib')
    rows = []
    for d in (.685, .690, .728, .733):
        a = np.linspace(0, 2 * PI, 160, endpoint=False)
        x = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .72 * g.width(d)
        lift = (.001 if d in (.685, .733) else .006) + .0012 * np.sin(a * 60)
        p = np.where((np.sin(a) < 0)[:, None], g.surface(x, d, True, lift), g.surface(x, d, False, lift))
        rows.append(p)
    P = np.array(rows)
    fl = np.mean(np.sum(normals(P, True)[1] * (P[1] - P[1].mean(0)) * np.array([1, 1, 0]), axis=1)) < 0
    grid('down.rib', P, closed=True, flip=fl)
    return g


GARMENTS = {'coat': coat, 'trench': trench, 'puffer': parka, 'peacoat': peacoat, 'blazer': blazer, 'field': field, 'leather': leather, 'down': shortdown}


# ————— Обувь —————

def curve(points):
    x, y = zip(*points)
    return lambda v: np.interp(v, np.linspace(x[0], x[-1], 400), spline([(a, b, 0) for a, b in points], 400)[:, 1]) if False else smooth_interp(v, x, y)


def smooth_interp(v, x, y):
    x, y = np.array(x, float), np.array(y, float)
    m = np.gradient(y, x)
    v = np.clip(v, x[0], x[-1])
    i = np.clip(np.searchsorted(x, v, 'right') - 1, 0, len(x) - 2)
    h = x[i + 1] - x[i]; t = (v - x[i]) / h
    return (y[i] * (1 + 2 * t) * (1 - t) ** 2 + m[i] * h * t * (1 - t) ** 2 + y[i + 1] * t * t * (3 - 2 * t) + m[i + 1] * h * t * t * (t - 1))


class Shoe:
    L = .285

    def __init__(s, name, kind):
        s.name, s.kind = name, kind
        s.sneaker = kind != 'derby'
        s.wide = lambda v: smooth_interp(v, [0, .03, .08, .13, .18, .215, .25, .285], [.031, .0365, .0355, .0375, .045, .0480, .0455, .036])
        collar = .092 if s.sneaker else .080
        s.tall = lambda v: smooth_interp(v, [0, .018, .055, .085, .110, .135, .165, .205, .245, .285], [collar, collar + .004, collar - .018, collar - .008, collar + .006, .090 if s.sneaker else .083, .074 if s.sneaker else .068, .060 if s.sneaker else .055, .052 if s.sneaker else .046, .040])
        s.sole_top = lambda v: (smooth_interp(v, [0, .06, .14, .22, .255, .285], [.032, .031, .025, .023, .027, .034]) if s.sneaker else smooth_interp(v, [0, .07, .12, .22, .285], [.031, .030, .017, .014, .019]))
        s.sole_low = lambda v: smooth_interp(v, [0, .02, .20, .245, .285], [.003, 0, 0, .004, .015]) if s.sneaker else smooth_interp(v, [0, .072, .095, .115, .22, .285], [0, 0, .010, .007, .005, .012])

    def ends(s, v):
        return np.sqrt(np.maximum(1 - np.maximum((.034 - v) / .034, 0) ** 2.0, 0)) * np.sqrt(np.maximum(1 - np.maximum((v - s.L + .055) / .055, 0) ** 2.3, 0))

    def half(s, v):
        return s.wide(v) * s.ends(v)

    def opening(s, v):
        return .0255 * np.sqrt(np.maximum(1 - np.abs((v - .065) / .051) ** 2.5, 0))

    def top(s, v):
        base = s.sole_top(v)
        return base + (s.tall(v) - base) * (.36 + .64 * s.ends(v))

    def point(s, v, phi, lift=0.0):
        """Точка верха: phi 0 — левый край подошвы, π/2 — гребень, π — правый край."""
        v, phi = np.broadcast_arrays(np.asarray(v, float), np.asarray(phi, float))
        w = s.half(v) * .985; base = s.sole_top(v) - .002; top = s.top(v)
        c, q = np.cos(phi), np.clip(np.sin(phi), 0, 1)
        x = -np.sign(c) * np.abs(c) ** .70 * (w + lift)
        z = base + (top - base + lift) * q ** .72
        # Бока внизу чуть полнее.
        x = x * (1 + .03 * np.sin(PI * clamp(q / .6)))
        # Заломы кожи над пальцами.
        crease = .0016 * np.exp(-((v - .198 - .012 * np.sin(phi * 3)) / .0045) ** 2) + .0010 * np.exp(-((v - .214 + .008 * np.sin(phi * 4)) / .004) ** 2)
        z = z - crease * q ** 2 * (1.0 if s.kind != 'suede' else .6)
        return np.stack([x, v, z], -1)

    def vs(s, n=96):
        t = np.linspace(-1, 1, n)
        return s.L * (.5 + .5 * np.sin(t * PI / 2) * .9992)

    def phi_end(s, v):
        o = s.opening(v); w = np.maximum(s.half(v) * .985, 1e-5)
        o = np.minimum(o, w * .80)
        return np.where(o > 1e-4, np.arccos(np.clip((o / w) ** (1 / .70), 0, 1)), PI / 2)

    def upper(s):
        v = s.vs(120); end = s.phi_end(v)
        for side in (0, 1):
            t = np.linspace(0, 1, 30)
            phi = end[:, None] * t[None, :]
            if side:
                phi = PI - phi
            P = s.point(v[:, None], phi)
            flip = side == 0
            n = normals(P, False)
            flip = (n[60, 4, 0] > 0) if side == 0 else (n[60, 4, 0] < 0)
            grid(s.name + '.leather', P, flip=flip)
        # Кант вокруг проёма: мягкий валик.
        v = np.linspace(.0145, .1155, 60)
        left = s.point(v, s.phi_end(v)); right = s.point(v, PI - s.phi_end(v))
        rim = np.vstack([left, right[::-1]])
        s.rim = rim
        tube(s.name + ('.leather' if s.kind != 'suede' else '.trim'), rim, .0050 if s.sneaker else .0036, sides=10, closed=True)
        # Подкладка уходит внутрь, на дне стелька.
        mid = np.array([0, .064, 0])
        rows = []
        for k, zk in ((1.0, 0), (.93, -.014), (.90, -.038), (.86, -.060), (.55, -.066), (.02, -.067)):
            p = rim.copy()
            p[:, 0] *= k
            p[:, 1] = mid[1] + (p[:, 1] - mid[1]) * (.5 + .5 * k)
            p[:, 2] = np.maximum(p[:, 2] + zk, s.sole_top(p[:, 1]) + .003) if k > .6 else s.sole_top(p[:, 1]) + .004
            rows.append(p)
        P = np.array(rows)
        n = normals(P, True)
        flip = np.sum(n[1] * (P[1] - np.column_stack([np.zeros(len(rim)), np.full(len(rim), .064), P[1][:, 2]]))) > 0
        grid(s.name + '.lining', P, closed=True, flip=flip)

    def panel(s, name, v, lo, hi, lift, thick=.0022, side=0, n=10):
        """Накладка на верх: вдоль v, поперёк от lo(v) до hi(v) по phi."""
        v = np.asarray(v, float)
        a, b = np.broadcast_to(lo, v.shape), np.broadcast_to(hi, v.shape)
        t = np.linspace(0, 1, n)[None, :]
        phi = a[:, None] + (b - a)[:, None] * t
        if side:
            phi = PI - phi
        edge = np.minimum(t, 1 - t)
        P = s.point(v[:, None], phi, lift * (.65 + .35 * smooth(0, .12, edge)))
        Q = s.point(v[:, None], phi, -.0008)
        nn = normals(P, False)
        centre = np.stack([np.zeros(len(v)), v, s.sole_top(v)], 1)[:, None, :]
        flip = np.sum(nn * (P - centre)) < 0
        grid(name, P, flip=flip)
        for a_, b_, g in ((P[0], Q[0], not flip), (P[-1], Q[-1], flip), (P[:, 0], Q[:, 0], flip), (P[:, -1], Q[:, -1], not flip)):
            grid(name, np.stack([a_, b_]), flip=g)

    def stitches(s, line, name=None, every=.0042, long=.0027):
        """Строчка: короткие стежки по линии."""
        line = np.asarray(line, float)
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        for at in np.arange(every / 2, d[-1] - every / 2, every):
            a = np.array([np.interp(at - long / 2, d, line[:, k]) for k in range(3)])
            b = np.array([np.interp(at + long / 2, d, line[:, k]) for k in range(3)])
            tube(name or s.name + '.stitch', [a, b], .00048, sides=3, up=(0, 0, 1) if abs((b - a)[2]) < long * .8 else (1, 0, 0), caps=False)

    def eyestays(s):
        v = np.linspace(.108, .186, 30)
        for side in (0, 1):
            # Борт шнуровки: от проёма до гребня.
            hi = np.arccos(np.clip((np.interp(v, [.108, .186], [.0165, .0125]) / (s.half(v) * .985)) ** (1 / .70), 0, 1))
            lo = np.arccos(np.clip((np.interp(v, [.108, .186], [.0320, .0255]) / (s.half(v) * .985)) ** (1 / .70), 0, 1))
            lo = np.minimum(lo, hi - .1)
            s.panel(s.name + ('.trim' if s.kind == 'white' else '.leather'), v, lo, hi, .0030, side=side)
            for k in (.12, .88):
                phi = lo + (hi - lo) * k
                if side:
                    phi = PI - phi
                s.stitches(s.point(v, phi, .0034))

    def eye(s, i, side):
        v = .116 + .0155 * i
        x = np.interp(v, [.108, .186], [.0225, .0180])
        phi = math.acos(min((x / (float(s.half(v)) * .985)) ** (1 / .70), 1))
        if side > 0:
            phi = PI - phi
        return s.point(v, phi, .0038)

    def tongue(s):
        v = np.linspace(.090, .196, 40)
        t = np.linspace(-1, 1, 14)
        half = np.interp(v, [.090, .11, .196], [.0215, .0235, .0165])
        X = half[:, None] * t[None, :]
        top = s.top(v)
        rise = .012 * (1 - smooth(.090, .125, v))
        Z = (top - .0045 + rise)[:, None] - (X / half[:, None]) ** 2 * .006 + np.zeros((40, 14))
        P = np.stack([X, np.broadcast_to(v[:, None], X.shape), Z], -1)
        fl = np.mean(normals(P, False)[:, :, 2]) < 0
        name = s.name + ('.trim' if s.kind == 'derby' else '.leather')
        grid(name, P, flip=fl)
        Q = P.copy(); Q[:, :, 2] -= .005
        grid(s.name + '.lining', Q, flip=not fl)
        for a, b, g in ((P[0], Q[0], not fl), (P[:, 0], Q[:, 0], fl), (P[:, -1], Q[:, -1], not fl)):
            grid(name, np.stack([a, b]), flip=g)
        tube(name, (P[0] + Q[0]) / 2, .0033, sides=8)
        s.stitches(P[:24, 2] + (0, 0, .0006)); s.stitches(P[:24, -3] + (0, 0, .0006))

    def laces(s):
        n = 5 if s.sneaker else 4
        r = .0022 if s.sneaker else .0015
        mat = s.name + '.lace'

        def over(a, b, bow):
            mid = (a + b) / 2
            mid[2] = max(a[2], b[2], float(s.top(mid[1])) - .001) + bow
            p = spline([a, (a * .45 + mid * .55) + (0, 0, bow * .35), mid, (b * .45 + mid * .55) + (0, 0, bow * .35), b], 24)
            tube(mat, p, r, sides=8, flat=.5 if s.sneaker else .85)
        over(s.eye(0, -1), s.eye(0, 1), .0028)
        for i in range(n - 1):
            over(s.eye(i, -1), s.eye(i + 1, 1), .0030); over(s.eye(i, 1), s.eye(i + 1, -1), .0048)
        for i in range(n):
            for side in (-1, 1):
                p = s.eye(i, side)
                nrm = np.array([side * .45, 0, .9])
                disc(s.name + '.metal', p - nrm * .0012, nrm, .0036, .0018, 12)
        # Бант: узел, две петли и два конца с наконечниками.
        a, b = s.eye(n - 1, -1), s.eye(n - 1, 1)
        v = float(a[1])
        knot = np.array([0, v + .003, float(s.top(v)) + .0065])
        over(a, knot.copy(), .001); over(b, knot.copy(), .001)
        box(mat, knot, (.010, .0075, .0055), .0022)
        for side in (-1, 1):
            loop = spline([knot, knot + (side * .016, -.010, .006), knot + (side * .034, -.014, .001), knot + (side * .037, -.002, -.006), knot + (side * .020, .004, -.001), knot + (0, .002, 0)], 40)
            tube(mat, loop, r, sides=8, flat=.5 if s.sneaker else .85)
            tail = []
            for k, (dx, dv) in enumerate(((.010, .006), (.022, .018), (.031, .028), (.036, .042))):
                x = side * dx; y = knot[1] + dv * (1.0 if side > 0 else .8)
                w = float(s.half(y)) * .985
                phi = math.acos(min((abs(x) / w) ** (1 / .70), 1))
                p = s.point(y, PI - phi if x > 0 else phi, .0068 - .0008 * k)
                tail.append(p)
            path = spline([knot] + tail, 30)
            tube(mat, path, r, sides=8, flat=.5 if s.sneaker else .85)
            t = path[-1] - path[-3]; t /= np.linalg.norm(t)
            tube(s.name + '.metal' if s.kind == 'derby' else s.name + '.stitch', [path[-1], path[-1] + t * .012], r * .72, sides=7)

    def sole(s):
        v = s.vs(110)
        w = np.maximum(s.half(v), 0)
        out = .0036 if s.sneaker else .0040
        flare = w * 1.005 + out * np.sqrt(clamp(np.minimum(v, s.L - v) / .012 + .15))
        yv = .5 * s.L + (v - .5 * s.L) * 1.014
        ring = lambda k, z: np.vstack([np.stack([-flare * k, yv, z], 1), np.stack([flare * k, yv, z], 1)[::-1][1:-1]])
        top, low = s.sole_top(v), s.sole_low(v)
        h = top - low
        if s.sneaker:
            steps = ((.86, low + .000), (.965, low + .0015), (1.0, low + .005), (1.005, low + h * .42), (.985, low + h * .47), (.985, low + h * .50), (1.002, low + h * .56), (.998, top - .003), (.975, top - .0004), (.90, top))
        else:
            steps = ((.92, low), (.975, low + .001), (.985, low + .0045), (.955, low + h * .34), (.945, top - .0085), (1.01, top - .007), (1.055, top - .0055), (1.058, top - .0015), (1.035, top), (.90, top + .0004))
        P = np.array([ring(k, z) for k, z in steps])
        n = normals(P, True)
        centre = P.mean(1, keepdims=True)
        flip = np.sum(n[3] * (P[3] - centre[3])) < 0
        name = s.name + '.sole'
        where = None
        if not s.sneaker:
            where = lambda i, j: s.name + ('.welt' if i >= 4 else '.sole')
        grid(name, P, closed=True, flip=flip, caps=(True, True), where=where)
        # Строчка по ранту или по верху подошвы.
        m = len(v)
        if s.sneaker:
            line = ring(1.012, top - .0048)
        else:
            line = ring(1.028, top + .0007)
        s.stitches(np.vstack([line, line[:1]]), every=.0050, long=.0032)
        if s.sneaker:
            line = ring(1.006, low + h * .485)
            tube(s.name + '.trim', line, .0009, sides=4, closed=True)

    def build(s):
        s.upper(); s.sole(); s.tongue(); s.eyestays(); s.laces()
        v = np.linspace(.002, .066, 24)
        # Задник.
        for side in (0, 1):
            hi = np.minimum(np.interp(v, [0, .016, .030, .066], [PI / 2, PI / 2, .92, .12]), np.where(s.opening(v) > 1e-4, s.phi_end(v) - .10, PI / 2))
            s.panel(s.name + ('.trim' if s.kind == 'white' else '.leather'), v, .02, hi, .0021, side=side, n=12)
            phi = hi - .06 if not side else PI - (hi - .06)
            s.stitches(s.point(v, phi, .0025))
            s.stitches(s.point(v, phi + (-.07 if not side else .07), .0025))
        if s.sneaker:
            # Петля на пятке и брызговик вокруг носка.
            p0 = s.point(.004, PI / 2, .002)
            tube(s.name + '.trim', spline([p0 + (0, .004, -.016), p0 + (0, -.0045, -.002), p0 + (0, -.002, .012), p0 + (0, .006, .010), p0 + (0, .008, .001)], 24), .0055, sides=10, flat=.4, up=(0, 1, 0))
            v = np.linspace(.222, .2835, 30)
            for side in (0, 1):
                hi = np.interp(v, [.222, .25, .2835], [.28, .46, .95])
                s.panel(s.name + ('.trim' if s.kind == 'suede' else '.leather'), v, .02, hi, .0017, side=side)
                s.stitches(s.point(v, (hi - .07) if not side else PI - (hi - .07), .0021))
            # Боковая накладка с двумя строчками.
            v = np.linspace(.066, .215, 40)
            for side in (0, 1):
                lo = np.interp(v, [.066, .12, .19, .215], [.06, .10, .06, .05])
                hi = np.interp(v, [.066, .11, .17, .215], [.22, .50, .42, .14])
                if s.kind != 'white':
                    s.panel(s.name + '.trim', v, lo, hi, .0014, side=side)
                for off in (hi - .045, lo + .05):
                    s.stitches(s.point(v, off if not side else PI - off, .0019))
            for phi_ in (.34, .50):
                if s.kind == 'white':
                    for side in (0, 1):
                        v = np.linspace(.08, .20, 5)
                        for a in v:
                            p = s.point(a, phi_ if not side else PI - phi_, .0004)
                            disc(s.name + '.lining', p, (-1 if not side else 1, 0, .55), .0013, .0006, 8)
        else:
            # Отрезной носок двойной строчкой.
            for v0 in (.218, .224):
                phi = np.linspace(.02, PI - .02, 60)
                s.stitches(s.point(v0 + .006 * np.sin(phi) ** 2, phi, .0009))
        # Строчка по верху вдоль подошвы.
        v = s.vs(90)[3:-3]
        for phi in (.075, PI - .075):
            s.stitches(s.point(v, phi, .0012))


SHOES = {'white': 'sneaker', 'suede': 'suede', 'derby': 'derby'}


def shoe(name):
    s = Shoe(name, SHOES[name]); s.build()


# ————— Сборка —————

# Сколько граней остаётся после упрощения, от числа треугольников.
BUDGET = {'coat': 15000, 'trench': 17000, 'puffer': 44000, 'peacoat': 14000, 'blazer': 14000, 'field': 14000, 'leather': 13000, 'down': 30000, 'scarf': 4000, 'bag': 7000,
          'white': 13000, 'suede': 13000, 'derby': 12000, 'hanger': 1400}
KEEP = ('metal', 'trim', 'stitch', 'lace', 'tape')      # мелочь не упрощать


# ————— Шарф и сумка —————

def scarf():
    # Шарф перекинут через нижнюю штангу: x — в глубину шкафа, y — вдоль штанги, ноль на оси штанги.
    side = [(-.030, -.58), (-.027, -.34), (-.020, -.07), (-.0172, .002), (-.012, .0128), (0, .0170), (.012, .0128), (.0172, .002), (.020, -.07), (.027, -.27), (.031, -.46)]
    path = spline([(x, 0, z) for x, z in side], 170)
    half = np.interp(path[:, 2], [-.58, -.34, -.07, .02], [.082, .070, .056, .046])
    A = path.copy(); A[:, 1] = -half
    B = path.copy(); B[:, 1] = half

    def folds(u, w):
        z = path[:, 2][:, None]
        amp = np.interp(z, [-.58, -.25, -.06, 0], [.012, .009, .004, 0]) * np.sign(path[:, 0])[:, None]
        wave = np.sin(w * 2 * PI * 2.4 + z * 9) + .35 * np.sin(w * 2 * PI * 5.3 - z * 23)
        out = np.zeros((len(path), w.shape[1], 3))
        out[..., 0] = amp * wave
        out[..., 1] = .006 * np.sin(z * 14 + 1) * smooth(.02, .2, -z)
        return out

    sheet('scarf.shell', A, B, 44, .0042, folds)
    g = random.Random(7)
    for end in (0, len(path) - 1):
        z = path[end, 2]
        P = folds(None, np.linspace(0, 1, 21)[None, :])[end] + path[end]
        for i, y in enumerate(np.linspace(-half[end] + .004, half[end] - .004, 21)):
            x = P[i, 0] - .0021 * np.sign(path[end, 0])
            tube('scarf.shell', [(x, y + P[i, 1], z + .004), (x + g.uniform(-.002, .002), y + P[i, 1] + g.uniform(-.003, .003), z - .016), (x + g.uniform(-.004, .004), y + P[i, 1] + g.uniform(-.005, .005), z - .038)], .0013, sides=5, up=(0, 1, 0))


def bag():
    # Кожаная сумка на S-крючке: x — ширина (вдоль штанги), y — толщина, ноль на оси нижней штанги.
    hook = [(0, -.0165 * math.sin(q), .0165 * math.cos(q)) for q in np.linspace(math.radians(-115), math.radians(95), 30)]
    hook += list(spline([hook[-1], (0, -.016, -.022), (0, -.004, -.040), (0, .010, -.054), (0, .004, -.068), (0, -.012, -.062), (0, -.015, -.050)], 40)[1:])
    tube('bag.metal', hook, .0032, sides=8, up=(1, 0, 0))
    top, high, rows, cols = -.235, .255, 46, 120
    v = np.linspace(0, 1, rows)[:, None]
    a = np.linspace(0, 2 * PI, cols, endpoint=False)[None, :]
    wide = np.interp(v, [0, .5, 1], [.118, .136, .142])
    deep = np.interp(v, [0, .12, .55, .9, 1], [.016, .030, .050, .048, .036])
    X = wide * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .45
    Y = deep * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .75
    Z = top - high * v + .010 * np.cos(a) ** 2 * (1 - v) - .004 * v ** 4 * np.sin(a) ** 2
    crumple = np.array([noise.fractal(Vector((math.cos(q) * 3.1, math.sin(q) * 1.7, float(t) * 5.5)), 1.0, 2.0, 3) for t in v[:, 0] for q in a[0]]).reshape(rows, cols)
    Y = Y * (1 + .16 * crumple * smooth(.04, .3, v))
    P = np.stack([X * np.ones_like(Y), Y, Z * np.ones_like(Y)], 2)
    flip = np.mean(np.sum(normals(P, True) * np.stack([P[..., 0], P[..., 1] * 5, 0 * P[..., 2]], 2), axis=2)[rows // 2]) < 0
    grid('bag.shell', P, closed=True, flip=flip, caps=(True, True))
    tube('bag.trim', P[0], .0042, sides=8, closed=True)
    tube('bag.trim', P[-3] * np.array((1.006, 1.03, 1)), .0026, sides=6, closed=True)
    for face in (1, -1):
        arch = spline([(-.064, face * .018, top - .030), (-.056, face * .018, top + .040), (-.030, face * .012, top + .135), (0, face * .002, -.060), (.030, face * .012, top + .135), (.056, face * .018, top + .040), (.064, face * .018, top - .030)], 70)
        tube('bag.trim', arch, .0085, sides=8, flat=.34, up=(0, 1, 0))
        for x in (-.064, .064):
            disc('bag.metal', (x, face * .0305, top - .022), (0, face, 0), .0058, .004, 14)


EXTRAS = {'scarf': scarf, 'bag': bag}


def make(name):
    """Все отделки одной вещи: объект на отделку, упрощён, с острыми рёбрами и затенением."""
    parts.clear()
    if name == 'hanger':
        hanger()
    elif name in GARMENTS:
        GARMENTS[name]()
    elif name in EXTRAS:
        EXTRAS[name]()
    else:
        shoe(name)
    made = []
    for key, chunks in parts.items():
        verts, faces, at = [], [], 0
        for p, f in chunks:
            verts += p.tolist(); faces += [[v + at for v in q] for q in f]; at += len(p)
        me = bpy.data.meshes.new(key); me.from_pydata(verts, [], faces); me.update()
        if name in GARMENTS and key.endswith('.shell'):
            bm = bmesh.new(); bm.from_mesh(me)
            bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if tuple(np.round(np.array(v.co), 5)) in WELD], dist=2e-5)
            bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(key, me); scene.collection.objects.link(o); made.append(o)
    tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
    fine = [o for o in made if o.name.split('.')[1] in KEEP or name in GARMENTS and o.name.endswith('.lining')]
    coarse = [o for o in made if o not in fine]
    ratio = min(1, max(2000, BUDGET[name] - sum(tris(o) for o in fine if not o.name.endswith('.lining'))) / max(1, sum(map(tris, coarse))))
    for o in coarse:
        if tris(o) > 300:
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio
    bpy.context.view_layer.update()
    for o in made:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(52)]
        bmesh.ops.split_edges(bm, edges=sharp)
        for f in bm.faces:
            f.smooth = True
        bm.to_mesh(me); bm.free()
        me.color_attributes.new('air', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color_index = 0
        mat = bpy.data.materials.new(o.name); mat.use_nodes = True; me.materials.clear(); me.materials.append(mat)
    return made


world = bpy.data.worlds.new('w'); scene.world = world
scene.render.engine = 'CYCLES'; scene.cycles.samples = 48; scene.render.bake.target = 'VERTEX_COLORS'
names = ONLY or ['hanger', *GARMENTS, *EXTRAS, *SHOES]
# Где висит вещь (как в src/rooms/hallway/wardrobe.js): место вдоль штанги, высота от верхней штанги, поворот.
PLACE = {'coat': (.115, 0, .07), 'puffer': (.262, 0, -.03), 'trench': (.440, 0, .07), 'peacoat': (.655, 0, -.06), 'blazer': (.797, 0, .02), 'leather': (.934, 0, -.06),
         'field': (.135, -1.14, -.04), 'down': (.30, -1.14, .05)}
AGAIN = {'leather': (.47, -1.14, -.03), 'blazer': (.62, -1.14, .07)}
built = {name: make(name) for name in names}
bpy.context.view_layer.update()


def placed(o, at):
    m = Matrix.Translation((0, at[0], at[1])) @ Matrix.Rotation(at[2], 4, 'Z')
    me = o.data; me.calc_loop_triangles()
    return [m @ v.co for v in me.vertices], [list(t.vertices) for t in me.loop_triangles]


verts, faces, trees = [], [], {}


def occlude(points, tris):
    at = len(verts); verts.extend(points); faces.extend([[at + i for i in t] for t in tris])


for table in (PLACE, AGAIN):
    for name, at in table.items():
        if name in built:
            mine = [placed(o, at) for o in built[name] if not o.name.endswith('.lining')]
            for points, tris in mine:
                occlude(points, tris)
            whole, wt = [], []
            for points, tris in mine:
                wt += [[len(whole) + i for i in t] for t in tris]; whole += points
            trees[(name, at[1] < 0)] = (BVHTree.FromPolygons(whole, wt), whole)
            print('RAIL', name, sum(math.hypot(q.x, q.z - at[1]) < .0125 for q in whole), flush=True)
# Боковые стенки, задняя стенка и полка.
for quad in ([(-.33, -.002, -2.3), (.29, -.002, -2.3), (.29, -.002, .15), (-.33, -.002, .15)], [(-.33, 1.084, -2.3), (.29, 1.084, -2.3), (.29, 1.084, .15), (-.33, 1.084, .15)],
             [(.29, 0, -2.3), (.29, 1.084, -2.3), (.29, 1.084, .15), (.29, 0, .15)], [(-.33, 0, .15), (.29, 0, .15), (.29, 1.084, .15), (-.33, 1.084, .15)]):
    occlude([Vector(q) for q in quad], [[0, 1, 2], [0, 2, 3]])
around = BVHTree.FromPolygons(verts, faces)
for low, row in ((False, ('coat', 'puffer', 'trench', 'peacoat', 'blazer', 'leather')), (True, ('field', 'down', 'leather', 'blazer'))):
    for one, two in zip(row, row[1:]):
        if (one, low) in trees and (two, low) in trees:
            print('OVERLAP', 'low' if low else 'up', one, two, len(trees[(one, low)][0].overlap(trees[(two, low)][0])), flush=True)
    for name in row:
        if (name, low) in trees:
            pts = trees[(name, low)][1]
            print('SIZE', 'low' if low else 'up', name, 'along %.3f %.3f back %.3f' % (min(p.y for p in pts), max(p.y for p in pts), max(p.x for p in pts)), flush=True)

FAR, RAYS = .17, 32
ways = []
for i in range(RAYS):
    z = math.sqrt((i + .5) / RAYS); q = i * 2.39996; r = math.sqrt(1 - z * z); ways.append((r * math.cos(q), r * math.sin(q), z))


def shade(o, at):
    """Насколько открыта каждая точка: складки и бок у соседней вещи темнее."""
    m = Matrix.Translation((0, at[0], at[1])) @ Matrix.Rotation(at[2], 4, 'Z'); turned = m.to_3x3()
    out = np.ones(len(o.data.vertices), np.float32)
    normals_ = [v.vector.copy() for v in o.data.vertex_normals]
    for k, v in enumerate(o.data.vertices):
        n = (turned @ normals_[k]).normalized(); t = n.orthogonal().normalized(); b = n.cross(t); start = m @ v.co + n * .0025; hit = 0.0
        for x, y, z in ways:
            d = around.ray_cast(start, t * x + b * y + n * z, FAR)[3]
            if d is not None:
                hit += 1 - d / FAR
        out[k] = 1 - .90 * hit / RAYS
    return out


out, blob, total = [], b'', 0
for name in names:
    made = built[name]
    world.light_settings.distance = .050 if name in EXTRAS else .030
    for o in scene.collection.objects:
        o.hide_render = o not in made
    for o in made:
        if name in GARMENTS:
            air = shade(o, PLACE[name])
        else:
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
            for q in made:
                q.hide_render = q is not o and q.name.endswith('.lining')
            bpy.ops.object.bake(type='AO')
            rgba = np.zeros(len(o.data.vertices) * 4, np.float32); o.data.color_attributes[0].data.foreach_get('color', rgba); air = np.clip(rgba[0::4], 0, 1).astype(np.float32)
        me = o.data; me.calc_loop_triangles(); n = len(me.vertices)
        co = np.zeros(n * 3, np.float32); no = np.zeros(n * 3, np.float32); tri = np.zeros(len(me.loop_triangles) * 3, np.int32)
        me.vertices.foreach_get('co', co); me.vertices.foreach_get('normal', no); me.loop_triangles.foreach_get('vertices', tri)
        flip = lambda v: np.stack([v[0::3], v[2::3], -v[1::3]], 1).astype(np.float32)
        if name in GARMENTS or name in EXTRAS or name == 'hanger':
            xyz = flip(co); nrm = flip(no)
        else:
            # Обувь: на сайте подошва в сторону +x, нос вверх по y.
            turn = lambda v: np.stack([-v[2::3], v[1::3], v[0::3]], 1).astype(np.float32)
            xyz = turn(co); nrm = turn(no)
        blob += xyz.tobytes() + nrm.tobytes() + air.tobytes() + tri.astype(np.uint32).tobytes()
        out.append({'name': o.name, 'vertices': n, 'indices': len(tri)}); total += len(tri) // 3
    print(f'{name}: всего {total} треугольников, {time.time() - start:.0f} с', flush=True)
target = WORK + ('wardrobe' if not ONLY else 'part')
open(target + '.mesh', 'wb').write(blob); json.dump(out, open(target + '.json', 'w'))
model = ROOT + '/assets/models/hallway/'
os.makedirs(model, exist_ok=True)
code = f"import fs from 'node:fs';import {{packMesh}} from '{ROOT}/scripts/mesh.mjs';fs.writeFileSync('{model}wardrobe.bin',packMesh('{target}'));console.log(Math.round(fs.statSync('{model}wardrobe.bin').size/1024)+' КБ')"
if not ONLY:
    subprocess.run(['/usr/bin/env', 'node', '--input-type=module', '-e', code], cwd=ROOT, check=True)

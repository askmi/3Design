"""Вещи спальни: MacBook Pro 16, полубарный стул GUBI Beetle, два мягких изголовья. Сетки сразу с затенением в точках.

    blender -b -P scripts/blender/bedroom_things.py -- laptop|stool|heads
Итог .preview/bedroom/work/<имя>.json и .mesh, дальше их сжимает node scripts/bedroom.mjs. Метры, y вверх, как на сайте.
"""
import json, math, sys, time, random
import bpy, bmesh, numpy as np
from mathutils import Vector, Matrix, noise
WHAT = sys.argv[sys.argv.index('--') + 1]; ROOT = __file__.rsplit('/scripts/', 1)[0]; WORK = ROOT + '/.preview/bedroom/work/'
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; start = time.time()
P = lambda x, y, z: Vector((x, -z, y))
items = {}


def add(name, bm, smooth=None):
    """smooth — угол в градусах, острее которого ребро остаётся жёстким; None — всё гладкое."""
    me = bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return link(name, me, smooth)


def link(name, me, smooth=None):
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    if smooth is not None: m = o.modifiers.new('e', 'EDGE_SPLIT'); m.split_angle = math.radians(smooth)
    items.setdefault(name.split('#')[0], []).append(o); return o


def apply(o):
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; return o


def rounded(w, d, r, n=10):
    """Скруглённый прямоугольник против часовой."""
    out = []
    for cx, cz, a in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(n + 1): t = math.radians(a + 90 * i / n); out.append((cx + r * math.cos(t), cz + r * math.sin(t)))
    return out


def slab(bm, outline, rows, at=(0, 0), cap=(True, True)):
    """Тело из колец: rows — (высота, отступ внутрь). Кольца сдвигаются по нормали контура."""
    n = len(outline); rings = []; pts = [Vector((*p, 0)) for p in outline]; norm = []
    for i in range(n): d = (pts[(i + 1) % n] - pts[i - 1]).normalized(); norm.append(Vector((d.y, -d.x, 0)))
    for y, inset in rows: rings.append([bm.verts.new(P(p.x - k.x * inset + at[0], y, p.y - k.y * inset + at[1])) for p, k in zip(pts, norm)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap[0]: bm.faces.new(rings[0][::-1])
    if cap[1]: bm.faces.new(rings[-1])


def cutter(outline, y0, y1, at=(0, 0)):
    bm = bmesh.new(); slab(bm, outline, [(y0, 0), (y1, 0)], at); me = bpy.data.meshes.new('cut'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('cut', me); scene.collection.objects.link(o); return o


def cut(o, tools):
    for t in tools: m = o.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = t
    apply(o)
    for t in tools: bpy.data.objects.remove(t)
    return o


def tube(bm, path, radius, sides=12, closed=False):
    """Труба по точкам, radius — число или функция доли пути."""
    n = len(path); rings = []; up = None
    for i, p in enumerate(path):
        a, b = path[(i - 1) % n if closed else max(i - 1, 0)], path[(i + 1) % n if closed else min(i + 1, n - 1)]; d = (b - a).normalized()
        if up is None: up = d.orthogonal().normalized()
        up = (up - d * up.dot(d)).normalized(); side = d.cross(up); r = radius(i / (n - 1)) if callable(radius) else radius
        rings.append([bm.verts.new(p + (up * math.cos(t) + side * math.sin(t)) * r) for t in (2 * math.pi * k / sides for k in range(sides))])
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]; shift = 0
        if closed and i == n - 1: shift = min(range(sides), key=lambda s: (a[0].co - b[s].co).length)
        for k in range(sides): bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1 + shift) % sides], b[(k + shift) % sides]))
    if not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])


def laptop():
    W, D, B = .3557, .2481, .0112   # корпус без крышки; крышка 4 мм, ножки 1,6 мм: вместе 16,8 мм
    y0, top = .0016, .0016 + B
    bm = bmesh.new(); slab(bm, rounded(W, D, .0125, 14), [(y0, .0062), (y0 + .0004, .0040), (y0 + .0014, .0018), (y0 + .0030, .0005), (y0 + .0048, 0), (top - .0005, 0), (top - .00014, .00014), (top, .0005)])
    base = add('mac-body', bm, 24); well = (0, -.0400)
    ports = []
    pill = lambda w, h, n=8: rounded(w, h, h / 2 - .00001, n)

    def side_cut(sign, z, w, h, deep=.006, box=False):
        """Гнездо сбоку: контур в плоскости борта."""
        bm = bmesh.new(); ring = rounded(w, h, .0004 if box else h / 2 - .00001, 6); y = y0 + .0062
        a = [bm.verts.new(P(sign * (W / 2 + .002), y + q, z + p)) for p, q in ring]; b = [bm.verts.new(P(sign * (W / 2 - deep), y + q, z + p)) for p, q in ring]
        for i in range(len(ring)): bm.faces.new((a[i], a[(i + 1) % len(ring)], b[(i + 1) % len(ring)], b[i]))
        bm.faces.new(a); bm.faces.new(b); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('p', me); scene.collection.objects.link(o); ports.append(o)
        # Темнота внутри и язычок.
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.transform(bm, matrix=Matrix.Translation(P(sign * (W / 2 - deep - .0002), y, z)) @ Matrix.Diagonal((.0012, w + .001, h + .001, 1)), verts=bm.verts); add('mac-dark', bm, 30)
        if w < .010 and not box and w > .005: bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.transform(bm, matrix=Matrix.Translation(P(sign * (W / 2 - deep / 2 - .0008), y, z)) @ Matrix.Diagonal((deep * .8, w - .0028, .0007, 1)), verts=bm.verts); add('mac-dark', bm, 30)
    side_cut(-1, -.098, .0185, .0032, .0025); side_cut(-1, -.076, .0088, .0030); side_cut(-1, -.060, .0088, .0030); side_cut(-1, -.044, .0040, .0040, .008)
    side_cut(1, -.094, .0150, .0050, .008, True); side_cut(1, -.070, .0088, .0030); side_cut(1, -.044, .0250, .0024, .010, True)
    scoop = cutter(rounded(.064, .012, .0050, 8), top - .0030, top + .002, (0, D / 2 + .0008))
    cut(base, [cutter(rounded(.2775, .1165, .0032, 6), top - .0014, top + .002, well), scoop] + ports)
    base.modifiers.new('e', 'EDGE_SPLIT').split_angle = math.radians(24)
    # Дно под клавишами и щель вокруг трекпада.
    bm = bmesh.new(); slab(bm, rounded(.2771, .1161, .0030, 6), [(top - .0024, 0), (top - .00128, 0)], well); add('mac-well', bm, 30)
    bm = bmesh.new(); slab(bm, rounded(.1622, .1014, .0052, 8), [(top - .0014, 0), (top + .00008, 0)], (0, .0700)); add('mac-dark', bm, 30)
    bm = bmesh.new(); slab(bm, rounded(.1612, .1004, .0048, 8), [(top - .0002, 0), (top + .00017, .0001), (top + .00019, .0003)], (0, .0700)); add('mac-pad', bm, 30)
    # Решётки динамиков: точки 0,9 мм шагом 1,6 мм.
    bm = bmesh.new()
    for sign in (-1, 1):
        for i in range(10):
            for j in range(70):
                x = sign * (.1476 + i * .00165 + (j % 2) * .0008); z = well[1] - .0570 + j * .00165; vs = [bm.verts.new(P(x + .00046 * math.cos(t), top + .00005, z + .00046 * math.sin(t))) for t in (math.pi / 3 * k for k in range(6))]; bm.faces.new(vs)
    o = add('mac-dark', bm, 30)
    for p in o.data.polygons:
        if p.normal.z < 0: p.flip()
    # Клавиатура ANSI: ряды сверху вниз, ширина в клавишах.
    pitch, deep = .01905 * .985, .0186; left = -.2775 / 2 + .0014; width = .2775 - .0028; key_top = top - .0002
    rows = [[('esc', 1.5)] + [(f'F{i}', 1) for i in range(1, 13)] + [('id', 1)],
            [('`~', 1), ('1!', 1), ('2@', 1), ('3#', 1), ('4$', 1), ('5%', 1), ('6^', 1), ('7&', 1), ('8*', 1), ('9(', 1), ('0)', 1), ('-_', 1), ('=+', 1), ('delete', 1.5)],
            [('tab', 1.5)] + [(c, 1) for c in 'QWERTYUIOP'] + [('[{', 1), (']}', 1), ('\\|', 1)],
            [('caps lock', 1.78)] + [(c, 1) for c in 'ASDFGHJKL'] + [(';:', 1), ("'\"", 1), ('return', 1.78)],
            [('shift', 2.3)] + [(c, 1) for c in 'ZXCVBNM'] + [(',<', 1), ('.>', 1), ('/?', 1), ('shift', 2.3)],
            [('fn', 1), ('control', 1), ('option', 1), ('command', 1.25), ('', 5.0), ('command', 1.25), ('option', 1), ('<', 1), ('^', 1), ('>', 1)]]
    keys = bmesh.new(); gap = .0028

    def key(x0, x1, z0, z1, dish=.00012):
        slab(keys, rounded(x1 - x0, z1 - z0, .0016, 5), [(top - .0013, 0), (key_top - .0003, 0), (key_top - .00008, .00010), (key_top, .00035), (key_top - dish * .5, .0010), (key_top - dish, .0015)], ((x0 + x1) / 2, (z0 + z1) / 2))

    def word(text, x, z, size, align='CENTER'):
        c = bpy.data.curves.new('t', 'FONT'); c.body = text; c.size = size; c.align_x = align; c.align_y = 'CENTER'; c.resolution_u = 2; t = bpy.data.objects.new('t', c); scene.collection.objects.link(t); t.location = P(x, key_top + .00006, z)
        bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(t.matrix_world); bpy.data.objects.remove(t); link('mac-print', me)
    z = well[1] - .1165 / 2 + .0014
    for row, line in enumerate(rows):
        total = sum(w for _, w in line); unit = width / total; x = left; h = deep
        for text, w in line:
            x0, x1, z0, z1 = x + gap / 2, x + w * unit - gap / 2, z + gap / 2, z + h - gap / 2; x += w * unit; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
            if text == '^': key(x0, x1, z0, cz - .0004); key(x0, x1, cz + .0004, z1); word('^', cx, (z0 + cz) / 2 + .0012, .0042); word('v', cx, (cz + z1) / 2, .0030); continue
            if text in ('<', '>') and row == 5: key(x0, x1, cz + .0004, z1); word(text, cx, (cz + z1) / 2, .0034); continue
            if text == 'id':
                key(x0, x1, z0, z1, .00035); bm = bmesh.new(); ring = [P(cx + .0052 * math.cos(t), key_top - .00012, cz + .0052 * math.sin(t)) for t in (2 * math.pi * k / 40 for k in range(40))]; tube(bm, ring, .00016, 6, True); add('mac-print', bm); continue
            key(x0, x1, z0, z1)
            if len(text) == 2 and text[0] != 'F' and text != 'fn': word(text[1], cx, cz - .0032, .0042); word(text[0], cx, cz + .0030, .0042)
            elif len(text) == 1: word(text, cx, cz, .0056)
            elif text and text[0] == 'F' and row == 0: word(text, cx, cz + .0040, .0025)
            elif text: right = text in ('delete', 'return') or (text == 'shift' and x0 > 0) or (text in ('command', 'option') and x0 > 0); word(text, x1 - .0016 if right else x0 + .0016, z1 - .0030, .0027, 'RIGHT' if right else 'LEFT')
        z += h
    add('mac-keys', keys, 40)
    # Ножки и петля.
    for sx in (-1, 1):
        for sz in (-1, 1): bm = bmesh.new(); slab(bm, rounded(.026, .010, .0049, 8), [(0, .0008), (.0004, .0002), (.0020, 0)], (sx * .142, sz * .100)); add('mac-dark', bm, 40)
    hinge = P(0, top - .0006, -D / 2 + .0062); bm = bmesh.new(); tube(bm, [hinge + Vector((x, 0, 0)) for x in (-.1385, -.1380, .1380, .1385)], lambda t: .0026 if t in (0, 1) else .0031, 20); add('mac-dark', bm, 40)
    # Крышка, лежащая плашмя экраном вверх: z — от петли к кромке; потом поворот на 110°.
    L = .2440; turn = Matrix.Translation(hinge) @ Matrix.Rotation(math.radians(70), 4, 'X') @ Matrix.Translation(Vector((0, L / 2 + .0012, .0004))) @ Matrix.Rotation(math.pi, 4, 'Z')
    # В плоскости крышки: y вверх — внутрь, к клавиатуре при закрытии.
    before = {k: len(v) for k, v in items.items()}
    bm = bmesh.new(); slab(bm, rounded(W, L, .0125, 14), [(-.0040, .0030), (-.0037, .0012), (-.0028, .0002), (-.0018, 0), (-.0004, 0), (0, .0003)]); add('mac-body', bm, 24)
    bm = bmesh.new(); slab(bm, rounded(W - .0016, L - .0016, .0117, 14), [(-.0001, 0), (.0003, 0), (.0005, .0003)]); add('mac-dark', bm, 30)
    bm = bmesh.new(); slab(bm, rounded(W - .0030, L - .0030, .0110, 14), [(.0003, 0), (.00056, .0001)]); add('mac-bezel', bm, 30)
    sw, sh = .3456, .2234; zc = .0043
    bm = bmesh.new(); ring = rounded(sw, sh, .0088, 10); vs = [bm.verts.new(P(x, .00066, z + zc)) for x, z in ring]; bm.faces.new(vs); add('mac-screen', bm)
    # Вырез камеры на дальней от петли кромке.
    far = zc + sh / 2; bm = bmesh.new(); notch = [(-.0200, far + .0006), (-.0200, far - .0010), (-.0188, far - .0022), (-.0188, far - .0058), (-.0168, far - .0078), (.0168, far - .0078), (.0188, far - .0058), (.0188, far - .0022), (.0200, far - .0010), (.0200, far + .0006)]
    bm.faces.new([bm.verts.new(P(x, .00072, z)) for x, z in notch][::-1]); add('mac-bezel', bm)
    bm = bmesh.new(); bm.faces.new([bm.verts.new(P(.0013 * math.cos(t), .00078, far - .0036 + .0013 * math.sin(t))) for t in (2 * math.pi * k / 20 for k in range(20))]); add('mac-lens', bm)
    # Знак на крышке снаружи: яблоко с выемкой и листок.
    def shape(points, name):
        bm = bmesh.new(); vs = [bm.verts.new(P(x, -.00405, z)) for x, z in points]; bm.faces.new(vs); add(name, bm)
    curve = lambda pts, n=10: [tuple((Vector(a) * (1 - t) ** 3 + Vector(b) * 3 * t * (1 - t) ** 2 + Vector(c) * 3 * t * t * (1 - t) + Vector(d) * t ** 3)[:2]) for a, b, c, d in pts for t in (k / n for k in range(n))]
    m = .0205; apple = curve([((0, .62, 0), (.22, .62, 0), (.36, .82, 0), (.62, .76, 0)), ((.62, .76, 0), (.78, .72, 0), (.86, .62, 0), (.90, .55, 0)), ((.90, .55, 0), (.55, .36, 0), (.56, -.18, 0), (.96, -.34, 0)), ((.96, -.34, 0), (.86, -.68, 0), (.62, -1.0, 0), (.42, -1.0, 0)), ((.42, -1.0, 0), (.26, -1.0, 0), (.18, -.90, 0), (0, -.90, 0)), ((0, -.90, 0), (-.18, -.90, 0), (-.26, -1.0, 0), (-.42, -1.0, 0)), ((-.42, -1.0, 0), (-.74, -1.0, 0), (-1.02, -.40, 0), (-1.0, .06, 0)), ((-1.0, .06, 0), (-.98, .50, 0), (-.72, .78, 0), (-.42, .78, 0)), ((-.42, .78, 0), (-.24, .78, 0), (-.14, .62, 0), (0, .62, 0))])
    shape([(x * m, y * m) for x, y in apple], 'mac-logo'); leaf = curve([((.02, .74, 0), (.0, 1.02, 0), (.20, 1.24, 0), (.42, 1.28, 0)), ((.42, 1.28, 0), (.44, 1.02, 0), (.26, .76, 0), (.02, .74, 0))]); shape([(x * m, y * m) for x, y in leaf], 'mac-logo')
    for k, v in items.items():
        for o in v[before.get(k, 0):]: apply(o); o.data.transform(turn)


def shell(name, outline, place, thick, n=26, m=88):
    """Мягкая оболочка: outline(угол) — край, place(u, v) — срединная поверхность, thick(ρ) — половина толщины. Кант по краю."""
    bm = bmesh.new(); sides = []

    def at(u, v): p = place(u, v); e = .004; a = place(u + e, v) - p; b = place(u, v + e) - p; return p, a.cross(b).normalized()
    for sign in (1, -1):
        rows = []
        for i in range(n + 1):
            rho = math.sin(i / n * math.pi / 2); ring = []
            for j in range(m):
                t = 2 * math.pi * j / m; ox, oy = outline(t); u, v = ox * rho, oy * rho; p, k = at(u, v); h = thick(rho, sign)
                # Натяжение у канта: мелкие морщинки поперёк шва.
                pull = math.exp(-((1 - rho) / .09)) * (1 - rho) / .05 * .0011 * noise.noise(Vector((math.cos(t) * 13, math.sin(t) * 13, sign * 5)))
                h += pull + .0014 * noise.noise(Vector((u * 11, v * 11, 3 + sign))) * (1 - rho ** 6); ring.append(p + k * sign * h)
            rows.append(ring)
        vs = [[bm.verts.new(sum(rows[0], Vector()) / m)]] + [[bm.verts.new(q) for q in ring] for ring in rows[1:]]
        for j in range(m): f = (vs[0][0], vs[1][j], vs[1][(j + 1) % m]); bm.faces.new(f if sign > 0 else f[::-1])
        for a, b in zip(vs[1:], vs[2:]):
            for j in range(m): f = (a[j], b[j], b[(j + 1) % m], a[(j + 1) % m]); bm.faces.new(f if sign > 0 else f[::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0002); add(name, bm)
    bm = bmesh.new(); path = [at(*outline(2 * math.pi * j / 150))[0] for j in range(150)]; tube(bm, path, .0030, 8, True); add('stool-seam', bm)
    # Стежки по обе стороны канта.
    return at


def stool():
    """GUBI Beetle Counter Chair, 56 × 54 × 108 см, посадка 65. Сидящий смотрит в −z."""
    power = lambda c, e: math.copysign(abs(c) ** e, c)
    # Сиденье: широкое спереди, чаша с приподнятыми боками, передний край опущен.
    def seat_edge(t): x, z = power(math.cos(t), .80), power(math.sin(t), .84); return x * (.246 - .020 * max(z, 0) ** 2 - .004 * z), z * .232

    def seat(u, v): side = abs(u) / .246; back = v / .232; return P(u, .626 + .034 * side ** 2.6 - .020 * max(-back, 0) ** 2.4 + .040 * max(back, 0) ** 2.6, v - .020)
    shell('stool-soft', seat_edge, seat, lambda r, s: (.026 if s > 0 else .020) * max(1 - r ** 3.0, 0) ** .5 + .0004)
    # Спинка: жук — шире посередине, снизу заходит за сиденье.
    def back_edge(t): x, y = power(math.cos(t), .86), power(math.sin(t), .90); return x * (.236 - .030 * max(-y, 0) ** 1.5 - .012 * max(y, 0) ** 2), y * .232

    def back(u, v): k = u / .236; h = v + .232; lean = .19 * h + .10 * h * h; return P(u, .612 + h * .985, .212 + lean - .078 * k * k * (.55 + .45 * min(h / .3, 1)) - .030 * max(1 - h / .12, 0) ** 2)
    shell('stool-soft', back_edge, back, lambda r, s: .021 * max(1 - r ** 3.0, 0) ** .5 + .0004)
    # Основание: четыре конические ножки, рамка под сиденьем, подножка по кругу.
    bm = bmesh.new(); tops = [(-.165, -.150), (.165, -.150), (.150, .140), (-.150, .140)]; feet = [(-.262, -.252), (.262, -.252), (.262, .252), (-.262, .252)]; ring = []
    for (a, b), (c, d) in zip(tops, feet):
        hi, lo = P(a, .600, b), P(c, .006, d); knee = P(a * .86, .608, b * .80); path = [knee, P(a * .95, .609, b * .93), hi.lerp(P(a, .609, b), .55), hi] + [hi.lerp(lo, k / 10) for k in range(1, 11)]
        tube(bm, path, lambda t: .0088 - .0028 * max(t - .25, 0) / .75, 14); k = (.600 - .270) / .594; ring.append(hi.lerp(lo, k)); cap = bmesh.new(); slab(cap, [(c + .0105 * math.cos(q), d + .0105 * math.sin(q)) for q in (2 * math.pi * i / 20 for i in range(20))], [(0, .001), (.0008, 0), (.0050, .0004), (.0068, .0035)]); add('stool-metal', cap, 35)
    for i in range(4): tube(bm, [ring[i], ring[(i + 1) % 4]], .0050, 10); tube(bm, [P(tops[i][0] * .86, .608, tops[i][1] * .80), P(tops[(i + 1) % 4][0] * .86, .608, tops[(i + 1) % 4][1] * .80)], .0080, 12)
    add('stool-metal', bm, 40)


def head(name, seams, crown, dip, body):
    """Мягкое изголовье: z 4,2235…6,0165, y 0,255…0,952. x считается от стены: передняя точка 2,3285."""
    a, b, y0, y1, front, back = 4.2235, 6.0165, .255, .9525, 2.3285, 2.3620; seams = np.array(seams); g = random.Random(4); r = .012
    # Сетка гуще у швов и у верхней кромки.
    zs = []
    for p, q in zip(seams, seams[1:]): n = max(int((q - p) / .0062), 12); t = np.linspace(0, 1, n + 1); zs += list(p + (q - p) * (.5 - .5 * np.cos(np.pi * t)) * .72 + (q - p) * t * .28)[:-1]
    zs.append(b); ys = y0 + (y1 - y0) * (np.linspace(0, 1, 118) * .55 + .45 * np.sin(np.linspace(0, 1, 118) * np.pi / 2)); bm = bmesh.new(); grid = []
    for y in ys:
        row = []
        for z in zs:
            i = min(max(np.searchsorted(seams, z, 'right') - 1, 0), len(seams) - 2); p, q = seams[i], seams[i + 1]; e = min(z - p, q - z); half = (q - p) / 2; up = y1 - y
            v = 1 - min(e / half, 1); puff = body(v); near = math.exp(-e / .020); seam = e < 1e-6
            # Складки натяжения: от шва в стороны, короткие и неровные.
            pull = near * (1 - math.exp(-e / .004)) * (.0014 * noise.noise(Vector((i * 9, y * 62, 1))) + .0009 * noise.noise(Vector((i * 9, y * 130, 5)))) + math.exp(-up / .022) * (1 - math.exp(-up / .004)) * .0013 * noise.noise(Vector((z * 55, 2, 7)))
            wave = .0016 * noise.noise(Vector((z * 5, y * 6, 3))) * (1 - v ** 4); x = front + .0012 + dip - dip * puff - crown * (1 - v * v) - pull - wave + crown
            # Верх закругляется назад.
            if up < r * 1.7: x += (r * 1.7) - math.sqrt(max((r * 1.7) ** 2 - (r * 1.7 - up) ** 2, 0))
            outer = min(z - a, b - z)
            if outer < r: x += r - math.sqrt(max(r * r - (r - outer) ** 2, 0))
            row.append(bm.verts.new(P(min(x, back - .0005), y, z)))
        grid.append(row)
    rim = [bm.verts.new(P(back, y1 - .0002, z)) for z in zs]; grid.append(rim); grid.append([bm.verts.new(P(back, .938, z)) for z in zs])
    for u, w in zip(grid, grid[1:]):
        for i in range(len(zs) - 1): bm.faces.new((u[i], u[i + 1], w[i + 1], w[i]))
    for k in (0, -1):
        edge = [row[k] for row in grid[:-2]]; far = [bm.verts.new(P(back, v.co.z, zs[k])) for v in edge]
        for i in range(len(edge) - 1): bm.faces.new((edge[i], edge[i + 1], far[i + 1], far[i]))
    o = add(name, bm); me = o.data
    if sum(p.normal.x * p.area for p in me.polygons) > 0: me.flip_normals()
    # Кант по верхней кромке и бокам.
    bm = bmesh.new(); top_, x = y1 - .0035, front + .0125; path = [P(x, .30, a + .0012), P(x, top_ - .010, a + .0012), P(x, top_ - .003, a + .003), P(x, top_, a + .010)] + [P(x, top_ + .0006 * noise.noise(Vector((z * 9, 1, 1))), z) for z in np.linspace(a + .03, b - .03, 90)] + [P(x, top_, b - .010), P(x, top_ - .003, b - .003), P(x, top_ - .010, b - .0012), P(x, .30, b - .0012)]; tube(bm, path, .0028, 8); add(name, bm)


if WHAT == 'laptop': laptop()
if WHAT == 'stool': stool()
if WHAT == 'heads':
    a, b = 4.2235, 6.0165; n = .097; w = (b - a - 4 * n) / 3
    head('head-panels', [a, a + n, a + 2 * n, a + 2 * n + w, a + 2 * n + 2 * w, b - 2 * n, b - n, b], .0065, .0200, lambda v: max(1 - v ** 7, 0) ** .5)
    head('head-channels', list(np.linspace(a, b, 16)), .0060, .0200, lambda v: max(1 - v ** 3.0, 0) ** .5)

# --- затенение и запись ---
done = {}
for name, group in items.items():
    for o in group: apply(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in group: o.select_set(True)
    bpy.context.view_layer.objects.active = group[0]
    if len(group) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; me = o.data; me.color_attributes.new('air', 'FLOAT_COLOR', 'POINT'); mat = bpy.data.materials.new(name); mat.use_nodes = True; me.materials.clear(); me.materials.append(mat); done[name] = o


def block(x0, x1, y0, y1, z0, z1): bpy.ops.mesh.primitive_cube_add(size=1, location=P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); bpy.context.object.scale = (x1 - x0, z1 - z0, y1 - y0)


if WHAT == 'laptop': block(-1, 1, -.04, -.0002, -.4, .4)
if WHAT == 'stool': block(-2, 2, -.04, -.0002, -2, 2)
if WHAT == 'heads': block(2.42, 2.5, 0, 2.6, 3, 7); block(.34, 2.31, .2, .49, 4.23, 6.01); block(2.364, 2.41, .95, 2.6, 4.22, 6.02)
world = bpy.data.worlds.new('w'); scene.world = world; world.light_settings.distance = {'laptop': .05, 'stool': .30, 'heads': .25}[WHAT]; scene.render.engine = 'CYCLES'; scene.cycles.samples = 96; scene.render.bake.target = 'VERTEX_COLORS'; out = []; blob = b''
for name, o in done.items():
    if WHAT == 'heads':
        for q in done.values(): q.hide_render = q is not o
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.color_attributes.active_color_index = 0; bpy.ops.object.bake(type='AO'); me = o.data; me.calc_loop_triangles(); n = len(me.vertices); z = lambda a, s: np.zeros(a * s, np.float32)
    co, no, tri, air = z(n, 3), z(n, 3), np.zeros(len(me.loop_triangles) * 3, np.int32), z(n, 4); me.vertices.foreach_get('co', co); me.vertices.foreach_get('normal', no); me.loop_triangles.foreach_get('vertices', tri); me.color_attributes[0].data.foreach_get('color', air)
    flip = lambda v: np.stack([v[0::3], v[2::3], -v[1::3]], 1).astype(np.float32); a = np.clip(air[0::4], 0, 1).astype(np.float32); blob += b''.join([flip(co).tobytes(), flip(no).tobytes(), a.tobytes(), tri.astype(np.uint32).tobytes()]); out.append({'name': name, 'vertices': n, 'indices': len(tri)}); p = flip(co)
    print(f'{name}: {n} точек, {len(tri) // 3} граней, {p.min(0).round(4)}…{p.max(0).round(4)}, {time.time() - start:.0f} с', flush=True)
open(WORK + WHAT + '.mesh', 'wb').write(blob); json.dump(out, open(WORK + WHAT + '.json', 'w'))
bpy.ops.wm.save_as_mainfile(filepath=WORK + WHAT + '-things.blend')

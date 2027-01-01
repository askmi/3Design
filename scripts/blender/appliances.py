"""Техника кухни в деталях: холодильник, посудомойка, духовка, кофемашина, мультикукер, робот со станцией.

    blender -b -P scripts/blender/appliances.py [-- oven fridge …]
Размеры с сайтов марок, вид с официальных фото, источники в materials.json. Итог .preview/living/work/<имя>.json и .mesh, сжимает node scripts/living.mjs.
Метры. У каждого прибора свои оси: x вправо для того, кто стоит перед ним, y вверх, z к человеку, нижняя середина передней плоскости в нуле.
"""
import json, math, os, sys, time
import bpy, bmesh, numpy as np
from mathutils import Matrix, Vector
ROOT = __file__.rsplit('/scripts/', 1)[0]; WORK = os.environ.get('LIVING_WORK', ROOT + '/.preview/living/work/'); start = time.time()
FONT = '/System/Library/Fonts/Supplemental/'
parts = {}; PI = math.pi
P = lambda x, y, z: Vector((x, -z, y))


def keep(mat, bm, angle=35, weighted=True):
    me = bpy.data.meshes.new(mat); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle): e.smooth = False
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(mat, me); bpy.context.scene.collection.objects.link(o)
    if weighted: m = o.modifiers.new('w', 'WEIGHTED_NORMAL'); m.keep_sharp = True
    parts.setdefault(mat, []).append(o); return o


def box(mat, x0, x1, y0, y1, z0, z1, r=.0015, seg=2, cut=0, turn=None):
    """Брусок с фаской. cut: шаг сетки, чтобы тень в углах легла плавно."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); size = (x1 - x0, z1 - z0, y1 - y0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    r = min(r, min(size) * .49)
    if r > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    if cut:
        for axis in range(3):
            n = int(size[axis] / cut)
            for i in range(1, n + 1):
                at = -size[axis] / 2 + size[axis] * i / (n + 1); no = Vector([axis == k for k in range(3)]); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=no * at, plane_no=no)
    if turn: bm.transform(turn)
    bm.transform(Matrix.Translation(P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))); return keep(mat, bm)


def ring(a0, a1, b0, b1, r, n=6, step=.05):
    """Скруглённый прямоугольник, точки по кругу."""
    r = max(min(r, (a1 - a0) / 2 - 1e-5, (b1 - b0) / 2 - 1e-5), 1e-5); out = []
    for cx, cy, t0 in ((a1 - r, b1 - r, 0), (a0 + r, b1 - r, 90), (a0 + r, b0 + r, 180), (a1 - r, b0 + r, 270)):
        out += [(cx + r * math.cos(math.radians(t0 + 90 * i / n)), cy + r * math.sin(math.radians(t0 + 90 * i / n))) for i in range(n + 1)]
    full = []; per = [max(1, int((a1 - a0 - 2 * r) / step)), max(1, int((b1 - b0 - 2 * r) / step))]
    for k in range(4):
        full += out[k * (n + 1):(k + 1) * (n + 1)]; p, q = out[k * (n + 1) + n], out[((k + 1) * (n + 1)) % len(out)]; m = per[k % 2]
        full += [(p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m) for i in range(1, m)]
    return full


def loft(mat, axis, rings, caps=(True, True), n=6, step=.05, angle=35, grow=True):
    """Тело из сечений. rings: (место на оси, a0, a1, b0, b1, радиус). Ось y: a = x, b = z. Ось z: a = x, b = y. Ось x: a = z, b = y."""
    place = {'y': lambda a, b, t: P(a, t, b), 'z': lambda a, b, t: P(a, b, t), 'x': lambda a, b, t: P(t, b, a)}[axis]; full = []
    for i, q in enumerate(rings):
        if i and grow:
            p = rings[i - 1]; far = max(abs(u - v) for u, v in zip(p[:5], q[:5])); m = max(1, int(far / step)); full += [tuple(u + (v - u) * k / m for u, v in zip(p, q)) for k in range(1, m)]
        full.append(q)
    wide = max(q[2] - q[1] for q in rings), max(q[4] - q[3] for q in rings); counts = [max(1, int(w / step)) for w in wide]; bm = bmesh.new(); made = []
    for t, a0, a1, b0, b1, r in full:
        r = max(min(r, (a1 - a0) / 2 - 1e-5, (b1 - b0) / 2 - 1e-5), 1e-5); pts = []
        corners = [(cx + 0, cy, t0) for cx, cy, t0 in ((a1 - r, b1 - r, 0), (a0 + r, b1 - r, 90), (a0 + r, b0 + r, 180), (a1 - r, b0 + r, 270))]; arcs = [[(cx + r * math.cos(math.radians(t0 + 90 * i / n)), cy + r * math.sin(math.radians(t0 + 90 * i / n))) for i in range(n + 1)] for cx, cy, t0 in corners]
        for k in range(4):
            p, q = arcs[k][-1], arcs[(k + 1) % 4][0]; m = counts[k % 2]; pts += arcs[k] + [(p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m) for i in range(1, m)]
        made.append([bm.verts.new(place(a, b, t)) for a, b in pts])
    for a, b in zip(made, made[1:]):
        for i in range(len(a)):
            j = (i + 1) % len(a)
            try: bm.faces.new((a[i], a[j], b[j], b[i]))
            except ValueError: pass
    for on, loop in zip(caps, (made[0], made[-1])):
        if not on: continue
        mid = sum((v.co for v in loop), Vector()) / len(loop); last = loop
        for k in (.82, .55, .25):
            new = [bm.verts.new(mid + (v.co - mid) * k) for v in loop]
            for i in range(len(loop)): j = (i + 1) % len(loop); bm.faces.new((last[i], last[j], new[j], new[i]))
            last = new
        c = bm.verts.new(mid)
        for i in range(len(loop)): bm.faces.new((last[i], last[(i + 1) % len(loop)], c))
    return keep(mat, bm, angle)


def hollow(mat, axis, t0, t1, a0, a1, b0, b1, wall, r=.02, back=None, lip=.0015, step=.05):
    """Короб с полостью: открыт в сторону t1."""
    back = wall if back is None else back; s = 1 if t1 > t0 else -1
    return loft(mat, axis, [(t0, a0, a1, b0, b1, r + wall), (t1 - s * lip, a0, a1, b0, b1, r + wall), (t1, a0 + lip, a1 - lip, b0 + lip, b1 - lip, r + wall), (t1, a0 + wall, a1 - wall, b0 + wall, b1 - wall, r), (t0 + s * (back + .012), a0 + wall, a1 - wall, b0 + wall, b1 - wall, r), (t0 + s * (back + .003), a0 + wall + .003, a1 - wall - .003, b0 + wall + .003, b1 - wall - .003, r), (t0 + s * back, a0 + wall + .012, a1 - wall - .012, b0 + wall + .012, b1 - wall - .012, r)], step=step)


def frame(mat, z0, z1, o, i, ro=.003, ri=.03, step=.05):
    """Рама между z0 и z1: снаружи прямоугольник o, внутри скруглённый проём i (x0, x1, y0, y1)."""
    return loft(mat, 'z', [(z0, *i, ri), (z1 - .0008, *i, ri), (z1, i[0] - .0008, i[1] + .0008, i[2] - .0008, i[3] + .0008, ri), (z1, o[0] + .0008, o[1] - .0008, o[2] + .0008, o[3] - .0008, ro), (z1 - .0008, *o, ro), (z0, *o, ro), (z0, *i, ri)], caps=(False, False), n=8, step=step)


def rounded(t0, t1, a0, a1, b0, b1, r, low=0, high=0, n=6, front=True):
    """Сечения тела со скруглёнными низом и верхом: радиусы low и high."""
    out = [(t0 + low * (1 - math.cos(k * PI / 2 / n)),) + tuple(v + s * low * (1 - math.sin(k * PI / 2 / n)) for v, s in zip((a0, a1, b0, b1), (1, -1, 1, -1))) + (max(r - low * (1 - math.sin(k * PI / 2 / n)) * .8, .002),) for k in range(n + 1)] if low else [(t0, a0, a1, b0, b1, r)]
    return out + ([(t1 - high * (1 - math.cos(k * PI / 2 / n)),) + tuple(v + s * high * (1 - math.sin(k * PI / 2 / n)) for v, s in zip((a0, a1, b0, b1), (1, -1, 1, -1))) + (max(r - high * (1 - math.sin(k * PI / 2 / n)) * .8, .002),) for k in range(n, -1, -1)] if high else [(t1, a0, a1, b0, b1, r)])


def wire(mat, pts, r, n=8, closed=False, ends=True):
    """Пруток по точкам."""
    pts = [P(*q) for q in pts]; bm = bmesh.new(); loops = []; m = len(pts); up = None
    for i, c in enumerate(pts):
        a = pts[i - 1] if i or closed else None; b = pts[(i + 1) % m] if i < m - 1 or closed else None
        d1 = (c - a).normalized() if a is not None else None; d2 = (b - c).normalized() if b is not None else None; d = ((d1 or d2) + (d2 or d1)).normalized()
        if up is None: up = d.orthogonal().normalized()
        up = (up - d * up.dot(d)).normalized(); side = d.cross(up); k = 1 / max(math.cos((d1 or d2).angle(d2 or d1) / 2), .6)
        loops.append([bm.verts.new(c + (up * math.cos(2 * PI * j / n) + side * math.sin(2 * PI * j / n)) * r) for j in range(n)])
    for i in range(m if closed else m - 1):
        for j in range(n): bm.faces.new((loops[i][j], loops[i][(j + 1) % n], loops[(i + 1) % m][(j + 1) % n], loops[(i + 1) % m][j]))
    if ends and not closed: bm.faces.new(loops[0]); bm.faces.new(loops[-1])
    return keep(mat, bm, 60, False)


def lathe(mat, at, axis, outline, n=48, angle=30):
    """Точёное тело: outline — (радиус, место на оси)."""
    bm = bmesh.new(); u, v, w = {'y': (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))), 'z': (Vector((1, 0, 0)), Vector((0, 0, 1)), Vector((0, -1, 0))), 'x': (Vector((0, 1, 0)), Vector((0, 0, 1)), Vector((1, 0, 0)))}[axis]; o = P(*at); last = None
    for r, t in outline:
        loop = [bm.verts.new(o + w * t)] if r < 1e-6 else [bm.verts.new(o + w * t + (u * math.cos(2 * PI * i / n) + v * math.sin(2 * PI * i / n)) * r) for i in range(n)]
        if last:
            for i in range(n):
                a, b = last[i % len(last)], last[(i + 1) % len(last)]; c, d = loop[i % len(loop)], loop[(i + 1) % len(loop)]; f = [q for k, q in enumerate((a, b, d, c)) if q not in (a, b, d, c)[:k]]
                if len(f) > 2: bm.faces.new(f)
        last = loop
    return keep(mat, bm, angle)


disc = lambda mat, at, axis, r, h, c=.0008, n=40: lathe(mat, at, axis, [(0, 0), (r - c, 0), (r, c), (r, h - c), (r - c, h), (0, h)], n)


def text(mat, s, at, size, axis='z', font='DIN Alternate Bold.ttf', depth=.0002, space=1, align='CENTER'):
    """Надпись телом: axis z — на передней грани, y — на верхней, читается от человека."""
    c = bpy.data.curves.new(s, 'FONT'); c.body = s; c.size = size; c.align_x = align; c.align_y = 'CENTER'; c.extrude = depth; c.space_character = space; c.resolution_u = 3
    c.font = bpy.data.fonts.load(FONT + font if '/' not in font else font, check_existing=True); o = bpy.data.objects.new(s, c); bpy.context.scene.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    bm = bmesh.new(); bm.from_mesh(me); bm.transform(Matrix.Rotation(PI / 2, 4, 'X') if axis == 'z' else Matrix.Identity(4)); bm.transform(Matrix.Translation(P(*at))); return keep(mat, bm, 30, False)


def mark(mat, axis, a0, a1, b0, b1, t, w=.0005, r=.003):
    """Тонкая линия-рамка на грани."""
    pts = ring(a0, a1, b0, b1, r, 5, 9); wire(mat, [(a, b, t) if axis == 'z' else (a, t, b) for a, b in pts], w, 4, True)


def teka(mat, x, y, z, size, axis='z'): text(mat, 'TEKA', (x, y, z), size, axis, 'Arial Black.ttf', space=.96)


# ---------------------------------------------------------------- холодильник Teka RBF 78385 FI, 540 × 1955 × 550
def fridge():
    w, h, z0, z1 = .27, 1.955, -.055, -.550
    # Корпус цельный: рама спереди, две камеры.
    lower, upper, x = (.060, .700), (.790, 1.862), .228
    for y0, y1 in (lower, upper):
        hollow('white', 'z', -.515, z0 - .0203, -x - .012, x + .012, y0 - .012, y1 + .012, .012, .022)
    for (y0, y1), (v0, v1) in ((lower, (0, .745)), (upper, (.745, h))): frame('white', z0 - .02, z0, (-w, w, v0, v1), (-x, x, y0, y1), .004, .022)
    box('white', -w, w, .0005, h - .0005, z1, -.52, .004)
    for s in (-1, 1): box('white', *sorted((s * (x + .014), s * w)), .0005, h - .0005, -.52, z0 - .021, 0, cut=.2)
    # Задняя стенка из шлифованного металла с воздуховодом: вертикальные рёбра.
    box('trim', -.120, .120, upper[0] + .36, upper[1] - .04, -.5045, -.497, .003)
    for i in range(13): box('trim', -.108 + i * .018 - .0030, -.108 + i * .018 + .0030, upper[0] + .372, upper[1] - .052, -.4975, -.4950, .0012, 2)
    for y in (1.12, 1.33, 1.54, 1.74):
        for s in (-1, 1): box('dark', s * .065 - .032, s * .065 + .032, y, y + .008, -.4956, -.4946, .002)
    # Панель управления над камерой.
    box('black', -.085, .085, 1.888, 1.921, z0 - .001, z0 + .0035, .0035, 3); text('glow', '05', (0, 1.9045, z0 + .0036), .016, font='DIN Alternate Bold.ttf'); box('red', -.082, .082, 1.8885, 1.8893, z0 + .0030, z0 + .0038, .0002, 1)
    for i, s in enumerate(('SUPER', 'HOLIDAY', 'FRIDGE', 'FREEZER', 'ALARM', 'MODE')): text('print', s, ((-.068, -.046, -.024, .024, .046, .068)[i], 1.9045, z0 + .0037), .0046)
    # Свет: светлая полоса под верхом камеры.
    box('lamp', -.15, .15, upper[1] - .0045, upper[1] - .0005, -.20, -.155, .0015); box('lamp', -.06, .06, lower[1] - .0045, lower[1] - .0005, -.16, -.135, .0015)
    # Направляющие полок на боковых стенках.
    for s in (-1, 1):
        for i in range(8): y = 1.080 + i * .0980; box('white', *sorted((s * (x - .0095), s * (x + .002))), y, y + .010, -.455, -.085, .004)
    # Четыре полки: стекло 4 мм, металлическая планка спереди, упор сзади.
    for y in (1.0955, 1.2915, 1.4875, 1.6835):
        box('clear', -.214, .214, y, y + .004, -.455, -.098, .001); box('trim', -.217, .217, y - .006, y + .007, -.101, -.093, .0018); box('white', -.216, .216, y - .002, y + .012, -.462, -.454, .002)
    # Волнистая решётка для бутылок.
    for z in (-.38, -.17): wire('chrome', [(-.212 + .424 * i / 64, 1.408 + .020 * math.cos(PI * 2 * 4 * i / 64), z) for i in range(65)], .0021, 8)
    for s in (-1, 1): wire('chrome', [(s * .212, 1.428, -.40), (s * .212, 1.428, -.12)], .0021)
    for i in range(9): wire('chrome', [(-.212 + .053 * i, 1.408 + .020 * (1 if i % 2 == 0 else -1), -.38), (-.212 + .053 * i, 1.408 + .020 * (1 if i % 2 == 0 else -1), -.17)], .0015, 6)
    # Два ящика: прозрачный короб, белая крышка, металлическая ручка-планка, надпись.
    for y0, y1, s in ((.806, .936, 'VITACARE·BOX'), (.962, 1.060, 'COOLING·BOX')):
        hollow('clear', 'y', y0, y1, -.214, .214, -.440, -.100, .0035, .014); box('trim', -.190, .190, y0 + .012, y0 + .032, -.1005, -.086, .003); box('white', -.221, .221, y1 + .003, y1 + .012, -.460, -.096, .003); box('white', -.221, .221, y1 - .004, y1 + .012, -.099, -.091, .003)
        text('ink', s, (0, (y0 + y1) / 2 + .018, -.0995), .011, font='DIN Alternate Bold.ttf')
    box('dark', -.045, .045, .942, .9455, -.0915, -.0895, .001); box('trim', -.010, .010, .9425, .9450, -.0900, -.0880, .0008)
    # Морозилка: откидная дверца и два ящика.
    box('clear', -.214, .214, .560, .688, -.098, -.092, .003); box('trim', -.190, .190, .566, .580, -.092, -.084, .003); box('white', -.216, .216, .548, .555, -.46, -.095, .002)
    for y0, y1 in ((.076, .306), (.318, .540)):
        hollow('clear', 'y', y0, y1, -.214, .214, -.450, -.094, .004, .016); box('trim', -.190, .190, y1 - .050, y1 - .030, -.0945, -.080, .003); text('ink', 'FREEZER·BOX', (0, (y0 + y1) / 2, -.0935), .011)
    # Петли.
    for y in (.030, .738, .758, 1.900): box('trim', .232, .268, y, y + .010, -.056, -.030, .002); disc('chrome', (.256, y + .010, -.040), 'y', .005, .008)


def leaf(y0, y1):
    """Полотно двери холодильника: внутренняя сторона смотрит к камере, z = 0 снаружи."""
    box('white', -.27, .27, y0, y1, -.030, 0, .004, 2, .09)
    # Внутренняя облицовка выступает рамой, по краю магнитный уплотнитель. Дно выемки мелкой сеткой: мягкая тень.
    hollow('white', 'z', -.029, -.052, -.212, .212, y0 + .050, y1 - .050, .016, .018, .004)
    box('white', -.192, .192, y0 + .070, y1 - .070, -.0462, -.0440, .0006, 1, .024)
    pts = ring(-.243, .243, y0 + .022, y1 - .022, .010, 4, 9)
    for k, (a, r) in enumerate(((0, .0042), (.0066, .0028))): wire('seal', [(p - (a if p > 0 else -a), q - (a if q > (y0 + y1) / 2 else -a), -.0325 - .0012 * k) for p, q in pts], r, 8, True)


def freezerdoor():
    leaf(.040, .722)


def fridgedoor():
    leaf(.765, 1.875)
    # Три прозрачных балкона с металлическими планками.
    for y, h in ((.850, .105), (1.215, .085), (1.560, .085)):
        hollow('clear', 'y', y, y + h, -.205, .205, -.148, -.046, .0035, .016); box('trim', -.204, .204, y + .004, y + .022, -.1515, -.1465, .002)
        for s in (-1, 1): box('white', *sorted((s * .196, s * .211)), y + .012, y + h - .016, -.075, -.045, .004)
    hollow('clear', 'y', 1.765, 1.815, -.205, .205, -.120, -.046, .0035, .016); box('trim', -.204, .204, 1.769, 1.783, -.1235, -.1185, .002)
    teka('ink', .150, 1.843, -.0528, .012); parts['ink'][-1].data.transform(Matrix.Translation(P(.150, 1.843, -.0528)) @ Matrix.Rotation(PI, 4, 'Z') @ Matrix.Translation(-P(.150, 1.843, -.0528)))


# ---------------------------------------------------------------- посудомойка Midea MID60S350i, 598 × 815 × 550
def dishwasher():
    x, y0, y1, z1 = .272, .118, .788, -.535
    hollow('steel', 'z', z1, -.0305, -x - .006, x + .006, y0 - .006, y1 + .006, .006, .030, .006)
    # Рама и чёрный уплотнитель по проёму.
    for s in (-1, 1): box('steel', *sorted((s * .277, s * .299)), .09, .815, -.10, -.030, .0015); disc('dark', (s * .288, .765, -.0302), 'z', .0045, .001)
    box('steel', -.299, .299, .793, .815, -.55, -.030, .0015); box('dark', -.2975, .2975, .03, .112, -.50, -.050, .003)
    wire('rubber', [(a, b, -.0300) for a, b in ring(-x + .001, x - .001, y0 + .001, y1 - .001, .028, 6, 9)], .0052, 8, True)
    box('dark', -.020, .020, .795, .806, -.034, -.024, .002)
    # Выштамповки на боках и сзади.
    for s in (-1, 1):
        for i in range(5): box('steel', *sorted((s * (x - .0026), s * (x + .002))), .21 + i * .105, .222 + i * .105, -.47, -.10, .0035)
    for i in range(4): box('steel', -.20, .20, .20 + i * .07, .212 + i * .07, z1 + .004, z1 + .0088, .0035)
    # Дно с фильтром, нижнее коромысло, пробка солевого бака.
    lathe('steel', (-.02, y0 + .0005, -.30), 'y', [(.095, 0), (.090, .003), (.060, .0005), (.058, .006), (0, .006)], 56); lathe('dark', (-.02, y0 + .006, -.30), 'y', [(0, 0), (.030, 0), (.030, .010), (.026, .012), (.010, .012), (.008, .020), (0, .020)], 40)
    for i in range(24): a = 2 * PI * i / 24; box('dark', -.02 + .074 * math.cos(a) - .003, -.02 + .074 * math.cos(a) + .003, y0 + .0005, y0 + .0024, -.30 + .074 * math.sin(a) - .003, -.30 + .074 * math.sin(a) + .003, .0012, 1)
    disc('dark', (-.19, y0, -.17), 'y', .032, .012, .002); box('dark', -.212, -.168, y0 + .012, y0 + .019, -.174, -.166, .003)

    def arm(y, long, up, turn):
        bm = turn
        rings = [(-long, -.018, .018, -.004, .006, .004), (-long * .5, -.020, .020, -.006, .009, .005), (0, -.030, .030, -.008, .012, .006), (long * .5, -.020, .020, -.006, .009, .005), (long, -.018, .018, -.004, .006, .004)]
        o = loft('grey', 'x', [(t, a0, a1, b0, b1, r) for t, a0, a1, b0, b1, r in rings]); holes = [o]
        for i in range(-5, 6):
            if i: holes.append(disc('dark', (i * long / 5.6, .0092 - abs(i) * .0005, .006 * (1 if i % 2 else -1)), 'y', .0026, .0006, .0001, 12))
        holes.append(disc('grey', (0, .008, 0), 'y', .022, .012, .003))
        for q in holes: q.data.transform(Matrix.Translation(P(-.0, y, -.28)) @ Matrix.Rotation(turn, 4, 'Z'))
    arm(.168, .225, 1, .5); arm(.405, .215, 1, -.35)
    wire('grey', [(0, .405, -.28), (0, .397, -.40), (0, .397, -.50), (0, .46, -.522), (0, .76, -.522)], .010, 12); lathe('grey', (0, .772, -.28), 'y', [(0, 0), (.055, .002), (.060, .008), (.055, .015), (0, .015)])
    # Рельсы верхних корзин.
    for y in (.452, .700):
        for s in (-1, 1): box('chrome', *sorted((s * (x - .012), s * (x - .002))), y, y + .012, -.505, -.050, .002); disc('grey', (s * (x - .013), y + .006, -.075), 'x', .009, .006 * s if s > 0 else .006, .001, 20)


def basket(w, h, d, rows, tines, mat='coat'):
    """Корзина из прутка с покрытием: дно, борта, ряды штырей. Середина переда в нуле."""
    x, a, b, r = w / 2, -d, 0, .0017
    for y, q, k in ((0, 0, .0017), (h * .52, .004, .0017), (h, .008, .0026)): wire(mat, [(p, y, t) for p, t in ring(-x - q, x + q, a - q, b + q, .022, 5, 9)], k, 8, True)
    n = int(w / .034)
    for i in range(1, n): t = -x + w * i / n; wire(mat, [(t, h, b + .008), (t, .006, b + .001), (t, .001, b - .006), (t, .001, a + .006), (t, .006, a - .001), (t, h, a - .008)], r * .82, 6)
    m = int(d / .040)
    for i in range(1, m): t = a + d * i / m; wire(mat, [(-x - .008, h, t), (-x - .001, .006, t), (-x + .006, -.001, t), (x - .006, -.001, t), (x + .001, .006, t), (x + .008, h, t)], r * .82, 6)
    for px0, px1, pz, count, tall in tines:
        for i in range(count): t = px0 + (px1 - px0) * i / max(count - 1, 1); wire(mat, [(t, 0, pz), (t, tall - .008, pz - .003), (t, tall, pz - .0045)], r * .9, 6)
        wire(mat, [(px0 - .006, .003, pz), (px1 + .006, .003, pz)], r, 6)


def rackbottom():
    basket(.520, .175, .480, 0, [(-.235, .235, z, 15, .085) for z in (-.095, -.145, -.245, -.295)] + [(-.20, .20, z, 9, .060) for z in (-.385, -.430)])
    for s in (-1, 1):
        for z in (-.09, -.39): disc('grey', (s * .264 - .004, -.006, z), 'x', .015, .010, .002, 24)
    box('grey', -.060, .060, .150, .184, .006, .016, .006, 3)


def racktop():
    basket(.505, .125, .470, 0, [(-.22, .22, z, 13, .052) for z in (-.10, -.19, -.28, -.37)])
    box('grey', -.060, .060, .098, .134, .006, .016, .006, 3)
    for s in (-1, 1):
        for z0 in (-.22, -.44): box('coat', *sorted((s * .150, s * .247)), .094, .098, z0, z0 + .17, .003)
        box('grey', *sorted((s * .256, s * .264)), .02, .11, -.30, -.16, .003)


def racktray():
    """Третий уровень: лоток для приборов с ручкой из нержавейки."""
    w, d = .505, .470; hollow('coat', 'y', 0, .040, -w / 2, w / 2, -d, 0, .004, .014); box('steel', -.24, .24, .006, .036, .0005, .012, .003)
    for i in range(1, 20):
        x = -w / 2 + w * i / 20
        if abs(x) > .02: box('coat', x - .0012, x + .0012, .004, .030, -d + .02, -.02, .001, 1)
    box('coat', -.010, .010, .004, .036, -d + .006, -.006, .003)


def dishdoor():
    """Дверь посудомойки: z = 0 у фасада, внутренняя сторона смотрит в камеру."""
    box('steel', -.299, .299, .110, .810, -.030, 0, .002, 2, .09); hollow('steel', 'z', -.028, -.050, -.262, .262, .135, .770, .012, .030, .004)
    # Чёрная панель на верхнем торце двери, знаки видны сверху.
    box('black', -.2993, .2993, .7945, .8155, -.052, -.0005, .0025, 3); y = .8157
    text('print', 'Midea', (-.262, y, -.024), .012, 'y', 'Arial.ttf'); text('glow', '2:00', (.006, y, -.026), .015, 'y')
    for i, t in enumerate(('ON/OFF', 'DELAY', 'P', 'AUTO', 'INTENSIVE', 'ECO', 'GLASS', '90 MIN')): u = -.215 + i * .0235; mark('print', 'y', u - .0035, u + .0035, -.031, -.024, y, .0003, .0028); text('print', t, (u, y, -.0165), .0036, 'y')
    for i, t in enumerate(('EXPRESS', 'DRY+', 'HYGIENE', 'HALF', 'LOCK', 'START')): u = .065 + i * .026; mark('print', 'y', u - .0035, u + .0035, -.031, -.024, y, .0003, .0028); text('print', t, (u, y, -.0165), .0036, 'y')
    # Дозатор с крышкой и ополаскивателем.
    hollow('grey', 'z', -.0414, -.0518, -.115, .105, .405, .525, .004, .010, .003); box('grey', -.104, .020, .415, .515, -.0560, -.0440, .005, 3); box('dark', -.030, .012, .452, .478, -.0585, -.0550, .003); disc('dark', (.065, .465, -.0560), 'z', .026, .010, .002); box('grey', .060, .070, .445, .485, -.0585, -.0555, .002); wire('grey', [(a, b, -.0500) for a, b in ring(-.252, .252, .145, .760, .026, 5, 9)], .0016, 6, True)


# ---------------------------------------------------------------- духовой шкаф Teka HLB 8400 FBK, 595 × 595, камера 475 × 364 × 402
def oven():
    c0, c1, x = .108, .472, .2375
    hollow('enamel', 'z', -.450, -.030, -x - .010, x + .010, c0 - .010, c1 + .010, .010, .030)
    # Передняя рама и светлый уплотнитель.
    frame('enamel', -.045, -.0296, (-.2975, .2975, .004, .486), (-x, x, c0, c1), .002, .030)
    wire('seal', [(a, b, -.0285) for a, b in ring(-x - .002, x + .002, c0 - .002, c1 + .002, .030, 8, 9)], .0052, 10, True)
    # Панель управления: стекло, две ручки с насечкой, дисплей, значки.
    box('black', -.2975, .2975, .4905, .595, -.045, 0, .0018, 3); box('dark', -.290, .290, .4865, .4905, -.045, -.006, .0005, 1)
    for i in range(12): box('enamel', -.262 + i * .0445, -.228 + i * .0445, .4868, .4902, -.0065, -.0052, .0008, 1)
    for s in (-1, 1):
        lathe('gun', (s * .093, .5455, 0), 'z', [(.0, .0005), (.0245, .0005), (.0245, .0030), (.0225, .0040), (.0225, .0200), (.0210, .0220), (.0195, .0224), (0, .0216)], 64)
        for i in range(48): a = 2 * PI * i / 48; wire('gun', [(s * .093 + .0227 * math.cos(a), .5455 + .0227 * math.sin(a), .0050), (s * .093 + .0227 * math.cos(a), .5455 + .0227 * math.sin(a), .0190)], .0005, 4)
        box('print', s * .093 - .0004, s * .093 + .0004, .5575, .5660, .0219, .0226, .0002, 1)
        for i in range(11):
            a = PI / 2 - 2 * PI * i / (11 if s < 0 else 12); u, v = s * .093 + .0345 * math.cos(a), .5455 + .0345 * math.sin(a)
            if s < 0: mark('print', 'z', u - .0028, u + .0028, v - .0028, v + .0028, .0004, .00022, .0006); wire('print', [(u - .0016, v + (.0012 if i % 2 else -.0012), .0004), (u + .0016, v + (.0012 if i % 3 else -.0012), .0004)], .00022, 4)
            else: text('print', str(i * 25 or '•') if i < 11 else '', (u, v, .0002), .0044)
    box('display', -.045, .045, .5260, .5650, -.001, .0004, .0004, 1); text('glow', '19:24', (0, .5470, .0006), .0210, font='DIN Condensed Bold.ttf', space=1.12)
    for i in (-1, 0, 1): wire('print', [(i * .019 + .0036 * math.cos(2 * PI * k / 24), .5145 + .0036 * math.sin(2 * PI * k / 24), .0003) for k in range(24)], .00025, 4, True)
    for i, t in ((-1, '–'), (0, '◦'), (1, '+')): text('print', t, (i * .019, .5145, .0002), .0055, font='Arial.ttf')
    # Задняя стенка с решёткой конвекции.
    z = -.4395; loft('enamel', 'z', [(z - .002, -.150, .150, .180, .405, .025), (z + .010, -.146, .146, .184, .401, .022)]); wire('enamel', [(.103 * math.cos(2 * PI * k / 56), .292 + .103 * math.sin(2 * PI * k / 56), z + .011) for k in range(56)], .006, 8, True)
    for i in range(-5, 6):
        for j in range(-5, 6):
            if i * i + j * j < 31: disc('hole', (i * .0115 + (j % 2) * .00575, .292 + j * .0102, z + .0096), 'z', .0037, .0008, .0001, 10)
    for i in range(8): a = 2 * PI * i / 8 + .2; box('hole', .125 * math.cos(a) - .012, .125 * math.cos(a) + .012, .292 + .098 * math.sin(a) - .002, .292 + .098 * math.sin(a) + .002, z + .0096, z + .0106, .0015, 1)
    # Верхний гриль, лампа справа вверху.
    wire('steel', [(-.17, c1 - .016, -.10), (.17, c1 - .016, -.10), (.19, c1 - .016, -.13), (.17, c1 - .016, -.16), (-.15, c1 - .016, -.16), (-.17, c1 - .016, -.19), (-.15, c1 - .016, -.22), (.17, c1 - .016, -.22), (.19, c1 - .016, -.25), (.17, c1 - .016, -.28), (-.15, c1 - .016, -.28), (-.17, c1 - .016, -.31), (-.15, c1 - .016, -.34), (.17, c1 - .016, -.34)], .0035, 8)
    lathe('lamp', (x - .002, c1 - .050, -.33), 'x', [(0, -.012), (.014, -.010), (.020, -.004), (.021, 0)], 32); wire('steel', [(x - .002, c1 - .050 + .0215 * math.sin(2 * PI * k / 32), -.33 + .0215 * math.cos(2 * PI * k / 32)) for k in range(32)], .0018, 6, True)
    # Хромированные боковые направляющие, пять уровней.
    for s in (-1, 1):
        for z0 in (-.395, -.235, -.075): wire('chrome', [(s * (x - .010), c0 + .030, z0), (s * (x - .010), c1 - .050, z0)], .0026, 8)
        for i in range(5):
            y = c0 + .052 + i * .058
            for d in (0, .013): wire('chrome', [(s * (x - .010), y + d, -.410), (s * (x - .013), y + d, -.400), (s * (x - .013), y + d, -.070), (s * (x - .010), y + d, -.060)], .0021, 8)
    # Телескопическая направляющая, решётка и глубокий противень.
    for s in (-1, 1): box('chrome', *sorted((s * (x - .024), s * (x - .014))), .212, .226, -.41, -.062, .002); box('dark', *sorted((s * (x - .024), s * (x - .012))), .210, .229, -.063, -.055, .002)
    y = .290; wire('chrome', [(a, y, b) for a, b in ring(-.214, .214, -.405, -.070, .012, 5, 9)], .0028, 8, True)
    for i in range(1, 15): t = -.214 + .428 * i / 15; wire('chrome', [(t, y, -.405), (t, y + .0036, -.398), (t, y + .0036, -.078), (t, y, -.070)], .0017, 6)
    for z0 in (-.29, -.18): wire('chrome', [(-.214, y, z0), (.214, y, z0)], .0024, 8)
    hollow('enamel', 'y', .188, .228, -.212, .212, -.405, -.068, .0022, .020, .0022); wire('enamel', [(a, .228, b) for a, b in ring(-.214, .214, -.407, -.066, .022, 6, 9)], .0030, 8, True)


def ovendoor():
    """Дверь духовки: z = 0 передняя плоскость стекла, низ двери на y = .004."""
    y0, y1 = .004, .4855; W = (-.205, .205, .112, .400)
    # Стекло рамой вокруг окна и тонированное окно за ней, дальше рамка из эмали с внутренним стеклом.
    loft('black', 'z', [(-.0045, W[0], W[1], W[2], W[3], .006), (-.0005, W[0], W[1], W[2], W[3], .006), (0, W[0] - .0005, W[1] + .0005, W[2] - .0005, W[3] + .0005, .006), (0, -.2970, .2970, y0 + .0005, y1 - .0005, .002), (-.0005, -.2975, .2975, y0, y1, .002), (-.0045, -.2975, .2975, y0, y1, .002), (-.0045, W[0], W[1], W[2], W[3], .006)], caps=(False, False), step=.08)
    box('tint', W[0], W[1], W[2], W[3], -.0042, -.0012, .0002, 1); frame('enamel', -.0275, -.0050, (-.283, .283, y0 + .012, y1 - .014), (-.222, .222, .094, .424), .006, .012)
    box('tint', -.224, .224, .092, .426, -.0284, -.0268, .0002, 1)
    for i in range(10): box('hole', -.245 + i * .0505, -.212 + i * .0505, y1 - .012, y1 - .007, -.0290, -.0268, .001, 1)
    for s in (-1, 1): box('dark', *sorted((s * .262, s * .283)), .020, .060, -.0285, -.0265, .003)
    # Ручка во всю ширину: плоский профиль на двух опорах.
    box('gun', -.2935, .2935, .4575, .4650, .0280, .0445, .0022, 3); box('handle', -.2925, .2925, .4590, .4636, .0442, .0450, .0006, 1)
    for s in (-1, 1): box('gun', *sorted((s * .245, s * .268)), .4580, .4645, -.0005, .0290, .0018)
    teka('print', 0, .058, .0002, .0165)


# ---------------------------------------------------------------- кофемашина Smeg BCC13, 180 × 433 × 336
def coffee():
    w, h = .090, .336; f = -.098
    # Корпус с большим скруглением в профиль передней грани и сзади.
    loft('shell', 'z', rounded(-.4330, f, -w, w, .010, h, .029, .024, .0015), n=12)
    box('rubber', -w + .020, w - .020, .0, .011, -.405, -.030, .003)
    # Швы крышек и боковины, вентиляция, сервисная дверца.
    for z in (-.190, -.300): box('seam', -w + .029, w - .029, h - .0004, h + .0003, z - .0004, z + .0004, 0)
    for s in (-1, 1):
        wire('seam', [(s * (w + .0001), .245, f - .002), (s * (w + .0001), .245, -.40)], .0003, 4)
    for y in (.215, .125):
        for i in range(7): box('seam', -w - .0004, -w + .002, y, y + .030, -.262 + i * .0078, -.2585 + i * .0078, .0012, 1)
    wire('seam', [(-w - .0001, b, a) for a, b in ring(-.302, -.178, .055, .200, .012, 6, 9)], .0004, 4, True); disc('seam', (-w - .0008, .255, -.118), 'x', .007, .0012, .0002, 24)
    # Лицевая панель из шлифованной стали: плавно переходит в поддон.
    bm = bmesh.new(); prof = [(f + .0015, h - .0012 - .029 * (1 - math.cos(i * PI / 24))) for i in range(13)] + [(f + .0015, h - .052 - i * .024) for i in range(7)]; R = .026; yb = .078
    prof += [(f + .0015 + R - R * math.cos(a), yb + R - R * math.sin(a)) for a in (PI / 2 * i / 10 for i in range(11))]; prof += [(-.045, yb)] + [(-.030 + .024 * math.sin(i * PI / 20), yb) for i in range(11)]; cols = 18; grid = []
    for k, (z, y) in enumerate(prof):
        row = []
        for i in range(cols + 1):
            x = -w + 2 * w * i / cols; half = w - .0006
            if y > h - .030: half = w - .029 + math.sqrt(max(.029 ** 2 - max(y - (h - .030), 0) ** 2, 0)) - .0006
            if z > -.030: half = w - .024 + math.sqrt(max(.024 ** 2 - (z + .030) ** 2, 0)) - .0006
            row.append(bm.verts.new(P(half * (2 * i / cols - 1), y, z)))
        grid.append(row)
    for a, b in zip(grid, grid[1:]):
        for i in range(cols): bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    r = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:]); bmesh.ops.translate(bm, verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)], vec=P(0, -.0010, -.0016)); keep('brushed', bm, 40)
    box('seam', -w + .001, w - .001, .1385, .1391, f + .0012, f + .0017, 0)
    # Поддон: чёрное основание со скруглённым передом, отверстия решётки.
    loft('shell', 'y', [(t, a0, a1, f - .01, b1, r) for t, a0, a1, b0, b1, r in rounded(.011, .0765, -w, w, f - .01, 0, .028, .026, .0015)], n=12)
    for i in range(-8, 9):
        for j in range(8):
            x, z = i * .0096 + (j % 2) * .0048, -.012 - j * .0083
            if abs(x) < w - .010 and not (abs(x) < .013 and -.052 < z < -.030) and not (abs(abs(x) - .060) < .009 and -.050 < z < -.030): disc('hole', (x, yb - .0005, z), 'y', .0021, .0008, .0001, 10)
    box('hole', -.009, .009, yb - .0006, yb + .0004, -.049, -.033, .003)
    for s in (-1, 1): lathe('chrome', (s * .060, yb - .001, -.040), 'y', [(.0078, .0010), (.0070, .0018), (.0055, .0004), (0, .0002)], 28)
    # Буквы SMEG: объёмные, хром.
    for i, c in enumerate('SMEG'): text('chrome', c, (-.0555 + i * .037, .302, f + .0042), .0190, font='Arial Bold.ttf', depth=.0017); parts['chrome'][-1].scale = (1.25, 1, .78); bpy.context.view_layer.update(); o = parts['chrome'][-1]; m = Matrix.Translation(P(-.0555 + i * .037, .302, 0)) @ Matrix.Diagonal((1.42, 1, .84, 1)) @ Matrix.Translation(-P(-.0555 + i * .037, .302, 0)); o.scale = (1, 1, 1); o.data.transform(m)
    # Узел подачи: серый корпус, стальная накладка, хромированный носик.
    loft('head', 'z', [(f + .0015, -.029, .029, .172, .272, .013), (-.060, -.029, .029, .172, .272, .013), (-.0585, -.028, .028, .173, .271, .012)], n=8); loft('brushed', 'z', [(-.0590, -.0285, .0285, .1725, .2715, .0125), (-.0560, -.0285, .0285, .1725, .2715, .0125), (-.0552, -.0277, .0277, .1733, .2707, .0118)], n=8)
    loft('chrome', 'z', [(-.0560, -.0125, .0125, .168, .224, .0115), (-.0440, -.0120, .0120, .168, .223, .0115), (-.0415, -.0105, .0105, .170, .2215, .0100)], n=10)
    for s in (-1, 1): loft('head', 'y', [(.158, s * .0055 - .0030, s * .0055 + .0030, -.0535, -.0475, .0026), (.170, s * .0055 - .0045, s * .0055 + .0045, -.0555, -.0455, .0036)], n=6)
    wire('head', [(.028, .215, -.080), (.033, .215, -.080), (.0345, .218, -.080), (.0345, .226, -.080)], .0022, 8)
    # Кнопки на верхней крышке.
    for i in range(6): a = math.radians(-50 + i * 20); wire('print', [(.085 * math.sin(a) * .78 + .0062 * math.cos(2 * PI * k / 28), h + .0002, -.205 + .078 * math.cos(a) + .0062 * math.sin(2 * PI * k / 28)) for k in range(28)], .00035, 4, True); disc('chrome', (.085 * math.sin(a) * .78, h - .0006, -.205 + .078 * math.cos(a)), 'y', .0052, .0011, .0004, 24); box('ink', .085 * math.sin(a) * .78 - .0018, .085 * math.sin(a) * .78 + .0018, h + .0004, h + .0007, -.205 + .078 * math.cos(a) - .0014, -.205 + .078 * math.cos(a) + .0014, .0002, 1)
    wire('print', [(.0068 * math.cos(2 * PI * k / 28), h + .0002, -.112 + .0068 * math.sin(2 * PI * k / 28)) for k in range(28)], .0004, 4, True)
    for i in range(5): disc('glow', (-.020 + i * .010, h, -.160), 'y', .0009, .0004, .0001, 10)
    # Ёмкость для молока рядом не стоит: чашка на решётке.
    lathe('glass', (0, yb + .0006, -.046), 'y', [(0, 0), (.019, 0), (.021, .002), (.0285, .040), (.0300, .056), (.0285, .056), (.0270, .040), (.0195, .004), (0, .003)], 44); lathe('coffeein', (0, yb + .0044, -.046), 'y', [(0, 0), (.0192, .0004), (.0264, .0340), (0, .0340)], 40); lathe('crema', (0, yb + .0384, -.046), 'y', [(0, 0), (.0264, 0), (.0272, .0060), (0, .0062)], 40)
    wire('glass', [(.028, yb + .048, -.046), (.038, yb + .050, -.046), (.045, yb + .043, -.046), (.045, yb + .033, -.046), (.038, yb + .024, -.046), (.0265, yb + .022, -.046)], .0032, 10)


# ---------------------------------------------------------------- мультикукер Ninja Speedi ON400EU, 330 × 350 × 310
def ninja():
    x0, x1, z0, z1 = -.120, .160, -.345, -.030; S = .163  # корпус без петли слева; z1 — передняя грань, S — линия крышки
    loft('slate', 'y', [(.014, x0 + .030, x1 - .030, z0 + .040, z1 - .030, .040), (.0155, x0 + .027, x1 - .027, z0 + .037, z1 - .027, .042), (.0315, x0 + .002, x1 - .002, z0 + .012, z1 - .002, .056), (.0340, x0, x1, z0 + .010, z1, .058), (S - .0015, x0, x1, z0 + .010, z1, .058), (S, x0 + .0015, x1 - .0015, z0 + .0115, z1 - .0015, .057), (S, x0 + .012, x1 - .012, z0 + .022, z1 - .012, .046), (S - .008, x0 + .014, x1 - .014, z0 + .024, z1 - .014, .044)], caps=(True, False), n=14)
    # Стальной лист огибает перед и оба передних угла.
    o = loft('brushed', 'y', [(.0365, x0 - .0008, x1 + .0008, z0 + .009, z1 + .0008, .0588), (S - .004, x0 - .0008, x1 + .0008, z0 + .009, z1 + .0008, .0588)], caps=(False, False), n=18); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if -f.calc_center_median().y < z1 - .062], context='FACES'); bm.to_mesh(o.data); bm.free()
    for sx in (x0 - .0008, x1 + .0008): box('seam', sx - .0006, sx + .0006, .0365, S - .004, z1 - .0605, z1 - .0588, 0)
    for s in ((x0 + .055, z1 - .050), (x1 - .055, z1 - .050), (x0 + .055, z0 + .060), (x1 - .055, z0 + .060)): disc('slate', (s[0], 0, s[1]), 'y', .015, .017, .002, 28)
    # Петля и опора слева сзади.
    loft('slate', 'y', rounded(.085, .158, -.166, x0 + .02, -.262, -.118, .012, .008, .004), n=8); loft('slate', 'x', [(x0 + .01, -.255, -.125, .004, .078, .010), (-.135, -.255, -.125, .004, .060, .010), (-.158, -.252, -.128, .002, .030, .008), (-.170, -.250, -.130, .0, .016, .006)], n=6)
    hollow('pan', 'y', .046, S + .0005, x0 + .013, x1 - .013, z0 + .023, z1 - .013, .0025, .044, .0025)
    # Решётка в чаше.
    for i in range(9): t = x0 + .035 + i * .0262; wire('pan', [(t, .070, z0 + .045), (t, .070, z1 - .035)], .0022, 6)
    wire('pan', [(a, .070, b) for a, b in ring(x0 + .028, x1 - .028, z0 + .038, z1 - .028, .030, 6, 9)], .0030, 8, True)
    # Панель управления в рамке цвета корпуса.
    c = .020; loft('slate', 'z', [(z1 - .002, c - .088, c + .088, .066, S - .0005, .016), (z1 + .0028, c - .088, c + .088, .066, S - .0005, .016), (z1 + .0038, c - .087, c + .087, .067, S - .0015, .015)], n=8); loft('black', 'z', [(z1, c - .081, c + .081, .073, S - .002, .012), (z1 + .0044, c - .081, c + .081, .073, S - .002, .012), (z1 + .0050, c - .0804, c + .0804, .0736, S - .0026, .0114)], n=8); z = z1 + .0052
    text('glow', '200', (c, .1455, z), .0155, font='DIN Condensed Bold.ttf', space=1.25)
    for s, t in ((-1, 'TEMP'), (1, 'TIME')):
        text('print', t, (c + s * .034, .1455, z), .0036)
        for k in (-1, 1): y = .1455 + k * .0072; wire('print', [(c + s * .034 + .0036 * math.cos(2 * PI * q / 24), y + .0036 * math.sin(2 * PI * q / 24), z) for q in range(24)], .00018, 4, True); wire('print', [(c + s * .034 - .0016, y - k * .0007, z), (c + s * .034, y + k * .0009, z), (c + s * .034 + .0016, y - k * .0007, z)], .00022, 4)
    for s, t in ((-1, ''), (1, 'START\nSTOP')):
        wire('print', [(c + s * .064 + .0078 * math.cos(2 * PI * q / 32), .1455 + .0078 * math.sin(2 * PI * q / 32), z) for q in range(32)], .00032, 4, True)
        if t: text('print', t, (c + s * .064, .1462, z), .0027)
        else: wire('print', [(c + s * .064 + .0032 * math.cos(a), .1452 + .0032 * math.sin(a), z) for a in (PI / 2 + .6 + (2 * PI - 1.2) * q / 20 for q in range(21))], .0003, 4); wire('print', [(c + s * .064, .1452, z), (c + s * .064, .1492, z)], .0003, 4)
    for s, t, rows in ((-1, 'RAPID COOKER', ('SPEEDI MEALS', 'STEAM AIR FRY', 'STEAM BAKE', 'STEAM')), (1, 'AIR FRY / COOKER', ('GRILL', 'AIR FRY', 'BAKE / ROAST', 'DEHYDRATE', 'SEAR / SAUTÉ', 'SLOW COOK'))):
        loft('blue', 'z', [(z - .0008, c + s * .039 - .025, c + s * .039 + .025, .1262, .1312, .0024), (z - .0001, c + s * .039 - .025, c + s * .039 + .025, .1262, .1312, .0024)], n=6); text('ink', t, (c + s * .039, .1287, z), .0036)
        for i, q in enumerate(rows): text('print', q, (c + s * .019, .1205 - i * .0067, z), .0036, align='LEFT' if s > 0 else 'RIGHT')
    for y in (.1170, .0955): lathe('white', (c, y, z1 + .0048), 'z', [(0, .0030), (.0056, .0030), (.0064, .0022), (.0064, 0)], 32); k = 1 if y > .1 else -1; wire('ink', [(c - .0022, y - k * .0010, z1 + .0079), (c, y + k * .0012, z1 + .0079), (c + .0022, y - k * .0010, z1 + .0079)], .0003, 4)


def ninjalid():
    """Крышка: петля слева, ось x = −.143, y = .163."""
    x0, x1, z0, z1 = -.120, .160, -.345, -.030; S = .1648; c = .020
    def at(q, y, r): return (y, x0 + q, x1 - q, z0 + .010 + q, z1 - q, r)
    loft('slate', 'y', [at(.0015, S, .057), at(0, S + .0015, .058), at(0, .238, .058), at(.0007, .2415, .0578), at(.0028, .2445, .0575), at(.0062, .2470, .057), at(.040, .2665, .050), at(.0435, .2683, .049), at(.048, .2697, .048), at(.056, .2707, .046), at(.070, .2712, .044)], n=14)
    loft('slate', 'y', rounded(S + .001, .212, -.166, x0 + .02, -.262, -.118, .012, .003, .010), n=8); loft('slate', 'x', [(x0 + .002, -.235, -.145, .205, .236, .010), (-.140, -.235, -.145, .205, .222, .008)], n=6)
    # Вентилятор: рёбра и широкое стальное кольцо.
    u, v = (x0 + x1) / 2, (z0 + z1) / 2 + .005; lathe('dark', (u, .270, v), 'y', [(.050, 0), (.050, .014), (0, .014)], 64)
    for i in range(54): a = 2 * PI * i / 54; wire('slate', [(u + .0570 * math.cos(a), .2695, v + .0570 * math.sin(a)), (u + .0585 * math.cos(a), .2880, v + .0585 * math.sin(a))], .0012, 6)
    lathe('chrome', (u, .2875, v), 'y', [(.0560, 0), (.0630, 0), (.0645, .0012), (.0645, .0080), (.0632, .0094), (.0560, .0100), (.0530, .0094)], 72); lathe('slate', (u, .2960, v), 'y', [(.0540, .0006), (.0300, .0008), (0, .0010)], 64)
    for r in (.014, .024, .034, .044): wire('dark', [(u + r * math.cos(2 * PI * k / 48), .2967, v + r * math.sin(2 * PI * k / 48)) for k in range(48)], .0010, 5, True)
    # Накладка с надписью и ручка.
    loft('slate', 'z', [(z1 - .002, c - .088, c + .088, S + .0006, .2010, .010), (z1 + .0035, c - .088, c + .088, S + .0006, .2010, .010), (z1 + .0045, c - .087, c + .087, S + .0016, .2000, .009)], n=8); box('dark', c + .004, c + .078, S + .006, .1965, z1 + .0040, z1 + .0048, .0003, 1)
    loft('slate', 'z', [(z1 + .002, c + .002, c + .080, .1910, .2000, .004), (z1 + .020, c + .002, c + .080, .1905, .2000, .004), (z1 + .0265, c + .003, c + .079, .1780, .1990, .005), (z1 + .0285, c + .005, c + .077, .1800, .1970, .005)], n=6)
    text('print', 'NINJA', (c, .2245, z1 + .0001), .0200, font='Futura.ttc', depth=.0003, space=1.0); text('print', 'Speedi', (c - .043, .1830, z1 + .0047), .0120, font='Arial Italic.ttf')
    # Переключатель пар / воздух справа.
    lathe('white', (x1 - .034, .2470, z1 - .070), 'y', [(.017, 0), (.017, .010), (.015, .0115), (0, .0115)], 40); lathe('blue', (x1 - .034, .2470, z1 - .070), 'y', [(.0185, 0), (.0185, .0045), (.0172, .0050)], 40); box('white', x1 - .0375, x1 - .0305, .2560, .2900, z1 - .0735, z1 - .0665, .0025, 3)
    loft('steel', 'y', [(S - .0006, x0 + .018, x1 - .018, z0 + .028, z1 - .018, .040), (S + .010, x0 + .030, x1 - .030, z0 + .040, z1 - .030, .034)], caps=(False, True)); wire('dark', [(u + .075 * math.cos(2 * PI * k / 48), S + .003, v + .075 * math.sin(2 * PI * k / 48)) for k in range(46)], .0035, 8)


# ---------------------------------------------------------------- робот Bosch BCRI3BX1: 351 × 352 × 84, станция 440 × 485 × 145, блок воды и пыли 568 × 315 × 145
def robot():
    r = .1755; lathe('gloss', (0, 0, 0), 'y', [(0, .012), (r - .014, .012), (r - .006, .016), (r - .003, .024), (r - .003, .060), (r - .006, .069), (r - .013, .0745), (r - .020, .0765), (0, .0775)], 96); lathe('dark', (0, 0, 0), 'y', [(r - .001, .020), (r, .023), (r, .052), (r - .001, .055)], 96)
    # Крышка с планкой датчиков, кнопка, камера спереди.
    loft('black', 'y', [(.0765, -.092, .092, -.040, .046, .012), (.0826, -.0915, .0915, -.0395, .0455, .012), (.0838, -.0905, .0905, -.0385, .0445, .011), (.0840, -.089, .089, -.037, .043, .010)], n=8); disc('chrome', (.060, .0838, .004), 'y', .010, .0008, .0002, 32); text('print', 'BOSCH', (-.030, .0842, .004), .0140, 'y', 'Arial Bold.ttf'); disc('glow', (.060, .0845, .004), 'y', .0014, .0003, .0001, 12)
    for i in range(-3, 4): box('seam', i * .030 - .010, i * .030 + .010, .0775, .0780, -.095, -.093, .0004, 1)
    wire('seam', [(.160 * math.sin(a), .0772, .160 * math.cos(a)) for a in (2 * PI * k / 96 for k in range(96))], .0005, 4, True)
    box('display', -.040, .040, .030, .050, r - .008, r + .0006, .006, 3); disc('chrome', (-.016, .040, r + .0004), 'z', .0045, .0008, .0002, 24); disc('red', (.016, .040, r + .0004), 'z', .0030, .0006, .0002, 24)
    for s in (-1, 1):
        box('rubber', *sorted((s * .112, s * .130)), .0, .040, -.030, .040, .008, 3); lathe('mop', (s * .078, .001, -.105), 'y', [(0, 0), (.070, 0), (.074, .004), (.072, .010), (0, .010)], 48)
    wire('mop', [(.115, .014, .115), (.150, .004, .160), (.165, .002, .180)], .0012, 5); wire('mop', [(.115, .014, .115), (.095, .004, .170), (.085, .002, .195)], .0012, 5)


def station():
    hollow('dark', 'z', -.485, 0, -.220, .220, 0, .145, .018, .010, .030); box('dark', -.190, .190, .0175, .024, -.450, -.020, .003)
    for i in range(9): box('grey', -.13 + i * .030, -.112 + i * .030, .0235, .0265, -.120, -.030, .002, 1)
    for s in (-1, 1): lathe('grey', (s * .078, .024, -.300), 'y', [(.060, 0), (.060, .004), (.050, .006), (.018, .006), (.014, .010), (0, .010)], 40); box('chrome', s * .120 - .012, s * .120 + .012, .052, .060, -.456, -.450, .002)
    for i in range(7): box('dark', -.205 + i * .0640, -.195 + i * .0640, .1445, .149, -.47, -.02, .002, 1)


def waterbox():
    box('dark', -.284, .081, 0, .145, -.315, 0, .008, 3); box('dark', .084, .284, 0, .145, -.315, 0, .008, 3); box('gloss', -.276, .073, .100, .138, -.001, .002, .002); text('print', 'BOSCH', (-.100, .119, .0022), .016, font='Arial Bold.ttf'); disc('glow', (.050, .119, .0018), 'z', .0025, .0005, .0001, 16); text('print', 'Home Connect', (.184, .119, .0002), .012, font='Arial.ttf')
    box('seam', -.276, .073, .0965, .0975, -.0005, .0004, 0); loft('clear', 'z', [(0, .100, .268, .020, .085, .008), (.006, .102, .266, .022, .083, .007)]); box('blue', .106, .262, .024, .060, .0002, .0050, .002)


LOOKS = {'white': (.80, .80, .79, .35, 0), 'trim': (.62, .61, .59, .28, .9), 'chrome': (.78, .78, .78, .12, 1), 'steel': (.55, .54, .52, .30, .95), 'brushed': (.60, .59, .57, .34, .95), 'black': (.006, .006, .007, .06, 0), 'gloss': (.008, .008, .009, .08, 0), 'dark': (.018, .018, .019, .55, 0), 'enamel': (.030, .030, .032, .28, 0), 'gun': (.05, .05, .052, .36, .8), 'handle': (.10, .10, .10, .3, .9), 'shell': (.012, .012, .013, .42, 0), 'slate': (.155, .190, .225, .40, 0), 'grey': (.20, .20, .20, .5, 0), 'head': (.075, .075, .078, .42, 0), 'coat': (.30, .30, .31, .45, 0), 'rubber': (.01, .01, .01, .8, 0), 'seal': (.35, .35, .35, .7, 0), 'pan': (.02, .02, .02, .35, .3), 'mop': (.45, .43, .40, 1, 0), 'print': (.75, .75, .75, .5, 0), 'ink': (.05, .05, .05, .5, 0), 'blue': (.05, .25, .5, .5, 0), 'red': (.6, .02, .02, .4, 0), 'seam': (.002, .002, .002, 1, 0), 'hole': (.002, .002, .002, 1, 0), 'display': (.01, .01, .012, .1, 0), 'coffeein': (.03, .012, .006, .3, 0), 'crema': (.36, .19, .08, .6, 0)}


def look(what, group):
    """Пробный снимок прибора: LOOK=папка."""
    for name, o in group.items():
        o.hide_render = False; m = o.data.materials[0]; m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; r, g, bl, rough, metal = LOOKS.get(name, (.8, .8, .8, .1, 0)); b.inputs['Base Color'].default_value = (r, g, bl, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
        if name in ('clear', 'glass', 'tint'): b.inputs['Transmission Weight'].default_value = 1; b.inputs['IOR'].default_value = 1.15; b.inputs['Roughness'].default_value = .03; b.inputs['Base Color'].default_value = (.1, .1, .1, 1) if name == 'tint' else (1, 1, 1, 1)
        if name in ('glow', 'lamp'): b.inputs['Emission Color'].default_value = (1, .95, .88, 1); b.inputs['Emission Strength'].default_value = 2.5
    pts = [o.matrix_world @ Vector(c) for o in group.values() for c in o.bound_box]; lo = Vector(min(p[i] for p in pts) for i in range(3)); hi = Vector(max(p[i] for p in pts) for i in range(3)); mid = (lo + hi) / 2; size = (hi - lo).length
    w = scene.world; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .5, .5, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .6
    for at, e, s in (((-1.2, -1.6, 1.6), 60, 1.0), ((1.6, -1.2, .6), 25, .6)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e * size * size; l.size = s * size; q = bpy.data.objects.new('l', l); scene.collection.objects.link(q); q.location = mid + Vector(at) * size; q.rotation_euler = (mid - q.location).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(c); scene.camera = c; c.data.lens = 70; scene.render.resolution_x = scene.render.resolution_y = 1000; scene.cycles.samples = 40; scene.cycles.use_denoising = True; scene.view_settings.view_transform = 'AgX'
    for k, way in enumerate(((-.42, -1, .30), (.0, -1, .02), (.35, 1, .5))):
        if k == 2 and 'door' not in what: continue
        if k == 2: way = (.35, 1, .3)
        c.location = mid + Vector(way).normalized() * size * 2.15; c.rotation_euler = (mid - c.location).to_track_quat('-Z', 'Y').to_euler(); scene.render.filepath = f"{os.environ['LOOK']}/{what}-{k}.png"; bpy.ops.render.render(write_still=True)


scene = None
GROUPS = [fridge, fridgedoor, freezerdoor, dishwasher, rackbottom, racktop, racktray, dishdoor, oven, ovendoor, coffee, ninja, ninjalid, robot, station, waterbox]
only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for build in GROUPS:
    if only and build.__name__ not in only: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; parts.clear(); build(); what = build.__name__
    w = bpy.data.worlds.new('w'); scene.world = w; w.light_settings.distance = .16; scene.render.engine = 'CYCLES'; scene.cycles.samples = 48; scene.render.bake.target = 'VERTEX_COLORS'; out = []; blob = b''; group = {}
    for name, list_ in parts.items():
        bpy.ops.object.select_all(action='DESELECT'); dg = bpy.context.evaluated_depsgraph_get()
        for o in list_:
            if o.modifiers: me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
            o.select_set(True)
        bpy.context.view_layer.objects.active = list_[0]
        if len(list_) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; me = o.data; me.materials.clear(); me.materials.append(bpy.data.materials.new(name)); me.color_attributes.new('air', 'FLOAT_COLOR', 'POINT'); group[name] = o
    # Прозрачное не отбрасывает тень на то, что за ним.
    for name in ('clear', 'glass', 'tint'):
        if name in group: group[name].visible_diffuse = group[name].visible_shadow = False; group[name].hide_render = True
    for name, o in group.items():
        me = o.data; flat = name in ('clear', 'glass', 'tint', 'print', 'ink', 'glow', 'lamp', 'hole', 'seam'); n = len(me.vertices); air = np.ones(n * 4, np.float32)
        if not flat:
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; me.color_attributes.active_color_index = 0; bpy.ops.object.bake(type='AO'); me.color_attributes[0].data.foreach_get('color', air)
        me.calc_loop_triangles(); co = np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', co); co = (co.reshape(-1, 3) @ np.array(o.matrix_world.to_3x3()).T + np.array(o.matrix_world.translation)).astype(np.float32); m = len(me.loops); no = np.zeros(m * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3); lv = np.zeros(m, np.int32); me.loops.foreach_get('vertex_index', lv); tri = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tri)
        # Точка делится там, где у граней разные нормали: рёбра остаются острыми.
        key = np.concatenate([lv[:, None], np.round(no * 40).astype(np.int32)], 1); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.reshape(-1); flip = lambda q: np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1).astype(np.float32); a = np.clip(air[0::4], 0, 1)[lv[first]]
        blob += flip(co[lv[first]]).tobytes() + flip(no[first]).tobytes() + a.astype(np.float32).tobytes() + back[tri].astype(np.uint32).tobytes(); out.append({'name': name, 'vertices': len(first), 'indices': len(tri)})
    open(WORK + what + '.mesh', 'wb').write(blob); json.dump(out, open(WORK + what + '.json', 'w')); lo = np.full(3, 9.); hi = -lo
    if os.environ.get('LOOK'): look(what, group)
    print('##', what, sum(q['indices'] for q in out) // 3, 'граней', f'{time.time() - start:.0f} с', flush=True)

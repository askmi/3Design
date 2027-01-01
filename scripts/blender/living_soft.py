"""Диван гостиной: MONONOVA Franke, шезлонг слева, открытый край справа. Форма и канты с модели фабрики, сиденья ужаты с 2950 до 2400 мм.

    blender -b -P scripts/blender/living_soft.py
Исходник .legacy/mononova/FRANKE_BS_M4L_M16R.glb (права у MONONOVA, в git не кладём). Модель фабрики гладкая, мягкость добавлена здесь, как на фото товара:
верх сидений и спинки скруглён крупно, ткань чуть вздута между швами и стянута у них, на сиденьях неглубокие вмятины. Габариты модели сохраняются.
Подушки свои, мягкие, 500 × 430 мм: две выкройки, сшитые по кругу и надутые симуляцией ткани, потом посажены на диван. Подушки модели фабрики выброшены.
Итог .preview/living/work/sofa.json и .mesh, дальше их сжимает node scripts/living.mjs. Метры, y вверх, координаты квартиры.
"""
import json, os, time
import math
import bpy, bmesh, numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from mathutils.kdtree import KDTree
ROOT = __file__.rsplit('/scripts/', 1)[0]; WORK = os.environ.get('LIVING_WORK', ROOT + '/.preview/living/work/')
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; start = time.time()
P = lambda x, y, z: Vector((x, -z, y))
# Левый край дивана и стена за ним в координатах квартиры: до кухни 650 мм.
LEFT, BACK, WIDE = -4.993, -1.390, 2.693
# Ужимаются только ровные середины сидений: участок по x модели и сколько с него снять. Борт, углы и швы остаются как были.
CUTS = {'left': ((-1.05, -.40, .137),), 'right': ((-.05, .78, .085), (1.02, 1.34, .041))}
# Глубина: с 1665 и 1125 мм фабрики до 1300 у оттоманки и 1000 у остальной части. Участок ровного сиденья, считая от спинки, и сколько с него снять.
DEEP = {'left': (.50, 1.45, .365), 'right': (.45, .95, .125)}
# Выкройка подушки: ширина, высота, радиус углов; надутая она на 2 см уже. И клетки сетки.
PATTERN, GRID = (.520, .466, .070), (44, 38)
# Подушки парами, задняя и перед ней со сдвигом вправо, как на фото: середина по x, наклон назад, поворот.
PLACES = ((-4.48, .46, .030), (-4.31, .50, -.070), (-3.38, .46, .045), (-2.76, .49, -.055))
# Сколько треугольников остаётся после упрощения: ткань дивана, все подушки, все канты.
BUDGET = {'sofa': 84000, 'pillow': 40000, 'welt': 48000}


def islands(o):
    """Отдельные части сетки: (вершины, грани)."""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.verts.ensure_lookup_table(); bm.verts.index_update(); seen = set(); parts = []
    for v in bm.verts:
        if v.index in seen: continue
        stack, part = [v], []; seen.add(v.index)
        while stack:
            a = stack.pop(); part.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen: seen.add(b.index); stack.append(b)
        own = {v.index: i for i, v in enumerate(part)}
        faces = [[own[v.index] for v in f.verts] for f in {f for v in part for f in v.link_faces}]
        faces.sort()
        parts.append((np.array([v.co for v in part]), faces))
    bm.free()
    return parts


def squeeze(x, side):
    """Новое x внутри модуля."""
    off = 0
    for a, b, cut in CUTS[side]: off = off + cut * np.clip((x - a) / (b - a), 0, 1)
    return x - off


def factory():
    """Части модели на своих местах в квартире (оси Blender: x, -z квартиры, высота)."""
    bpy.ops.import_scene.gltf(filepath=ROOT + '/.legacy/mononova/FRANKE_BS_M4L_M16R.glb'); source = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
    edge, second = -1.478, squeeze(-.215, 'left') - squeeze(-.215, 'right'); out = []
    for name, o in source.items():
        for co, faces in islands(o):
            lo, hi = co.min(0), co.max(0); mid = (lo[0] + hi[0]) / 2
            # Подушки модели фабрики и их канты: делаются свои.
            if lo[2] > .40 and hi[2] > .8 and hi[0] - lo[0] < .8: continue
            side = 'left' if mid < -.25 else 'right'; co[:, 0] = squeeze(co[:, 0], side) + (0 if side == 'left' else second)
            co[:, 0] += LEFT - edge; co[:, 1] += -BACK - .828
            back = -BACK; d = back - co[:, 1]; a, b, cut = DEEP[side]
            if name.startswith('legs'): d = np.full_like(d, d.mean())
            co[:, 1] += cut * np.clip((d - a) / (b - a), 0, 1)
            kind = {'fabric_01': 'sofa', 'fabric_02': 'welt', 'legs': 'legs'}[name.split('_1')[0] if name.endswith('_1') else name]
            out.append({'kind': kind, 'co': co, 'faces': faces})
        bpy.data.objects.remove(o)
    return out


# ---------- сетки ----------
def obj(name, co, faces):
    me = bpy.data.meshes.new(name); me.from_pydata(co.tolist(), [], faces); me.update(); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o


def arrays(o):
    me = o.data; co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); return co.reshape(-1, 3).astype(float)


def normals(o):
    me = o.data; no = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', no); return no.reshape(-1, 3).astype(float)


def apply(o, kind, **settings):
    m = o.modifiers.new('m', kind)
    for k, v in settings.items(): setattr(m, k, v)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=m.name)


def refine(o, long=.012):
    """Делит длинные рёбра, чтобы канту было чем гнуться вместе с тканью."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for _ in range(6):
        edges = [e for e in bm.edges if e.calc_length() > long]
        if not edges: break
        bmesh.ops.subdivide_edges(bm, edges=edges, cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(o.data); bm.free(); o.data.update()


def move(o, co):
    o.data.vertices.foreach_set('co', co.astype(np.float32).ravel()); o.data.update()


def tree(points):
    t = KDTree(len(points))
    for i, p in enumerate(points): t.insert(p, i)
    t.balance(); return t


def nearest(t, points):
    at = np.empty(len(points), int); d = np.empty(len(points))
    for i, p in enumerate(points): _, at[i], d[i] = t.find(p)
    return at, d


# ---------- поля ----------
def noise(p, size, seed=0):
    """Гладкий шум -1…1 с пятном size метров."""
    q = p / size + seed * 17.31; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f)
    def h(dx, dy, dz):
        n = ((i[:, 0] + dx) * 374761393 + (i[:, 1] + dy) * 668265263 + (i[:, 2] + dz) * 2147483647) & 0x7fffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0x7fffffff
        return (n ^ (n >> 16)) % 65536 / 32767.5 - 1
    x = lambda dy, dz: h(0, dy, dz) * (1 - f[:, 0]) + h(1, dy, dz) * f[:, 0]
    return (x(0, 0) * (1 - f[:, 1]) + x(1, 0) * f[:, 1]) * (1 - f[:, 2]) + (x(0, 1) * (1 - f[:, 1]) + x(1, 1) * f[:, 1]) * f[:, 2]


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def rounder(co, no, radius):
    """Скругление верхней кромки: точки у ребра между верхом и боком садятся на дугу радиуса radius."""
    top = np.percentile(co[:, 2], 99.5)
    side = (np.abs(no[:, 2]) < .3) & (co[:, 2] < top - .5 * radius) & (co[:, 2] > top - radius - .08)
    at, out = co[side, :2].copy(), no[side, :2] / np.maximum(np.linalg.norm(no[side, :2], axis=1), 1e-9)[:, None]
    flat = lambda q: np.c_[q, np.zeros(len(q))]; edge = tree(flat(at))
    def round_(p):
        sel = np.nonzero(p[:, 2] > top - radius)[0]; i = nearest(edge, flat(p[sel, :2]))[0]
        inside = np.maximum(-((p[sel, :2] - at[i]) * out[i]).sum(1), 0)
        a, b = radius - inside, radius - np.maximum(top - p[sel, 2], 0); far = np.hypot(a, b)
        k = np.where((a > 0) & (b > 0) & (far > radius), 1 - radius / np.maximum(far, 1e-9), 0)
        p = p.copy(); p[sel, :2] -= out[i] * (a * k)[:, None]; p[sel, 2] -= b * k
        return p
    return round_


def seams(p, welt):
    """Расстояние до шва и точка шва."""
    at, d = nearest(tree(welt), p); return d, welt[at]


def upholstery(p, n, welt, role, rng, pillows):
    """Сдвиг по нормали для обивки и её канта. role: seat, back или base. Поролон держит форму: заломов почти нет."""
    d, s = seams(p, welt); base = role == 'base'; lo, hi = p.min(0), p.max(0)
    # Пухлость между швами и утяжка у самого шва.
    off = (.0012 if base else .0042) * smooth(.006, .12, d) - (.0015 if base else .0040) * np.exp(-(d / .011) ** 2)
    # Редкие мелкие сборки у шва.
    off += (0 if base else .0013) * noise(s, .021, 1) * np.exp(-((d - .018) / .018) ** 2) * smooth(0, .6, noise(s, .17, 3))
    off += noise(p, .30, 4) * (.0005 if base else .0014)
    if role == 'seat':
        up = smooth(.35, .85, n[:, 2]); w, deep = hi[0] - lo[0], hi[1] - lo[1]
        # Одна широкая неглубокая вмятина там, где садятся, и след от подушек.
        q = np.linalg.norm((p[:, :2] - (lo[0] + w * (.45 + rng.uniform(-.08, .08)), lo[1] + deep * .38)) / (.30, .24), axis=1)
        off -= .006 * np.exp(-q * q * 1.4) * up
        for x0, x1, y0, y1 in pillows:
            q = np.hypot(np.maximum(np.maximum(x0 + .04 - p[:, 0], p[:, 0] - x1 + .04), 0), np.maximum(np.maximum(y0 + .03 - p[:, 1], p[:, 1] - y1 + .03), 0))
            off -= .012 * np.exp(-(q / .07) ** 2) * up
    return off


# ---------- подушки ----------
def sewn(rng):
    """Две выкройки со скруглёнными углами, сшитые по кругу. Возвращает объект и номера вершин шва по порядку."""
    (wide, high, r), (nu, nv) = PATTERN, GRID; co, grid, faces = [], {}, []
    edge = lambda i, j: i in (0, nu) or j in (0, nv)
    for side in (-1, 1):
        for i in range(nu + 1):
            for j in range(nv + 1):
                key = (i, j, 0 if edge(i, j) else side)
                if key in grid: continue
                a, b = i / nu * 2 - 1, j / nv * 2 - 1; x, z = a * wide / 2, b * high / 2; dx, dz = abs(x) - (wide / 2 - r), abs(z) - (high / 2 - r)
                if dx > 0 and dz > 0:
                    k = max(dx, dz) / math.hypot(dx, dz); x = math.copysign(wide / 2 - r + dx * k, x); z = math.copysign(high / 2 - r + dz * k, z)
                x *= 1 + .030 * (1 - b * b); z *= 1 + .040 * (1 - a * a)
                y = 0 if edge(i, j) else side * .016 * max((1 - a * a) * (1 - b * b), 0) ** .45 + rng.uniform(-.0015, .0015)
                grid[key] = len(co); co.append((x, y, z))
        for i in range(nu):
            for j in range(nv):
                q = [grid[(u, v, 0 if edge(u, v) else side)] for u, v in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
                faces.append(q if side < 0 else q[::-1])
    loop = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
    return obj('pillow', np.array(co), faces), [grid[(i, j, 0)] for i, j in loop]


def inflate(o):
    """Набивка: ткань раздувается до 33 литров, стороны у шва стягиваются и собираются сами."""
    m = o.modifiers.new('c', 'CLOTH'); s = m.settings
    s.quality = 8; s.mass = .15; s.air_damping = 3; s.tension_stiffness = s.compression_stiffness = 200; s.shear_stiffness = 60; s.bending_stiffness = 2
    s.use_pressure = True; s.use_pressure_volume = True; s.target_volume = .0165; s.pressure_factor = 20; s.effector_weights.gravity = 0
    m.point_cache.frame_end = 40; scene.frame_end = 40
    for f in range(1, 41): scene.frame_set(f)
    done = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); co = np.array([v.co for v in done.data.vertices])
    o.modifiers.clear(); scene.frame_set(1); move(o, co)
    return co


def settle(co, rng):
    """Подушка постояла: набивка сползла вниз, низ примят о сиденье и в мелких складках, верх чуть провис."""
    co = co - (co.max(0) + co.min(0)) / 2; half = co.max(0); x, y, z = co.T; v = z / half[2]
    y = y * (1 + .14 * smooth(.3, -.8, v) * (1 - (x / half[0]) ** 2) - .12 * smooth(0, 1, v))
    z = z - .038 * np.exp(-((x - rng.uniform(-.06, .06)) / .14) ** 2) * smooth(.2, 1, v)
    low = -half[2] + .030
    z = np.where(z < low, low - (low - z) * .35, z)
    # Складки идут вверх от нижнего шва.
    line = np.c_[x + z * rng.uniform(-.4, .4), np.zeros_like(x), np.zeros_like(x)]
    y = y + np.sign(y) * .0095 * noise(line, .024, int(rng.integers(20, 60))) * np.exp(-((v + .72) / .20) ** 2)
    du, dv = x / half[0] - rng.uniform(-.3, .3), v - rng.uniform(0, .4)
    y = y - np.sign(y) * .008 * np.exp(-(du * du + dv * dv) * 5)
    co = np.stack([x, y, z], 1)
    return co + noise(co, .11, int(rng.integers(60, 90)))[:, None] * .0022


def corners(co, loop, rng):
    """Угол настоящей подушки: надутая выкройка торчит «ушками», поэтому шов кладётся на мягкий скруглённый контур, а у угла две-три мелкие складки."""
    mid = (co[loop].max(0) + co[loop].min(0)) / 2; half = (co[loop].max(0) - co[loop].min(0)) / 2
    u, w = (co[:, 0] - mid[0]) / half[0], (co[:, 2] - mid[2]) / half[2]; angle = np.arctan2(w, u)
    size = (np.abs(u) ** 4.2 + np.abs(w) ** 4.2) ** (1 / 4.2)
    order = np.argsort(angle[loop]); k = 1 / np.interp(angle, angle[loop][order], size[loop][order], period=2 * math.pi)
    co = co.copy(); co[:, 0] = mid[0] + u * k * half[0]; co[:, 2] = mid[2] + w * k * half[2]
    for a in (-1, 1):
        for b in (-1, 1):
            du, dw = (co[:, 0] - mid[0]) * a - half[0] * .84, (co[:, 2] - mid[2]) * b - half[2] * .84
            far = np.hypot(du, dw); turn = np.arctan2(dw, du)
            co[:, 1] += np.sign(co[:, 1] - mid[1]) * .0062 * np.sin(turn * 7 + rng.uniform(0, 6)) * np.exp(-((far - .05) / .036) ** 2)
    return co


def creases(co, rng):
    """Живые складки: от углов к середине, по одной-две, мягкими гребнями с ложбинкой рядом. Самый край у шва не трогают."""
    mid = (co.max(0) + co.min(0)) / 2; half = (co.max(0) - co.min(0)) / 2; q = co - mid; out = co.copy()
    front = np.sign(q[:, 1] - np.median(q[:, 1]))
    for a, b, n in ((-1, -1, 2), (1, -1, 2), (-1, 1, 1), (1, 1, 1)):
        for k in range(n):
            start = np.array((a * half[0] * .92, b * half[2] * .92)); turn = math.atan2(-start[1], -start[0]) + (k - (n - 1) / 2) * .55 + rng.uniform(-.12, .12)
            way = np.array((math.cos(turn), math.sin(turn))); d = q[:, [0, 2]] - start; along = d @ way; across = d @ np.array((-way[1], way[0]))
            across = across + .010 * np.sin(along * rng.uniform(18, 30) + rng.uniform(0, 6))
            long = rng.uniform(.14, .21); fade = smooth(0, .045, along) * (1 - smooth(long * .45, long, along))
            ridge = np.exp(-(across / .013) ** 2) - .7 * np.exp(-((across - .023) / .014) ** 2)
            out[:, 1] += front * .017 * ridge * fade
    return out


def piping(co, loop, radius=.0027):
    """Кант по шву подушки: трубка из шести граней."""
    at = co[loop]; along = np.roll(at, -1, 0) - np.roll(at, 1, 0); along /= np.linalg.norm(along, axis=1)[:, None]
    out = at - at.mean(0); out -= along * (out * along).sum(1)[:, None]; out /= np.linalg.norm(out, axis=1)[:, None]; side = np.cross(along, out)
    ring = np.stack([at - out * .0008 + (out * math.cos(a) + side * math.sin(a)) * radius for a in np.linspace(0, 2 * math.pi, 6, endpoint=False)], 1)
    n = len(loop); faces = [[i * 6 + k, i * 6 + (k + 1) % 6, ((i + 1) % n) * 6 + (k + 1) % 6, ((i + 1) % n) * 6 + k] for i in range(n) for k in range(6)]
    o = obj('welt', ring.reshape(-1, 3), faces)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    return o


def pillows(sofa):
    """Четыре подушки на своих местах: опущены на сиденье и придвинуты до касания спинки или той, что сзади."""
    behind = [q for q in sofa if q['role'] == 'back']; seat = max(np.percentile(q['co'][:, 2], 99.5) for q in sofa if q['role'] == 'seat')
    solid = lambda co, o: BVHTree.FromPolygons(co.tolist(), [list(p.vertices) for p in o.data.polygons])
    walls = [solid(q['co'], q['obj']) for q in behind]; cloth, welts = [], []
    for k, (x, lean, yaw) in enumerate(PLACES):
        rng = np.random.default_rng(31 + k * 7); o, loop = sewn(rng); co = corners(settle(inflate(o), rng), loop, rng)
        c, s = math.cos(lean), math.sin(lean); co = co @ np.array(((1, 0, 0), (0, c, -s), (0, s, c)))
        c, s = math.cos(yaw), math.sin(yaw); co = co @ np.array(((c, s, 0), (-s, c, 0), (0, 0, 1)))
        co += (x, .55, seat - .040 - co[:, 2].min())
        front = walls + ([solid(cloth[-1]['co'], cloth[-1]['obj'])] if k == 1 else [])
        gap = min((hit[3] for p in co for t in front for hit in [t.ray_cast(Vector(p), Vector((0, 1, 0)), 1.5)] if hit[3] is not None), default=.4)
        co[:, 1] += gap + .022; co[:, 1] -= max(co[:, 1].max() - (-BACK - .012), 0)
        low = co[:, 2].min(); co[:, 2] = low + (co[:, 2] - low) * min(1, (.786 - low) / (co[:, 2].max() - low))
        move(o, co)
        apply(o, 'SUBSURF', levels=1, render_levels=1); apply(o, 'SMOOTH', factor=.5, iterations=7)
        co = creases(arrays(o), rng); move(o, co); welts.append({'obj': piping(co, loop)})
        cloth.append({'kind': 'pillow', 'obj': o, 'co': co})
        print('pillow', k, 'size', (co.max(0) - co.min(0)).round(3), 'lo', co.min(0).round(3), 'top', co[:, 2].max().round(3), f'{time.time() - start:.0f} с', flush=True)
    return cloth, welts


def soften(parts):
    rng = np.random.default_rng(11); sofa = [q for q in parts if q['kind'] == 'sofa']; welts = [q for q in parts if q['kind'] == 'welt']
    # Порядок частей из Blender не гарантирован, а случайное должно ложиться одинаково.
    sofa.sort(key=lambda q: tuple(q['co'].min(0).round(3)))
    for q in sofa:
        q['obj'] = obj(q['kind'], q['co'], q['faces'])
        apply(q['obj'], 'REMESH', mode='VOXEL', voxel_size=.0065)
        apply(q['obj'], 'SMOOTH', factor=.5, iterations=4)
        q['co'] = arrays(q['obj']); lo, hi = q['co'].min(0), q['co'].max(0)
        q['role'] = 'base' if hi[2] < .15 else 'seat' if hi[2] < .50 else 'back'
        q['tree'] = tree(q['co'])
    # Каждый кант пришит к той части, к которой лежит ближе всего, и скругляется вместе с ней.
    for w in welts:
        w['obj'] = obj('welt', w['co'], w['faces']); refine(w['obj']); w['co'] = arrays(w['obj']); some = w['co'][::37]
        w['to'] = min(sofa, key=lambda q: np.median(nearest(q['tree'], some)[1]))
        # Кант тоньше: на фото это шов, а не шнур.
        w['co'] = w['co'] - normals(w['obj']) * .0004
    for q in sofa:
        if q['role'] != 'base':
            turn = rounder(q['co'], normals(q['obj']), .095 if q['role'] == 'seat' else .078); q['co'] = turn(q['co']); move(q['obj'], q['co'])
            raw = q['co']; apply(q['obj'], 'SMOOTH', factor=.5, iterations=3); q['co'] = arrays(q['obj']); near = tree(raw)
            # Кант повторяет и скругление, и то, на сколько после него сдвинуло сглаживание.
            for w in welts:
                if w['to'] is q: w['co'] = turn(w['co']); w['co'] = w['co'] + (q['co'] - raw)[nearest(near, w['co'])[0]]
        q['no'] = normals(q['obj']); q['tree'] = tree(q['co'])
    for w in welts: w['at'] = nearest(w['to']['tree'], w['co'])[0]
    soft, cord = pillows(sofa)
    under = []
    for q in soft:
        low = q['co'][q['co'][:, 2] < q['co'][:, 2].min() + .06]; under.append((low[:, 0].min(), low[:, 0].max(), low[:, 1].min(), low[:, 1].max()))
    for q in sofa:
        own = [w for w in welts if w['to'] is q]
        seam = np.concatenate([w['co'] for w in own]) if own else q['co'][:1] + 9
        co = np.concatenate([q['co']] + [w['co'] for w in own]); no = np.concatenate([q['no']] + [q['no'][w['at']] for w in own])
        no = no / np.maximum(np.linalg.norm(no, axis=1), 1e-9)[:, None]
        off = upholstery(co, no, seam, q['role'], rng, under)
        # Низ и то, что касается стены, не трогаем.
        hold = smooth(.012, .035, co[:, 2]) * np.where((no[:, 1] > .7) & (co[:, 1] > -BACK - .03), 0, 1)
        co = co + no * (off * hold)[:, None]
        n = len(q['co']); q['co'] = co[:n]; move(q['obj'], q['co']); at = n
        for w in own: w['co'] = co[at:at + len(w['co'])]; at += len(w['co']); move(w['obj'], w['co'])
        print(q['kind'], q['role'], len(q['co']), len(own), f'{time.time() - start:.0f} с', flush=True)
    return sofa + soft, welts + cord


def thin(group, budget):
    """Упрощает все части вместе до бюджета треугольников: где ровно, остаётся меньше, на швах и заломах больше."""
    total = sum(sum(len(p.vertices) - 2 for p in q['obj'].data.polygons) for q in group); keep = min(1, budget / total)
    for q in group:
        apply(q['obj'], 'DECIMATE', ratio=keep)
        for p in q['obj'].data.polygons: p.use_smooth = True


def block(x0, x1, y0, y1, z0, z1):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('b', me); o.scale = (x1 - x0, z1 - z0, y1 - y0); o.location = P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); scene.collection.objects.link(o)


parts = factory()
cloth, welts = soften(parts)
for kind in ('sofa', 'pillow'): thin([q for q in cloth if q['kind'] == kind], BUDGET[kind])
thin(welts, BUDGET['welt'])
legs = [obj('legs', q['co'], q['faces']) for q in parts if q['kind'] == 'legs']
items = {'sofa': [q['obj'] for q in cloth if q['kind'] == 'sofa'], 'welt': [w['obj'] for w in welts], 'pillow': [q['obj'] for q in cloth if q['kind'] == 'pillow'], 'legs': legs}
# Пухлость прибавила по сантиметру с боков: ширина возвращается ровно к 2400 мм.
wide = np.concatenate([arrays(o)[:, 0] for group in items.values() for o in group if group is not items['legs']]); low, high = wide.min(), wide.max()
for name, group in items.items():
    for o in group if name != 'legs' else []:
        co = arrays(o); co[:, 0] = LEFT + (co[:, 0] - low) * WIDE / (high - low); move(o, co)
seamline = tree(np.concatenate([arrays(w['obj']) for w in welts]))
# Пол и стена за спинкой.
block(-5.5, -1, -.1, 0, -3, 3); block(-5.5, -1, 0, 2.6, -1.6, -1.40)
# Затенение и запись, как в bedroom_pack.py.
w = bpy.data.worlds.new('w'); scene.world = w; w.light_settings.distance = .45; scene.render.engine = 'CYCLES'; scene.cycles.samples = 96; scene.render.bake.target = 'VERTEX_COLORS'
out = []; blob = b''
for name, group in items.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in group: o.select_set(True)
    bpy.context.view_layer.objects.active = group[0]
    if len(group) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; me = o.data; me.color_attributes.new('air', 'FLOAT_COLOR', 'POINT'); mat = bpy.data.materials.new(name); me.materials.clear(); me.materials.append(mat); items[name] = [o]
for name, (o,) in items.items():
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; me = o.data; me.color_attributes.active_color_index = 0; bpy.ops.object.bake(type='AO')
    me.calc_loop_triangles(); n = len(me.vertices); co, no, air = np.zeros(n * 3, np.float32), np.zeros(n * 3, np.float32), np.zeros(n * 4, np.float32); tri = np.zeros(len(me.loop_triangles) * 3, np.int32)
    me.vertices.foreach_get('co', co); me.vertices.foreach_get('normal', no); me.loop_triangles.foreach_get('vertices', tri); me.color_attributes[0].data.foreach_get('color', air); a = np.clip(air[0::4], 0, 1)
    e = np.zeros(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); u, v = e[0::2], e[1::2]; near = np.maximum(np.bincount(u, minlength=n) + np.bincount(v, minlength=n), 1)
    for _ in range(3): a = .5 * a + .5 * (np.bincount(u, a[v], n) + np.bincount(v, a[u], n)) / near
    # Тень в складке шва тоньше шага запечённой тени: добавляется по расстоянию до канта.
    if name in ('sofa', 'pillow'): a = a * (1 - .07 * np.exp(-(nearest(seamline, co.reshape(-1, 3))[1] / .007) ** 2)).astype(np.float32)
    # Кант: тень в вершинах рвала шов штрихами, а обивка местами накрывала трубку. Ровный тон, и он чуть выше ткани.
    if name == 'welt': a = np.full(n, .90, np.float32); co += no * .0011
    # Под сиденьем, где оно лежит на цоколе, щель.
    if name == 'sofa': a = a * (1 - .34 * np.exp(-((co[2::3] - .097) / .007) ** 2))
    flip = lambda q: np.stack([q[0::3], q[2::3], -q[1::3]], 1).astype(np.float32); blob += flip(co).tobytes() + flip(no).tobytes() + a.astype(np.float32).tobytes() + tri.astype(np.uint32).tobytes(); out.append({'name': name, 'vertices': n, 'indices': len(tri)})
    f = flip(co); print(name, n, len(tri) // 3, f'{a.min():.2f}…{a.max():.2f}', 'x', f[:, 0].min().round(3), f[:, 0].max().round(3), 'y', f[:, 1].min().round(3), f[:, 1].max().round(3), 'z', f[:, 2].min().round(3), f[:, 2].max().round(3), f'{time.time() - start:.0f} с', flush=True)
open(WORK + 'sofa' + '.mesh', 'wb').write(blob); json.dump(out, open(WORK + 'sofa' + '.json', 'w'))
bpy.ops.wm.save_as_mainfile(filepath=WORK + 'sofa' + '.blend')

"""Постель спальни: симуляция ткани. Пол и стены — координаты сайта: x, y вверх, z к окну; в Blender (x, -z, y).

    blender -b -P scripts/blender/bedroom_bed.py -- cover                # покрывало, около минуты
    blender -b -P scripts/blender/bedroom_bed.py -- left | right | plaid   # подушки и плед лежат на нём, можно одновременно
    blender -b -P scripts/blender/bedroom_pack.py                          # модель и карты для сайта
"""
import math, random, sys, time
import bpy, bmesh
import numpy as np
from mathutils import Vector, noise, Matrix

STAGE = sys.argv[sys.argv.index('--') + 1]
WORK = __file__.rsplit('/scripts/', 1)[0] + '/.preview/bedroom/work/'
X0, X1, Z0, Z1 = .335, 2.322, 4.225, 6.013      # матрас
BASE, TOP = .252, .490                           # верх платформы и матраса
random.seed(4)
P = lambda x, y, z: Vector((x, -z, y))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.gravity = (0, 0, -9.81)


def obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.name = name; return o


def block(name, x0, x1, y0, y1, z0, z1, r, seg=5):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = P((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.z * (y1 - y0), (z0 + z1) / 2 - v.co.y * (z1 - z0))
    if r: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, affect='EDGES', profile=.5)
    return obj(name, bm)


def solid(o, thick=.004, friction=12):
    m = o.modifiers.new('Collision', 'COLLISION'); s = o.collision
    s.thickness_outer = thick; s.thickness_inner = .02; s.cloth_friction = friction; s.damping = .6
    return o


def saved(name):
    """Готовая деталь из другого этапа."""
    with bpy.data.libraries.load(WORK + name + '.blend') as (src, dst): dst.objects = list(src.objects)[:1]
    o = dst.objects[0]; scene.collection.objects.link(o); o.name = name; return o


def save(o, name):
    o.name = 'Деталь'
    for p in o.data.polygons: p.use_smooth = True
    bpy.data.libraries.write(WORK + name + '.blend', {o}, fake_user=True)


# grow: запас ткани от и до. Вес группы 1 — самый большой запас.
def cloth(o, *, mass=.25, tension=12, bend=.4, grow=(0, 0), group=None, gravity=1, pressure=None, pin=None, distance=.005, selfd=.004, quality=8):
    c = o.modifiers.new('Cloth', 'CLOTH'); s = c.settings; k = c.collision_settings
    s.quality = quality; s.mass = mass; s.air_damping = 2
    s.tension_stiffness = s.compression_stiffness = tension; s.shear_stiffness = tension * .4; s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 8; s.shear_damping = 8; s.bending_damping = .8
    s.shrink_max = -grow[0]; s.shrink_min = -grow[1]; s.effector_weights.gravity = gravity
    if group: s.vertex_group_shrink = group
    if pressure is not None: s.use_pressure = True; s.uniform_pressure_force = pressure
    if pin: s.vertex_group_mass = pin; s.pin_stiffness = 1
    k.collision_quality = 3; k.distance_min = distance; k.use_self_collision = True; k.self_distance_min = selfd; k.self_friction = 8
    return c


def run(o, frames):
    c = o.modifiers['Cloth']; c.point_cache.frame_start = 1; c.point_cache.frame_end = frames
    t = time.time()
    for f in range(1, frames + 1): scene.frame_set(f)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    old = o.data; o.modifiers.clear(); o.vertex_groups.clear(); o.data = me; o.matrix_world = Matrix(); bpy.data.meshes.remove(old)
    scene.frame_set(1)
    zs = [v.co.z for v in me.vertices]
    print(f'{o.name}: {len(me.vertices)} точек, {time.time() - t:.0f} с, высота {min(zs):.3f}…{max(zs):.3f}', flush=True)
    return o


def weights(o, name, f):
    g = o.vertex_groups.new(name=name)
    for v in o.data.vertices: g.add([v.index], min(max(1 - f(v.co) if name == 'grow' else f(v.co), 0), 1), 'REPLACE')
    return name


def folds(o, at, list_, limit=None):
    """Уложенные складки поверх симуляции: at(i, co, no) — место точки на выкройке в метрах или None.
    Складка — (x0, y0, x1, y1, изгиб, ширина, высота): крутой гребень с одной стороны, пологий скат с другой, концы сходят на нет."""
    me = o.data; n = len(me.vertices); co = np.zeros(n * 3); no = np.zeros(n * 3); me.vertices.foreach_get('co', co); me.vertices.foreach_get('normal', no); co = co.reshape(-1, 3); no = no.reshape(-1, 3)
    q = at(co, no); total = np.zeros(n)
    for x0, y0, x1, y1, bend, wide, high in list_:
        a = np.array([x0, y0]); d = np.array([x1, y1]) - a; long = np.hypot(*d); d /= long; side = np.array([-d[1], d[0]])
        t = (q - a) @ d / long; s = (q - a) @ side - bend * long * np.sin(np.pi * np.clip(t, 0, 1)); end = np.sin(np.pi * np.clip(t, 0, 1)) ** .8
        w = np.where(s > 0, wide, wide * 2.1) * (.6 + .4 * end); total = total + high * end * (np.exp(-(s / w) ** 2) - .35 * np.exp(-((s - wide * 1.9) / wide / 1.2) ** 2))
    if limit is not None: total *= limit(co, no)
    me.vertices.foreach_set('co', (co + no * np.nan_to_num(total)[:, None]).ravel()); me.update()


solid(block('Платформа', .30, 2.419, .14, BASE - .002, 4.159, 6.079, .004), .002)
solid(block('Матрас', X0, X1, BASE, TOP, Z0, Z1, .055, 6), .004)
head = solid(block('Изголовье', 2.332, 2.418, BASE, .95, 4.222, 6.018, .022, 5), .004)
solid(block('Стена', 2.42, 2.5, 0, 2.6, 3.5, 6.8, 0), .002)

# Покрывало: чехол по матрасу, чуть больше него. Нижний край подвёрнут, лишняя ткань собирается в складки.
if STAGE == 'cover':
    g = .010
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    shell = block('Покрывало', X0 - g, X1 + .004, BASE - .10, TOP + g + .010, Z0 - g, Z1 + g, .085, 7); bm.free()
    r = shell.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .0115; r.adaptivity = 0
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(shell.evaluated_get(bpy.context.evaluated_depsgraph_get())); shell.modifiers.clear(); shell.data = me
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < BASE + .008], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(me); bm.free()
    low = min(v.co.z for v in me.vertices)


    def grow(p):
        # Больше запаса в ногах и по бокам, меньше под подушками, пятнами.
        n = noise.noise(Vector((p.x * 2.1, p.y * 2.1, p.z * 3 + 7))) * .5 + .5
        # Борта натянуты под матрас, поэтому край ровный.
        side = min(max((TOP - .02 - p.z) / .06, 0), 1); return (.32 + .60 * n) * (1 - side) + .10 * side


    shell.vertex_groups.clear()
    weights(shell, 'grow', grow); weights(shell, 'pin', lambda p: 1 if p.z < low + .010 else 0)
    cloth(shell, mass=.12, tension=16, bend=.30, grow=(.004, .085), group='grow', pin='pin', distance=.004)
    wind = bpy.data.objects.new('Рябь', None); scene.collection.objects.link(wind); wind.location = P(1.2, 1, 5.1)
    bpy.context.view_layer.objects.active = wind
    wind.select_set(True); bpy.ops.object.forcefield_toggle(); wind.field.type = 'TURBULENCE'; wind.field.strength = 2.2; wind.field.size = .55; wind.field.noise = 1
    run(shell, 70)
    bpy.data.objects.remove(wind)
    # По верху заломы поперёк кровати, гуще у подушек; на борту косые складки от углов.
    g_ = random.Random(11); top = []
    for k in range(34):
        x = X0 + .10 + (X1 - X0 - .30) * g_.random() ** .75; z = Z0 + .05 + g_.random() * 1.35; long = .22 + .55 * g_.random(); tilt = g_.uniform(-.28, .28)
        top.append((x, z, x + long * tilt, z + long, g_.uniform(-.09, .09), g_.uniform(.022, .042), g_.uniform(.009, .019) * (1.15 if x > 1.25 else .75)))
    for k in range(16):
        # Короткие заломы наискось, чтобы складки не шли строем.
        x, z = g_.uniform(X0 + .05, X1 - .4), g_.uniform(Z0 + .1, Z1 - .1); a = g_.uniform(-1.1, 1.1); long = g_.uniform(.12, .30); top.append((x, z, x + long * math.sin(a) * 1.2, z + long * math.cos(a), g_.uniform(-.12, .12), g_.uniform(.018, .030), g_.uniform(.004, .008)))
    folds(shell, lambda co, no: np.stack([co[:, 0], -co[:, 1]], 1), top, lambda co, no: np.clip((no[:, 2] - .35) / .4, 0, 1))
    front = []
    # От углов складки крупнее, к середине редкие и слабые; шаг, наклон и длина разные, иначе борт выглядит гофрой.
    for k in range(17):
        near = g_.random() ** 1.7 * .85; edge = g_.choice((-1, 1)); at = (Z0 + .02 + near) if edge < 0 else (Z1 - .02 - near); y0 = g_.uniform(.41, .50); y1 = g_.uniform(.262, .36)
        front.append((at, y0, at - edge * g_.uniform(.02, .20), y1, g_.uniform(-.10, .12), g_.uniform(.009, .024), g_.uniform(.003, .010) * (1.1 - near)))
    calm = lambda co: np.clip((co[:, 2] - BASE - .004) / .05, 0, 1)
    folds(shell, lambda co, no: np.stack([-co[:, 1], co[:, 2]], 1), front, lambda co, no: np.clip((-no[:, 0] - .5) / .3, 0, 1) * calm(co))
    side = []
    for k in range(17):
        s = X0 + .03 + 1.7 * g_.random() ** 1.5; side.append((s, g_.uniform(.41, .50), s + g_.uniform(-.03, .18), g_.uniform(.262, .36), g_.uniform(-.08, .12), g_.uniform(.009, .022), g_.uniform(.003, .0085) * (1.05 - .4 * (s - X0))))
    folds(shell, lambda co, no: np.stack([co[:, 0], co[:, 2]], 1), side, lambda co, no: np.clip((np.abs(no[:, 1]) - .5) / .3, 0, 1) * calm(co))
    save(shell, 'cover')
else: solid(saved('cover'), .004, 25)


# Подушки 70 × 50 × 20: набитая форма с вытянутыми углами, у каждого угла две складки, вдоль швов сборка. Низ сплющен о матрас, спинка — об изголовье.
def pillow(name, cz, turn, seed):
    w, h, d, n, m = .70, .50, .205, 116, 84
    bm = bmesh.new(); top = {}; low = {}; flat = []
    for i in range(n + 1):
        for j in range(m + 1):
            # К швам сетка гуще: там форма круче.
            u, v = math.sin((i / n - .5) * math.pi * .94) / math.sin(math.pi * .47), math.sin((j / m - .5) * math.pi * .94) / math.sin(math.pi * .47)
            x = u * w / 2 * (1 - .075 * (1 - v * v) ** 1.2); y = v * h / 2 * (1 - .105 * (1 - u * u) ** 1.2)
            # Перо садится вниз, поэтому живот ниже середины.
            full = (max(1 - abs(u) ** 2.3, 0) * max(1 - abs(v + .10 * (1 - v * v)) ** 2.3, 0)) ** .52; edge = i in (0, n) or j in (0, m); z = 0 if edge else d / 2 * full + .002
            top[i, j] = bm.verts.new((x, y, z)); flat.append((x, y, 1))
            if edge: low[i, j] = top[i, j]
            else: low[i, j] = bm.verts.new((x, y, -z)); flat.append((x, y, -1))
    for i in range(n):
        for j in range(m):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            bm.faces.new([top[k] for k in q]); bm.faces.new([low[k] for k in reversed(q)])
    o = obj(name, bm); g_ = random.Random(seed); lines = []; flat = np.array(flat)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * w * .47, sy * h * .465
            for a, long in ((g_.uniform(.30, .44), g_.uniform(.24, .33)), (g_.uniform(.85, 1.10), g_.uniform(.17, .25))): lines.append((cx, cy, cx - sx * long * math.cos(a), cy - sy * long * math.sin(a), g_.uniform(.03, .09) * sx * sy, g_.uniform(.011, .016), g_.uniform(.011, .016)))
            lines.append((cx, cy, cx - sx * .12 * math.cos(.7), cy - sy * .12 * math.sin(.7), .04, .006, .006))
    for k in range(40):
        s = g_.choice((-1, 1)); long = g_.uniform(.04, .13)
        if g_.random() < .68: x = g_.uniform(-.44, .44) * w; lines.append((x, s * h * .47, x + g_.uniform(-.04, .04), s * (h * .47 - long), g_.uniform(-.14, .14), g_.uniform(.009, .016), g_.uniform(.002, .0045)))
        else: y = g_.uniform(-.42, .42) * h; lines.append((s * w * .47, y, s * (w * .47 - long), y + g_.uniform(-.04, .04), g_.uniform(-.14, .14), g_.uniform(.009, .016), g_.uniform(.002, .0045)))
    for k in range(13):
        x, y, a, long = g_.uniform(-.28, .22), g_.uniform(-.20, .18), g_.uniform(-.9, .9), g_.uniform(.10, .26); lines.append((x, y, x + long * math.cos(a), y + long * math.sin(a), g_.uniform(-.14, .14), g_.uniform(.016, .028), g_.uniform(.003, .006)))
    folds(o, lambda co, no: flat[:, :2], lines)
    me = o.data; co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    co[:, 2] += [.010 * noise.noise(Vector((c[0] * 5, c[1] * 5, seed + c[2] * 3))) for c in co]
    lean = math.radians(66); side = Vector((0, -1, 0)); up = Vector((math.cos(lean), 0, math.sin(lean))); front = side.cross(up)
    turned = np.array(Matrix.Rotation(turn, 3, 'Z') @ Matrix((side, up, front)).transposed()); co = co @ turned.T
    # Мягкий упор: ближе 30 мм к опоре подушка всё сильнее сплющивается и не проходит дальше.
    soft = lambda v, k=.03: np.where(v > k, v, k * np.exp((v - k) / k))
    y = co[:, 2] + .712; back = co[:, 0] + 2.200; floor_ = TOP + .012
    y = floor_ + soft(y - floor_); back = 2.331 - soft(2.331 - back)
    me.vertices.foreach_set('co', np.stack([back, co[:, 1] - cz, y], 1).ravel()); me.update()
    print(name, co.shape, 'высота', y.min(), y.max(), 'x', back.min(), back.max(), flush=True); return o


if STAGE == 'left': save(pillow('Подушка левая', 4.735, .025, 1), 'left')
if STAGE == 'right': save(pillow('Подушка правая', 5.500, -.04, 9), 'right')

# Плед поперёк ног: лежит на покрывале, огибает край и свисает с обеих сторон почти до платформы.
if STAGE == 'plaid':
    from mathutils.bvhtree import BVHTree
    cover = bpy.data.objects['cover']; tree = BVHTree.FromObject(cover, bpy.context.evaluated_depsgraph_get())
    wide, n, r = .56, 70, .075; za, zb, y_top, y_low = Z0 - .012, Z1 + .012, TOP + .012, BASE + .012
    down = y_top - r - y_low; arc = math.pi / 2 * r; flat_ = zb - za - 2 * r; total = flat_ + 2 * (arc + down); m = int(total / .0095); mid = (za + zb) / 2; pts = []; nor = []; uv = []

    def track(l):
        """Место и наружу смотрящая нормаль на длине l от середины."""
        s = math.copysign(1, l); l = abs(l)
        if l < flat_ / 2: return mid + s * l, y_top, 0, 1
        if l < flat_ / 2 + arc: a = (l - flat_ / 2) / r; return mid + s * (flat_ / 2 + r * math.sin(a)), y_top - r + r * math.cos(a), s * math.sin(a), math.cos(a)
        return mid + s * (flat_ / 2 + r), y_top - r - (l - flat_ / 2 - arc), s, 0
    for i in range(n + 1):
        for j in range(m + 1):
            l = (j / m - .5) * total; z, y, nz, ny = track(l); skew = .030 * math.sin(l * 1.9 + .4) + .008 * math.sin(l * 7); x = .99 + (i / n - .5) * wide + skew
            at, d = P(x, y, z), Vector((0, -nz, ny)); hit = tree.ray_cast(at + d * .12, -d, .2)[0]; pts.append(at); nor.append(d); uv.append((x, l)); 
            lift = (hit - at).dot(d) if hit else 0; pts[-1] = lift
    lift = np.array(pts).reshape(n + 1, m + 1)
    # Ткань натянута между гребнями покрывала: берём верхнюю огибающую и сглаживаем.
    from functools import reduce
    roll = lambda a, k, ax: np.take(a, np.clip(np.arange(a.shape[ax]) + k, 0, a.shape[ax] - 1), ax)
    env = reduce(np.maximum, [roll(roll(lift, a, 0), b, 1) for a in range(-3, 4) for b in range(-3, 4)]); smooth = env
    for k in range(10): smooth = (roll(smooth, 1, 0) + roll(smooth, -1, 0) + roll(smooth, 1, 1) + roll(smooth, -1, 1)) / 4
    lift = np.maximum(smooth, lift) + .0075; uv = np.array(uv); side_ = np.clip((np.abs(uv[:, 1]) - flat_ / 2) / .2, 0, 1)
    # Свисающие концы расходятся мягкой волной.
    lift = lift.ravel() + side_ * (.010 + .010 * np.sin(uv[:, 0] * 26 + np.sign(uv[:, 1])))
    bm = bmesh.new(); vs = []
    for k in range(len(uv)): z, y, nz, ny = track(uv[k, 1]); vs.append(bm.verts.new(P(uv[k, 0], y, z) + nor[k] * float(lift[k])))
    for i in range(n):
        for j in range(m): q = i * (m + 1) + j; bm.faces.new([vs[q], vs[q + m + 1], vs[q + m + 2], vs[q + 1]])
    plaid = obj('Плед', bm); up = np.mean([p.normal.z for p in plaid.data.polygons])
    if up < 0: plaid.data.flip_normals()
    g_ = random.Random(3); e = total / 2
    long = [(.80, -.93, .85, .70, .015, .019, .021), (.93, -.55, 1.02, .98, -.02, .021, .019), (1.09, -1.0, 1.06, .10, .02, .017, .016), (1.15, -.10, 1.12, .95, -.015, .015, .013), (.88, .20, .92, 1.02, .01, .013, .011), (1.00, -1.02, .98, -.35, .03, .012, .010)]
    for k in range(14): x, l, a, q = g_.uniform(.76, 1.2), g_.uniform(-.95, .75), g_.uniform(-.22, .22), g_.uniform(.12, .34); long.append((x, l, x + q * math.sin(a), l + q, g_.uniform(-.08, .08), g_.uniform(.008, .014), g_.uniform(.004, .009)))
    folds(plaid, lambda co, no: uv, long)
    print('плед', len(uv), 'точек, длина', round(total, 2), flush=True); save(plaid, 'plaid')

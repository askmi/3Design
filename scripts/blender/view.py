"""Вид из окон квартиры: горы, высотки и зелень, как на рендерах владельца. Своя модель, без чужих фотографий.

/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P scripts/blender/view.py -- --width 4300
Панорама: 126° по горизонту, от 80° вниз до 45° вверх. Город повторяется каждые 120°, поэтому края сходятся без шва.
Края сводит и готовый PNG сжимает view() в scripts/hall-textures.py.
"""
import argparse
import math
import random
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector, noise

import room

p = argparse.ArgumentParser()
p.add_argument('--width', type=int, default=4300)
p.add_argument('--samples', type=int, default=64)
p.add_argument('--out', default='.preview/hall/view.png')
a = p.parse_args(room.arguments())
rng = random.Random(12)
HAZE, EYE = (.46, .66, .93), 62
TURN, HALF, LOW, HIGH = math.radians(120), 63, -80, 45      # шаг повтора, половина кадра и края по высоте в градусах

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


class Graph:
    """Короткая запись узлов: g.math('ADD', a, b), числа и сокеты вперемешку."""

    def __init__(self, tree):
        self.tree = tree
        tree.nodes.clear()

    def node(self, kind, *inputs, **props):
        n = self.tree.nodes.new(kind)
        for key, value in props.items():
            setattr(n, key, value)
        for k, value in enumerate(inputs):
            self.set(n.inputs[k], value)
        return n

    def set(self, socket, value):
        if value is None:
            return
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        else:
            socket.default_value = value

    def math(self, kind, *inputs):
        return self.node('ShaderNodeMath', *inputs, operation=kind).outputs[0]

    def mix(self, k, x, y):
        n = self.node('ShaderNodeMix', data_type='RGBA')
        self.set(n.inputs['Factor'], k)
        self.set(n.inputs[6], x if isinstance(x, bpy.types.NodeSocket) else (*x, 1))
        self.set(n.inputs[7], y if isinstance(y, bpy.types.NodeSocket) else (*y, 1))
        return n.outputs[2]

    def ramp(self, value, *stops):
        n = self.node('ShaderNodeValToRGB', value)
        while len(n.color_ramp.elements) < len(stops):
            n.color_ramp.elements.new(.5)
        for e, (at, color) in zip(n.color_ramp.elements, stops):
            e.position, e.color = at, (*(color if isinstance(color, tuple) else (color,) * 3), 1)
        return n.outputs[0]


def surface(name, color, roughness, reach, normal=None, most=.95, haze=HAZE):
    """Материал с воздушной дымкой: чем дальше, тем ближе к цвету неба."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    g = Graph(m.node_tree)
    base = g.node('ShaderNodeBsdfPrincipled')
    g.set(base.inputs['Base Color'], color(g) if callable(color) else (*color, 1))
    g.set(base.inputs['Roughness'], roughness(g) if callable(roughness) else roughness)
    if normal:
        g.set(base.inputs['Normal'], normal(g))
    far = g.node('ShaderNodeCameraData').outputs['View Distance']
    k = g.math('MULTIPLY', g.math('SUBTRACT', 1, g.math('EXPONENT', g.math('DIVIDE', far, -reach))), most)
    glow = g.node('ShaderNodeEmission', (*haze, 1), 1.0)
    out = g.node('ShaderNodeMixShader', k, base.outputs[0], glow.outputs[0])
    g.node('ShaderNodeOutputMaterial', out.outputs[0])
    return m


def facade(tone, glass, column, floor=3.05):
    """Фасад по сетке этажей: окна, балконные плиты, шторы и отражения неба у каждого окна свои."""

    def cells(g):
        at = g.node('ShaderNodeSeparateXYZ', g.node('ShaderNodeTexCoord').outputs['Object'])
        n = g.node('ShaderNodeSeparateXYZ', g.node('ShaderNodeTexCoord').outputs['Normal'])
        side = g.math('GREATER_THAN', g.math('ABSOLUTE', n.outputs[0]), .5)
        along = g.math('ADD', g.math('MULTIPLY', at.outputs[1], side), g.math('MULTIPLY', at.outputs[0], g.math('SUBTRACT', 1, side)))
        u, v = g.math('DIVIDE', g.math('ADD', along, 500), column), g.math('DIVIDE', at.outputs[2], floor)
        fu, fv = g.math('FRACT', u), g.math('FRACT', v)
        inside = lambda f, low, high: g.math('MULTIPLY', g.math('GREATER_THAN', f, low), g.math('LESS_THAN', f, high))
        wall = g.math('LESS_THAN', g.math('ABSOLUTE', n.outputs[2]), .5)
        window = g.math('MULTIPLY', g.math('MULTIPLY', inside(fu, .14, .86), inside(fv, .27, .86)), wall)
        mullion = inside(fu, .485, .515)
        window = g.math('MULTIPLY', window, g.math('SUBTRACT', 1, mullion))
        cell = g.node('ShaderNodeCombineXYZ', g.math('FLOOR', u), g.math('FLOOR', v), side)
        chance = g.node('ShaderNodeTexWhiteNoise', cell.outputs[0]).outputs[0]
        slab = g.math('MULTIPLY', g.math('LESS_THAN', fv, .07), wall)
        return window, chance, slab

    def color(g):
        window, chance, slab = cells(g)
        own = g.node('ShaderNodeObjectInfo').outputs['Color']
        paint = g.mix(own, tone, tuple(c * .82 for c in tone))
        paint = g.mix(g.math('MULTIPLY', slab, .5), paint, (.78, .76, .73))
        pane = g.ramp(chance, (0, tuple(c * .45 for c in glass)), (.55, glass), (.78, tuple(min(1, c * 2.1) for c in glass)), (.93, (.62, .58, .52)))
        return g.mix(window, paint, pane)

    return surface('Фасад', color, lambda g: g.math('SUBTRACT', .85, g.math('MULTIPLY', cells(g)[0], .62)), 3300)


facades = [facade(*k) for k in [((.74, .71, .66), (.10, .15, .20), 3.6), ((.66, .59, .50), (.09, .12, .16), 3.2), ((.80, .79, .77), (.13, .20, .27), 2.7), ((.55, .57, .60), (.11, .18, .25), 3.9), ((.70, .56, .45), (.08, .11, .14), 3.3)]]
plain = surface('Бетон', (.62, .61, .59), .9, 3300)


def around(r, a, size):
    """Точка для шума: по дуге и вдаль масштаб обычный, через 120° всё повторяется."""
    return Vector((r / 3 * math.cos(3 * a), r / 3 * math.sin(3 * a), r)) / size


def ground(x, y):
    r, a = math.hypot(x, y), math.atan2(x, y)
    return 9 * noise.noise(around(r, a, 260) + Vector((0, 0, 4))) + 4 * noise.noise(around(r, a, 90) + Vector((0, 0, 9))) + max(0, (r - 900) / 60)


def tinted(o):
    k = rng.random()
    o.color = (k, k, k, 1)
    return o


def polar(r, a):
    return r * math.sin(a), r * math.cos(a)


def block(x0, x1, y0, y1, z0, z1, material, turn, at, shade=.5):
    mesh = bpy.data.meshes.new('Дом')
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    for v in b.verts:
        v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    b.to_mesh(mesh)
    b.free()
    mesh.materials.append(material)
    o = bpy.data.objects.new('Дом', mesh)
    o.location, o.rotation_euler, o.color = at, (0, 0, turn), (shade, shade, shade, 1)
    scene.collection.objects.link(o)


def tower(x, y, w, d, h, material, turn):
    shade = rng.random()
    at = (x, y, ground(x, y) - 4)
    block(-w / 2, w / 2, -d / 2, d / 2, 0, h, material, turn, at, shade)
    block(-w * .32, w * .32, -d / 2 - 2.2, d / 2 + 2.2, 0, h - 3.05 * rng.randint(1, 4), material, turn, at, shade)      # выступ
    block(-w / 2 - 1.6, w / 2 + 1.6, -d * .25, d * .25, 0, h - 3.05 * rng.randint(2, 7), material, turn, at, shade)
    block(-w / 2 - .3, w / 2 + .3, -d / 2 - .3, d / 2 + .3, h, h + 1.1, plain, turn, at, shade)                            # парапет
    s = rng.uniform(-.15, .15) * w
    block(s - w * .2, s + w * .2, -d * .22, d * .22, h, h + rng.uniform(4, 8), plain, turn, at, shade)
    for _ in range(3):
        u, v = rng.uniform(-.4, .4) * w, rng.uniform(-.4, .4) * d
        block(u - 1.2, u + 1.2, v - 1, v + 1, h, h + rng.uniform(1.6, 3), plain, turn, at, shade)
    if h > 60:
        block(s - .25, s + .25, -.25, .25, h, h + rng.uniform(11, 18), plain, turn, at, shade)


def free(r, a, gap, taken):
    for r1, a1, gap1 in taken:
        d = abs(a - a1)
        d = min(d, TURN - d)
        if r * r + r1 * r1 - 2 * r * r1 * math.cos(d) < (gap + gap1) ** 2:
            return False
    taken.append((r, a, gap))
    return True


angle = lambda: rng.uniform(-TURN / 2, TURN / 2)
taken = []
for near, far, count, low, high, size in [(330, 620, 28, 48, 96, 24), (620, 1200, 120, 36, 105, 23), (1200, 2600, 420, 28, 95, 26)]:
    made = tries = 0
    while made < count and tries < count * 40:
        tries += 1
        r, t = rng.uniform(near, far), angle()
        if not free(r, t, size * .8, taken):
            continue
        w, d = rng.uniform(.75, 1.2) * size, rng.uniform(.65, .95) * size
        tower(*polar(r, t), w, d, 3.05 * round((low + (high - low) * rng.random() ** 1.5) / 3.05), rng.choice(facades), rng.choice((.12, .12, .12 + math.pi / 2, -.35)) - t + rng.uniform(-.06, .06))
        made += 1
tiles = surface('Кровля', (.42, .25, .18), .9, 2300)
for _ in range(540):                                        # невысокие дома между деревьями
    r, t = rng.uniform(240, 1300), angle()
    if free(r, t, 11, taken):
        x, y = polar(r, t)
        w, d, h = rng.uniform(11, 26), rng.uniform(10, 15), 3.05 * rng.randint(2, 6)
        at, turn, m, k = (x, y, ground(x, y) - 2), rng.uniform(-.4, .4) - t, rng.choice(facades), rng.random()
        block(-w / 2, w / 2, -d / 2, d / 2, 0, h, m, turn, at, k)
        block(-w / 2 - .4, w / 2 + .4, -d / 2 - .4, d / 2 + .4, h, h + .8, tiles if rng.random() < .3 else plain, turn, at, k)

# Земля и горы одной сеткой по дальности.
soil = surface('Земля', lambda g: g.ramp(g.node('ShaderNodeTexNoise', g.node('ShaderNodeTexCoord').outputs['Object'], None, .02, 6.0).outputs[0], (.35, (.05, .085, .03)), (.6, (.16, .17, .10))), 1, 2300)


def sheet(name, rows, columns, place, material):
    mesh = bpy.data.meshes.new(name)
    points = [place(i / (rows - 1), j / (columns - 1)) for i in range(rows) for j in range(columns)]
    faces = [(i * columns + j, i * columns + j + 1, (i + 1) * columns + j + 1, (i + 1) * columns + j) for i in range(rows - 1) for j in range(columns - 1)]
    mesh.from_pydata(points, [], faces)
    mesh.shade_smooth()
    mesh.materials.append(material)
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)


def field(s, t):
    x, y = polar(4 + 3230 * s ** 2, (t - .5) * math.radians(150))
    return x, y, ground(x, y)


sheet('Земля', 170, 260, field, soil)


def ridge(r0, depth, height, seed, sharp):
    def place(s, t):
        a, r = (t - .5) * math.radians(150), r0 + depth * s
        move = Vector((seed, seed, 0))
        crest = noise.multi_fractal(Vector((*around(r0, a, r0 * .42).xy, 0)) + move, .9, 2.1, 5) * .42 + .52
        rough = noise.ridged_multi_fractal(around(r, a, r0 * .16) + move, .95, 2.1, 7, 1, 2) * .5
        rise = math.sin(min(1, s * 1.15) * math.pi / 2) ** sharp
        return *polar(r, a), height * rise * (crest * .78 + rough * .30 * (.3 + .7 * s))
    return place


rock = lambda g: g.ramp(g.node('ShaderNodeTexNoise', g.node('ShaderNodeTexCoord').outputs['Object'], None, .004, 9.0, .62).outputs[0], (.38, (.035, .06, .035)), (.55, (.11, .13, .085)), (.7, (.24, .22, .18)))
sheet('Предгорье', 90, 700, ridge(3300, 1500, 520, 3.1, 1.2), surface('Предгорье', rock, 1, 6500, haze=(.30, .52, .90)))
sheet('Горы', 130, 900, ridge(6200, 3600, 2350, 8.7, 1.1), surface('Горы', rock, 1, 7000, most=.86, haze=(.33, .56, .93)))

# Деревья: кроны из мелких листьев на нескольких шапках, у каждого дерева свой тон.
def foliage(g):
    own = g.node('ShaderNodeObjectInfo').outputs['Color']
    tone = g.ramp(own, (0, (.042, .085, .020)), (.35, (.070, .130, .028)), (.65, (.110, .175, .036)), (.9, (.17, .205, .048)), (1, (.19, .175, .055)))
    leaf = g.node('ShaderNodeAttribute', attribute_name='leaf').outputs['Fac']
    return g.mix(g.math('MULTIPLY', leaf, .55), tone, (.28, .34, .10))


leaf, core = surface('Листва', foliage, .62, 4200), surface('Внутри кроны', (.012, .024, .008), 1, 4200)
seeds = np.random.default_rng(5)
crowns = []
for k in range(9):
    caps = [(Vector((rng.gauss(0, .40), rng.gauss(0, .40), rng.uniform(.55, 1.30))), rng.uniform(.30, .60)) for _ in range(rng.randint(10, 15))]
    b = bmesh.new()
    for c, size in caps:
        bmesh.ops.create_icosphere(b, subdivisions=2, radius=size * .84, matrix=Matrix.Translation(c))
    inner = [tuple(v.co) for v in b.verts]
    inner_faces = [tuple(v.index for v in f.verts) for f in b.faces]
    b.free()
    # Листья: четырёхугольники 25–45 см на поверхности шапок, те, что внутри соседней, отброшены.
    spots, ways = [], []
    for c, size in caps:
        n = int(24000 * size ** 2)
        way = seeds.normal(size=(n, 3))
        way /= np.linalg.norm(way, axis=1)[:, None]
        # Мелкие пучки: поверхность шапки неровная.
        puff = np.sin(way[:, 0] * 9 + k) * np.sin(way[:, 1] * 9 + 2 * k) * np.sin(way[:, 2] * 9)
        at = np.array(c) + way * (size * (1 + .16 * puff + seeds.normal(0, .035, n)))[:, None]
        keep = np.ones(n, bool)
        for other, big in caps:
            if other is not c:
                keep &= np.linalg.norm(at - np.array(other), axis=1) > big * .93
        spots.append(at[keep])
        ways.append(way[keep])
    at, way = np.concatenate(spots), np.concatenate(ways)
    n = way + seeds.normal(0, .55, way.shape)
    n /= np.linalg.norm(n, axis=1)[:, None]
    u = np.cross(n, seeds.normal(size=n.shape))
    u /= np.linalg.norm(u, axis=1)[:, None]
    v, size = np.cross(n, u), seeds.uniform(.017, .032, len(at))[:, None]
    quads = np.stack([at - u * size, at - v * size * .6, at + u * size, at + v * size * .6], 1).reshape(-1, 3)
    start = len(inner)
    faces = inner_faces + [tuple(range(start + i * 4, start + i * 4 + 4)) for i in range(len(at))]
    mesh = bpy.data.meshes.new('Крона')
    mesh.from_pydata(inner + quads.tolist(), [], faces)
    mesh.materials.append(core)
    mesh.materials.append(leaf)
    mesh.polygons.foreach_set('material_index', [0] * len(inner_faces) + [1] * len(at))
    shade = mesh.attributes.new('leaf', 'FLOAT', 'POINT')
    shade.data.foreach_set('value', np.concatenate([np.zeros(start), np.repeat(seeds.random(len(at)) ** 2, 4)]))
    crowns.append(mesh)


def plant(r, a, s):
    x, y = polar(r, a)
    o = tinted(bpy.data.objects.new('Дерево', rng.choice(crowns)))
    o.location, o.scale, o.rotation_euler = (x, y, ground(x, y) - s * .1), (s, s, s * rng.uniform(.9, 1.4)), Euler((0, 0, rng.uniform(0, 6.3)))
    scene.collection.objects.link(o)


# Рядом деревья стоят по сетке с разбросом, чтобы сверху кроны смыкались, дальше реже.
for i in range(1, 30):
    r = i * 6.3
    for j in range(count := max(1, round(TURN * r / 6.6))):
        if rng.random() < .93:
            plant(max(r + rng.uniform(-2, 2), 4), ((j + (i % 2) / 2 + rng.uniform(-.25, .25)) / count - .5) * TURN, rng.uniform(3.2, 6.6))
planted = 0
while planted < 11500:
    r, t = 180 + 1130 * rng.random() ** 1.6, angle()
    if r > 230 and any(abs(r - r1) < gap and abs(t - t1) * r < gap for r1, t1, gap in taken):
        continue
    plant(r, t, rng.uniform(3.6, 7.2))
    planted += 1
# Соседние повторы у краёв кадра.
for o in list(scene.collection.objects):
    if o.name.startswith(('Дом', 'Дерево')):
        t = math.atan2(o.location.x, o.location.y)
        if abs(t) > math.radians(48):
            copy = o.copy()
            copy.matrix_world = Matrix.Rotation(math.copysign(TURN, t), 4, 'Z') @ Matrix.LocRotScale(o.location, o.rotation_euler, o.scale)
            scene.collection.objects.link(copy)

# Небо: голубой градиент и кучевые облака над хребтом.
world = scene.world = bpy.data.worlds.new('Небо')
world.use_nodes = True
g = Graph(world.node_tree)
way = g.node('ShaderNodeTexCoord').outputs['Generated']
xyz = g.node('ShaderNodeSeparateXYZ', way)
up = xyz.outputs[2]
sky = g.ramp(up, (0, (.62, .79, .97)), (.10, (.42, .66, .95)), (.35, (.20, .45, .86)), (.7, (.11, .31, .74)))
bearing = g.math('MULTIPLY', g.math('ARCTAN2', xyz.outputs[0], xyz.outputs[1]), 3)
flat = g.node('ShaderNodeCombineXYZ', g.math('MULTIPLY', g.math('SINE', bearing), .36), g.math('MULTIPLY', up, 2.6), g.math('ADD', g.math('MULTIPLY', g.math('COSINE', bearing), .36), 3.7))
shape = g.node('ShaderNodeTexNoise', flat.outputs[0], None, 3.1, 9.0, .56).outputs[0]
lower = g.node('ShaderNodeVectorMath', flat.outputs[0], (0.0, .05, 0.0), operation='ADD').outputs[0]
above = g.node('ShaderNodeTexNoise', lower, None, 3.1, 9.0, .56).outputs[0]
band = g.math('MULTIPLY', g.ramp(up, (.02, 0), (.10, 1), (.26, 1), (.42, 0)), 1)
cover = g.math('MULTIPLY', g.ramp(shape, (.53, 0), (.64, 1)), band)
bright = g.ramp(g.math('ADD', g.math('SUBTRACT', shape, above), .5), (.42, (.66, .74, .86)), (.56, (1, .99, .97)))
back = g.node('ShaderNodeBackground', g.mix(g.math('MULTIPLY', cover, .92), sky, bright), 1.0)
g.node('ShaderNodeOutputWorld', back.outputs[0])

sun = bpy.data.objects.new('Солнце', bpy.data.lights.new('Солнце', 'SUN'))
sun.data.energy, sun.data.angle, sun.data.color = 3.3, .01, (1, .93, .82)
sun.rotation_euler = Euler((math.radians(52), 0, math.radians(-48)))
scene.collection.objects.link(sun)

camera = bpy.data.objects.new('Камера', bpy.data.cameras.new('Камера'))
camera.location, camera.rotation_euler = (0, 0, EYE), (math.pi / 2, 0, 0)
camera.data.type, camera.data.clip_end = 'PANO', 30000
lens = camera.data if hasattr(camera.data, 'panorama_type') else camera.data.cycles
lens.panorama_type = 'EQUIRECTANGULAR'
lens.latitude_min, lens.latitude_max = math.radians(LOW), math.radians(HIGH)
lens.longitude_min, lens.longitude_max = math.radians(-HALF), math.radians(HALF)
scene.collection.objects.link(camera)
scene.camera = camera
room.cycles(scene, a.samples, .02)
scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = a.width, round(a.width * (HIGH - LOW) / (2 * HALF)), 100
scene.view_settings.view_transform, scene.view_settings.exposure = 'Standard', 0
room.file_format(scene)
room.render_to(scene, room.ROOT / a.out)

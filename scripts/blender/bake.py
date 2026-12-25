"""Свет Cycles для обычного режима сайта. Одна команда, из корня проекта:

/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P scripts/blender/bake.py -- all

Части по отдельности: uv, color, env, lamps, strips, volume, check. Данные и описание формата —
.preview/blender/bake/light.json. Окружение берётся из замороженной сцены, приёмники — исходные сетки GLB:
они висят в 0,3 мм над поверхностью и невидимы для лучей, поэтому сами себя не затеняют.
Чистит карты OIDN из .preview/realism/.venv (scripts/blender/clean.py).
"""
import json
import math
import subprocess
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
import numpy as np
from mathutils import Vector

import bathroom
import geometry as geo
import glb
import room

OUT = room.OUT / 'bake'
SIZE, PAD = 2048, 4       # атлас и поле вокруг каждой развёртки, пиксели
LIFT = .0003              # приёмник над поверхностью, м
MIN_AREA = .03
TAPE = '#ffe4b4'
GRID = {'origin': (-.9, .05, -1.4), 'step': .1, 'count': (19, 26, 29)}
SIDES = ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))
ENV_AT = (0, 1.3, -.1)


def to_blender(points):
    return np.stack([points[:, 0], -points[:, 2], points[:, 1]], 1)


def update_json(**more):
    path = OUT / 'light.json'
    data = json.loads(path.read_text()) if path.exists() else {}
    data.update(more)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1))


# --- приёмники и развёртка ------------------------------------------------------------------------

def charts_of(mesh):
    """Делит сетку на плоские куски по шести сторонам. None, если вершина попала в два куска."""
    points, triangles = mesh['points'], mesh['triangles']
    cross = np.cross(points[triangles[:, 1]] - points[triangles[:, 0]], points[triangles[:, 2]] - points[triangles[:, 0]])
    area = np.linalg.norm(cross, axis=1) / 2
    face = cross / np.maximum(area[:, None] * 2, 1e-12)
    face[area < 1e-10] = mesh['normals'][triangles[area < 1e-10]].mean(1)
    axis = np.abs(face).argmax(1)
    side = axis * 2 + (np.take_along_axis(face, axis[:, None], 1)[:, 0] < 0)
    if (np.abs(face)[area > 1e-7].max(1) < .55).any():
        return None
    weld = np.unique(np.round(points, 5), axis=0, return_inverse=True)[1].reshape(-1)
    root = {}

    def find(a):
        while root.setdefault(a, a) != a:
            root[a] = a = root[root[a]]
        return a
    keys = [[(weld[v], s) for v in t] for t, s in zip(triangles, side)]
    for a, b, c in keys:
        root[find(b)] = find(a)
        root[find(c)] = find(a)
    owner, charts = np.full(len(points), -1), {}
    for t, s, key in zip(triangles, side, keys):
        chart = charts.setdefault(find(key[0]), {'side': int(s), 'triangles': []})
        chart['triangles'].append(t)
        number = list(charts).index(find(key[0])) if len(charts) < 40 else -1
        if number < 0:
            return None
        for v in t:
            if owner[v] not in (-1, number):
                return None
            owner[v] = number
    for number, chart in enumerate(charts.values()):
        chart['vertices'] = np.flatnonzero(owner == number)
        chart['triangles'] = np.array(chart['triangles'])
        flat = [i for i in range(3) if i != chart['side'] // 2]
        spread = points[chart['vertices']][:, flat]
        chart['flat'], chart['low'], chart['extent'] = flat, spread.min(0), np.ptp(spread, axis=0)
    return list(charts.values())


def receivers():
    found = []
    for mesh in glb.read(room.ROOT / bathroom.GLB):
        pbr = mesh['material'].get('pbrMetallicRoughness', {})
        title = mesh['material'].get('name', '')
        color = geo.srgb_hex(pbr.get('baseColorFactor', [1, 1, 1]))
        p, t = mesh['points'], mesh['triangles']
        area = np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1).sum() / 2
        if area < MIN_AREA or pbr.get('metallicFactor', 1) > .8 or 'стекло' in title.lower() or 'люка' in title or color == TAPE:
            continue
        mesh['charts'] = charts_of(mesh)
        mesh['stone'] = 'baseColorTexture' in pbr and round(pbr.get('roughnessFactor', 1), 3) == .43
        if mesh['charts']:
            found.append(mesh)
        else:
            print('Гладкая форма, свет из объёма:', mesh['index'], mesh['name'][-60:], flush=True)
    return found


def stone_uv(meshes):
    """Рисунок камня как в мастер-сцене: те же имена деталей и те же вырезы."""
    looks = geo.import_glb(str(room.ROOT / bathroom.GLB))
    boxes = [(o, *geo.world_box(o)) for o in geo.meshes()]
    for mesh in meshes:
        if not mesh['stone']:
            continue
        p = to_blender(mesh['points'])
        low, high = p.min(0), p.max(0)
        same = [o for o, a, b in boxes if np.abs(low - a).max() < 2e-4 and np.abs(high - b).max() < 2e-4
                and bathroom.look_of(o, looks).get('image') == 0]
        if len(same) != 1:
            raise RuntimeError(f"{mesh['name']}: похожих деталей {len(same)}")
        wall = bathroom.whole_wall(same[0])
        title, low, high = (wall, *map(Vector, bathroom.WHOLE_WALLS[wall])) if wall else (bathroom.stone_title(same[0]), *geo.world_box(same[0]))
        plan = geo.stone_plan(title, low, high, bathroom.TILE)
        uv, wide = np.zeros((len(p), 2)), False
        for chart in mesh['charts']:
            axis = {0: 0, 1: 2, 2: 1}[chart['side'] // 2]
            v = chart['vertices']
            for k, (i, start, extent, flip) in enumerate(plan[axis]):
                at = (p[v, i] - low[i]) / bathroom.TILE
                uv[v, k] = start + (extent - at if flip else at)
                wide |= extent > 1
        mesh['uv'], mesh['wide'] = uv, wide


def find_visible(meshes):
    """Видна ли каждая развёртка хоть из одной точки комнаты. Свет ленты рядом — плотность выше."""
    scene = bpy.context.scene
    view = bpy.context.evaluated_depsgraph_get()
    eyes = [Vector((x, y, z)) for x in (-.8, -.45, -.1, .3, .6, .85) for y in (-1.25, -.85, -.5, 0, .45, .95, 1.3)
            for z in (.08, .4, .8, 1.25, 1.7, 2.2, 2.55)]
    # Точка годится, если она в воздухе: вниз и вверх видна лицевая сторона.
    def in_air(eye):
        for way in ((0, 0, -1), (0, 0, 1), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0)):
            hit, _, normal, *_ = scene.ray_cast(view, eye, Vector(way))
            if not hit or normal.dot(Vector(way)) > 0:
                return False
        return True
    eyes = [e for e in eyes if in_air(e)]
    tapes = [o for o in bpy.data.objects if o.type == 'LIGHT' and o.lightgroup == 'strips']
    for mesh in meshes:
        p = to_blender(mesh['points'])
        normals = to_blender(mesh['normals'])
        for chart in mesh['charts']:
            spots = []
            for t in chart['triangles'][::max(1, len(chart['triangles']) // 12)]:
                for w in ((.34, .33, .33), (.9, .05, .05), (.05, .9, .05), (.05, .05, .9), (.48, .48, .04), (.48, .04, .48), (.04, .48, .48)):
                    n = Vector(w @ normals[t]).normalized()
                    spots.append((Vector(w @ p[t]) + n * .002, n))
            chart['visible'] = any(
                (eye - at).dot(n) > .02 and not scene.ray_cast(view, at, (eye - at).normalized(), distance=(eye - at).length)[0]
                for at, n in spots for eye in eyes)
            # Мастер-сцена местами накрывает старую деталь новой (крышки фильтров): поднимаем приёмник над ней.
            under = 0
            for at, n in spots:
                hit, _, normal, *_ = scene.ray_cast(view, at - n * (.002 - LIFT), n, distance=.0025)
                under += hit and normal.dot(n) > 0
            chart['lift'] = .0025 if chart['visible'] and under > len(spots) / 2 else LIFT
            middle = p[chart['vertices']].mean(0)
            close = min((np.linalg.norm(middle - np.array(o.matrix_world.translation)) for o in tapes))
            chart['density'] = 1.5 if chart['visible'] and close < .45 and chart['extent'].prod() < .5 else 1
    print('Точек обзора', len(eyes), flush=True)


def pack(charts, scale):
    """Укладка по линии горизонта. scale — пикселей на метр. False, если не поместилось."""
    items = []
    for chart in charts:
        if chart['visible']:
            size = np.maximum(np.ceil(chart['extent'] * scale * chart['density']).astype(int) + 1, 4)
        else:
            size = np.clip(np.ceil(chart['extent'] * 12).astype(int), 4, 8)
        chart['turn'] = bool(size[1] > size[0])
        w, h = (size[::-1] if chart['turn'] else size) + 2 * PAD
        if w > SIZE:
            return False
        items.append((h, w, chart))
    items.sort(key=lambda i: (-i[0], -i[1]))
    line = np.zeros(SIZE, int)
    for h, w, chart in items:
        tops = np.lib.stride_tricks.sliding_window_view(line, w).max(1)
        x = int(tops.argmin())
        y = int(tops[x])
        if y + h > SIZE:
            return False
        line[x:x + w] = y + h
        chart['rect'] = (x + PAD, y + PAD, w - 2 * PAD, h - 2 * PAD)
    return True


def make_uv():
    meshes = receivers()
    stone_uv(meshes)
    scene = room.load()
    room.light('day')
    find_visible(meshes)
    meshes = [m for m in meshes if any(c['visible'] for c in m['charts'])]
    charts = [c for m in meshes for c in m['charts']]
    low, high = 50, 600
    while high - low > 1:
        middle = (low + high) / 2
        low, high = (middle, high) if pack(charts, middle) else (low, middle)
    pack(charts, low)
    chunks, listed, offset = [], [], 0
    for m in meshes:
        uv1 = np.zeros((len(m['points']), 2))
        for c in m['charts']:
            at = (m['points'][c['vertices']][:, c['flat']] - c['low']) / np.maximum(c['extent'], 1e-9)
            if c['turn']:
                at = at[:, ::-1]
            x, y, w, h = c['rect']
            # Крайние вершины стоят в центрах крайних пикселей: фильтрация не берёт чужой цвет.
            uv1[c['vertices']] = (np.array([x, y]) + .5 + at * np.array([w - 1, h - 1])) / SIZE
        entry = {'index': m['index'], 'name': m['name'], 'count': len(uv1),
                 'box': [m['points'].min(0).round(5).tolist(), m['points'].max(0).round(5).tolist()], 'uv1': offset, 'uv': None}
        chunks.append(uv1.astype('<f4'))
        offset += uv1.size * 4
        if m['stone']:
            entry['uv'], entry['wide'] = offset, bool(m['wide'])
            chunks.append(m['uv'].astype('<f4'))
            offset += m['uv'].size * 4
        listed.append(entry)
    (OUT / 'light.bin').write_bytes(b''.join(c.tobytes() for c in chunks))
    seen = [c for c in charts if c['visible']]
    update_json(
        about={
            'оси': 'three.js, метры; цвет линейный sRGB, без экспозиции',
            'light.bin': 'float32 LE, пары u,v; uv1 и uv — смещения в байтах, порядок вершин как в GLB',
            'index': 'номер сетки при обходе узлов сцены GLB в глубину, считая только узлы с сеткой, с нуля',
            'uv1': 'карта света; v=0 внизу картинки, как в three.js при обычной загрузке EXR',
            'uv': 'рисунок камня: 1 = 1,2 м, v=0 внизу, повтор MirroredRepeat; null — не камень; wide — деталь больше плитки',
            'яркость': 'карта = рассеянный свет поверхности с цветом 1 (облучённость / пи). Цвет на экране = цвет материала x (lamps x уровень ламп + strips x уровень лент). В three.js lightMapIntensity = пи',
        },
        atlas={'size': SIZE, 'pad': PAD, 'pixels_per_metre': round(low, 1)},
        room={'min': [-.913, 0, -1.402], 'max': [.913, 2.6, 1.45]}, meshes=listed)
    lifts = []
    for m in meshes:
        lift = np.full(len(m['points']), LIFT)
        for c in m['charts']:
            lift[c['vertices']] = c['lift']
        lifts.append(lift)
    print('Развёрток над накладками:', sum(c['lift'] > LIFT for c in charts), flush=True)
    np.savez(OUT / 'work.npz', lift=np.concatenate(lifts), rects=np.array([c['rect'] for c in charts]), visible=np.array([c['visible'] for c in charts]),
             points=np.concatenate([m['points'] for m in meshes]), normals=np.concatenate([m['normals'] for m in meshes]),
             uv1=np.concatenate([np.frombuffer(c.tobytes(), '<f4').reshape(-1, 2) for c in chunks_uv1(chunks, listed)]),
             triangles=np.concatenate([m['triangles'] + s for m, s in zip(meshes, np.cumsum([0] + [len(m['points']) for m in meshes]))]))
    total = sum(c['extent'].prod() for c in seen)
    print(f'Развёртка: сеток {len(meshes)}, кусков {len(charts)}, видимых {len(seen)} ({total:.1f} м²), {1000 / low:.2f} мм на пиксель', flush=True)
    return scene


def chunks_uv1(chunks, listed):
    rows = iter(chunks)
    for entry in listed:
        yield next(rows)
        if entry['uv'] is not None:
            next(rows)


# --- запекание ------------------------------------------------------------------------------------

def bake_mesh(name, points, normals, triangles, uv, lift=LIFT):
    """Сетка-приёмник: видна только запеканию, для лучей сцены её нет."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata((to_blender(points) + to_blender(normals) * np.reshape(lift, (-1, 1))).tolist(), [], triangles.tolist())
    layer = mesh.uv_layers.new(name='Свет')
    index = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get('vertex_index', index)
    layer.data.foreach_set('uv', uv[index].astype(np.float32).ravel())
    mesh.shade_smooth()
    mesh.normals_split_custom_set_from_vertices(to_blender(normals).tolist())
    material = bpy.data.materials.new(name)
    tree = material.node_tree
    tree.nodes.clear()
    out, white = tree.nodes.new('ShaderNodeOutputMaterial'), tree.nodes.new('ShaderNodeBsdfDiffuse')
    white.inputs[0].default_value = (1, 1, 1, 1)
    tree.links.new(white.outputs[0], out.inputs[0])
    obj = geo.new_object(name, mesh, material)
    for kind in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'):
        setattr(obj, 'visible_' + kind, False)
    return obj


def bake(obj, width, height, samples):
    """Рассеянный свет без цвета поверхности. Незатронутые пиксели равны -1. Строка 0 — низ картинки."""
    scene = bpy.context.scene
    c = scene.cycles
    c.samples, c.use_adaptive_sampling, c.use_denoising = samples, False, False
    image = bpy.data.images.new('Карта', width, height, alpha=False, float_buffer=True, is_data=True)
    image.pixels.foreach_set(np.full(width * height * 4, -1, np.float32))
    nodes = obj.active_material.node_tree.nodes
    target = nodes.new('ShaderNodeTexImage')
    target.image = image
    nodes.active = target
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    start = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=False, margin=0, target='IMAGE_TEXTURES')
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    nodes.remove(target)
    bpy.data.images.remove(image)
    print(f'Запечено {obj.name} {width}x{height}, {samples} лучей: {time.time() - start:.0f} с', flush=True)
    return pixels.reshape(height, width, 4)[..., :3].copy()


def only(obj):
    for other in bpy.data.objects:
        if other.name.startswith('Приёмник'):
            other.hide_render = other != obj


def inside_share(obj, width, height):
    """Доля изнанки вокруг точки: внутри коробок и под предметами она велика, там света нет по ошибке."""
    material = bpy.data.materials.new('Изнанка')
    tree = material.node_tree
    tree.nodes.clear()
    out, glow, back = (tree.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeEmission', 'ShaderNodeNewGeometry'))
    tree.links.new(back.outputs['Backfacing'], glow.inputs[1])
    tree.links.new(glow.outputs[0], out.inputs[0])
    material.cycles.emission_sampling = 'NONE'
    saved = []
    for other in bpy.data.objects:
        if other.type == 'LIGHT':
            saved.append((other, other.hide_render))
            other.hide_render = True
        elif other.type == 'MESH' and not other.name.startswith('Приёмник'):
            saved.append((other, [s.material for s in other.material_slots]))
            for slot in other.material_slots:
                slot.link = 'OBJECT'
                slot.material = material
    out = bake(obj, width, height, 64)
    for other, was in saved:
        if other.type == 'LIGHT':
            other.hide_render = was
        else:
            for slot in other.material_slots:
                slot.material = None
                slot.link = 'DATA'
    return out[..., 0]


def clean(*args):
    python = room.ROOT / '.preview/realism/.venv/bin/python'
    subprocess.run([str(python), str(room.HERE / 'clean.py'), *map(str, args)], check=True)


def receiver():
    obj = bpy.data.objects.get('Приёмник стен')
    if not obj:
        w = np.load(OUT / 'work.npz')
        obj = bake_mesh('Приёмник стен', w['points'], w['normals'], w['triangles'], w['uv1'], w['lift'])
    only(obj)
    return obj


def make_map(group, samples):
    obj = receiver()
    if not (OUT / 'inside.npy').exists():
        np.save(OUT / 'inside.npy', inside_share(obj, SIZE, SIZE))
    room.light(group)
    np.save(OUT / f'raw-{group}.npy', bake(obj, SIZE, SIZE, samples))
    clean('atlas', OUT, group)


def make_volume(samples):
    nx, ny, nz = GRID['count']
    width, height = nx * 6, ny * nz
    points, normals, triangles, uv = [], [], [], []
    for z in range(nz):
        for y in range(ny):
            for x in range(nx):
                at = np.array(GRID['origin']) + np.array([x, y, z]) * GRID['step']
                for side, way in enumerate(SIDES):
                    n = np.array(way, float)
                    a = np.roll(np.abs(n), 1)
                    b = np.cross(n, a)
                    px, py, first = x + nx * side, y + ny * z, len(points)
                    for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        points.append(at + (a * (u - .5) + b * (v - .5)) * .004)
                        normals.append(n)
                        uv.append(((px + u) / width, (py + v) / height))
                    triangles += [(first, first + 1, first + 2), (first, first + 2, first + 3)]
    obj = bake_mesh('Приёмник объёма', *map(np.array, (points, normals, triangles, uv)))
    only(obj)
    np.save(OUT / 'volume-inside.npy', inside_share(obj, width, height))
    for group in ('lamps', 'strips'):
        room.light(group)
        np.save(OUT / f'volume-raw-{group}.npy', bake(obj, width, height, samples))
    update_json(volume={**GRID, 'sides': SIDES, 'image': [width, height],
                        'about': 'origin — точка (0,0,0), step — шаг в метрах, count — точек по x, y, z. Пиксель: столбец = x + count.x * сторона, '
                                 'строка снизу = y + count.y * z. Значение как в карте света: рассеянный свет площадки, повёрнутой в эту сторону'})
    clean('volume', OUT, nx, ny, nz)


# --- отражения и цвет -----------------------------------------------------------------------------

def make_env(scene, samples):
    camera = room.camera(scene, 'Отражения')
    camera.data.type, camera.data.panorama_type = 'PANO', 'EQUIRECTANGULAR'
    camera.matrix_world = room.camera_at(ENV_AT, (1, 0, 0))
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1024, 512, 100
    for obj in bpy.data.objects:
        if obj.type == 'LIGHT' and obj.lightgroup == 'strips':
            obj.visible_camera = True
        if obj.name.startswith('Приёмник'):
            obj.hide_render = True
    room.cycles(scene, samples, .005)
    room.file_format(scene, exr=True)
    for group in ('lamps', 'strips'):
        room.light(group)
        room.render_to(scene, OUT / f'env-{group}.exr')
    for obj in bpy.data.objects:
        if obj.type == 'LIGHT':
            obj.visible_camera = False
    update_json(env={'at': ENV_AT, 'image': [1024, 512], 'about': 'EquirectangularReflectionMapping three.js: центр картинки смотрит по +x, дальше вправо +z'})


def developed(scene, pixels):
    """Проявка массива [n, 3] линейных цветов настройками сцены, 16 бит, 0..1."""
    image = bpy.data.images.new('Проба', len(pixels), 1, float_buffer=True)
    image.colorspace_settings.name = 'Linear Rec.709'
    image.pixels.foreach_set(np.concatenate([pixels, np.ones((len(pixels), 1))], 1).astype(np.float32).ravel())
    room.file_format(scene, depth='16')
    path = str(OUT / 'probe.png')
    image.save_render(path, scene=scene)
    bpy.data.images.remove(image)
    back = bpy.data.images.load(path)
    back.colorspace_settings.name = 'Non-Color'
    out = np.empty(len(pixels) * 4, np.float32)
    back.pixels.foreach_get(out)
    bpy.data.images.remove(back)
    Path(path).unlink()
    return out.reshape(-1, 4)[:, :3].astype(float)


def sample_table(table, size, at):
    at = np.clip(at, 0, 1) * (size - 1)
    base = np.minimum(at.astype(int), size - 2)
    part, out = at - base, 0
    for corner in np.ndindex(2, 2, 2):
        weight = np.prod(np.where(corner, part, 1 - part), axis=1)
        i = base + corner
        out = out + weight[:, None] * table[i[:, 2], i[:, 1], i[:, 0]]
    return out


def make_color(scene, size=33, low=-10., high=6.5):
    looks, colors = json.loads(scene['проявка']), {}
    steps = 2 ** np.linspace(low, high, size)
    b, g, r = np.meshgrid(steps, steps, steps, indexing='ij')
    grid = np.stack([r, g, b], -1).reshape(-1, 3)
    random = np.random.default_rng(7)
    probe = 2 ** (random.uniform(-8, 4, (1000, 1)) + random.uniform(-1.5, 1.5, (1000, 3)))
    view = scene.view_settings
    for light, look in looks.items():
        room.develop(scene, light)
        view.exposure, view.use_white_balance = 0, False
        table = developed(scene, grid).reshape(size, size, size, 3)
        lines = [f'TITLE "AgX {light}"', f'LUT_3D_SIZE {size}', 'DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 1 1 1']
        lines += ['%.6f %.6f %.6f' % tuple(v) for v in table.reshape(-1, 3)]
        (OUT / f'agx-{light}.cube').write_text('\n'.join(lines) + '\n')
        # Баланс белого — матрица 3x3 в линейном sRGB.
        matrix = np.eye(3)
        if 'white' in look:
            room.develop(scene, light)
            view.view_transform, view.look, view.exposure = 'Raw', 'None', 0
            base = np.full((1, 3), .4)
            cases = developed(scene, np.concatenate([base, base + np.eye(3) * .1]))
            matrix = (cases[1:] - cases[0]).T / .1
        room.develop(scene, light)
        whole = developed(scene, probe)
        ready = np.maximum(probe @ matrix.T * 2 ** look['exposure'], 2 ** low)
        ours = sample_table(table, size, (np.log2(ready) - low) / (high - low))
        error = np.abs(ours - whole) * 255
        print(f'Цвет {light}: ошибка таблицы средняя {error.mean():.2f}/255, 99 % до {np.percentile(error, 99):.2f}, наибольшая {error.max():.1f}', flush=True)
        colors[light] = {'table': f'agx-{light}.cube', 'look': look['look'], 'exposure_stops': look['exposure'], 'gain': round(2 ** look['exposure'], 5),
                         'white_matrix': matrix.round(5).tolist()}
    update_json(color={'log2_min': low, 'log2_max': high, 'size': size, **colors,
                       'about': 'c = gain * (white_matrix * c); at = (log2(max(c, 2^min)) - min) / (max - min); таблица .cube, красный меняется быстрее всех; '
                                'выход — готовый sRGB, повторно не кодировать. white_matrix записана строками. Вечером своя таблица'})


# --- проверка -------------------------------------------------------------------------------------

def make_check(scene):
    """Свет на стенах с карты против рассеянного света Cycles с той же камеры."""
    obj = receiver()
    views = json.loads(scene['ракурсы'])
    material = obj.active_material
    tree = material.node_tree
    tree.nodes.clear()
    photo, glow, out = (tree.nodes.new(k) for k in ('ShaderNodeTexImage', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial'))
    tree.links.new(photo.outputs[0], glow.inputs[0])
    tree.links.new(glow.outputs[0], out.inputs[0])
    layer = scene.view_layers[0]
    layer.use_pass_diffuse_direct = layer.use_pass_diffuse_indirect = layer.use_pass_diffuse_color = True
    layer.use_pass_normal = layer.use_pass_position = True
    room.cycles(scene, 128, .01)
    others = [(o, o.hide_render) for o in bpy.data.objects if o.type == 'MESH' and o != obj]
    settings = scene.render.image_settings
    for group in ('lamps', 'strips'):
        image = bpy.data.images.load(str(OUT / f'{group}.exr'))
        image.colorspace_settings.name = 'Linear Rec.709'
        photo.image = image
        room.light(group)
        for name in ('vanity', 'shower'):
            room.aim(scene, views[name], 700)
            for ours in (False, True):
                obj.hide_render, obj.visible_camera = not ours, ours
                for other, was in others:
                    other.hide_render = True if ours else was
                if hasattr(settings, 'media_type'):
                    settings.media_type = 'MULTI_LAYER_IMAGE'
                settings.file_format, settings.color_depth = 'OPEN_EXR_MULTILAYER', '32'
                room.render_to(scene, OUT / f'check-{name}-{group}-{"map" if ours else "cycles"}.exr')
                if hasattr(settings, 'media_type'):
                    settings.media_type = 'IMAGE'
    for other, was in others:
        other.hide_render = was
    clean('check', OUT)


STAGES = ('uv', 'color', 'env', 'lamps', 'strips', 'volume', 'check')
if __name__ == '__main__':
    asked = room.arguments() or ['all']
    asked = STAGES if asked[0] == 'all' else asked[0].split(',')
    samples = int(room.arguments()[1]) if len(room.arguments()) > 1 else 512
    OUT.mkdir(parents=True, exist_ok=True)
    began = time.time()
    if 'uv' in asked:
        for old in ('inside.npy',):
            (OUT / old).unlink(missing_ok=True)
        make_uv()
    scene = room.load()
    room.cycles(scene, samples)
    for stage in asked:
        start = time.time()
        if stage == 'color':
            make_color(scene)
        elif stage == 'env':
            make_env(scene, samples)
        elif stage in ('lamps', 'strips'):
            room.cycles(scene, samples)
            make_map(stage, samples)
        elif stage == 'volume':
            room.cycles(scene, samples)
            make_volume(samples * 12)  # точек мало, а чистки шума здесь нет
        elif stage == 'check':
            make_check(scene)
        print(f'Часть {stage}: {time.time() - start:.0f} с', flush=True)
    print(f'Всего {time.time() - began:.0f} с', flush=True)

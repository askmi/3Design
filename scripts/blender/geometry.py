"""Импорт GLB и правка сеток: общие функции для любой комнаты.

Оси Blender: (x, y, z) = (x, -z, y) сцены three.js, единицы — метры.
"""
import json
import math
import struct
import zlib

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector


def read_glb_json(path):
    with open(path, 'rb') as file:
        head = file.read(20)
        return json.loads(file.read(struct.unpack('<I', head[12:16])[0]))


def srgb_hex(linear):
    """Линейный цвет glTF -> '#rrggbb', как он записан в scene.js."""
    def channel(c):
        c = min(max(c, 0), 1)
        return round(255 * (12.92 * c if c <= .0031308 else 1.055 * c ** (1 / 2.4) - .055))
    return '#%02x%02x%02x' % tuple(channel(c) for c in linear[:3])


def import_glb(path):
    """Загружает комнату и возвращает описания материалов {имя в Blender: словарь}."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Порядок и имена объектов одинаковы при каждом запуске, поэтому кадр повторяется.
    bpy.ops.import_scene.gltf(filepath=path, merge_vertices=True)
    bpy.context.view_layer.update()
    source, found = read_glb_json(path)['materials'], {}
    named = {m['name']: m for m in source if 'name' in m}
    for material in bpy.data.materials:
        name = material.name
        if name.startswith('Material_'):
            entry = source[int(name[9:].split('.')[0])]
        else:
            entry = named.get(name) or named.get(name.rsplit('.', 1)[0])
        pbr = entry.get('pbrMetallicRoughness', {})
        found[name] = {
            'name': entry.get('name', ''),
            'hex': srgb_hex(pbr.get('baseColorFactor', [1, 1, 1])),
            'color': tuple(pbr.get('baseColorFactor', [1, 1, 1])[:3]),
            'roughness': round(pbr.get('roughnessFactor', 1), 3),
            'metallic': round(pbr.get('metallicFactor', 1), 3),
            'image': pbr.get('baseColorTexture', {}).get('index'),
            'unlit': 'KHR_materials_unlit' in entry.get('extensions', {}),
        }
    return found


def meshes():
    return [o for o in bpy.data.objects if o.type == 'MESH']


def world_box(obj):
    corners = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    low = Vector(min(c[i] for c in corners) for i in range(3))
    high = Vector(max(c[i] for c in corners) for i in range(3))
    return low, high


def chance(*key):
    """Постоянное «случайное» число 0..1 для этого ключа."""
    return zlib.crc32('|'.join(map(str, key)).encode()) / 2 ** 32


def own_mesh(obj):
    if obj.data.users > 1:
        obj.data = obj.data.copy()


def flat_with_bevel(obj, width, segments=2):
    """Фаска для прямоугольной детали: жёстких компьютерных углов быть не должно."""
    own_mesh(obj)
    mesh = obj.data
    if 'custom_normal' in mesh.attributes:
        mesh.attributes.remove(mesh.attributes['custom_normal'])
    scale = obj.matrix_world.to_scale()
    if max(scale) - min(scale) > 1e-4:  # растянутая группа исказила бы ширину фаски
        matrix = obj.matrix_world.copy()
        obj.parent = None
        mesh.transform(matrix)
        obj.matrix_world = Matrix.Identity(4)
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(30))
    bevel = obj.modifiers.new('Фаска', 'BEVEL')
    bevel.width, bevel.segments = width, segments
    bevel.limit_method, bevel.angle_limit = 'ANGLE', math.radians(30)
    bevel.use_clamp_overlap = True
    bevel.harden_normals = True


def stone_plan(title, low, high, size):
    """Вырез из фото плитки для каждой оси нормали: (ось, начало, размер в плитках, отражение) для u и v."""
    plan = {}
    for axis, pair in {0: (1, 2), 1: (0, 2), 2: (0, 1)}.items():
        plan[axis] = []
        for k, i in enumerate(pair):
            extent = (high[i] - low[i]) / size
            start = chance(title, axis, k) * max(1 - extent, 0) if extent <= 1 else .25 + .5 * chance(title, axis, k)
            plan[axis].append((i, start, extent, chance(title, axis, k, 'flip') > .5))
    return plan


def map_stone(obj, size, uv_name='Камень', whole=None):
    """Развёртка плитки по физическому размеру.

    Каждая деталь получает свой неотражённый вырез из фото плитки. Грань больше самой
    плитки пересекает линии, на которых фото отражается. Для неё есть вторая развёртка
    со сдвигом на полплитки: материал переходит на неё у каждой такой линии.
    whole = (имя, низ, верх): деталь — часть большей стены, вырез берётся общий для всей стены.
    """
    own_mesh(obj)
    mesh, matrix = obj.data, obj.matrix_world
    first = mesh.uv_layers.new(name=uv_name)
    second = mesh.uv_layers.new(name=uv_name + ' 2')
    first, second = mesh.uv_layers[uv_name], mesh.uv_layers[uv_name + ' 2']
    wide = mesh.attributes.new(uv_name + ' больше', 'FLOAT_VECTOR', 'FACE')
    title, low, high = whole or (obj.name, *world_box(obj))
    turn = matrix.to_3x3()
    plan = stone_plan(title, low, high, size)
    for polygon in mesh.polygons:
        normal = turn @ polygon.normal
        axis = max(range(3), key=lambda i: abs(normal[i]))
        wide.data[polygon.index].vector = (*(float(e > 1) for _, _, e, _ in plan[axis]), 0)
        for loop in polygon.loop_indices:
            point = matrix @ mesh.vertices[mesh.loops[loop].vertex_index].co
            uv = []
            for i, start, extent, flip in plan[axis]:
                at = (point[i] - low[i]) / size
                uv.append(start + (extent - at if flip else at))
            first.data[loop].uv = uv
            second.data[loop].uv = [u + .5 if e > 1 else 1 - u for u, (_, _, e, _) in zip(uv, plan[axis])]


def unite(objects):
    """Складывает коробки, стоящие встык, в одно тело без внутренних граней. Остаётся первый объект.
    Объём делится на ячейки по всем граням коробок, наружу выходят только стенки занятых ячеек."""
    boxes = [world_box(o) for o in objects]
    lines = [sorted({round(corner[k], 4) for pair in boxes for corner in pair}) for k in range(3)]
    size = [len(axis) - 1 for axis in lines]

    def solid(cell):
        if any(not 0 <= cell[k] < size[k] for k in range(3)):
            return False
        middle = [(lines[k][cell[k]] + lines[k][cell[k] + 1]) / 2 for k in range(3)]
        return any(all(low[k] < middle[k] < high[k] for k in range(3)) for low, high in boxes)

    points, faces = {}, []
    for cell in np.ndindex(*size):
        if not solid(cell):
            continue
        for k in range(3):
            u, v = (k + 1) % 3, (k + 2) % 3
            for side in (0, 1):
                beside = list(cell)
                beside[k] += 2 * side - 1
                if solid(beside):
                    continue
                face = []
                for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1))[::2 * side - 1]:
                    corner = [0, 0, 0]
                    corner[k], corner[u], corner[v] = cell[k] + side, cell[u] + du, cell[v] + dv
                    face.append(points.setdefault(tuple(corner), len(points)))
                faces.append(face)
    first = objects[0]
    back = first.matrix_world.inverted()
    mesh = bpy.data.meshes.new(first.name)
    mesh.from_pydata([back @ Vector([lines[k][i[k]] for k in range(3)]) for i in points], [], faces)
    for material in first.data.materials:
        mesh.materials.append(material)
    first.data = mesh
    for other in objects[1:]:
        bpy.data.objects.remove(other)


def new_object(name, mesh, material=None):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if material:
        mesh.materials.append(material)
    return obj


def box(name, low, high, material, bevel=0):
    mesh = bpy.data.meshes.new(name)
    build = bmesh.new()
    bmesh.ops.create_cube(build, size=1)
    for vertex in build.verts:
        for i in range(3):
            vertex.co[i] = (low[i] + high[i]) / 2 + vertex.co[i] * (high[i] - low[i])
    build.to_mesh(mesh)
    build.free()
    obj = new_object(name, mesh, material)
    if bevel:
        flat_with_bevel(obj, bevel)
    return obj


def lathe(name, profile, centre, material, segments=192, closed=False, angle=35):
    """Тело вращения вокруг оси, направленной к зрителю (+Y). Профиль: [(радиус, вылет)]."""
    mesh = bpy.data.meshes.new(name)
    build = bmesh.new()
    rings = []
    for radius, out in profile:
        if radius < 1e-6:
            rings.append([build.verts.new((0, out, 0))])
        else:
            rings.append([build.verts.new((radius * math.cos(2 * math.pi * k / segments), out,
                                           radius * math.sin(2 * math.pi * k / segments))) for k in range(segments)])
    pairs = list(zip(rings, rings[1:]))
    if closed:
        pairs.append((rings[-1], rings[0]))
    for a, b in pairs:
        for k in range(segments):
            n = (k + 1) % segments
            corners = [a[k % len(a)], a[n % len(a)], b[n % len(b)], b[k % len(b)]]
            unique = list(dict.fromkeys(corners))
            if len(unique) > 2:
                build.faces.new(unique)
    bmesh.ops.recalc_face_normals(build, faces=build.faces)
    build.to_mesh(mesh)
    build.free()
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(angle))
    obj = new_object(name, mesh, material)
    obj.location = centre
    return obj

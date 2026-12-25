"""Форма комнаты для режима «Реализм»: видимые поверхности одной сеткой, зеркало отдельно, оси three.js.
Для каждой части: число вершин и треугольников (uint32), вершины float32, треугольники uint32.
Blender -b --factory-startup -P scripts/blender/proxy.py -- .preview/realism/final/proxy.bin"""
import struct
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
import numpy as np
import room


def is_mirror(material):
    return bool(material) and any(
        n.type == 'BSDF_PRINCIPLED' and n.inputs['Metallic'].default_value == 1
        and n.inputs['Roughness'].default_value == 0 and not n.inputs['Roughness'].is_linked
        for n in material.node_tree.nodes)


out = room.ROOT / room.arguments()[0]
room.load()
view = bpy.context.evaluated_depsgraph_get()
parts = {'room': [], 'mirror': []}
for obj in bpy.data.objects:
    if obj.type != 'MESH' or obj.hide_render or obj.name.startswith('Стекло люка'):
        continue
    shape = obj.evaluated_get(view)
    mesh = shape.to_mesh()
    if not mesh or not len(mesh.polygons):
        continue
    mesh.calc_loop_triangles()
    points = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get('co', points)
    matrix = np.array(obj.matrix_world, np.float32)
    points = points.reshape(-1, 3) @ matrix[:3, :3].T + matrix[:3, 3]
    triangles = np.empty(len(mesh.loop_triangles) * 3, np.int32)
    mesh.loop_triangles.foreach_get('vertices', triangles)
    triangles = triangles.reshape(-1, 3)
    if np.linalg.det(matrix[:3, :3]) < 0:
        triangles = triangles[:, ::-1]
    points = np.stack([points[:, 0], points[:, 2], -points[:, 1]], 1)
    parts['mirror' if is_mirror(obj.active_material) else 'room'].append((points, triangles))
    shape.to_mesh_clear()
if len(parts['mirror']) != 1:
    raise RuntimeError(f'зеркал: {len(parts["mirror"])}, ожидалось одно')
out.parent.mkdir(parents=True, exist_ok=True)
with open(out, 'wb') as f:
    for name, pieces in parts.items():
        start = np.cumsum([0] + [len(p) for p, _ in pieces])
        points = np.concatenate([p for p, _ in pieces]).astype('<f4')
        triangles = np.concatenate([t + s for (_, t), s in zip(pieces, start)]).astype('<u4')
        f.write(struct.pack('<II', len(points), len(triangles)) + points.tobytes() + triangles.tobytes())
        print(name, len(points), len(triangles), points.min(0), points.max(0), flush=True)

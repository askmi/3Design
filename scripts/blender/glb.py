"""Сетки GLB в том же порядке вершин, что и в живой сцене: для запекания света на сайт."""
import json
import struct

import numpy as np

KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def matrix_of(node):
    if 'matrix' in node:
        return np.array(node['matrix'], float).reshape(4, 4).T
    x, y, z, w = node.get('rotation', (0, 0, 0, 1))
    turn = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    out = np.eye(4)
    out[:3, :3] = turn * np.array(node.get('scale', (1, 1, 1)))
    out[:3, 3] = node.get('translation', (0, 0, 0))
    return out


def read(path):
    """Список сеток в порядке обхода узлов: name, node, material, points и normals в мировых осях three.js, triangles."""
    data = open(path, 'rb').read()
    size = struct.unpack('<I', data[12:16])[0]
    source, blob = json.loads(data[20:20 + size]), data[28 + size:]

    def values(index):
        a = source['accessors'][index]
        view = source['bufferViews'][a['bufferView']]
        kind, width = np.dtype(KIND[a['componentType']]), WIDTH[a['type']]
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        step = view.get('byteStride') or kind.itemsize * width
        rows = np.ndarray((a['count'], width), kind, blob, start, (step, kind.itemsize)).copy()
        return rows if not a.get('normalized') else rows / np.iinfo(kind).max

    found = []

    def visit(index, parent, names):
        node = source['nodes'][index]
        matrix, names = parent @ matrix_of(node), names + [node.get('name', '')]
        if 'mesh' in node:
            primitives = source['meshes'][node['mesh']]['primitives']
            if len(primitives) != 1:
                raise RuntimeError(f'{names}: частей {len(primitives)}')
            part = primitives[0]
            points = values(part['attributes']['POSITION']).astype(float) @ matrix[:3, :3].T + matrix[:3, 3]
            normals = values(part['attributes']['NORMAL']).astype(float) @ np.linalg.inv(matrix[:3, :3])
            normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
            triangles = values(part['indices'])[:, 0].astype(int) if 'indices' in part else np.arange(len(points))
            triangles = triangles.reshape(-1, 3)
            if np.linalg.det(matrix[:3, :3]) < 0:
                triangles = triangles[:, ::-1]
            material = source['materials'][part['material']] if 'material' in part else {}
            found.append({'index': len(found), 'mesh': node['mesh'], 'name': ' / '.join(n for n in names if n), 'material': material,
                          'points': points, 'normals': normals, 'triangles': triangles})
        for child in node.get('children', ()):
            visit(child, matrix, names)

    for index in source['scenes'][source.get('scene', 0)]['nodes']:
        visit(index, np.eye(4), [])
    return found

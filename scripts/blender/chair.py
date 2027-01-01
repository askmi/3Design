"""Стул Artisan Neva: Blender -b -P scripts/blender/chair.py. Линии и сечения в chair.json, итог .preview/living/work/chair.json и .mesh, сжимает node scripts/living.mjs."""
import bpy, json, math, numpy as np
from pathlib import Path
from mathutils import Vector
ROOT = Path(__file__).resolve().parents[2]; WORK = ROOT / '.preview/living/work'
D = json.loads((ROOT / 'scripts/blender/chair.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)

def spline(P, n=14):
    P = np.array(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        for t in np.arange(n) / n:
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [P[-1]])

def obj(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata([(x, -z, y) for x, y, z in verts], [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def tube(points, mirror, k=20):
    S = spline(points); V = []; F = []; d = Vector(S[1][:3]) - Vector(S[0][:3]); up = Vector((0, 1, 0)) if abs(d.normalized().y) < .9 else Vector((0, 0, 1))
    flat = [q.copy() for q in S]
    for i, q in enumerate(S):
        t = Vector(S[min(i + 1, len(S) - 1)][:3]) - Vector(S[max(i - 1, 0)][:3]); t.x *= mirror; t.normalize()
        up = (up - t * up.dot(t)).normalized(); side = t.cross(up); o = Vector((q[0] * mirror, q[1], q[2]))
        for j in range(k):
            a = 2 * math.pi * j / k; V.append(tuple(o + up * math.cos(a) * q[3] + side * math.sin(a) * q[4]))
    for i in range(len(S) - 1):
        for j in range(k):
            l = (j + 1) % k; F.append((i * k + j, i * k + l, (i + 1) * k + l, (i + 1) * k + j))
    F.append(tuple(range(k))[::-1]); F.append(tuple(range((len(S) - 1) * k, len(S) * k)))
    return obj('t', V, F)

def slab(y0, y1, inset, bevel, dish):
    half = spline(D['seat'], 8)
    ring = [(x, z) for x, z in half] + [(-x, z) for x, z in half[-2:0:-1]]
    cz = -.015; ring = [(x * (1 - inset / .23), cz + (z - cz) * (1 - inset / .21)) for x, z in ring]; n = len(ring)
    V = [(x, y0 - dish * max(0, 1 - (x / .22) ** 2), z) for x, z in ring] + [(x, y1 - dish * max(0, 1 - (x / .22) ** 2), z) for x, z in ring]
    F = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    o = obj('s', V, F); m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 4; m.limit_method = 'ANGLE'; m.angle_limit = .8
    return o

def finish(parts, name, voxel, tris):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers): o.select_set(True); bpy.ops.object.modifier_apply(modifier=m.name)
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    if voxel:
     m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; bpy.ops.object.modifier_apply(modifier='r')
     m = o.modifiers.new('s', 'SMOOTH'); m.factor = .6; m.iterations = 6; bpy.ops.object.modifier_apply(modifier='s')
     o.data.calc_loop_triangles()
     m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / len(o.data.loop_triangles)); bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; me.calc_loop_triangles(); n = len(me.vertices)
    co = np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', co); no = np.zeros(n * 3, np.float32); me.vertex_normals.foreach_get('vector', no)
    tri = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', tri)
    flip = lambda q: np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1).astype(np.float32)
    data = flip(co.reshape(-1, 3)).tobytes() + flip(no.reshape(-1, 3)).tobytes() + np.ones(n, np.float32).tobytes() + tri.astype(np.uint32).tobytes()
    o.select_set(False); o.hide_set(True)
    return {'name': name, 'vertices': n, 'indices': len(tri)}, data

wood = [tube(c, m) for c in D['curves'].values() for m in (1, -1)] + [slab(.424, .446, .002, .009, .008)]
parts = [finish(wood, 'wood', .0028, 26000), finish([slab(.440, .468, .012, .012, .008)], 'cushion', .003, 5000)]
WORK.mkdir(parents=True, exist_ok=True)
(WORK / 'chair.json').write_text(json.dumps([p[0] for p in parts])); (WORK / 'chair.mesh').write_bytes(b''.join(p[1] for p in parts))
print('## chair', [p[0] for p in parts])

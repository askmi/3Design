"""Собирает постель и одежду в сетки для сайта: форма после симуляции, гладкие нормали, запечённое затенение в точках.

    blender -b -P scripts/blender/bedroom_pack.py -- bed | clothes
Итог .preview/bedroom/work/bed.json|clothes.json и .mesh, дальше их сжимает node scripts/bedroom.mjs. Координаты сайта, метры.
"""
import json, math, sys, time
import bpy, numpy as np
from mathutils import Vector
WHAT = sys.argv[sys.argv.index('--') + 1]; ROOT = __file__.rsplit('/scripts/', 1)[0]; WORK = ROOT + '/.preview/bedroom/work/'
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
P = lambda x, y, z: Vector((x, -z, y))


def bring(name):
    with bpy.data.libraries.load(WORK + name + '.blend') as (src, dst): dst.objects = list(src.objects)[:1]
    o = dst.objects[0]; scene.collection.objects.link(o); o.name = name; return o


def block(name, x0, x1, y0, y1, z0, z1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object; o.name = name; o.scale = (x1 - x0, z1 - z0, y1 - y0); return o


if WHAT == 'bed':
    items = {'cover': bring('cover'), 'left': bring('left'), 'right': bring('right'), 'plaid': bring('plaid')}
    block('Платформа', .30, 2.419, .14, .25, 4.159, 6.079); block('Изголовье', 2.332, 2.418, .25, .95, 4.222, 6.018); block('Матрас', .36, 2.30, .25, .47, 4.25, 5.99); block('Стена', 2.42, 2.5, 0, 2.6, 2, 8); block('Пол', -3, 2.4, -.1, 0, 2, 8)
else: items = {k: bring(k) for k in ('shirt', 'jacket', 'dress')}
for k, o in items.items():
    if k == 'plaid':
        m = o.modifiers.new('t', 'SOLIDIFY'); m.thickness = .008; m.offset = 0
    if k in ('left', 'right'):
        m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 1; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .5
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
    for p in me.polygons: p.use_smooth = True
    if not me.color_attributes: me.color_attributes.new('air', 'FLOAT_COLOR', 'POINT')
    mat = bpy.data.materials.new(k); mat.use_nodes = True; me.materials.clear(); me.materials.append(mat)
w = bpy.data.worlds.new('w'); scene.world = w; w.light_settings.distance = .35
scene.render.engine = 'CYCLES'; scene.cycles.samples = 96; scene.render.bake.target = 'VERTEX_COLORS'
t = time.time(); out = []; blob = b''
for k, o in items.items():
    if WHAT != 'bed':
        for q in items.values(): q.hide_render = q is not o
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    o.data.color_attributes.active_color_index = 0; bpy.ops.object.bake(type='AO')
    me = o.data; me.calc_loop_triangles(); n = len(me.vertices); z = lambda a, s: np.zeros(a * s, np.float32)
    co, no, tri, air = z(n, 3), z(n, 3), np.zeros(len(me.loop_triangles) * 3, np.int32), z(n, 4)
    me.vertices.foreach_get('co', co); me.vertices.foreach_get('normal', no); me.loop_triangles.foreach_get('vertices', tri); me.color_attributes[0].data.foreach_get('color', air)
    flip = lambda v: np.stack([v[0::3], v[2::3], -v[1::3]], 1).astype(np.float32); a = np.clip(air[0::4], 0, 1).astype(np.float32)
    if WHAT == 'bed':
        # Затенение сглажено по соседям: иначе гребни складок светятся тонкими жилками.
        e = np.zeros(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); u, v = e[0::2], e[1::2]; near = np.maximum(np.bincount(u, minlength=n) + np.bincount(v, minlength=n), 1)
        for k_ in range(14): a = (.5 * a + .5 * (np.bincount(u, a[v], n) + np.bincount(v, a[u], n)) / near).astype(np.float32)
    part = [flip(co).tobytes(), flip(no).tobytes(), a.tobytes(), tri.astype(np.uint32).tobytes()]
    out.append({'name': k, 'vertices': n, 'indices': len(tri)}); blob += b''.join(part)
    print(f'{k}: {n} точек, {len(tri) // 3} граней, затенение {a.min():.2f}…{a.max():.2f}, {time.time() - t:.0f} с', flush=True)
open(WORK + WHAT + '.mesh', 'wb').write(blob); json.dump(out, open(WORK + WHAT + '.json', 'w'))

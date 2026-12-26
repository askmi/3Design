"""Одежда для шкафа спальни: два полотна по выкройке, сшиты по краю, висят на вешалке и ложатся складками.

    blender -b -P scripts/blender/bedroom_clothes.py -- shirt|jacket|dress
Начало координат — штанга, ширина вдоль x, лицо к −y. Итог .preview/bedroom/work/<имя>.blend.
"""
import math, sys
import numpy as np
name = sys.argv[sys.argv.index('--') + 1]
source = open(__file__.replace('bedroom_clothes', 'bedroom_bed')).read().split('solid(block(')[0]
exec(compile(source, 'bed', 'exec'), globals())

# half: полуширина тела сверху вниз; sleeve: длина рукава, 0 — без рукавов; weight: плотность ткани
KIND = {'shirt': dict(long=.74, top=.215, hem=.250, sleeve=.60, bend=.10, grow=(.01, .06), pressure=1.2, step=.0125),
        'jacket': dict(long=.76, top=.225, hem=.262, sleeve=.62, bend=1.0, grow=(.0, .03), pressure=2.4, step=.0125),
        'dress': dict(long=1.12, top=.185, hem=.290, sleeve=0, bend=.08, grow=(.02, .08), pressure=.9, step=.0145)}[name]
step_ = KIND['step']; neck = .062
slope = lambda a: .125 + .36 * max(a - neck, 0) - .022 * max(1 - (a / neck) ** 2, 0) * -1      # ворот чуть ниже, плечо покатое


def sheet(cols, rows, at, seam):
    """Два полотна cols × rows, сшитые по краям seam(i, j); at(u, t) — место точки, u −1…1, t 0…1."""
    front, back = {}, {}
    for i in range(cols + 1):
        for j in range(rows + 1):
            u, t = i / cols * 2 - 1, j / rows; x, z = at(u, t); edge = seam(i, j); d = 0 if edge else .008 + .022 * (1 - u ** 4)
            front[i, j] = bm.verts.new((x, -d, -z)); back[i, j] = front[i, j] if edge else bm.verts.new((x, d, -z))
    for i in range(cols):
        for j in range(rows):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            bm.faces.new([front[k] for k in reversed(q)]); bm.faces.new([back[k] for k in q])


bm = bmesh.new(); L, T, B = KIND['long'], KIND['top'], KIND['hem']; cols, rows = int(2 * T / step_), int(L / step_)
half = lambda t: T - .018 * math.sin(math.pi * min(t / .42, 1)) + (B - T) * max(t - .3, 0) / .7
sheet(cols, rows, lambda u, t: (u * half(t), slope(abs(u) * T) * (1 - t) + (L + .125) * t), lambda i, j: i in (0, cols) or j == 0)
if KIND['sleeve']:
    for side in (-1, 1):
        S = KIND['sleeve']; c2, r2 = 12, int(S / step_); y0 = slope(T)

        def at(u, t, side=side):
            wide = .078 - .026 * t; mid = T + .010 + .062 * math.sin(math.pi / 2 * min(t / .55, 1)); lift = .030 * (1 - t) ** 6 * (u if True else 0)
            return side * (mid + u * wide * (.72 + .28 * min(t / .12, 1))), y0 - .012 + S * t + lift
        sheet(c2, r2, at, lambda i, j: i in (0, c2) or j == 0)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
o = obj('Одежда', bm)
top_edge = lambda p: 1 if -p.z < slope(abs(p.x)) + step_ * 1.3 or (abs(p.x) > T - .01 and -p.z < slope(T) + .035) else 0
weights(o, 'pin', top_edge); weights(o, 'grow', lambda p: .5 + .8 * noise.noise(p * 6))
# Плечики: тонкая дуга внутри плеч.
bpy.ops.mesh.primitive_cylinder_add(radius=.010, depth=.36, rotation=(0, math.pi / 2, 0), location=(0, 0, -.185)); solid(bpy.context.object, .004)
cloth(o, mass=.12, tension=15, bend=KIND['bend'], grow=KIND['grow'], group='grow', pin='pin', pressure=KIND['pressure'], distance=.004, selfd=.004)
wind = bpy.data.objects.new('Рябь', None); scene.collection.objects.link(wind); wind.location = (0, -.4, -.6)
bpy.context.view_layer.objects.active = wind; bpy.ops.object.select_all(action='DESELECT'); wind.select_set(True); bpy.ops.object.forcefield_toggle()
wind.field.type = 'TURBULENCE'; wind.field.strength = 3; wind.field.size = .3
run(o, 55); save(o, name)

"""Быстрый взгляд на постель: blender -b bed.blend -P scripts/blender/bedroom_look.py -- <файл.png> x y z  x y z  угол [размер]"""
import sys, math, bpy
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; out = a[0]; n = list(map(float, a[1:]))
P = lambda x, y, z: Vector((x, -z, y)); s = bpy.context.scene
c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera = c
c.location = P(*n[:3]); c.rotation_euler = (P(*n[3:6]) - c.location).to_track_quat('-Z', 'Y').to_euler(); c.data.angle = math.radians(n[6]); c.data.clip_start = .01
def light(p, to, size, power, col=(1, .93, .85)):
    l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; l.color = col; o = bpy.data.objects.new('l', l); s.collection.objects.link(o); o.location = P(*p); o.rotation_euler = (P(*to) - o.location).to_track_quat('-Z', 'Y').to_euler()
light((1.2, 2.3, 7.4), (1.3, .4, 5), 2, 60, (.9, .95, 1)); light((.6, 2.5, 4), (1.6, .4, 5.1), .5, 18)
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.8, .76, .7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .25
col = {'Плед': (.10, .078, .060), 'Платформа': (.45, .36, .28), 'Изголовье': (.42, .34, .27), 'Стена': (.5, .45, .4)}
for o in s.objects:
    if o.type == 'MESH':
        if o.name == 'Матрас' or o.name.startswith('Стена'): o.hide_render = o.name == 'Матрас'
        if not o.data.materials:
            m = bpy.data.materials.new(o.name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col.get(o.name.split('.')[0], (.55, .46, .37)), 1); b.inputs['Roughness'].default_value = .9; o.data.materials.append(m)
s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = True; s.cycles.max_bounces = 3
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = True
s.cycles.device = 'GPU'; s.view_settings.view_transform = 'Standard'
s.render.resolution_x = int(n[7]) if len(n) > 7 else 1000; s.render.resolution_y = int(s.render.resolution_x * .66); s.render.filepath = out
bpy.ops.render.render(write_still=True)

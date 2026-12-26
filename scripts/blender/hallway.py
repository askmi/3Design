"""Коридор: черновые кадры в Cycles из GLB живой сцены. Свет, материалы и ракурсы первой стадии.

/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P scripts/blender/hallway.py -- entry,wall --width 1200

GLB выгружает живая сцена, window.hallwayFile(): closed, open (спальня и её шкаф открыты), bath (открыта дверь ванной).
"""
import argparse
import math
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy

import geometry as geo
import materials as mats
import room
from bathroom import LAMP_CANDELA, LENS_GLOW, STRIP_LUMEN, WATT, linear, strip_light

# Первые три ракурса повторяют утверждённые рендеры: горизонт, край кадра и высота стены сняты с картинок.
VIEWS = {
    'entry': {'file': 'closed', 'at': (1.80, 1.30, 2.30), 'to': (1.765, 1.30, -.687), 'shift': -.03, 'half': 1.08, 'size': (1602, 982)},
    'wall': {'file': 'closed', 'at': (-.03, 1.46, -3.10), 'to': (-.03, 1.46, 2.897), 'shift': -.036, 'half': .4454, 'size': (1672, 941), 'near': 5.06},
    'wall-open': {'file': 'open', 'at': (-.03, 1.46, -3.10), 'to': (-.03, 1.46, 2.897), 'shift': -.036, 'half': .4454, 'size': (1672, 941), 'near': 5.06},
    'exit': {'file': 'bath', 'at': (.12, 1.40, .47), 'to': (2.419, 1.22, .45), 'half': .72, 'size': (1500, 1100)},
    'panel': {'file': 'closed', 'at': (1.30, 1.50, -.40), 'to': (2.419, 1.50, -.452), 'half': .24, 'size': (1000, 1500)},
    'slats': {'file': 'closed', 'at': (1.12, 1.35, .42), 'to': (2.419, 1.28, .10), 'half': .46, 'size': (1000, 1500)},
    'niche': {'file': 'closed', 'at': (1.78, 1.24, -.20), 'to': (2.44, .99, .15), 'half': .56, 'size': (1500, 1100)},
    'second': {'file': 'closed', 'at': (1.80, 1.45, 2.50), 'to': (-3.0, 1.38, 2.38), 'half': .80, 'size': (1500, 1200)},
    'closet': {'file': 'closed', 'at': (1.80, 1.35, 1.0), 'to': (1.80, 1.30, 2.897), 'half': .46, 'size': (1000, 1400)},
    'grip': {'file': 'closed', 'at': (1.70, 1.32, 2.50), 'to': (1.875, 1.06, 2.9), 'half': .46, 'size': (1200, 1000)},
    'border': {'file': 'closed', 'at': (-.2, 1.75, 2.4), 'to': (-1.6, 0, 2.4), 'half': .80, 'size': (1500, 1300)},
    'filled': {'file': 'ward', 'at': (.05, 1.30, 2.86), 'to': (.05, 1.27, 1.94), 'half': .80, 'size': (1500, 1300)},
    'hook': {'file': 'closed', 'at': (2.10, 1.80, .0), 'to': (2.38, 1.70, -.08), 'half': .42, 'size': (1200, 1000)},
    'floor': {'file': 'closed', 'at': (2.2, 1.55, 2.62), 'to': (-1.0, -.75, 2.30), 'half': .62, 'size': (1500, 1100)},
    'turn': {'file': 'closed', 'at': (1.02, 1.42, 2.06), 'to': (-1.10, 1.14, 2.97), 'half': .78, 'size': (1500, 1100)},
}
LAMPS = ((1.736, -.087), (1.736, 1.166), (1.736, 2.419), (.506, 2.419))
LAMP_WARM = (1.0, .905, .83)   # тёплый общий тон утверждённых рендеров
FILL = .34
DAY = 1.0
SKY = .22                      # яркость вида за окном

p = argparse.ArgumentParser()
p.add_argument('views')
p.add_argument('--width', type=int, default=1200)
p.add_argument('--samples', type=int, default=256)
p.add_argument('--out', default='.preview/hall/draft/raw')
p.add_argument('--evening', action='store_true')   # светильники почти погашены, горят ленты ниши и щитка
p.add_argument('--glb', default='.preview/hall')
a = p.parse_args(room.arguments())
if a.evening:
    DAY, SKY = .06, .01


def area(name, centre, aim, w, h, power, color=(1, .87, .75)):
    data = bpy.data.lights.new(name, 'AREA')
    data.shape, data.size, data.size_y, data.energy, data.color = 'RECTANGLE', w, h, power, color
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.matrix_world = room.camera_at(centre, aim, (0, 1, 0) if abs(aim[1]) < .5 else (0, 0, 1))
    obj.visible_camera = obj.visible_glossy = False
    return obj


def picture(material):
    return next((n for n in material.node_tree.nodes if n.type == 'TEX_IMAGE'), None)


def photo_surface(material, roughness, relief, spread=.05, tint=None, tones=False):
    """Плитка и дерево: рисунок из GLB, рельеф и блеск по тому же рисунку."""
    n = mats.Nodes(material, keep=True)
    source = picture(material)
    source.interpolation = 'Cubic'
    for node in [x for x in n.tree.nodes if x.type in {'BSDF_PRINCIPLED', 'OUTPUT_MATERIAL', 'EMISSION', 'MIX_SHADER', 'BSDF_TRANSPARENT', 'LIGHT_PATH', 'BACKGROUND'}]:
        n.tree.nodes.remove(node)
    color = source.outputs[0]
    if tint:
        scale = n.add('ShaderNodeVectorMath')
        scale.operation, scale.inputs[1].default_value = 'MULTIPLY', tint
        n.link(color, scale.inputs[0])
        color = scale.outputs[0]
    if tones:   # тон каждой рейки записан цветом вершин
        tone, scale = n.add('ShaderNodeVertexColor'), n.add('ShaderNodeVectorMath')
        scale.operation = 'MULTIPLY'
        n.link(color, scale.inputs[0])
        n.link(tone.outputs[0], scale.inputs[1])
        color = scale.outputs[0]
    light = n.add('ShaderNodeRGBToBW')
    n.link(source.outputs[0], light.inputs[0])
    n.principled(Base_Color=color, Roughness=n.ramp(light.outputs[0], .2, .7, roughness + spread, roughness - spread),
                 Normal=n.bump(light.outputs[0], relief, .6), Specular_IOR_Level=.35)


def emission(material, color, strength):
    n = mats.Nodes(material)
    glow = n.add('ShaderNodeEmission')
    n.feed(glow.inputs[0], color)
    glow.inputs[1].default_value = strength
    n.surface(glow.outputs[0])


def dress():
    for material in bpy.data.materials:
        name = material.name
        if name.startswith('Loom'):
            photo_surface(material, .78, .0011)
        elif name.startswith('Bergen'):
            photo_surface(material, .58, .0011, .08)
        elif material.get('hall'):
            photo_surface(material, .52, .0006, tint=(1.0, .95, .90), tones=True)   # то же осветление, что в light.js
        elif name.startswith('EGGER'):
            photo_surface(material, .52, .0006)
        elif name.startswith('Зеркало'):
            mats.make_mirror(material, (.88, .885, .88))
        elif name.startswith('Тёмное зеркало'):
            mats.make_mirror(material, (.17, .175, .18))
        elif name.startswith('Тёмное стекло двери'):
            mats.make_plain(material, (.006, .0066, .0075), .30, bevel=0, uneven=.02, Specular_Tint=(.74, .92, 1.10, 1))
        elif name.startswith('Чёрная матовая'):
            mats.make_plain(material, (.0072, .0090, .0115), .48, bevel=0, uneven=.03, Specular_IOR_Level=.4, Specular_Tint=(.72, .92, 1.10, 1))
        elif name.startswith('Чёрный профиль ниши'):
            mats.make_plain(material, (.004, .004, .004), .6, bevel=0)
        elif name.startswith(('Чёрный металл', 'Алюминий')):
            mats.make_plain(material, (.0088, .0100, .0118), .38, bevel=0, uneven=.03, Specular_Tint=(.76, .93, 1.08, 1))
        elif name.startswith('Краска'):
            mats.make_paint(material, linear(0xDDD6CC)[:3])
        elif name.startswith('Эмаль'):
            mats.make_plain(material, linear(0x988C7F)[:3], .42, bevel=0, uneven=.02, Specular_IOR_Level=.4)
        elif name.startswith('Потолок'):
            mats.make_paint(material, (.80, .79, .77))
        elif name.startswith('Ткань'):
            color = tuple(material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value)[:3]
            n = mats.Nodes(material)
            weave = n.noise(n.coordinates('Object'), 38, 4)
            n.principled(Base_Color=color, Roughness=.95, Normal=n.bump(weave, .006, .5), Specular_IOR_Level=.2)
        elif name.startswith('Стекло светильника'):
            emission(material, (1, .93, .82, 1), LENS_GLOW)
        elif name == 'Стекло щитка':
            clear_glass(material, (.38, .385, .39, 1))
        elif name == 'Стекло':
            clear_glass(material)
        elif name.startswith('Лента'):
            emission(material, (*linear(0xffe4b4), 1), .5)
        elif name.startswith('Вид из окна'):
            n = mats.Nodes(material, keep=True)
            source = picture(material)
            for node in [x for x in n.tree.nodes if x.type not in {'TEX_IMAGE', 'MAPPING', 'UVMAP', 'TEX_COORD'}]:
                n.tree.nodes.remove(node)
            glow = n.add('ShaderNodeEmission')
            deep, rich = n.add('ShaderNodeGamma'), n.add('ShaderNodeHueSaturation')   # AgX бледнит вид
            deep.inputs['Gamma'].default_value, rich.inputs['Saturation'].default_value = 1.12, 1.25
            n.link(source.outputs[0], deep.inputs[0])
            n.link(deep.outputs[0], rich.inputs['Color'])
            n.link(rich.outputs[0], glow.inputs[0])
            glow.inputs[1].default_value = SKY
            n.surface(glow.outputs[0])


def clear_glass(material, tint=(.97, .975, .97, 1)):
    """Прозрачное стекло дверцы: видно насквозь, у наклонного взгляда лёгкое отражение."""
    n = mats.Nodes(material)
    through, shine, mix, facing = n.add('ShaderNodeBsdfTransparent'), n.add('ShaderNodeBsdfGlossy'), n.add('ShaderNodeMixShader'), n.add('ShaderNodeLayerWeight')
    through.inputs[0].default_value = tint
    if tint[0] < .9:   # дымка глушит взгляд один раз: свет внутрь проходит целиком, как в живой сцене
        path, clear = n.add('ShaderNodeLightPath'), n.add('ShaderNodeMix')
        clear.data_type = 'RGBA'
        n.link(path.outputs['Is Camera Ray'], clear.inputs['Factor'])
        clear.inputs[6].default_value, clear.inputs[7].default_value = (1, 1, 1, 1), tint
        n.link(clear.outputs[2], through.inputs[0])
    shine.inputs['Roughness'].default_value = 0
    power = n.add('ShaderNodeMath')     # Френель по углу: у узла Fresnel задняя грань стекла чернеет
    power.operation, power.inputs[1].default_value = 'POWER', 5
    n.link(facing.outputs['Facing'], power.inputs[0])
    share = n.add('ShaderNodeMath')
    share.operation, share.inputs[1].default_value, share.inputs[2].default_value = 'MULTIPLY_ADD', .5, .025
    n.link(power.outputs[0], share.inputs[0])
    n.link(share.outputs[0], mix.inputs[0])
    n.link(through.outputs[0], mix.inputs[1])
    n.link(shine.outputs[0], mix.inputs[2])
    n.surface(mix.outputs[0])


def panel_glow():
    """Собственное свечение деталей щитка подобрано под живую сцену, в кадре Cycles светит лента."""
    for material in bpy.data.materials:
        node = next((n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if node:
            node.inputs['Emission Strength'].default_value *= .25


def cut_behind(z):
    """Камера рендера стоит за стеной спальни: всё за линией z убираем, стену слева от входа ведём до камеры."""
    for obj in geo.meshes():
        low, high = geo.world_box(obj)
        if -high.y > z - .001 and (low.x + high.x) / 2 > -2:
            bpy.data.objects.remove(obj)
    for obj in geo.meshes():  # без стены спальни вид из окна не должен освещать коридор
        if any(m and m.name.startswith('Вид') for m in obj.data.materials):
            obj.visible_diffuse = False
    wall = next(o for o in geo.meshes() if o.name.startswith('Loom Natural • стена') and geo.world_box(o)[0].x > 2.4)
    more = wall.copy()
    bpy.context.scene.collection.objects.link(more)
    more.parent, more.matrix_world = None, wall.matrix_world.copy()
    more.location.x, more.location.y = more.location.x + .0005, more.location.y - 2.4  # две плитки: швы совпадают, вырез щитка закрыт
    back = geo.box('Стена за камерой', (-1.1, -4.0, 0), (2.5, -3.95, 2.6), bpy.data.materials['Краска'])
    back.visible_camera = False


def light():
    for k, (x, z) in enumerate(LAMPS):
        data = bpy.data.lights.new(f'Светильник {k}', 'SPOT')
        data.color, data.energy = LAMP_WARM, 4 * math.pi * LAMP_CANDELA * WATT * 1.15 * DAY
        data.spot_size, data.spot_blend, data.shadow_soft_size = math.radians(150), 1, .06
        obj = geo.new_object(f'Светильник {k}', data)
        obj.location = room.to_blender((x, 2.590, z))
        obj.visible_glossy = False   # иначе в зеркале виден шар лампы, срезанный потолком
    # Дневной свет окон кухни, балкона и спальни. Прямого солнца в коридоре нет: окна смотрят на другие стороны.
    area('Окно кухни', (-4.95, 1.3, .7), (1, 0, 0), 4.0, 2.4, 4.2 * DAY)
    area('Балкон', (-1.61, 1.25, 3.10), (0, 0, -1), .70, 2.0, .9 * DAY)
    area('Окно спальни', (.7, 1.3, 7.6), (0, 0, -1), 3.2, 2.4, 2.2 * DAY)
    area('Небо над балконом', (-2.4, 3.0, 3.7), (0, -1, 0), 2.2, 1.2, 1.3 * DAY)
    # Мягкая подсветка вместо недостающих отражений: ровнее стены и потолок, как на рендере владельца.
    for name, centre, aim, w, h, power in (('Заполнение вниз', (1.74, 2.56, .95), (0, -1, 0), 1.0, 3.2, 9), ('Заполнение вверх', (1.74, .04, .95), (0, 1, 0), 1.0, 3.2, 9),
                                           ('Заполнение вниз 2', (.1, 2.56, 2.42), (0, -1, 0), 2.0, .7, 6), ('Заполнение вверх 2', (.1, .04, 2.42), (0, 1, 0), 2.0, .7, 6)):
        area(name, centre, aim, w, h, power * FILL * DAY, (1, .895, .81))
    area('Подъезд', (1.8, 2.5, -1.5), (0, -1, 0), 1.0, .6, .25)
    warm = strip_light()
    area('Лента ниши', (2.408, 1.1035, .128), (0, -1, 0), .65, .006, STRIP_LUMEN * .65 * WATT * .5, warm).data.size = .65
    niche = bpy.data.objects['Лента ниши']
    niche.matrix_world = room.camera_at((2.408, 1.1035, .128), (0, -1, 0), (1, 0, 0))
    # Лента щитка идёт по периметру за рамкой дверцы и горит только вечером.
    if a.evening:
        for name, centre, aim, w in (('верх', (2.4325, 1.8055, -.452), (.5, -1, 0), .28), ('низ', (2.4325, 1.1945, -.452), (.5, 1, 0), .28)):
            area('Щиток ' + name, centre, aim, w, .005, STRIP_LUMEN * w * WATT * .5, warm).matrix_world = room.camera_at(centre, aim, (0, 0, 1))
        for name, z, side in (('слева', -.5985, 1), ('справа', -.3055, -1)):
            area('Щиток ' + name, (2.4325, 1.5, z), (.5, 0, side), .005, .59, STRIP_LUMEN * .59 * WATT * .5, warm)


loaded = last = None
for name in list(VIEWS) if a.views == 'all' else a.views.split(','):
    view = VIEWS[name]
    if view['file'] != loaded or 'behind' in VIEWS.get(last, {}):
        loaded = view['file']
        geo.import_glb(str(room.ROOT / a.glb / f'{loaded}.glb'))
        scene = bpy.context.scene
        world = scene.world = bpy.data.worlds.new('Темнота')
        for node in world.node_tree.nodes:
            if node.type == 'BACKGROUND':
                node.inputs['Color'].default_value, node.inputs['Strength'].default_value = (0, 0, 0, 1), 0
        dress()
        panel_glow()
        light()
        if loaded == 'bath':  # ванная за спиной: её светильники
            for x, z in ((-.55, -.875), (-.55, .84), (.55, -.32), (.55, .84)):
                data = bpy.data.lights.new('Ванная', 'SPOT')
                data.color, data.energy, data.spot_size, data.spot_blend, data.shadow_soft_size = linear(0xf6f9fb), 4 * math.pi * LAMP_CANDELA * WATT, math.radians(110), 1, .036
                geo.new_object('Ванная', data).location = room.to_blender((x, 2.58, z))
        room.cycles(scene, a.samples, .03)
        room.file_format(scene)
        scene.view_settings.view_transform, scene.view_settings.look, scene.view_settings.exposure = 'AgX', 'AgX - Punchy', 3.8
    last = name
    if 'behind' in view:
        cut_behind(view['behind'])
    room.aim(scene, view, a.width)
    bpy.data.objects['Камера'].data.clip_end = 60
    start = time.time()
    room.render_to(scene, room.ROOT / a.out / f'{name}.png')
    print(f'Кадр {name}: {time.time() - start:.0f} с', flush=True)

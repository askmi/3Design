"""Ванная: светильники, материалы, исправления модели и ракурсы.

Всё, что относится только к этой комнате, лежит здесь. Для другой комнаты нужен
такой же файл с функцией build(root) и словарём VIEWS.
Источник размеров — src/rooms/bathroom/scene.js и assets/models/bathroom/room.glb.
"""
import json
import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

import geometry as geo
import materials as mats

GLB = 'assets/models/bathroom/room.glb'
STONE = 'assets/textures/bathroom/pamesa-erding-pearl.jpg'
PANELS = {'washer': 'assets/textures/bathroom/dreame-l9-w1.png', 'dryer': 'assets/textures/bathroom/dreame-l9-d1.png'}
TILE = 1.2  # фото плитки закрывает 1,2 × 1,2 м, как в scene.js

# Ракурсы в осях three.js: x вправо, y вверх, z к зеркалу. Камера всегда ровная: наклон взгляда
# превращается в сдвиг кадра, поэтому вертикали параллельны краю. half — тангенс половины угла по
# горизонтали (.637 = 65°). Если камера за стеной, near отрезает стену и предметы перед ней только
# для самой камеры: свет и отражения считаются по целой комнате.
VIEWS = {
    'vanity': {'at': (0, 1.30, -2.0), 'to': (0, 1.30, 1.45), 'shift': -.03, 'half': .385, 'size': (2000, 3000), 'near': 2.12},
    'shower': {'at': (0, 1.30, 2.0), 'to': (0, 1.30, -1.4), 'shift': -.03, 'half': .475, 'size': (2000, 2500), 'near': 1.42},
    # Те же два сюжета в пропорциях галереи, файлы mirror.png и shower.png.
    'gallery-mirror': {'at': (0, 1.30, -2.0), 'to': (0, 1.30, 1.45), 'shift': -.03, 'half': .425, 'size': (2000, 2200), 'near': 2.12},
    'gallery-shower': {'at': (0, 1.30, 2.0), 'to': (0, 1.30, -1.4), 'shift': -.06, 'half': .48, 'size': (2040, 2200), 'near': 1.42},
    # Сюжеты галереи: positions и stills в scene.js, размеры файлов из scripts/render.mjs.
    'door': {'at': (-1.5, 1.29, .451), 'to': (1, 1.17, .451), 'half': .52, 'size': (2160, 1960), 'near': .75},
    'shelf': {'at': (0, .54, -1.9), 'to': (0, .51, .86), 'half': .40, 'size': (2480, 1580), 'near': 1.83},
    'drain': {'at': (-.4565, .95, .55), 'to': (-.4565, 0, -1.25), 'half': .31, 'size': (2600, 1680)},
    'wc': {'at': (-.35, 1.03, .62), 'to': (.62, .47, -.45), 'half': .62, 'size': (2220, 2240)},
    'switches': {'at': (-.063, 1.19, .712), 'to': (.913, 1.11, .848), 'half': .491, 'size': (2320, 1720)},
    'shelves': {'at': (.095, 1.837, .245), 'to': (-.626, 1.845, 1.385), 'half': .50, 'size': (1912, 2480)},
    'depth': {'at': (-.265, 1.36, .696), 'to': (-.66, 1.12, 1.315), 'half': .595, 'size': (2240, 2000)},
    'return': {'at': (-.772, 1.283, 1.231), 'to': (.07, 1.236, -.96), 'half': .637, 'size': (2120, 2240)},
    'divider': {'at': (-.155, 1.244, .61), 'to': (-.040, 1.24, -.89), 'half': .464, 'size': (2320, 1820)},
    'wand': {'at': (-.4155, .874, -.396), 'to': (-.4155, .804, -1.402), 'half': .502, 'size': (1840, 2160)},
    'sink': {'at': (-.50, 1.255, .592), 'to': (.01, .97, 1.312), 'half': .635, 'size': (2320, 1720)},
    'rail': {'at': (1.55, 1.31, -.035), 'to': (-1, 1.24, -.035), 'half': .635, 'size': (2160, 1960), 'near': .67},
    'grain': {'at': (.30, 1.41, .45), 'to': (.913, 1.41, .45), 'half': .58, 'size': (1960, 1760)},
}
# Проявка кадра. Вечером светят только ленты, камера настроена на их тёплый свет лишь частично.
LOOKS = {
    'day': {'look': 'AgX - Punchy', 'exposure': 3.8},
    'evening': {'look': 'AgX - Medium High Contrast', 'exposure': 3.9, 'white': 5100},
}

# Световые потоки. Ватты Cycles = люмены / 683, яркость кадра задаёт экспозиция.
WATT = 1 / 683
LAMP_CANDELA = 437       # сила света точечного светильника по оси
LAMP_COLOR = 0xf6f9fb    # общий свет: камера настроена на него вместе с отражённым от камня
LENS_GLOW = .34          # яркость видимого стекла светильника
STRIP_LUMEN = 255        # лента, люмен на метр
STRIP_COLOR = 0xffe4b4   # видимая лента, утверждён владельцем, не менять
STRIP_LIGHT = (1, .66, .33)  # свет, который лента даёт на камень: на сайте он тоже теплее самой ленты
# В нише над зеркалом только белая краска, без камня рядом тот же свет выглядит оливковым.
# Здесь берётся его тон после отражения от камня.
STRIP_LIGHT_ON_PAINT = (1, .61, .35)
STRIP_FROM_WALL = .035   # ленты ниш и полок: от задней стенки
LUMA = (.2126, .7152, .0722)


def linear(value):
    out = []
    for shift in (16, 8, 0):
        c = (value >> shift & 255) / 255
        out.append(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)
    return tuple(out)


def parents(obj):
    names = []
    while obj.parent:
        obj = obj.parent
        names.append(obj.name)
    return ' / '.join(names)


def look_of(obj, looks):
    slot = obj.data.materials[0] if obj.data.materials else None
    return looks.get(slot.name, {}) if slot else {}


# --- свет -------------------------------------------------------------------------------------

def strip_light(tone=STRIP_LIGHT):
    """Тёплый оттенок света ленты при том же потоке, что у STRIP_COLOR."""
    luma = lambda color: sum(a * b for a, b in zip(color, LUMA))
    scale = luma(linear(STRIP_COLOR)) / luma(tone)
    return tuple(c * scale for c in tone)


def add_light(name, kind, position, color, power, **settings):
    light = bpy.data.lights.new(name, kind)
    light.color, light.energy = color if isinstance(color, tuple) else linear(color), power
    for key, value in settings.items():
        setattr(light, key, value)
    obj = geo.new_object(name, light)
    obj.location = position
    return obj


def ceiling_lamps(looks, lens_material):
    """4 точечных светильника: видимое стекло из модели и пучок света из той же точки."""
    count = 0
    for obj in geo.meshes():
        look = look_of(obj, looks)
        if 'Потолок' not in parents(obj) or len(obj.data.polygons) != 192:
            continue
        obj.visible_shadow = False  # стекло и кольцо не заслоняют собственный источник
        if not look.get('unlit'):
            continue
        low, high = geo.world_box(obj)
        obj.data.materials[0] = lens_material
        obj.lightgroup = 'lamps'
        add_light(f'Светильник {count + 1}', 'SPOT', ((low.x + high.x) / 2, (low.y + high.y) / 2, low.z - .001),
                  LAMP_COLOR, 4 * math.pi * LAMP_CANDELA * WATT,
                  spot_size=math.radians(110), spot_blend=1, shadow_soft_size=.036).lightgroup = 'lamps'
        count += 1
    if count != 4:
        raise RuntimeError(f'светильников {count}, ожидалось 4')


def hide_in_mirror(light):
    """Сама лента не видна ни в кадре, ни в зеркале. Мягкие блики на камне остаются."""
    light.use_nodes = True
    n = mats.Nodes(light)
    glow = n.add('ShaderNodeEmission')
    n.feed(glow.inputs[1], n.math('SUBTRACT', 1, n.add('ShaderNodeLightPath').outputs['Is Singular Ray']))
    n.link(glow.outputs[0], n.add('ShaderNodeOutputLight').inputs['Surface'])


# Задние стенки ниш и полок, ось y в Blender.
BACK_WALLS = {'от зеркала • полки': -1.45, 'Душ • 913 мм': 1.534, 'Инсталляция и шкаф': .744}


def strips(looks):
    """Каждая лента модели заменяется площадным источником того же размера и цвета."""
    done = []
    for obj in geo.meshes():
        look = look_of(obj, looks)
        if not look.get('unlit') or look['hex'] != '#ffe4b4' or 'image' in look and look['image'] is not None:
            continue
        low, high = geo.world_box(obj)
        size, centre, name = high - low, (low + high) / 2, obj.name
        group = parents(obj)
        along = 0 if size.x > size.y else 1
        length = size[along]
        light = {'shape': 'RECTANGLE', 'size': length, 'size_y': .006}
        if 'стены с полотенцесушителем' in name:
            place, aim = Vector((low.x, centre.y, centre.z)), Vector((-1, 0, 0))
        elif 'стены душа' in name:
            place, aim = Vector((centre.x, high.y, centre.z)), Vector((0, 1, 0))
        elif 'над зеркалом' in name:
            place, aim = Vector((centre.x, centre.y, high.z)), Vector((0, 0, 1))
        else:
            place, aim = Vector((centre.x, centre.y, low.z + .001)), Vector((0, 0, -1))
            wall = next((y for mark, y in BACK_WALLS.items() if mark in group), None)
            if wall is not None:  # ниши и полки: яркая кромка сверху на задней стенке и спад вниз
                place.y = wall + math.copysign(STRIP_FROM_WALL, centre.y - wall)
        lamp = add_light('Лента • ' + (name if not name.startswith('Mesh') else group.split(' / ')[0]), 'AREA', place,
                         strip_light(STRIP_LIGHT_ON_PAINT if 'над зеркалом' in name else STRIP_LIGHT), STRIP_LUMEN * length * WATT, **light)
        side = Vector((1, 0, 0)) if along == 0 else Vector((0, 1, 0))
        # Матрица источника: светит вдоль -Z, длинная сторона вдоль X.
        z = -aim
        y = z.cross(side)
        lamp.matrix_world = lamp.matrix_world.__class__(((side.x, y.x, z.x, place.x), (side.y, y.y, z.y, place.y), (side.z, y.z, z.z, place.z), (0, 0, 0, 1)))
        lamp.visible_camera = False
        lamp.lightgroup = 'strips'
        hide_in_mirror(lamp.data)
        done.append(round(length, 3))
        bpy.data.objects.remove(obj)
    if len(done) != 12:
        raise RuntimeError(f'лент {len(done)}, ожидалось 12')
    return done


# --- стиральная и сушильная машины ----------------------------------------------------------------

def panel_picture(name, path):
    """Панель управления с фото товара без его студийного света: остаётся отношение к цвету корпуса."""
    source = mats.image(path)
    width, height = source.size
    pixels = np.empty(width * height * 4, np.float32)
    source.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)[..., :3]
    rgb = np.where(pixels <= .04045, pixels / 12.92, ((pixels + .055) / 1.055) ** 2.4)
    # Фон — светлая половина окна 41 × 41 вокруг пикселя: гладкий металл даёт ровно 1, детали остаются.
    top, bottom, half = height - 148, height - 74, 20
    strip = rgb[top:bottom, 150:552].mean(2)
    windows = np.lib.stride_tricks.sliding_window_view(np.pad(strip, half, mode='reflect'), (41, 41))
    base = np.percentile(windows.reshape(*strip.shape, -1)[..., ::5], 55, axis=2)
    ratio = np.ones((height, width, 4), np.float32)
    ratio[..., :3] = .25
    detail = np.clip(rgb[top:bottom, 150:552] / base[..., None], 0, 4) / 4
    # Лоток с надписью, две кнопки, индикатор. Вокруг них гладкий корпус. Строки считаются снизу.
    for x0, x1, y0, y1 in ((159, 302, 82, 147), (391, 450, 93, 127), (490, 528, 98, 120)):
        ratio[height - y1:height - y0, x0:x1, :3] = detail[height - y1 - top:height - y0 - top, x0 - 150:x1 - 150]
    ratio = ratio[::-1]  # развёртка в GLB рассчитана на перевёрнутую картинку
    out = bpy.data.images.new(name, width, height, float_buffer=True)
    out.colorspace_settings.name = 'Non-Color'
    out.pixels.foreach_set(np.ascontiguousarray(ratio).ravel())
    out.pack()
    return out


def look_picture(own, looks):
    """Картинка панели, как она лежит в GLB."""
    obj = next(o for o in own if 'панель управления' in look_of(o, looks).get('name', ''))
    return next(n.image for n in obj.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE')


BODY = (.185, .179, .172)  # графит с лёгким бронзовым оттенком


def machine_material(name, picture=None):
    """Окрашенный металл корпуса. С картинкой — та же краска, на ней надписи и кнопки с фото."""
    material = bpy.data.materials.new(name)
    n = mats.Nodes(material)
    place = n.add('ShaderNodeNewGeometry').outputs['Position']
    color, metallic = (*BODY, 1), .8
    if picture:
        photo = n.add('ShaderNodeTexImage', image=picture, interpolation='Cubic')
        color = n.mix(1, n.mix(1, photo.outputs[0], (4, 4, 4, 1), 'MULTIPLY'), color, 'MULTIPLY')
    grain = n.noise(n.stretched(place, (700, 700, 26)), 1, 2)
    metal = n.principled(Base_Color=color, Metallic=metallic, Roughness=n.ramp(grain, .3, .7, .36, .44),
                         Normal=n.bump(grain, .00001, .25))
    if picture:  # где на фото гладкий металл, виден сам корпус: стыка панели нет
        change = n.math('ABSOLUTE', n.math('SUBTRACT', n.math('MULTIPLY', photo.outputs[0], 4), 1))
        n.feed(metal.inputs['Alpha'], n.ramp(change, .06, .20))
    return material


def dial_material(name, picture):
    """Круглый экран: рисунок с фото светится сам, стекло поверх него отражает."""
    material = bpy.data.materials.new(name)
    n = mats.Nodes(material)
    photo = n.add('ShaderNodeTexImage', image=picture, interpolation='Cubic')
    n.principled(Base_Color=(.008, .008, .009), Roughness=.08, Emission_Color=photo.outputs[0], Emission_Strength=.05)
    return material


def rebuild_machine(kind, looks, common):
    """Люк по фото Dreame: чёрное стекло с тонким кантом, за ним виден барабан."""
    title = 'Стиральная' if kind == 'washer' else 'Сушильная'
    own = [o for o in geo.meshes() if title in parents(o)]
    body = next(o for o in own if o.name.startswith('Корпус машины'))
    glass = [o for o in own if look_of(o, looks).get('name') == 'Непрозрачное тёмное стекло люка']
    low, high = geo.world_box(max(glass, key=lambda o: geo.world_box(o)[1].y))
    front = geo.world_box(body)[1].y
    centre = Vector(((low.x + high.x) / 2, front, (low.z + high.z) / 2))
    picture = panel_picture('Панель ' + kind, PANELS[kind])
    paint, printed = machine_material('Dreame • корпус ' + kind), machine_material('Dreame • панель ' + kind, picture)
    dial = dial_material('Dreame • экран ' + kind, look_picture(own, looks))
    body.data.materials[0] = paint
    for obj in own:
        look, (a, b) = look_of(obj, looks), geo.world_box(obj)
        size = b - a
        if look.get('name') in ('Матовое обрамление люка', 'Непрозрачное тёмное стекло люка'):
            if size.x > .3 and size.z > .3:
                bpy.data.objects.remove(obj)  # прежний глухой люк
            elif len(obj.data.polygons) == 2:  # крышка фильтра: на фото она в цвет корпуса, вокруг тонкая щель
                obj.data.materials[0] = common['gap']
                geo.box('Крышка фильтра', (a.x + .0016, b.y - .001, a.z + .0016), (b.x - .0016, b.y + .0008, b.z - .0016), paint, .0009)
            else:
                obj.data.materials[0] = common['trim'] if size.x > .06 else paint
        elif 'панель управления' in look.get('name', ''):
            obj.data.materials[0] = dial if .06 < size.x < .1 else printed
    # Отверстие в корпусе: узкое в передней стенке, дальше широкая полость для барабана.
    cutter = geo.lathe('Вырез под барабан', [(0, .02), (.1845, .02), (.1845, -.012), (.285, -.012), (.285, -.53), (0, -.53)], centre, None, 160)
    cut = body.modifiers.new('Проём', 'BOOLEAN')
    cut.operation, cut.object, cut.solver = 'DIFFERENCE', cutter, 'EXACT'
    if 'custom_normal' in body.data.attributes:
        body.data.attributes.remove(body.data.attributes['custom_normal'])
    even = body.modifiers.new('Ровные плоскости', 'WEIGHTED_NORMAL')
    even.weight, even.keep_sharp = 100, True
    cutter.hide_render = True
    cutter.hide_viewport = True
    geo.lathe('Люк • уплотнение ' + kind, [(.262, .0005), (.2725, .0005), (.2725, .012), (.2705, .016), (.262, .016)], centre, common['rubber'], closed=True)
    geo.lathe('Люк • корпус двери ' + kind, [(.250, .006), (.2655, .006), (.2675, .010), (.2675, .034), (.2660, .0385), (.2632, .0405), (.250, .0405)], centre, common['rubber'], closed=True)
    geo.lathe('Люк • кант ' + kind, [(.2592, .038), (.2626, .038), (.2626, .0418), (.2620, .0424), (.2598, .0424), (.2592, .0418)], centre, common['trim'], closed=True, angle=60)
    dome = [(r, .0405 + .0055 * (1 - (r / .259) ** 2)) for r in np.linspace(.259, 0, 40)]
    geo.lathe('Люк • стекло ' + kind, dome, centre, common['glass'], 256)


# --- материалы ------------------------------------------------------------------------------------

def assign_materials(looks, root):
    picture = mats.image(str(root / STONE))
    for name, look in looks.items():
        material = bpy.data.materials.get(name)
        if not material:
            continue
        key = (look['hex'], look['roughness'])
        title = look['name']
        if look['image'] == 0 and look['roughness'] == .43:
            mats.make_stone(material, picture)
        elif title.startswith('EGGER') or title.startswith('WOODECO'):
            mats.make_wood(material)
        elif title.startswith('DeRicci'):
            mats.make_brushed(material, (.155, .149, .142), .27)
        elif title.startswith('Bochmann'):
            mats.make_plain(material, (.011, .011, .011), .36)
        elif title.startswith('GSI') or title.startswith('Pura'):
            mats.make_plain(material, (.017, .017, .0168), .42, bevel=0, uneven=.03)
        elif title.startswith('Alca'):
            mats.make_brushed(material, (.58, .57, .55), .28)
        elif key == ('#fffaf2', .5):
            mats.make_paint(material, (.80, .80, .80))
        elif key == ('#b4a799', .5):
            mats.make_paint(material, look['color'], .85)
        elif key == ('#eeeeee', .175):
            mats.make_plain(material, (.80, .80, .80), .075, 1, uneven=.02)
        elif key == ('#d7d8d6', .08):
            mats.make_mirror(material)
        elif key == ('#191817', .34):
            mats.make_plain(material, (.010, .010, .010), .38)
        elif key == ('#56565a', .3):
            mats.make_plain(material, (.012, .012, .012), .35)
        elif look['image'] == 0:  # керамика на полках: глина и песок
            clay(material, look['color'])


def clay(material, color):
    """Матовая необожжённая глина: тон из сцены, мелкая крошка, шероховатость."""
    n = mats.Nodes(material)
    place = n.coordinates('Object')
    speck = n.noise(place, 330, 4, .65)
    broad = n.noise(place, 26, 4)
    shade = n.mix(n.ramp(speck, .36, .62), tuple(c * .50 for c in color), tuple(c * .70 for c in color))
    shade = n.mix(n.ramp(broad, .3, .7, 0, .25), shade, tuple(c * .45 for c in color))
    normal = n.bump(speck, .0004, .5, n.bump(broad, .0012, .35))
    n.principled(Base_Color=shade, Roughness=.88, Specular_IOR_Level=.3, Normal=normal)


# Стены, где рисунок камня идёт одним куском через несколько коробок модели: (низ, верх) в осях Blender.
WHOLE_WALLS = {
    'стена душа': ((-.93, 1.39, -.01), (.002, 1.68, 2.72)),
    'фасад инсталляции': ((-.001, .59, -.01), (.915, .89, 2.61)),
}


def whole_wall(obj):
    low, high = geo.world_box(obj)
    if high.z < .05 or 'смыв' in obj.name:  # трап и кнопки — свои детали
        return None
    for name, (a, b) in WHOLE_WALLS.items():
        if all(low[i] >= a[i] and high[i] <= b[i] for i in range(3)):
            return name
    return None


def stone_title(obj):
    """По этому имени выбирается вырез из фото плитки. Оно зависит от места детали, а не от её номера в GLB:
    новая деталь не меняет рисунок остальных. stones.json хранит имена деталей, снятых раньше, места в мм."""
    low, high = geo.world_box(obj)
    at = [(a + b) * 500 for a, b in zip(low, high)]
    for *place, title in json.loads((Path(__file__).parent / 'stones.json').read_text()):
        if all(abs(a - b) < 1.5 for a, b in zip(at, place)):
            return title
    return 'камень ' + ' '.join(str(round(v / 5) * 5) for v in at)


def bevels(looks):
    """Фаска по изделию: плитка 0,8 мм, столешница 1,5 мм, остальное 0,6 мм."""
    stones = {o: whole_wall(o) for o in geo.meshes()
              if look_of(o, looks).get('image') == 0 and look_of(o, looks).get('roughness') == .43}
    walls = {o.name: name for o, name in stones.items()}
    # Коробки одной стены стоят встык: складываем в одно тело, иначе фаска рисует шов, которого нет.
    joined = set()
    for wall in WHOLE_WALLS:
        parts = [o for o, name in stones.items() if name == wall and len(o.data.polygons) == 12
                 and geo.world_box(o)[0].z < 2.5]
        for part in parts:
            stones.pop(part)
        geo.unite(parts)
        joined.add(parts[0].name)
    for obj in geo.meshes():
        look, count = look_of(obj, looks), len(obj.data.polygons)
        stone = look.get('image') == 0 and look.get('roughness') == .43
        if stone and obj.name.startswith('Сплошная столешница'):
            geo.flat_with_bevel(obj, .0016, 3)
        elif stone and (count == 12 or obj.name in joined):
            geo.flat_with_bevel(obj, .0008)
        elif count == 12 and (look.get('hex') == '#fffaf2' or look.get('name', '').startswith('EGGER')):
            geo.flat_with_bevel(obj, .0008)
        if stone:
            wall = walls.get(obj.name)
            geo.map_stone(obj, TILE, whole=(wall, *map(Vector, WHOLE_WALLS[wall])) if wall else (stone_title(obj), *geo.world_box(obj)))


def build(root):
    root = Path(root)
    looks = geo.import_glb(str(root / GLB))
    for kind in PANELS:
        PANELS[kind] = str(root / PANELS[kind])
    # Комната без окон: свет дают только светильники и ленты, вокруг темнота.
    world = bpy.context.scene.world = bpy.data.worlds.new('Темнота')
    for node in world.node_tree.nodes:
        if node.type == 'BACKGROUND':
            node.inputs['Color'].default_value, node.inputs['Strength'].default_value = (0, 0, 0, 1), 0

    def fresh(name, make, *args, **more):
        material = bpy.data.materials.new(name)
        make(material, *args, **more)
        return material

    lens = fresh('Стекло светильника', mats.make_lens, linear(LAMP_COLOR), LENS_GLOW)
    common = {
        'gap': fresh('Щель', mats.make_plain, (.004, .004, .004), .8, bevel=0),
        'trim': fresh('Матовый алюминий', mats.make_plain, (.62, .61, .60), .24, 1, bevel=.0004),
        'rubber': fresh('Чёрный пластик', mats.make_plain, (.010, .010, .010), .42, bevel=0),
        'glass': fresh('Стекло люка', mats.make_smoked_glass, .150, .196, .34),
    }
    for group in ('lamps', 'strips'):
        bpy.context.view_layer.lightgroups.add(name=group)
    bevels(looks)
    ceiling_lamps(looks, lens)
    lengths = strips(looks)
    for kind in PANELS:
        rebuild_machine(kind, looks, common)
    assign_materials(looks, root)
    return {'ленты, м': lengths, 'объектов': len(bpy.data.objects)}

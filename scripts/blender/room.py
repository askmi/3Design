"""Общая часть всех расчётов: открыть замороженную сцену или собрать новую, включить Cycles,
переключить свет, поставить камеру. Используют render.py, pano.py, proxy.py и freeze.py."""
import importlib
import json
import math
import sys
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

import bpy
from mathutils import Matrix, Vector

OUT = ROOT / '.preview/blender'

# Точки съёмки панорам в осях three.js: x вправо, y вверх, z к зеркалу.
STATIONS = {
    'centre': (0, 1.4, -.45), 'basin': (-.3, 1.4, .6), 'door': (.6, 1.4, .15),
    'shower': (-.6, 1.4, -.9), 'rail': (-.45, 1.4, 0), 'middle': (.15, 1.4, 0),
}
# Грань -> (вперёд, вверх) в осях three.js. Порядок и повороты как у cube map в WebGL после x -> -x.
FACES = {
    'xn': ((-1, 0, 0), (0, 1, 0)), 'xp': ((1, 0, 0), (0, 1, 0)),
    'yp': ((0, 1, 0), (0, 0, -1)), 'yn': ((0, -1, 0), (0, 0, 1)),
    'zp': ((0, 0, 1), (0, 1, 0)), 'zn': ((0, 0, -1), (0, 1, 0)),
}


def build(name):
    print('Сцена:', importlib.import_module(name).build(ROOT), flush=True)
    module = importlib.import_module(name)
    scene = bpy.context.scene
    scene['ракурсы'], scene['проявка'] = json.dumps(module.VIEWS), json.dumps(module.LOOKS)
    return scene


def master(name):
    return OUT / f'{name}-master.blend'


def load(name='bathroom', fresh=False):
    """Замороженная сцена: ракурсы и проявка лежат внутри неё. fresh — собрать заново из GLB."""
    if fresh:
        return build(name)
    bpy.ops.wm.open_mainfile(filepath=str(master(name)))
    return bpy.context.scene


def cycles(scene, samples, threshold=.012, denoise=True):
    scene.render.engine = 'CYCLES'
    devices = bpy.context.preferences.addons['cycles'].preferences
    devices.compute_device_type = 'METAL'
    devices.get_devices()
    for device in devices.devices:
        device.use = device.type == 'METAL'
    c = scene.cycles
    c.device = 'GPU'
    c.samples, c.seed = samples, 7
    c.use_adaptive_sampling, c.adaptive_threshold = True, threshold
    c.use_light_tree = True
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 10, 6, 6
    c.transparent_max_bounces, c.transmission_bounces = 12, 8
    c.sample_clamp_indirect, c.blur_glossy = 4, .5
    c.caustics_reflective = c.caustics_refractive = False
    c.use_denoising = denoise
    if denoise:
        c.denoiser = 'OPENIMAGEDENOISE'
        c.denoising_input_passes, c.denoising_prefilter = 'RGB_ALBEDO_NORMAL', 'ACCURATE'
        c.denoising_quality, c.denoising_use_gpu = 'HIGH', True


def light(name):
    """day — всё, evening — только ленты (решение владельца), lamps и strips — группы по отдельности."""
    lamps, strips = name in ('day', 'lamps'), name in ('day', 'evening', 'strips')
    count = {'lamps': 0, 'strips': 0}
    for obj in bpy.data.objects:
        if obj.type == 'LIGHT':
            obj.hide_render = not (lamps if obj.lightgroup == 'lamps' else strips)
            count[obj.lightgroup] += 1
    if count != {'lamps': 4, 'strips': 12}:
        raise RuntimeError(f'источники света: {count}')
    # Выключенное стекло светильника не чёрное: это матовая молочная поверхность.
    bpy.data.materials['Стекло светильника'].node_tree.nodes['Включён'].inputs[0].default_value = float(lamps)


def develop(scene, name, exposure=0):
    """Проявка: AgX, экспозиция и баланс белого для дня или вечера."""
    looks = json.loads(scene['проявка'])
    chosen = looks.get(name, looks['day'])
    view = scene.view_settings
    view.view_transform = 'AgX'
    view.look, view.exposure = chosen['look'], chosen['exposure'] + exposure
    view.use_white_balance = 'white' in chosen
    if 'white' in chosen:
        view.white_balance_temperature, view.white_balance_tint = chosen['white'], 10


def to_blender(v):
    return Vector((v[0], -v[2], v[1]))


def camera_at(position, forward, up=(0, 1, 0)):
    f, u = to_blender(forward).normalized(), to_blender(up)
    matrix = Matrix((f.cross(u), u, -f)).transposed().to_4x4()
    matrix.translation = to_blender(position)
    return matrix


def camera(scene, name='Камера'):
    obj = bpy.data.objects.get(name)
    if not obj:
        obj = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        scene.collection.objects.link(obj)
    scene.camera = obj
    obj.data.clip_start, obj.data.clip_end = .01, 30
    return obj


def aim(scene, view, width=None):
    """Ровная камера: взгляд вверх или вниз даёт только сдвиг кадра."""
    obj = camera(scene)
    (x, y, z), (tx, ty, tz) = view['at'], view['to']
    ahead = Vector((tx - x, 0, tz - z))
    obj.matrix_world = camera_at((x, y, z), ahead)
    data = obj.data
    data.type, data.sensor_fit = 'PERSP', 'HORIZONTAL'
    data.angle = 2 * math.atan(view['half'])
    data.shift_y = view.get('shift', (ty - y) / ahead.length) / (2 * view['half'])
    data.clip_start = view.get('near', .02)
    w, h = view['size']
    scene.render.resolution_x = width or w
    scene.render.resolution_y = round((width or w) * h / w)
    scene.render.resolution_percentage = 100


def file_format(scene, exr=False, depth='8'):
    s = scene.render.image_settings
    if exr:
        s.file_format, s.color_depth, s.exr_codec = 'OPEN_EXR', '16', 'ZIP'
    else:
        s.file_format, s.color_mode, s.color_depth = 'PNG', 'RGB', depth
    scene.render.dither_intensity = 1 if depth == '8' and not exr else 0


def render_to(scene, path):
    """Пишет во временный файл и переименовывает: оборванный кадр не примут за готовый."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name('part-' + path.name)
    scene.render.filepath = str(part)
    scene.render.use_file_extension = False
    bpy.ops.render.render(write_still=True)
    part.replace(path)


def arguments():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

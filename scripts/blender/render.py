"""Кадры комнаты в Cycles, из корня проекта:

/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/blender/render.py -- vanity,shower --width 700

Без --fresh берётся замороженная сцена .preview/blender/bathroom-master.blend, с --fresh сцена
собирается из GLB. Ракурсы перечислены в VIEWS. --light day,evening; --crop x0,y0,x1,y1 — часть
кадра (доли, верх — 0); --skip пропускает готовые файлы. Папка вывода — .preview/blender/.
"""
import argparse
import json
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import room

p = argparse.ArgumentParser()
p.add_argument('views')
p.add_argument('--room', default='bathroom')
p.add_argument('--fresh', action='store_true')
p.add_argument('--light', default='day')
p.add_argument('--width', type=int, help='по умолчанию чистовой размер ракурса')
p.add_argument('--samples', type=int, default=160)
p.add_argument('--threshold', type=float, default=.02)
p.add_argument('--exposure', type=float, default=0)
p.add_argument('--white', type=float)
p.add_argument('--crop')
p.add_argument('--out', default='.')
p.add_argument('--prefix', default='')
p.add_argument('--skip', action='store_true')
a = p.parse_args(room.arguments())

scene = room.load(a.room, a.fresh)
views = json.loads(scene['ракурсы'])
room.cycles(scene, a.samples, a.threshold)
room.file_format(scene)
scene.render.use_persistent_data = True
if a.crop:
    x0, y0, x1, y1 = map(float, a.crop.split(','))
    scene.render.use_border = scene.render.use_crop_to_border = True
    scene.render.border_min_x, scene.render.border_max_x = x0, x1
    scene.render.border_min_y, scene.render.border_max_y = 1 - y1, 1 - y0
for light in a.light.split(','):
    room.light(light)
    room.develop(scene, light, a.exposure)
    if a.white:
        scene.view_settings.use_white_balance, scene.view_settings.white_balance_temperature = True, a.white
    for name in views if a.views == 'all' else a.views.split(','):
        path = room.OUT / a.out / f'{a.prefix}{name}{"" if light == "day" else "-" + light}.png'
        if a.skip and path.exists():
            continue
        room.aim(scene, views[name], a.width)
        start = time.time()
        room.render_to(scene, path)
        print(f'Кадр {name} {light}: {time.time() - start:.0f} с, {path.relative_to(room.ROOT)}', flush=True)

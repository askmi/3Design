"""Панорама 360° из точки комнаты: шесть граней равномерной проекции (EAC), для режима «Реализм».
Blender -b --factory-startup -P scripts/blender/pano.py -- --station centre,basin --light day,evening --size 2048
Свет: day, evening или группы lamps и strips. --exr пишет линейный свет без проявки.
Файлы: <out>/<точка>/<свет>/<грань>.png, готовые пропускаются."""
import argparse
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import room

p = argparse.ArgumentParser()
p.add_argument('--room', default='bathroom')
p.add_argument('--station', default='centre')
p.add_argument('--light', default='day')
p.add_argument('--size', type=int, default=2048)
p.add_argument('--samples', type=int, default=128)
p.add_argument('--threshold', type=float, default=.012)
p.add_argument('--faces', default=','.join(room.FACES))
p.add_argument('--out', default='.preview/realism/final')
p.add_argument('--exr', action='store_true')
a = p.parse_args(room.arguments())

scene = room.load(a.room)
room.cycles(scene, a.samples, a.threshold)
room.file_format(scene, exr=a.exr, depth='16')
camera = room.camera(scene, 'Панорама')
camera.data.type, camera.data.panorama_type = 'PANO', 'EQUIANGULAR_CUBEMAP_FACE'
scene.render.resolution_x = scene.render.resolution_y = a.size
scene.render.resolution_percentage = 100
scene.render.use_persistent_data = True
for light in a.light.split(','):
    room.light(light)
    room.develop(scene, light)
    for station in a.station.split(','):
        for face in a.faces.split(','):
            path = room.ROOT / a.out / station / light / f'{face}.{"exr" if a.exr else "png"}'
            if path.exists():
                continue
            camera.matrix_world = room.camera_at(room.STATIONS[station], *room.FACES[face])
            start = time.time()
            room.render_to(scene, path)
            print(f'Грань {station} {light} {face}: {time.time() - start:.0f} с, {path.relative_to(room.ROOT)}', flush=True)

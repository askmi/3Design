"""Замораживает сцену: собирает её из GLB и сохраняет в .preview/blender/<комната>-master.blend.
Все картинки, ракурсы и проявка внутри файла, дальше всё считается только из него.
Blender -b --factory-startup -P scripts/blender/freeze.py -- bathroom"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
import room

name = (room.arguments() or ['bathroom'])[0]
scene = room.load(name, fresh=True)
room.cycles(scene, 200)
room.light('day')
room.develop(scene, 'day')
for image in bpy.data.images:
    if image.type != 'RENDER_RESULT' and not image.packed_file and image.users:
        image.pack()
loose = [i.name for i in bpy.data.images if i.users and i.type != 'RENDER_RESULT' and not i.packed_file]
if loose:
    raise RuntimeError(f'картинки вне файла: {loose}')
path = room.master(name)
path.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
print(f'Сцена заморожена: {path.relative_to(room.ROOT)}, {path.stat().st_size / 1e6:.0f} МБ, картинок {len(bpy.data.images)}', flush=True)

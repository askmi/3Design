"""Чистка запечённого света: OIDN RTLightmap, заливка мест внутри стен, поля. Запускает bake.py.
clean.py atlas <папка> <группа> | volume <папка> nx ny nz | check <папка>
Массивы .npy идут снизу вверх, файлы EXR — сверху вниз, как принято."""
import sys
from pathlib import Path

import numpy as np
import OpenImageIO as oiio

INSIDE = .12   # доля изнанки вокруг точки, с которой свет считается ошибочным


def denoise(image, device):
    import pyoidn as d
    h, w = image.shape[:2]
    image = np.ascontiguousarray(image.astype(np.float32))
    source, target = d.Buffer(device, image.nbytes), d.Buffer(device, image.nbytes)
    source.write(0, image.nbytes, image)
    f = d.Filter(device, d.OIDN_FILTER_TYPE_RT_LIGHTMAP)
    f.set_image(d.OIDN_IMAGE_COLOR, source, d.OIDN_FORMAT_FLOAT3, w, h)
    f.set_image(d.OIDN_IMAGE_OUTPUT, target, d.OIDN_FORMAT_FLOAT3, w, h)
    f.commit()
    f.execute()
    if device.get_error():
        raise RuntimeError(device.get_error())
    out = np.empty_like(image)
    target.read(0, image.nbytes, out)
    return out


def save(path, image, kind='half'):
    image = np.ascontiguousarray(image[::-1].astype(np.float32))
    spec = oiio.ImageSpec(image.shape[1], image.shape[0], 3, kind)
    spec.attribute('compression', 'zip')
    out = oiio.ImageOutput.create(str(path))
    if not out or not out.open(str(path), spec) or not out.write_image(image) or not out.close():
        raise RuntimeError(f'не записан {path}')


def grow(image, good, axes=2):
    """Заполняет пустые места средним соседей, слой за слоем."""
    image, good = np.where(good[..., None], image, 0), good.copy()
    while good.any() and not good.all():
        total, count = np.zeros_like(image), np.zeros(good.shape, np.float32)
        for way in np.ndindex(*(3,) * axes):
            shift = [w - 1 for w in way]
            if not any(shift):
                continue
            to = tuple(slice(max(s, 0), None if s >= 0 else s) for s in shift)
            of = tuple(slice(max(-s, 0), None if s <= 0 else -s) for s in shift)
            weight = 1 / sum(map(abs, shift))
            total[to] += image[of] * weight
            count[to] += good[of] * weight
        new = ~good & (count > 0)
        image[new] = total[new] / count[new][:, None]
        good |= new
    return image


def per_chart(image, good, rects, pad):
    out = np.where(good[..., None], image, 0)
    size = len(image)
    for x, y, w, h in rects:
        at = np.s_[max(y - pad, 0):min(y + h + pad, size), max(x - pad, 0):min(x + w + pad, size)]
        if good[at].any():
            out[at] = grow(image[at], good[at])
    return out


def atlas(folder, group):
    raw, inside = np.load(folder / f'raw-{group}.npy'), np.load(folder / 'inside.npy')
    work = np.load(folder / 'work.npz')
    rects, seen = work['rects'], work['visible']
    baked = raw[..., 0] >= 0
    good = baked & (inside < INSIDE)
    pad = 4
    filled = per_chart(raw, good, rects, pad)
    # Скрытые куски целиком внутри коробок: берём то, что запеклось.
    lost = 0
    for (x, y, w, h), visible in zip(rects, seen):
        at = np.s_[y:y + h, x:x + w]
        if not good[at].any():
            lost += visible
            filled[at] = np.maximum(raw[at], 0)
    # Каждый кусок чистится отдельно с отражённым полем: соседи по атласу не подсвечивают его края.
    import pyoidn as d
    smooth, edge = filled.copy(), 24
    with d.Device(d.OIDN_DEVICE_TYPE_CPU) as device:
        device.commit()
        for (x, y, w, h), visible in zip(rects, seen):
            at = np.s_[y:y + h, x:x + w]
            if visible and good[at].any():
                part = np.pad(filled[at], ((edge, edge), (edge, edge), (0, 0)), 'symmetric')
                smooth[at] = np.maximum(denoise(part, device), 0)[edge:-edge, edge:-edge]
    done = per_chart(smooth, good, rects, pad)
    save(folder / f'{group}.exr', done)
    noise = np.abs(done - raw)[good].mean() / raw[good].mean()
    print(f'Свет {group}: покрыто {baked.mean():.0%}, залито внутри стен {(baked & ~good).sum() / baked.sum():.1%}, '
          f'видимых кусков без света {lost}, среднее {raw[good].mean():.4f}, наибольшее {done.max():.3f}, правка очистки {noise:.1%}', flush=True)


def volume(folder, nx, ny, nz):
    shape = (nz, ny, 6, nx)
    inside = np.load(folder / 'volume-inside.npy').reshape(shape).mean(2)
    raw = {g: np.load(folder / f'volume-raw-{g}.npy').reshape(*shape, 3) for g in ('lamps', 'strips')}
    total = sum(r.mean((2, 4)) for r in raw.values())
    good = (inside < .2) & (total > .03 * np.median(total[inside < .2]))
    for group, r in raw.items():
        out = np.stack([grow(np.maximum(r[:, :, side], 0), good, 3) for side in range(6)], 2)
        save(folder / f'volume-{group}.exr', out.reshape(nz * ny, 6 * nx, 3))
    print(f'Свет в объёме: точек {good.size}, в воздухе {good.mean():.0%}, остальные заполнены соседями', flush=True)


def check(folder):
    def read(path):
        source, found = oiio.ImageInput.open(str(path)), {}
        while True:
            part, spec = source.current_subimage(), source.spec()
            found[spec.getattribute('name').split('.')[-1]] = source.read_image(part, 0, 0, spec.nchannels, 'float')
            if not source.seek_subimage(part + 1, 0):
                break
        layer = lambda title, channels: found[title][..., :len(channels)]
        return layer
    from PIL import Image
    rows = []
    for view in ('vanity', 'shower'):
        for group in ('lamps', 'strips'):
            real, ours = (read(folder / f'check-{view}-{group}-{k}.exr') for k in ('cycles', 'map'))
            truth = real('Diffuse Direct', 'RGB') + real('Diffuse Indirect', 'RGB')
            got = ours('Combined', 'RGB')
            a, b = real('Position', 'XYZ'), ours('Position', 'XYZ')
            normal, normal2 = real('Normal', 'XYZ'), ours('Normal', 'XYZ')
            color = real('Diffuse Color', 'RGB')
            same = (np.linalg.norm(a - b, axis=-1) < .004) & (truth.sum(-1) > 1e-5) & ((normal * normal2).sum(-1) > .9)
            luma = lambda c: c @ np.array([.2126, .7152, .0722])
            t, g = luma(truth), luma(got)

            def blocks(values, step=10):
                h, w = (n // step * step for n in values.shape)
                return values[:h, :w].reshape(h // step, step, w // step, step).sum((1, 3))

            def spread(part):
                full = blocks(part.astype(float)) > 90
                error = np.abs(blocks(g * part)[full] / blocks(t * part)[full] - 1)
                return f'(клетка 10 px: обычно {np.median(error):.1%}, 95 % клеток до {np.percentile(error, 95):.0%})'
            line = []
            for name, where in (('пол', normal2[..., 2] > .9), ('потолок', normal2[..., 2] < -.9), ('стены', np.abs(normal2[..., 2]) < .1)):
                part = same & where
                if part.sum() > 500:
                    line.append(f'{name} {g[part].sum() / t[part].sum() - 1:+.1%} {spread(part)}')
            print(f'Проверка {view} {group}:', ', '.join(line), flush=True)
            scale = .5 / np.percentile(t[same], 80)
            tone = lambda c: (np.clip(c * scale, 0, 1) ** (1 / 2.2) * 255).astype('uint8')
            error = np.where(same[..., None], .5 + (g / np.maximum(t, 1e-5) - 1)[..., None] * 2.5, 1)
            rows.append(np.concatenate([tone(truth), tone(got), (np.clip(np.repeat(error, 3, -1), 0, 1) * 255).astype('uint8')], 1))
    for view, pair in (('vanity', rows[:2]), ('shower', rows[2:])):
        Image.fromarray(np.concatenate(pair, 1)).save(folder / f'check-{view}.png')


mode, folder, *rest = sys.argv[1:]
{'atlas': atlas, 'volume': volume, 'check': check}[mode](Path(folder), *(int(r) if r.isdigit() else r for r in rest))

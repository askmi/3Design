"""Текстуры коридора из фото: .preview/realism/.venv/bin/python scripts/hall-textures.py
maple.jpg — восемь разных досок Bergen Maple 200 × 1200 мм, волокно вдоль v. Рисунок с заводских снимков, тон с образца из магазина.
loom.jpg — 1200 × 1200 мм Loom Natural, нити вдоль u. Образец владельца, выровнены перспектива и свет, без ценника.
view.jpg — вид из окон, кадр scripts/blender/view.py. Без этого кадра в .preview/hall/ прежний файл остаётся."""
import os

import numpy as np
from PIL import Image

REF, OUT = 'references/', 'assets/textures/hallway/'
rng = np.random.default_rng(74)


def read(path):
    v = np.asarray(Image.open(path).convert('RGB'), float) / 255
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


def write(name, v, quality=86):
    v = np.clip(v, 0, 1)
    v = np.where(v <= .0031308, 12.92 * v, 1.055 * v ** (1 / 2.4) - .055)
    Image.fromarray(np.uint8(v * 255 + .5)).save(OUT + name, quality=quality, subsampling=0, optimize=True)


def size(v, w, h):
    return np.stack([np.asarray(Image.fromarray(np.float32(v[..., c])).resize((w, h), Image.BICUBIC)) for c in range(v.shape[2])], 2)


def blur(v, sx, sy):
    """Размытие по Гауссу с отражением у края."""
    for axis, s in ((1, sx), (0, sy)):
        if s <= 0:
            continue
        r = int(min(3 * s, v.shape[axis] - 1))
        k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2)
        k /= k.sum()
        pad = [(0, 0)] * v.ndim
        pad[axis] = (r, r)
        p = np.moveaxis(np.pad(v, pad, mode='reflect'), axis, 0)
        n = p.shape[0]
        f = np.fft.rfft(p, 2 * n, axis=0) * np.fft.rfft(k, 2 * n).reshape(-1, *[1] * (v.ndim - 1))
        v = np.moveaxis(np.fft.irfft(f, 2 * n, axis=0)[2 * r:n], 0, axis)
    return v


def rectify(photo, corners, w, h):
    """Прямоугольник w × h из четырёхугольника фото: лево-верх, право-верх, право-низ, лево-низ."""
    a, b = [], []
    for (u, v), (x, y) in zip(((0, 0), (w, 0), (w, h), (0, h)), corners):
        a += [[u, v, 1, 0, 0, 0, -u * x, -v * x], [0, 0, 0, u, v, 1, -u * y, -v * y]]
        b += [x, y]
    m = np.append(np.linalg.solve(np.array(a, float), np.array(b, float)), 1).reshape(3, 3)
    u, v = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5)
    x, y, k = np.tensordot(m, np.stack([u, v, np.ones_like(u)]), 1)
    x, y = x / k - .5, y / k - .5
    i, j = np.int32(np.floor(x)), np.int32(np.floor(y))
    s, t = (x - i)[..., None], (y - j)[..., None]
    return (photo[j, i] * (1 - s) + photo[j, i + 1] * s) * (1 - t) + (photo[j + 1, i] * (1 - s) + photo[j + 1, i + 1] * s) * t


def cross(p, q):
    """Точка пересечения прямых (точка, точка)."""
    line = lambda a, b: np.cross([*a, 1], [*b, 1])
    x = np.cross(line(*p), line(*q))
    return x[:2] / x[2]


def spread(source, length, overlap):
    """Продлевает картинку вдоль оси 1: куски с разных мест, стыки с плавным переходом."""
    out, n = source.copy(), source.shape[1]
    while out.shape[1] < length:
        w = int(n * rng.uniform(.72, .98))
        start = rng.integers(0, n - w + 1)
        piece = source[:, start:start + w]
        if rng.random() < .5:
            piece = piece[:, ::-1]
        t = np.linspace(0, 1, overlap)[None, :, None]
        t = t * t * (3 - 2 * t)
        seam = out[:, -overlap:] * (1 - t) + piece[:, :overlap] * t
        out = np.concatenate([out[:, :-overlap], seam, piece[:, overlap:]], 1)
    return out[:, :length]


def loom():
    photo, n = read(REF + 'materials/keratile-loom-natural-store-sample.png'), 2048
    far, down = np.array([5300., 461]), np.array([347., 2550])
    left, right, top, bottom = (322, 262), (935, 280), (330, 262), (330, 1215)
    corners = [cross((a, down), (b, far)) for a, b in ((left, top), (right, top), (right, bottom), (left, bottom))]
    # Ценник 90 мм шириной занимает 205 точек: в кадре примерно 270 × 480 мм плитки.
    scale = n / 1200
    piece = rectify(photo, corners, round(270 * scale), round(480 * scale))
    piece = piece / blur(piece.mean(2, keepdims=True), 120, 120)     # свет магазина уходит, рисунок остаётся
    piece = piece * piece.shape[0] * piece.shape[1] / piece.sum((0, 1))
    rows = piece
    for more in (piece[::-1], piece[int(.2 * len(piece)):]):                                               # вниз: нити скрывают стык
        k, t = 26, np.linspace(0, 1, 26)[:, None, None]
        rows = np.concatenate([rows[:-k], rows[-k:] * (1 - t) + more[:k] * t, more[k:]], 0)
    full = spread(rows[:n], n + 160, 160)
    t = np.linspace(0, 1, 160)[None, :, None]
    full[:, :160] = full[:, n:n + 160] * (1 - t) + full[:, :160] * t     # край встречается с краем
    full = full[:, :n]
    full /= full.mean((0, 1))
    write('loom.jpg', TONE_LOOM * full, 82)
    print('loom', piece.shape, full.std())


# Целые доски на заводских интерьерах: углы лицевой стороны от левого верхнего по часовой стрелке. Повторы одной доски на снимках не взяты.
PLANKS = {
    'factory-room-tv': [
        [(1389, 1126), (2855, 1774), (2716, 1968), (1213, 1264)],
        [(1613.6, 1456.9), (3252.4, 2267.2), (3134.7, 2466.8), (1435.5, 1620.8)],
        [(1880.8, 1848.7), (3779.4, 2792.7), (3656.5, 3067), (1697.4, 2042.9)],
        [(683.9, 1519.3), (2201.4, 2320.7), (2012.6, 2559.4), (470.2, 1686.7)],
        [(872.7, 1923.6), (2591.4, 2899.6), (2422, 3197), (641.2, 2124.8)]],
    'factory-room-kitchen': [
        [(1526.7, 2729.6), (3793.7, 2886.9), (3867.8, 3040.5), (1419.4, 2848)],
        [(370.1, 2916.5), (2818.4, 3116.4), (2812.9, 3294), (138.8, 3068.2)]],
}
FIX = {('factory-room-tv', 1): (0, -58, 0, 0), ('factory-room-tv', 2): (0, 0, 11, 0), ('factory-room-kitchen', 0): (0, 0, -10, 0), ('factory-room-kitchen', 1): (0, 0, 23, 0)}


def seam(v, along, near):
    """Прямая тёмного шва у ожидаемого места: коэффициенты k, b."""
    v = v if along else v.T
    at, where = [], []
    for start in range(60, v.shape[1] - 60, 24):
        strip = v[max(0, near - 16):near + 17, start:start + 24].mean(1)
        if np.isfinite(strip).all() and strip.min() < np.median(strip) * .82:
            at.append(start + 12)
            where.append(max(0, near - 16) + int(strip.argmin()))
    at, where = np.array(at, float), np.array(where, float)
    if len(at) < 4:
        return 0., float(near)
    k, b = 0., float(np.median(where))
    for reach in (9, 5, 3):
        ok = abs(where - k * at - b) < reach
        if ok.sum() > 3:
            k, b = np.polyfit(at[ok], where[ok], 1)
    return k, b


def straighten(photo, corners, shift, w, h):
    """Доска w × h без швов: углы уточнены по тёмным линиям швов, обрезанное краем кадра закрыто куском той же доски."""
    m = 40

    def shoot(target, width, height):
        rows = []
        for (x, y), (u, v) in zip(target, corners):
            rows += [[x, y, 1, 0, 0, 0, -u * x, -u * y, -u], [0, 0, 0, x, y, 1, -v * x, -v * y, -v]]
        q = np.linalg.svd(np.array(rows, float))[2][-1].reshape(3, 3)
        x, y = np.meshgrid(np.arange(width) + .5, np.arange(height) + .5)
        d = q[2, 0] * x + q[2, 1] * y + q[2, 2]
        x, y = (q[0, 0] * x + q[0, 1] * y + q[0, 2]) / d - .5, (q[1, 0] * x + q[1, 1] * y + q[1, 2]) / d - .5
        out = (x < 1) | (y < 1) | (x > photo.shape[1] - 3) | (y > photo.shape[0] - 3)
        x, y = np.clip(x, 0, photo.shape[1] - 2), np.clip(y, 0, photo.shape[0] - 2)
        i, j = np.int32(x), np.int32(y)
        s, t = (x - i)[..., None], (y - j)[..., None]
        v = (photo[j, i] * (1 - s) + photo[j, i + 1] * s) * (1 - t) + (photo[j + 1, i] * (1 - s) + photo[j + 1, i + 1] * s) * t
        v[out] = np.nan
        return v

    # Второй проход поправляет первый: углы ставятся туда, где на самом деле пересекаются швы.
    target = np.array([(m, m), (m + w, m), (m + w, m + h), (m, m + h)], float)
    start = target.copy()
    start[:, 1] -= shift
    for _ in range(2):
        gray = shoot(start, w + 2 * m, h + 2 * m).mean(2)
        top, bottom = seam(gray, True, m), seam(gray, True, m + h)
        left, right = seam(gray, False, m), seam(gray, False, m + w)
        meet = lambda row, column: ((column[0] * row[1] + column[1]) / (1 - column[0] * row[0]), (row[0] * column[1] + row[1]) / (1 - column[0] * row[0]))
        found = np.array([meet(top, left), meet(top, right), meet(bottom, right), meet(bottom, left)])
        # найденные углы переносятся в кадр камеры и становятся новыми
        rows = []
        for (x, y), (u, v) in zip(start, corners):
            rows += [[x, y, 1, 0, 0, 0, -u * x, -u * y, -u], [0, 0, 0, x, y, 1, -v * x, -v * y, -v]]
        q = np.linalg.svd(np.array(rows, float))[2][-1].reshape(3, 3)
        corners = [(q @ [x, y, 1])[:2] / (q @ [x, y, 1])[2] for x, y in found]
        start = target
    return shoot(target, w + 2 * m, h + 2 * m)[m + 5:m + h - 5, m + 5:m + w - 5]


def patch(v, bad, step):
    """Закрывает маску куском той же доски левее, граница мягкая."""
    source = np.roll(v, step, 1)
    soft = np.clip(blur(np.float64(bad)[..., None], 14, 5) * 2.2, 0, 1)
    soft[bad] = 1
    return np.where(np.isfinite(v), v, 0) * (1 - soft) + np.nan_to_num(source) * soft


def maple():
    """Восемь разных досок: заводское лицо и семь с заводских интерьеров, тон образца из магазина."""
    w, h = 1920, 320
    name = REF + 'materials/ecoceramic-bergen-maple-074-'
    boards = [read(name + 'factory-face.jpg')[6:-6, 6:-6]]
    for file, places in PLANKS.items():
        photo = read(name + file + '.jpg')
        for k, corners in enumerate(places):
            v = straighten(photo, corners, np.array(FIX.get((file, k), (0, 0, 0, 0)), float), w, h)
            bad = ~np.isfinite(v).all(2)
            if (file, k) == ('factory-room-tv', 1):    # ножка стола
                bad[:62, -85:] = True
            if bad.any():
                grown = blur(np.float64(bad)[..., None], 4, 4)[..., 0] > .02
                v = patch(np.where(grown[..., None], np.nan, v), grown, 640)
            boards.append(v)
    store = read(name + 'store-sample.png')
    grain = store[760:1270, 230:930]                    # мелкие бороздки образца, 4,2 точки на мм
    grain = size(grain / blur(grain, 9, 60), round(700 / 4.2 * 1.6), round(510 / 4.2 * 1.6))
    out = []
    for k, v in enumerate(boards):
        v = np.clip(size(v, w, h), .02, 1)
        light = blur(v.mean(2, keepdims=True), 330, 120)  # свет съёмки
        v = v / light
        v /= v.mean((0, 1))
        fine = spread(spread(grain, h, 30).transpose(1, 0, 2), w, 40)
        v = v * (1 + (fine.mean(2, keepdims=True) - 1) * (.75 if k > 5 else .4))
        # Контраст рисунка 1–40 мм как у плитки владельца: 0,09 на дневных фото, 0,115 на образце. Берём 0,13: в кадре рисунок смягчает свет.
        gray = v.mean(2, keepdims=True)
        v = np.exp(np.log(v) * .13 / np.log(blur(gray, 1.1, 1.1) / blur(gray, 32, 32)).std())
        v *= (1 + [.0, -.03, .02, -.01, .03, -.02, .025, -.015][k]) / v.mean((0, 1))
        out.append(np.rot90(v))
    out = np.concatenate(out, 1)
    write('maple.jpg', TONE_MAPLE * out, 84)
    print('maple', out.shape, out.std())


def tone(path, tile, paper):
    """Альбедо: плитка против белой бумаги ценника на том же фото."""
    photo = read(path)
    cut = lambda b: np.median(photo[b[1]:b[3], b[0]:b[2]].reshape(-1, 3), 0)
    return cut(tile) / np.percentile(photo[paper[1]:paper[3], paper[0]:paper[2]].reshape(-1, 3), 80, axis=0) * .86


def view():
    """Вид из окон: панорама scripts/blender/view.py, 126° × (-80…45°). Края сведены на 6°, поэтому 120° повторяются без шва.
    Полоса у горизонта резкая, низ и верх сжаты: туда смотрят редко. Высоты строк знает backdrop() в hallway.js."""
    source = '.preview/hall/view.png'
    if not os.path.exists(source):
        return
    photo = Image.open(source).convert('RGB')
    w, h = photo.size
    pixels, lap, turn = np.asarray(photo, float), round(w * 6 / 126), round(w * 120 / 126)
    k = np.linspace(0, 1, lap)[None, :, None]
    flat = pixels[:, :turn].copy()
    flat[:, :lap] = flat[:, :lap] * k + pixels[:, turn:turn + lap] * (1 - k)
    flat, rows = Image.fromarray(flat.round().astype('uint8')), []
    for high, low, tall in ((45, 25, 192), (25, -28, 1792), (-28, -80, 576)):
        rows.append(np.asarray(flat.resize((4096, tall), Image.LANCZOS, (0, h * (45 - high) / 125, turn, h * (45 - low) / 125))))
    Image.fromarray(np.concatenate(rows)).save(OUT + 'view.jpg', quality=78, optimize=True, progressive=True)


TONE_LOOM = tone(REF + 'materials/keratile-loom-natural-store-sample.png', (330, 280, 520, 480), (110, 340, 300, 480)) * (1.06, 1.0, .96)     # между образцом и рендером владельца: светлее и теплее, без оливкового
linear = lambda *v: np.where(np.array(v) / 255 <= .04045, np.array(v) / 255 / 12.92, ((np.array(v) / 255 + .055) / 1.055) ** 2.4)
TONE_MAPLE = linear(193, 179, 163) / linear(235) * .86 * (.71, .68, .645)     # образец из магазина рядом с белой этикеткой 235, темнее: владелец хочет пол чуть темнее стен, как на factory-room-tv
print('альбедо loom, maple', TONE_LOOM, TONE_MAPLE)
loom()
maple()
view()

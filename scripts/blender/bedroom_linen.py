"""Мелкие заломы льна: бесшовная карта нормалей 1,2 × 1,2 м.

    /Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 scripts/blender/bedroom_linen.py
Каждый залом — короткая кривая с крутым гребнем и пологим скатом. Итог .preview/bedroom/work/linen-normal.raw, пакует scripts/bedroom.mjs.
"""
import numpy as np
N, SIZE = 1024, 1.2; px = SIZE / N; g = np.random.default_rng(5); h = np.zeros((N, N), np.float32)


def crease(x, y, a, long, bend, wide, high):
    r = int((long / 2 + wide * 5) / px) + 2; k = np.arange(-r, r + 1); u, v = np.meshgrid(k * px, k * px); c, s = np.cos(a), np.sin(a)
    t = (u * c + v * s) / long + .5; d = -u * s + v * c - bend * long * np.sin(np.pi * np.clip(t, 0, 1)); end = np.sin(np.pi * np.clip(t, 0, 1)) ** .7
    w = np.where(d > 0, wide, wide * 2.6) * (.45 + .55 * end); i, j = (int(y / px) + k) % N, (int(x / px) + k) % N
    h[np.ix_(i, j)] += high * end * (np.exp(-np.abs(d / w) ** 2) - .4 * np.exp(-((d - wide * 2) / wide / 1.3) ** 2))


# Крупные заломы тянут за собой мелкие: две трети стоят веером у чужих концов.
ends = []
for k in range(230):
    big = k < 80
    if big or g.random() < .3: x, y, a = g.uniform(0, SIZE), g.uniform(0, SIZE), g.normal(0, .75)
    else: x, y, a = ends[g.integers(len(ends))]; a += g.choice([-1, 1]) * g.uniform(.25, .8)
    long = g.uniform(.12, .32) if big else g.uniform(.02, .11); wide = g.uniform(.011, .020) if big else g.uniform(.006, .011)
    # Начало в точке x, y.
    crease(x + np.cos(a) * long / 2, y + np.sin(a) * long / 2, a, long, g.uniform(-.12, .12), wide, wide * g.uniform(.16, .30))
    ends += [(x + np.cos(a) * long * .95, y + np.sin(a) * long * .95, a), (x, y, a + np.pi)]
gy, gx = [(np.roll(h, -1, i) - np.roll(h, 1, i)) / (2 * px) for i in (0, 1)]
n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
print('уклон', np.percentile(np.hypot(gx, gy), [50, 90, 99]))
np.clip(n * 127.5 + 128, 0, 255).astype(np.uint8).tofile(__file__.rsplit('/scripts/', 1)[0] + '/.preview/bedroom/work/linen-normal.raw')

"""Рельеф панно спальни «Солнце». Карта высот -> нормали, затенение, скользящий свет двух лент, сетка.

    /Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 scripts/blender/bedroom_relief.py sun [точек на метр]

Считает numpy из поставки Blender, сам Blender не нужен. Итог — .preview/bedroom/work/<имя>-*.raw, пакует scripts/bedroom.mjs.
Рисунок свой. Радиусы поясов и число валиков сняты с sun-relief-example в полярных координатах: 1 точка снимка = 2,1 мм. Круг полный, как на bedroom-bed-sun-relief-v1.
"""
import json, sys, time
import numpy as np

NAME = sys.argv[1]; PPM = int(sys.argv[2]) if len(sys.argv) > 2 else 2275.6   # 4096 точек на 1,80 м
W, H = 1.80, 1.65
OUT = __file__.rsplit('/scripts/', 1)[0] + '/.preview/bedroom/work/'
nx, ny = round(W * PPM), round(H * PPM)
x, y = np.meshgrid((np.arange(nx, dtype=np.float32) + .5) / nx * W - W / 2, H / 2 - (np.arange(ny, dtype=np.float32) + .5) / ny * H)
rng = np.random.default_rng(12)
start = time.time()


def noise(u, v, seed=0):
    """Плавный шум −1…1, шаг решётки 1."""
    n = 256; g = np.random.default_rng(seed).uniform(-1, 1, (n, n)).astype(np.float32)
    i, j = np.floor(u).astype(int), np.floor(v).astype(int); f, k = u - i, v - j
    f = f * f * f * (f * (f * 6 - 15) + 10); k = k * k * k * (k * (k * 6 - 15) + 10); a, b, c, d = i % n, (i + 1) % n, j % n, (j + 1) % n
    return (g[a, c] * (1 - f) + g[b, c] * f) * (1 - k) + (g[a, d] * (1 - f) + g[b, d] * f) * k


def fbm(u, v, octaves=5, seed=0, gain=.5):
    s, a, t = 0, 1, 0
    for o in range(octaves): s = s + a * noise(u * 2 ** o + 17.3 * o, v * 2 ** o + 9.1 * o, seed + o); t += a; a *= gain
    return s / t


step = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


K = .0021   # метров в точке образца
TAU = 2 * np.pi


def sun():
    """Каждый валик лежит между двумя своими границами: ширина, высота, изгиб, складки и концы у всех разные, как у глины под рукой."""
    # Окружности чуть гуляют, но пояса остаются соосными.
    u, v = x + .0035 * fbm(x * 4, y * 4, 3, 1), y + .0035 * fbm(x * 4, y * 4, 3, 7)
    r = np.hypot(u, v); a = np.arctan2(v, u) % TAU
    h = np.zeros_like(x); grain = np.zeros_like(x)

    def cells(n, seed, spread):
        """Границы n валиков по кругу, доли оборота: 0…1, ширины разные."""
        g = np.random.default_rng(seed); w = np.exp(np.clip(g.normal(0, spread, n), -1.5 * spread, 1.35 * spread)); e = np.concatenate([[0], np.cumsum(w)]); return e / e[-1], g

    def logs(r0, r1, n, high, seed, *, spread=.24, floor=.0, cap=.55, bend=.0, ragged=.004, folds=.5, dots=0., snags=0., gap=.0028, lip=.0, step_=.0018):
        """Пояс валиков от r0 до r1. floor — уровень дна, high — высота над ним."""
        ok = (r > r0 - .006) & (r < r1 + .006); R, A = r[ok], a[ok]; edge, g = cells(n, seed, spread)
        # Границы изгибаются вдоль радиуса: соседние валики теснят друг друга.
        t = (A / TAU + (seed * .137) % 1 + bend / n * noise(A / TAU * n * .37, (R - r0) * 9, seed) + .07 / n * noise(A / TAU * n * .9 + 40, R * 38, seed + 1)) % 1
        k = np.clip(np.searchsorted(edge, t, 'right') - 1, 0, n - 1); w = (edge[k + 1] - edge[k]) * TAU * np.maximum(R, .004); s = ((t - edge[k]) / (edge[k + 1] - edge[k])) * 2 - 1
        half = np.maximum(w / 2 - gap / 2, .0012); d = np.abs(s) * w / 2; q = np.clip(d / half, 0, 1)
        # Бока круглые, спина уплощена пальцем и чуть наклонена.
        power = g.uniform(1.55, 2.1, n)[k]; tilt = g.uniform(-.34, .34, n)[k]; body = (1 - q ** power) ** .66 * (1 + tilt * s)
        tall = high * g.uniform(.66, 1.14, n)[k] * np.minimum(half / .0062, 1) ** .7
        # Концы: каждый обрывается на своём радиусе, скруглён, у кромки бывает губа.
        a0 = r0 - .003 + ragged * g.uniform(0, 1, n)[k]; a1 = r1 + .003 - ragged * g.uniform(0, 1, n)[k]; e = np.minimum(R - a0, a1 - R); c = np.clip(half * 1.0, .0045, .011)
        round_ = np.sqrt(np.clip(1 - np.clip(1 - e / c, 0, 1) ** 2, 0, 1)) * (e > 0)
        z = tall * body * round_
        if lip: z *= 1 + lip * np.exp(-(np.minimum(R - a0, a1 - R) / .010 - 1) ** 2)
        # Продольные складки: одна-две на валик, то глубже, то сходят на нет.
        for j in range(2):
            has = (g.uniform(0, 1, n) < folds * (1 if j == 0 else .45))[k]; at = g.uniform(-.55, .55, n)[k] + .10 * noise(R * 12 + k * 3.1, k * 1.7, seed + 5 + j); deep = g.uniform(.20, .55, n)[k] * step(noise(R * 11 + k * 5.3, k * .77, seed + 8 + j), -.75, .25)
            wide = np.clip(.0019 / half, .10, .34); z *= 1 - has * deep * np.exp(-((s - at) / wide) ** 2)
        # Вмятины пальцев и переломы поперёк.
        z *= 1 + .10 * noise(R * 24 + k * 7.7, k * 3.1, seed + 50) + .05 * noise(R * 62 + k * 1.9, k * 5.1, seed + 51)
        if snags:
            for j in range(2):
                on = (g.uniform(0, 1, n) < snags)[k]; at = g.uniform(r0 + .02, r1 - .02, n)[k] + .0016 * s; z *= 1 - on * .55 * np.exp(-((R - at) / .0022) ** 2)
        if dots:
            # Часть лучей — цепочки бусин.
            on = (g.uniform(0, 1, n) < dots)[k]; pitch = g.uniform(.0085, .0115, n)[k]; ph = (R / pitch + g.uniform(0, 1, n)[k]) % 1 * 2 - 1; bead = np.sqrt(np.clip(1 - ph * ph, 0, 1))
            z = np.where(on, tall * round_ * ((.50 + .20 * noise(R / pitch + k * 7.1, k * .9, seed + 90)) * np.sqrt(np.clip(1 - (d / np.minimum(half, .0062)) ** 2 - .75 * ph ** 2, 0, 1)) + .52 * body), z)
        h[ok] = np.maximum(h[ok], floor + z); grain[ok] = np.maximum(grain[ok], body)
        # Штрихи щепки вдоль валика.
        h[ok] += step_ * .22 * fbm(t * n * 9, R * 9, 2, seed + 70) * body * round_

    def snake(r0, swing, n, high, wide, seed, floor=.0):
        """Змейка: непрерывный жгут, петли разной ширины и размаха. Точное расстояние до оси жгута."""
        ok = np.abs(r - r0) < swing * 1.5 + wide * 2; R, A = r[ok], a[ok]; edge, g = cells(n, seed, .17); size = g.uniform(.78, 1.12, n + 1); size[-1] = size[0]; mid = g.uniform(-.12, .12, n + 1); mid[-1] = mid[0]
        m = 160 * n; f = np.arange(m) / 160; k = f.astype(int); q = f - k; angle = (edge[k] + (edge[k + 1] - edge[k]) * q) * TAU; c = np.cos(q * TAU); c = np.sign(c) * np.abs(c) ** .82
        amp = size[k] * (1 - q) + size[k + 1] * q; rad = r0 + swing * (c * amp + mid[k] * (1 - q) + mid[k + 1] * q); angle = angle + .30 * np.sin(q * TAU + g.uniform(-1, 1, n)[k] * np.sin(q * np.pi)) / n * TAU * .35 * g.uniform(-1, 1)
        px_, py_ = rad * np.cos(angle), rad * np.sin(angle); best = np.full(R.shape, 9., np.float32); X, Y = R * np.cos(A), R * np.sin(A)
        near = np.clip(np.searchsorted(edge, A / TAU, 'right') - 1, 0, n - 1); base = ((near + (A / TAU - edge[near]) / (edge[near + 1] - edge[near])) * 160).astype(int); at = base.copy()
        for o in range(-128, 129, 6): j = (base + o) % m; e = (X - px_[j]) ** 2 + (Y - py_[j]) ** 2; at = np.where(e < best, base + o, at); best = np.minimum(best, e)
        for o in range(-5, 6): j = (at + o) % m; best = np.minimum(best, (X - px_[j]) ** 2 + (Y - py_[j]) ** 2)
        d = np.sqrt(best) / (wide * (1 + .14 * noise(X * 60, Y * 60, seed + 3))); z = high * np.sqrt(np.clip(1 - d * d, 0, 1)) * (1 + .12 * noise(X * 40, Y * 40, seed + 4))
        # Между петлями глина примята, не до дна.
        fill = floor + high * .20 * (1 + .6 * noise(X * 50, Y * 50, seed + 6)) * (np.abs(R - r0) < swing * 1.05); h[ok] = np.maximum(h[ok], np.maximum(floor + z, fill)); grain[ok] = np.maximum(grain[ok], np.clip(1 - d, 0, 1))

    def band(r0, r1, n, top, seed):
        """Гладкий пояс: зигзаг делит его на треугольники, в каждом свой штрих, местами накрест. Царапины неровные, с валиком выдавленной глины."""
        ok = (r > r0) & (r < r1); R, A = r[ok], a[ok]; edge, g = cells(n, seed, .34); z = (R - r0) / (r1 - r0); w = r1 - r0; t = A / TAU
        # Граница k идёт от своего угла на одном крае пояса к следующему на другом.
        e = edge[:-1]; f = np.concatenate([edge[1:-1], [1.0]]); low = np.where(np.arange(n) % 2 == 0, e, f); up = np.where(np.arange(n) % 2 == 0, f, e)
        k = np.zeros(R.shape, int); near = np.full(R.shape, 9., np.float32)
        for j in range(n):
            q = (low[j] + (up[j] - low[j]) * z); k += q < t; near = np.minimum(near, np.abs(t - q) * TAU * R / np.sqrt(1 + ((up[j] - low[j]) * TAU * R / w) ** 2))
        k %= n; mid = (low[k] + up[k]) / 2; X = (t - mid) * TAU * (r0 + r1) / 2; Y = (z - .5) * w; slope = np.arctan2(w, (up[k] - low[k]) * TAU * (r0 + r1) / 2)
        turn = slope + g.choice([0, 0, .12, -.12, 1.2, 1.7], n)[k]; X = X + .0005 * noise(X * 50 + k * 9, Y * 50, seed); fan = (g.uniform(0, 1, n) < .42)[k]
        tip = np.where(k % 2 == 1, .5, -.5) * w; ax_ = (t - edge[k]) * TAU * (r0 + r1) / 2; far = np.hypot(ax_, Y - tip); around = np.arctan2(ax_, np.abs(Y - tip))
        def rays(sd):
            l = around / g.uniform(.10, .15, n)[k] + .05 * noise(X * 45 + k * 3, Y * 45, sd); q = np.abs(l % 1 - .5) * 2 * np.clip(far / .030, .35, 1); return .0029 * (.75 + .4 * noise(np.floor(l) * 1.7 + k * 11, X * 30, sd + 1)) * (np.exp(-(q / .34) ** 2) - .22 * np.exp(-((q - .66) / .22) ** 2)) * step(far, .006, .016)
        def cut(an, pitch, deep, sd):
            l = (-X * np.sin(an) + Y * np.cos(an)) / pitch + .07 * noise(X * 45 + k * 3, Y * 45, sd); q = np.abs(l % 1 - .5) * 2; depth = deep * (.72 + .45 * noise(np.floor(l) * 1.7 + k * 11, X * 30, sd + 1)); return depth * (np.exp(-(q / .30) ** 2) - .28 * np.exp(-((q - .62) / .22) ** 2))
        pitch = g.uniform(.0058, .0078, n)[k]; c = cut(turn, pitch, .0030, seed + 11); c = np.where(fan, rays(seed + 31), c); cross = (g.uniform(0, 1, n) < .16)[k]; c = np.where(cross, np.maximum(c, cut(turn + 1.2, pitch * 1.15, .0026, seed + 21)), c)
        c = np.maximum(c * step(near, .0012, .0034), .0036 * np.exp(-(near / .0014) ** 2)); inside = np.minimum(R - r0, r1 - R); c = c * step(inside, .0030, .0065)
        c = np.maximum(c, .0016 * np.exp(-((inside - .0050) / .0011) ** 2)); body = top * np.sqrt(np.clip(1 - np.clip(1 - inside / .0055, 0, 1) ** 2, 0, 1)) * (1 + .05 * noise(A * 14, R * 30, seed + 30)); h[ok] = np.maximum(body - c, 0); grain[ok] = .8 - c / .004

    p = lambda n: n * K
    # Сердцевина: розетка с клиньями в кольце клиньев. От неё лепка полого спускается к поясу: середина на 6 мм выше.
    logs(.001, p(14.6), 14, .017, 3, spread=.20, floor=.010, folds=.2, ragged=.001, gap=.0018, cap=.9); logs(p(14.8), p(33.4), 26, .016, 4, spread=.22, floor=.009, folds=.5, ragged=.002, gap=.0014, cap=.5)
    logs(p(33.6), p(125.5), 82, .021, 6, spread=.36, floor=.004, bend=.20, folds=.95, ragged=.003, snags=.06, lip=.12, cap=.45, gap=.0014)
    logs(p(125), p(149), 84, .020, 7, spread=.36, floor=.003, bend=.10, folds=.85, ragged=.008, lip=.12, cap=.45, gap=.0014)
    snake(p(156), p(5.8), 66, .021, .0058, 8, floor=.003)
    logs(p(163), p(188), 96, .020, 9, spread=.36, floor=.003, bend=.10, folds=.8, ragged=.008, lip=.12, cap=.45, gap=.0014)
    snake(p(200.5), p(9.8), 90, .022, .0066, 10, floor=.004)
    band(p(213.5), p(239), 56, .0165, 11)
    logs(p(239.3), p(302), 210, .021, 12, spread=.36, floor=.003, bend=.16, folds=.65, ragged=.008, snags=.05, lip=.20, cap=.5, gap=.0014)
    logs(p(301), p(315), 138, .020, 13, spread=.20, floor=.003, folds=.10, ragged=.009, cap=.7, gap=.0018)
    logs(p(314), p(341.5), 168, .021, 14, spread=.30, floor=.003, bend=.08, folds=.55, ragged=.009, lip=.12, cap=.5, gap=.0016)
    logs(p(340.5), p(353), 150, .020, 15, spread=.20, floor=.003, folds=.08, ragged=.009, cap=.7, gap=.0018)
    band(p(353.6), p(379), 82, .0170, 16)
    logs(p(379.3), p(482.5), 372, .021, 17, spread=.36, floor=.002, bend=.30, folds=.40, ragged=.009, dots=.10, snags=.10, lip=.26, cap=.5, gap=.0012)
    logs(p(481.5), p(620), 450, .020, 18, spread=.36, floor=.002, bend=.35, folds=.35, ragged=.010, dots=.10, snags=.14, lip=.20, cap=.5, gap=.0012)
    # Глина: поры, следы пальцев.
    pit = np.clip(noise(x * 210, y * 210, 60) - .62, 0, 1) * np.clip(noise(x * 13, y * 13, 61) + .35, 0, 1)
    dome = .0045 * np.exp(-(r / .30) ** 2)
    return np.maximum(h + dome * (h > .002) + .0011 * fbm(x * 55, y * 55, 5, 30, .6) - .0022 * pit, 0), grain


h, _ = sun()
h = h.astype(np.float32); px = W / nx
print(f'{NAME}: высоты {h.min() * 1000:.1f}…{h.max() * 1000:.1f} мм, {time.time() - start:.0f} с', flush=True)


def blur(v, m):
    """Размытие на m метров: три прохода окном."""
    k = max(int(m / px / 2), 1)
    for _ in range(3):
        for ax in (0, 1):
            pad = [(0, 0), (0, 0)]; pad[ax] = (k + 1, k); c = np.cumsum(np.pad(v, pad, 'edge'), ax, dtype=np.float64); n_ = v.shape[ax]
            v = ((np.take(c, np.arange(2 * k + 1, 2 * k + 1 + n_), ax) - np.take(c, np.arange(n_), ax)) / (2 * k + 1)).astype(np.float32)
    return v


gy, gx = np.gradient(h, px); nrm = np.stack([-gx, gy, np.ones_like(h)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)


def shifted(dx, dy):
    """h в точке, сдвинутой на dx, dy пикселей; за краем рельефа ничего нет."""
    out = np.zeros_like(h); a0, a1 = max(-dx, 0), min(nx - dx, nx); b0, b1 = max(-dy, 0), min(ny - dy, ny)
    if a1 > a0 and b1 > b0: out[b0:b1, a0:a1] = h[b0 + dy:b1 + dy, a0 + dx:a1 + dx]
    return out


# Небо: 12 направлений, в каждом горизонт до 45 мм.
air = np.zeros_like(h); reach = [1, 2, 3, 5, 8, 12, 18, 27, 40]
for k in range(12):
    c, s = np.cos(k * np.pi / 6), np.sin(k * np.pi / 6); top = np.zeros_like(h); seen = set()
    for q in reach:
        d = q * PPM / 1138; dx, dy = round(c * d), round(s * d)
        if (dx, dy) == (0, 0) or (dx, dy) in seen: continue
        seen.add((dx, dy)); top = np.maximum(top, (shifted(dx, dy) - h) / (np.hypot(dx, dy) * px))
    air += 1 / (1 + top * top)
air /= 12
# Ленты у левого и правого края: свет выходит из зазора и с боковины шкафа, поэтому светит полоса от 6 до 110 мм перед камнем и дальше сама боковина, слабо и широко: она доводит скользящий свет до середины.
# Третья лента — по верхней кромке изголовья, под нижним краем панно. Четвёртая — под потолком, такая же, как боковые.
glow = []
for dx, dy in ((-1, 0), (1, 0), (0, 1), (0, -1)):
    dist = (x + W / 2 if dx < 0 else W / 2 - x) + .022 if dx else (y + H / 2 + .012 if dy > 0 else H / 2 - y + .022); total = np.zeros_like(h); toward = nrm[..., 0] * dx if dx else -dy * nrm[..., 1]
    steps = sorted({max(round(q * PPM / 1138), 1) for q in (1, 2, 3, 4, 6, 8, 11, 15, 20, 27, 36, 48, 64)})
    tops = np.zeros_like(h)
    for q in steps: tops = np.maximum(tops, (shifted(dx * q, dy * q) - h) / (q * px))
    for up, part in ((.010, .34), (.028, .27), (.055, .22), (.095, .17), (.20, .8), (.38, 1.0)) if dy < 1 else ((.030, .40), (.055, .35), (.085, .25), (.20, .25)):
        rise = (up + .012 - h * .6) / dist; vis = step(rise - tops, -.05, .07); length = np.sqrt(1 + rise * rise)
        lit = np.clip((toward + nrm[..., 2] * rise) / length, 0, None); total += part * vis * lit * .05 / (dist * length + .012)
    glow.append(total)
print(f'свет: {time.time() - start:.0f} с, лента у края {glow[0].max():.2f}, в середине {np.median(glow[0]):.4f}', flush=True)
raw = lambda name, v: np.clip(v * 255 + .5, 0, 255).astype(np.uint8).tofile(OUT + f'{NAME}-{name}.raw')
# Патина: где стёрто рукой, там светло. Гребень выше соседей — 1, дно и щели — 0.
worn = np.clip(.5 + (h - blur(h, .012)) / .012, 0, 1) * .62 + .38 * np.clip(air * 1.5 - .25, 0, 1); worn = np.clip(worn + .07 * fbm(x * 7, y * 7, 4, 90) + .05 * fbm(x * 160, y * 160, 2, 91), 0, 1)
# Синий канал нормали лишний: его займёт патина. В свете: открытость, боковые ленты с верхней, лента изголовья.
raw('normal', np.stack([nrm[..., 0] * .5 + .5, nrm[..., 1] * .5 + .5, worn], -1)); raw('light', np.stack([air, np.sqrt(np.clip(glow[0] + glow[1] + glow[3], 0, 1)), np.sqrt(np.clip(glow[2], 0, 1))], -1))
h.tofile(OUT + NAME + '-height.f32'); json.dump({'width': nx, 'height': ny, 'w': W, 'h': H, 'top': float(h.max())}, open(OUT + NAME + '.json', 'w'))

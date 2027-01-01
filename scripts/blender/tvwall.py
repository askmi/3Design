# The split stone of the TV wall and the picture of the television.
# /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/blender/tvwall.py
# Reads ../../.legacy/tvwall/ (or $LEGACY): the scan ambientCG Rock030 (CC0) for the grain and the tone of the rock,
# the panorama Poly Haven noordhoek_sunset (CC0) for the screen.
# Writes assets/models/living/tvwall.bin and assets/textures/living/{stone-color,stone-normal,screen}.webp.
#
# The stone is an atlas of 16 ribs, each one pitch wide and 1.35 m long, endless along its length. src/rooms/living/tvwall.js lays them
# on the wall, around both corners, every rib with its own piece of the atlas. The table holds the shape of each rib every 15 mm
# (both edges and four heights), the normal map holds what is finer than the triangles built from that table.
import bpy, gzip, math, os
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LEGACY = os.environ.get('LEGACY') or next(p for p in (os.path.join(ROOT, *up, '.legacy', 'tvwall') for up in (('..', '..', '..'), ('.',))) if os.path.isdir(p))
TEXTURES = os.path.join(ROOT, 'assets', 'textures', 'living')
MODELS = os.path.join(ROOT, 'assets', 'models', 'living')

# Millimetres. The same numbers stand in tvwall.js.
PITCH, DEPTH, VARIANTS = 25.997, 12.5, 16
STEP, ROWS = 15.0, 90
PERIOD = STEP * ROWS
W, H = 64, 2048
dx, dy = PITCH / W, PERIOD / H
X = (np.arange(W) + .5) * dx
Y = (np.arange(H) + .5) * dy


def load(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    a = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(a)
    bpy.data.images.remove(image)
    return a.reshape(h, w, 4)[..., :3]  # row 0 is the bottom


def save(a, name, quality):
    h, w = a.shape[:2]
    image = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = np.clip(a, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.file_format = 'WEBP'
    path = os.path.join(TEXTURES, name + '.webp')
    image.save(filepath=path, quality=quality)
    bpy.data.images.remove(image)
    print(name, w, h, os.path.getsize(path) // 1024, 'KB')


def blur(a, sigma, axis, wrap):
    if sigma <= 0:
        return a
    r = int(3 * sigma) + 1
    k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r, r)
    p = np.pad(a, pad, 'wrap' if wrap else 'edge')
    out = np.zeros_like(a)
    for i, w in enumerate(k):
        cut = [slice(None)] * a.ndim
        cut[axis] = slice(i, i + a.shape[axis])
        out += w * p[tuple(cut)]
    return out


def bilinear(a, u, v):
    # u, v in texels of a, wrapping both ways
    h, w = a.shape
    u0, v0 = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - u0, v - v0
    u0, v0, u1, v1 = u0 % w, v0 % h, (u0 + 1) % w, (v0 + 1) % h
    return (a[v0, u0] * (1 - fu) + a[v0, u1] * fu) * (1 - fv) + (a[v1, u0] * (1 - fu) + a[v1, u1] * fu) * fv


def noise1(rng, wave, amp):
    n = max(int(round(PERIOD / wave)), 2)
    knots = rng.uniform(-1, 1, n)
    t = Y / PERIOD * n
    i = np.floor(t).astype(int)
    f = t - i
    f = f * f * (3 - 2 * f)
    return amp * (knots[i % n] * (1 - f) + knots[(i + 1) % n] * f)


def edge(rng):
    # the side of a rib as it broke: a slow wander, a rough line and corners that fell off
    e = 3.3 + noise1(rng, 90, .45) + noise1(rng, 22, .45) + noise1(rng, 7, .28)
    bite = np.zeros(H)
    for _ in range(46):
        at, half, deep = rng.uniform(0, PERIOD), rng.uniform(2.5, 9), rng.uniform(.5, 2.4) * rng.uniform(.4, 1)
        d = (Y - at + PERIOD / 2) % PERIOD - PERIOD / 2
        bite = np.maximum(bite, deep * np.clip(1 - np.abs(d / half) ** 1.5, 0, None))
    return e + bite


def noise2(rng, wave):
    # value noise over the rib, endless along it
    nx, ny = int(PITCH / wave) + 3, max(int(round(PERIOD / wave)), 2)
    knots = rng.uniform(-1, 1, (ny, nx))
    u, t = X / wave, Y / PERIOD * ny
    i, j = np.floor(u).astype(int), np.floor(t).astype(int)
    f, g = u - i, (t - j)[:, None]
    f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
    row = lambda k: knots[k % ny][:, i] * (1 - f) + knots[k % ny][:, i + 1] * f
    return row(j) * (1 - g) + row(j + 1) * g


def scoops(rng, h, tone, count, radius, depth, rise, slope, hard):
    # Flakes knocked off the face: every one takes away what stands over its shallow bowl, so sharp ridges stay between them.
    # the outlines of the flakes are ragged, never round
    wx = 1.5 * noise2(rng, 5.0) + .7 * noise2(rng, 2.0)
    wy = 1.5 * noise2(rng, 5.0) + .7 * noise2(rng, 2.0)
    for _ in range(count):
        cx, cy = rng.uniform(0, PITCH), rng.uniform(0, PERIOD)
        rx = rng.uniform(*radius)
        ry = rx * rng.uniform(.55, 1.5)
        turn = rng.normal(0, .45)
        deep = depth[0] + (depth[1] - depth[0]) * rng.uniform() ** 1.6
        gx, gy = rng.normal(0, slope), rng.normal(0, slope)
        rows = np.nonzero(np.abs((Y - cy + PERIOD / 2) % PERIOD - PERIOD / 2) < 1.9 * max(rx, ry))[0]
        ddy = ((Y[rows] - cy + PERIOD / 2) % PERIOD - PERIOD / 2)[:, None] + wy[rows]
        ddx = (X - cx)[None, :] + wx[rows]
        u, v = ddx * math.cos(turn) + ddy * math.sin(turn), -ddx * math.sin(turn) + ddy * math.cos(turn)
        q = (u / rx) ** 2 + (v / ry) ** 2
        cut = -deep + gx * ddx + gy * ddy + (0 if hard else rise * q)
        lower = (cut < h[rows]) & ((q < 1) if hard else True)
        h[rows] = np.where(lower, cut, h[rows])
        shade = rng.normal(1, .045)
        tone[rows] = np.where(lower, shade, tone[rows])


def facets(rng, size, step, tilt):
    # small planes of the break: a Voronoi pattern, every cell with its own height and tilt
    n = int(PITCH * PERIOD / size ** 2)
    sx, sy = rng.uniform(-2, PITCH + 2, n), np.sort(rng.uniform(0, PERIOD, n))
    off, gx, gy, t = rng.normal(0, step, n), rng.normal(0, tilt, n), rng.normal(0, tilt, n), rng.normal(0, 1, n)
    out, tone = np.zeros((H, W)), np.zeros((H, W))
    all_y = np.concatenate([sy - PERIOD, sy, sy + PERIOD])
    index = np.tile(np.arange(n), 3)
    for top in range(0, H, 24):
        band = Y[top:top + 24]
        a, b = np.searchsorted(all_y, band[0] - 2.2 * size), np.searchsorted(all_y, band[-1] + 2.2 * size)
        ids, cy = index[a:b], all_y[a:b]
        ddx = X[None, :, None] - sx[ids][None, None, :]
        ddy = band[:, None, None] - cy[None, None, :]
        best = np.argmin(ddx ** 2 + (ddy * .75) ** 2, axis=2)
        k = ids[best]
        rows, cols = np.indices(best.shape)
        out[top:top + 24] = off[k] + gx[k] * ddx[0, cols, best] + gy[k] * ddy[rows, 0, best]
        tone[top:top + 24] = t[k]
    return out, tone


def geometry(eL, eR, S):
    # Columns of the triangles of one rib: wall foot, edge, two inner, edge, wall foot. As in tvwall.js.
    y = np.arange(ROWS) * STEP
    at = lambda a: np.interp(y, Y, a, period=PERIOD)
    l, r = at(blur(eL, 4 / dy, 0, True)), at(blur(eR, 4 / dy, 0, True))
    r = PITCH - r
    x = np.stack([l - .45, l + .55, l + (r - l) * .34, l + (r - l) * .66, r - .55, r + .45], 1)
    z = np.full_like(x, -DEPTH)
    for c in range(1, 5):
        z[:, c] = bilinear(S, x[:, c] / dx - .5, y / dy - .5)
    return x, z, np.stack([l, r, z[:, 1], z[:, 2], z[:, 3], z[:, 4]], 1)


def slopes(x, z):
    # Slopes of the triangles under every texel, exactly as they are built: each quad is cut from its lower left to its upper right corner.
    j = np.floor(Y / STEP).astype(int) % ROWS
    t = Y / STEP - np.floor(Y / STEP)
    k = (j + 1) % ROWS
    x0, x1, z0, z1 = x[j], x[k], z[j], z[k]
    gx, gy, inside = np.zeros((H, W)), np.zeros((H, W)), np.zeros((H, W), bool)
    for c in range(1, 4):
        A, B, C, D = (x0[:, c], z0[:, c]), (x0[:, c + 1], z0[:, c + 1]), (x1[:, c], z1[:, c]), (x1[:, c + 1], z1[:, c + 1])
        left, right = A[0] + (C[0] - A[0]) * t, B[0] + (D[0] - B[0]) * t
        diagonal = A[0] + (D[0] - A[0]) * t
        here = (X[None, :] >= left[:, None]) & (X[None, :] < right[:, None])
        for upper, P, Q, R in ((True, A, C, D), (False, A, B, D)):
            if upper:  # A, C above it, D above and right: the side left of the diagonal
                e1 = (C[0] - A[0], STEP + 0 * t, C[1] - A[1])
                e2 = (D[0] - A[0], STEP + 0 * t, D[1] - A[1])
            else:
                e1 = (B[0] - A[0], 0 * t, B[1] - A[1])
                e2 = (D[0] - A[0], STEP + 0 * t, D[1] - A[1])
            det = e1[0] * e2[1] - e2[0] * e1[1]
            sx = (e1[2] * e2[1] - e2[2] * e1[1]) / det
            sy = (e1[0] * e2[2] - e2[0] * e1[2]) / det
            mine = here & ((X[None, :] < diagonal[:, None]) == upper)
            gx = np.where(mine, sx[:, None], gx)
            gy = np.where(mine, sy[:, None], gy)
            inside |= mine
    return gx, gy, inside


def stone():
    scan = os.path.join(LEGACY, 'rock030', 'Rock030_2K-JPG_')
    disp = load(scan + 'Displacement.jpg')[..., 0].astype(np.float64)
    tint = load(scan + 'Color.jpg').astype(np.float64)
    lum = tint @ [.2126, .7152, .0722]
    # grain: what is finer than 6 mm when the scan spans 450 mm
    SPAN = 450.0
    px = disp.shape[0] / SPAN
    small = disp - blur(blur(disp, 2.4 * px, 0, True), 2.4 * px, 1, True)
    small /= small.std()
    lum = lum / blur(blur(lum, 40 * px, 0, True), 40 * px, 1, True)
    warm = tint / np.maximum(tint.mean(axis=(0, 1)), 1e-4) / np.maximum((tint @ [.333, .333, .334])[..., None] / tint.mean(), 1e-4)

    colour, normal, table = np.zeros((H, W * VARIANTS, 3)), np.zeros((H, W * VARIANTS, 3)), []
    for v in range(VARIANTS):
        rng = np.random.default_rng(1200 + v)
        eL, eR = edge(rng), edge(rng)
        middle = (X - PITCH / 2) / (PITCH / 2 - 3.3)
        face = np.tile((-.9 * np.clip(np.abs(middle), 0, 1.2) ** 4)[None, :], (H, 1))
        face += (noise1(rng, 110, .7) + noise1(rng, 34, .35) - .35)[:, None] + middle[None, :] * noise1(rng, 60, .55)[:, None]
        tone = np.ones((H, W))
        scoops(rng, face, tone, 105, (7, 17), (.2, 4.6), 3.2, .16, False)   # big flakes
        scoops(rng, face, tone, 150, (3.5, 8), (.2, 3.4), 2.6, .24, False)  # small ones
        scoops(rng, face, tone, 24, (6, 13), (1.2, 3.6), 0, .18, True)      # ledges with a sharp step
        face = np.maximum(face, -5.6)
        shape = blur(blur(face, 1.1 / dx, 1, False), 3.5 / dy, 0, True)
        f1, t1 = facets(rng, 6.0, .22, .16)
        f2, t2 = facets(rng, 2.4, .10, .18)
        grain = bilinear(small, (X[None, :] + v * 29.0) * px + 0 * Y[:, None], Y[:, None] * px + 0 * X[None, :])
        full = face + f1 + f2 + .16 * np.clip(grain, -2.5, 2.5)
        # pores
        pore = np.zeros((H, W))
        for _ in range(230):
            cx, cy, r = rng.uniform(3, PITCH - 3), rng.uniform(0, PERIOD), rng.uniform(.45, 1.25)
            rows = np.nonzero(np.abs(Y - cy) < 2 * r)[0]
            q = ((X[None, :] - cx) ** 2 + ((Y[rows] - cy) ** 2)[:, None]) / r ** 2
            pore[rows] = np.maximum(pore[rows], np.clip(1 - q, 0, 1))
        full = full - .7 * pore
        x, z, rib = geometry(eL, eR, shape)
        table.append(rib)

        crest = (X[None, :] >= eL[:, None]) & (X[None, :] <= (PITCH - eR)[:, None])
        # normals: what the triangles do not have
        gx, gy, inside = slopes(x, z)
        fx = np.gradient(full, dx, axis=1)
        fy = (np.roll(full, -1, 0) - np.roll(full, 1, 0)) / (2 * dy)
        nx, ny = np.clip(fx - gx, -1.4, 1.4), np.clip(fy - gy, -1.4, 1.4)
        nx, ny = np.where(inside & crest, nx, 0), np.where(inside & crest, ny, 0)
        # the sawn floor of the groove: a trace of the blade and a little grit
        grit = rng.normal(0, 1, (H, W))
        nx += np.where(crest, 0, .06 * blur(grit, 1, 0, True))
        ny += np.where(crest, 0, .10 * blur(grit, 1, 1, False))
        n = np.stack([-nx, -ny, np.ones((H, W))], 2)
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        normal[:, v * W:(v + 1) * W] = n * .5 + .5

        # tone of the rock
        u_, v_ = (X[None, :] + v * 29.0) * px + 0 * Y[:, None], Y[:, None] * px + 0 * X[None, :]
        mottle = np.clip(1 + .24 * (bilinear(lum, u_, v_) - 1), .86, 1.15)
        hue = np.stack([bilinear(warm[..., c], u_, v_) for c in range(3)], 2)
        cavity = full - blur(blur(full, 1.8 / dx, 1, False), 1.8 / dy, 0, True)
        k = mottle * tone * (1 + .014 * t1 + .012 * t2) * (1 + np.clip(cavity * .24, -.30, .12)) * (1 - .35 * pore)
        k *= 1 + .06 * np.clip(grain, -2, 2)
        speck = rng.uniform(0, 1, (H, W))
        k *= np.where(speck > .992, 1.22, 1) * np.where(speck < .008, .74, 1)
        # the light of this wall comes from above: faces that look up are a shade lighter, faces that look down darker
        k *= np.clip(1 - .24 * fy / np.sqrt(1 + fx * fx + fy * fy), .74, 1.26)
        # the fresh arris along both sides of the rib is a shade lighter
        side = np.minimum(X[None, :] - eL[:, None], (PITCH - eR)[:, None] - X[None, :])
        k *= 1 + .13 * np.clip(1 - side / 1.1, 0, 1) * crest
        rgb = np.array([84, 82, 79]) / 255 * k[..., None] * (1 + .22 * (hue - 1))
        floor = np.array([46, 44, 42]) / 255 * (1 + .10 * blur(grit, .7, 0, True))[..., None] * mottle[..., None] ** .5
        colour[:, v * W:(v + 1) * W] = np.where(crest[..., None], rgb, floor)
        print('rib', v)
    save(colour, 'stone-color', 86)
    save(normal, 'stone-normal', 84)
    data = np.round(np.array(table) * 1000).astype('<i2')
    os.makedirs(MODELS, exist_ok=True)
    with open(os.path.join(MODELS, 'tvwall.bin'), 'wb') as f:
        f.write(gzip.compress(data.tobytes(), 9, mtime=0))
    print('table', data.shape)


def screen():
    # A pinhole view into the panorama: the beach at sunset, the headland on the left, the sun right of the middle.
    pano = load(os.path.join(LEGACY, 'hdri', 'noordhoek_sunset.jpg')).astype(np.float32)[::-1]  # row 0 on top
    ph, pw = pano.shape[:2]
    w, h, yaw, pitch, hfov = 1920, 1080, math.radians(27), math.radians(-8), math.radians(70)
    f = w / 2 / math.tan(hfov / 2)
    i, j = np.meshgrid(np.arange(w), np.arange(h))
    x, y = (i + .5 - w / 2) / f, -(j + .5 - h / 2) / f
    y2, z2 = y * math.cos(pitch) + math.sin(pitch), math.cos(pitch) - y * math.sin(pitch)
    lon, lat = np.arctan2(x, z2) + yaw, np.arctan2(y2, np.hypot(x, z2))
    u, v = (lon / (2 * math.pi) + .5) % 1 * pw - .5, (.5 - lat / math.pi) * ph - .5
    c = np.stack([bilinear(pano[..., k], u, v) for k in range(3)], 2).astype(np.float64)
    lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
    enc = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 0) ** (1 / 2.4) - .055)
    rgb = lin(c)
    l = rgb @ [.2126, .7152, .0722]
    # a quiet toning in linear light: graphite, bronze, sand, warm white
    stops = [0, .16, .40, .70, 1]
    inks = np.array([[.006, .0065, .007], [.040, .031, .025], [.215, .140, .086], [.62, .44, .27], [1, .86, .62]])
    row = (j + .5) / h
    sky = np.clip(1 - row / .34, 0, 1)
    vx, vy = (i / w - .5) * 2, (row - .5) * 2
    vignette = 1 - .16 * (vx ** 4 + .5 * vy ** 4)
    ground = np.clip((np.sqrt(l) - .70) * 1.75 + .52, 0, 1)
    air = np.sqrt(l) * (.82 - .38 * sky) + np.maximum(l - .86, 0) * 1.2
    t = np.clip((row - .255) / .12, 0, 1)
    t = t * t * (3 - 2 * t)
    m = np.clip(ground * t + air * (1 - t), 0, 1)
    tone = np.stack([np.interp(m, stops, inks[:, k]) for k in range(3)], 2)
    own = rgb / np.maximum(l, 1e-4)[..., None]
    out = enc(np.minimum(tone * (.68 + .32 * own) * vignette[..., None], 1))
    # a little sharper: the screen is seen from three metres
    soft = blur(blur(out, .9, 0, False), .9, 1, False)
    out = out + .55 * (out - soft) + np.random.default_rng(3).uniform(-.4, .4, (h, w, 1)) / 255
    save(out[::-1], 'screen', 90)


stone()
screen()

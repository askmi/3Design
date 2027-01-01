"""Кресло Porada Vera: Blender -b -P scripts/blender/armchair.py. Рама по armchair.json, подушки со складками и швом, кожаный пояс со строчкой."""
import math
from pathlib import Path
here = Path(__file__).resolve().parent
exec((here / 'chair.py').read_text().split('wood = [tube')[0].replace("'scripts/blender/chair.json'", "'scripts/blender/armchair.json'"))

def smooth(a, b, x): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

def cushion(W, H, T, R, place, name):
    """A loose cushion W wide (x), T thick (local y), H deep (local z) with soft corners, sag, creases and a piped seam."""
    def shape(x, y, z):
        u, w = x / (W / 2), z / (H / 2); top = 1 if y > 0 else -1
        crown = .022 * max(0, 1 - u * u) * max(0, 1 - w * w) * top * smooth(0, T / 2, abs(y))
        sag = -.034 * math.exp(-((u / .55) ** 2 + ((w - .15) / .5) ** 2)) if y > 0 else 0
        fold = 0
        for cx, cz in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            dx, dz = x - cx * W / 2, z - cz * H / 2; r = math.hypot(dx, dz); a = math.atan2(dz, dx)
            fold += .0105 * math.sin(a * 11 + cx * 2 + cz) * math.exp(-((r - .085) / .05) ** 2)
        fold += .0048 * math.sin(x * 31 + z * 17) * math.sin(z * 23 - x * 9) * smooth(0, T / 2, abs(y))
        pinch = 1 - .16 * (abs(u) * abs(w)) ** 3
        return x * (1 + .018 * (1 - w * w) * (1 - abs(y) / T)), y * pinch + crown + sag + fold * (1 if y > 0 else .4), z * (1 + .015 * (1 - u * u))
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.view_layer.objects.active
    for v in o.data.vertices: v.co = (v.co.x * W, v.co.y * H, v.co.z * T)
    m = o.modifiers.new('b', 'BEVEL'); m.width = R; m.segments = 8; bpy.ops.object.modifier_apply(modifier='b')
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .007; bpy.ops.object.modifier_apply(modifier='r')
    for v in o.data.vertices:
        x, y, z = shape(v.co.x, v.co.z, -v.co.y); v.co = (lambda p: (p[0], -p[2], p[1]))(place(x, y, z))
    o.name = name
    # The seam: a piping round the middle of the edge.
    pts = []; a, b, r = W / 2, H / 2, R
    for cx, cz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(9):
            q = math.radians(a0 + i * 90 / 8); pts.append((cx * (a - r) + r * math.cos(q), cz * (b - r) + r * math.sin(q)))
    line = []
    for i, p in enumerate(pts):
        q = pts[(i + 1) % len(pts)]; n = max(1, int(math.dist(p, q) / .02))
        line += [(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n) for k in range(n)]
    V = []; F = []; N = len(line); k = 8
    P = [Vector(place(*shape(x, 0, z))) for x, z in line]
    up = Vector(place(0, 1, 0)) - Vector(place(0, 0, 0))
    for i, c in enumerate(P):
        t = (P[(i + 1) % N] - P[i - 1]).normalized(); s = t.cross(up).normalized()
        V += [tuple(c + (s * math.cos(j * math.tau / k) + up * math.sin(j * math.tau / k)) * .0042) for j in range(k)]
    F = [(i * k + j, i * k + (j + 1) % k, (i + 1) % N * k + (j + 1) % k, (i + 1) % N * k + j) for i in range(N) for j in range(k)]
    return [o, obj(name + 'seam', V, F)]

# The seat: 175 mm thick, flat on top, rolling off to the edges, a little over the front rail.
def boxed(W, H, T, R, yc, zc):
    def shape(x, y, z):
        u, w = x / (W / 2), z / (H / 2); up = smooth(0, T / 2, y)
        roll = -.018 * (abs(u) ** 6 + abs(w) ** 6) * up; crown = .006 * (1 - u * u) * (1 - w * w) * up
        fold = 0
        for cx, cz in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            dx, dz = x - cx * W / 2, z - cz * H / 2; r = math.hypot(dx, dz)
            fold += .0085 * math.sin(math.atan2(dz, dx) * 13) * math.exp(-((r - .075) / .04) ** 2)
        belly = 1 + .022 * (1 - (2 * y / T) ** 2)
        return x * belly, y + roll + crown + fold * (1 if y > 0 else .3), z * belly
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.view_layer.objects.active
    for v in o.data.vertices: v.co = (v.co.x * W, v.co.y * H, v.co.z * T)
    m = o.modifiers.new('b', 'BEVEL'); m.width = R; m.segments = 8; bpy.ops.object.modifier_apply(modifier='b')
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .007; bpy.ops.object.modifier_apply(modifier='r')
    for v in o.data.vertices:
        x, y, z = shape(v.co.x, v.co.z, -v.co.y); v.co = (x, -(z + zc), y + yc)
    a, b = W / 2, H / 2; line = []
    for cx, cz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(9):
            q = math.radians(a0 + i * 90 / 8); line.append((cx * (a - R) + R * math.cos(q), cz * (b - R) + R * math.sin(q)))
    fine = []
    for i, p in enumerate(line):
        q = line[(i + 1) % len(line)]; n = max(1, int(math.dist(p, q) / .02))
        fine += [(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n) for k in range(n)]
    return [o, piping([(x * .985, yc + T / 2 - .022, z * .985 + zc) for x, z in fine], .0045, 'seatseam')]

def piping(P, radius, name, k=8):
    P = [Vector(p) for p in P]; N = len(P); V = []
    for i, c in enumerate(P):
        t = (P[(i + 1) % N] - P[i - 1]).normalized(); s = t.orthogonal().normalized() if i == 0 else (s - t * s.dot(t)).normalized(); u = t.cross(s)
        V += [tuple(c + (s * math.cos(j * math.tau / k) + u * math.sin(j * math.tau / k)) * radius) for j in range(k)]
    return obj(name, V, [(i * k + j, i * k + (j + 1) % k, (i + 1) % N * k + (j + 1) % k, (i + 1) % N * k + j) for i in range(N) for j in range(k)])

# The back cushion: an envelope with pointed corners, thicker below, its top thrown back over the belt.
def envelope(W, n=56):
    spine = spline([[.415, .165], [.545, .195], [.665, .240], [.775, .305], [.865, .400]], 40)
    long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(spine, axis=0), axis=1))]
    def at(u, w, side):
        s = (w + 1) / 2 * (1 - .045 * (1 - u * u) * (1 if w > 0 else .3) * abs(w) ** 3) * long[-1]
        y, z = np.interp(s, long, spine[:, 0]), np.interp(s, long, spine[:, 1])
        e = .004; dy = np.interp(s + e, long, spine[:, 0]) - np.interp(s - e, long, spine[:, 0]); dz = np.interp(s + e, long, spine[:, 1]) - np.interp(s - e, long, spine[:, 1]); d = math.hypot(dy, dz); ny, nz = dz / d, -dy / d
        x = u * W / 2 * (1 - .065 * (1 - w * w) * abs(u) ** 3)
        full = max(0, 1 - abs(u) ** 5) ** .5 * max(0, 1 - abs(w) ** 5) ** .5
        T = np.interp(w, [-1, -.5, .2, 1], [.19, .225, .19, .135])
        fold = 0
        for cu, cw in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            du, dw = (u - cu) * W / 2, (w - cw) * .24; r = math.hypot(du, dw)
            fold += .012 * math.sin(math.atan2(dw, du) * 9 + cu) * math.exp(-((r - .12) / .07) ** 2)
        t = side * (T / 2 * full) + fold * full * (1 if side > 0 else .4) - (.035 * math.exp(-((u / .6) ** 2 + ((w + .05) / .45) ** 2)) - .009 * math.sin(u * 7 + w * 4) * math.sin(w * 9 - u * 3)) * (side > 0) * full
        # ny, nz points to the sitter.
        return (x, y + ny * t, z + nz * t)
    g = [math.sin(math.pi / 2 * (2 * i / n - 1)) for i in range(n + 1)]; out = []
    for side in (1, -1):
        V = [at(u, w, side) for w in g for u in g]; m = n + 1
        F = [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(n) for i in range(n)]
        out.append(obj('pillow', V, [f[::-1] for f in F] if side < 0 else F))
    edge = [at(u, -1, 1) for u in g[:-1]] + [at(1, w, 1) for w in g[:-1]] + [at(u, 1, 1) for u in g[:0:-1]] + [at(-1, w, 1) for w in g[:0:-1]]
    return out + [piping(edge, .0045, 'pillowseam')]

seat = boxed(.612, .68, .175, .05, .3425, -.095)
back = envelope(.61)

def belt(y):
    z = .362 + .072 * smooth(.66, .34, y)
    half = [(.312, .268), (.350, .262), (.368, .285), (.368, .33), (.362, z - .045), (.340, z - .008), (.28, z + .004), (.14, z + .012), (0, z + .014)]
    return half + [(-x, q) for x, q in half[-2::-1]]
ys = [.27 + i * (.70 - .27) / 20 for i in range(21)]
V = [(x, y, z) for y in ys for x, z in belt(y)]; n = len(belt(.5))
F = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(ys) - 1) for i in range(n - 1)]
leather = obj('leather', V, F)
m = leather.modifiers.new('s', 'SOLIDIFY'); m.thickness = .007; m.offset = 0
m = leather.modifiers.new('b', 'BEVEL'); m.width = .002; m.segments = 2
m = leather.modifiers.new('c', 'SUBSURF'); m.subdivision_type = 'SIMPLE'; m.levels = 1

stitches = []
def dashes(line):
    left = 0
    for p, q in zip(line, line[1:]):
        p, q = Vector(p), Vector(q); d = (q - p).length; at = left
        while at < d:
            a = p.lerp(q, at / d); b = p.lerp(q, min(1, (at + .007) / d)); out = (Vector((1 if a.x > 0 else -1, 0, 0)) if abs(a.x) > .36 else Vector((a.x * .6 if abs(a.x) > .3 else 0, 0, 1))).normalized() * .0052
            t = (b - a).normalized(); s = t.cross(out).normalized() * .0009; u = out.normalized() * .0006
            V = [tuple(c + out + e) for c in (a, b) for e in (s, u, -s, -u)]
            stitches.append(obj('st', V, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0), (4, 5, 6, 7)]))
            at += .012
        left = at - d
for y in (.283, .687): dashes([(x, y, z) for x, z in belt(y)[2:-2]])
dashes([(0, y, belt(y)[n // 2][1]) for y in ys[1:-1]])
for x in (.285, -.285, .13, -.13): dashes([(x, y, float(np.interp(x, [p[0] for p in belt(y)[::-1]][4:13], [p[1] for p in belt(y)[::-1]][4:13]))) for y in ys[1:-1]])
for sx in (1, -1): dashes([(sx * .3665, y, .325) for y in ys[1:-1]])

wood = [tube(c, s) for c in D['curves'].values() for s in (1, -1)]
def shade(o, far=.22, rays=40):
    """How open each point is: folds, the seam and the line where the cushions meet are darker."""
    from mathutils.bvhtree import BVHTree
    dep = bpy.context.evaluated_depsgraph_get(); trees = [BVHTree.FromObject(q, dep) for q in bpy.data.objects if q.type == 'MESH' and len(q.data.polygons) > 500]
    ways = []
    for i in range(rays):
        z = math.sqrt((i + .5) / rays); a = i * 2.39996; r = math.sqrt(1 - z * z); ways.append((r * math.cos(a), r * math.sin(a), z))
    out = np.ones(len(o.data.vertices), np.float32)
    for k, v in enumerate(o.data.vertices):
        n = v.normal; t = n.orthogonal().normalized(); b = n.cross(t); start = v.co + n * .003; hit = 0
        for x, y, z in ways:
            d = min((q[3] for q in (tree.ray_cast(start, t * x + b * y + n * z, far) for tree in trees) if q[3] is not None), default=far); hit += 1 - d / far
        out[k] = 1 - .85 * hit / rays
    return out

def plain(objs, name, tris):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True); bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; me = o.data; me.calc_loop_triangles()
    if tris and len(me.loop_triangles) > tris:
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(me.loop_triangles); bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; me.calc_loop_triangles(); n = len(me.vertices); co = np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', co); no = np.zeros(n * 3, np.float32); me.vertex_normals.foreach_get('vector', no)
    tri = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', tri)
    flip = lambda q: np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1).astype(np.float32)
    light = shade(o) if tris else np.ones(n, np.float32); o.select_set(False); o.hide_set(True)
    return {'name': name, 'vertices': n, 'indices': len(tri)}, flip(co.reshape(-1, 3)).tobytes() + flip(no.reshape(-1, 3)).tobytes() + light.tobytes() + tri.astype(np.uint32).tobytes()
parts = [finish(wood, 'wood', .003, 22000), plain(seat + back, 'fabric', 30000), plain([leather], 'leather', 0), plain(stitches, 'stitch', 0)]
WORK.mkdir(parents=True, exist_ok=True)
(WORK / 'armchair.json').write_text(json.dumps([p[0] for p in parts])); (WORK / 'armchair.mesh').write_bytes(b''.join(p[1] for p in parts))
print('## armchair', [(p[0]['name'], p[0]['indices'] // 3) for p in parts])

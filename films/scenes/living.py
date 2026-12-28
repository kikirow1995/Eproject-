# The living room of 8 Orchard Road, close to: everything soft is soft, and the new socket and light can be there or not.
from homeset import *
SIZE['oak'] = (4.4, 1.8); ROUGH['oak'] = 0.36


# ───────── shapes ─────────
def turned(P, turn=0, tilt=0, roll=0, at=(0, 0, 0)):
    """Tilt back about x, roll about y, turn about z, then put in its place."""
    a, b, c = (math.radians(v) for v in (tilt, roll, turn)); X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]]); Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return P @ (Z @ Y @ X).T + np.array(at)


def weld(P, I, near=1e-5):
    q = np.round(P / near).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); I = inv.reshape(-1)[I]; ok = (I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 2] != I[:, 0]); return P[first], I[ok]


def net(n, m, loop=False):
    """The triangles of a net of n by m corners."""
    a = np.arange((n - 1 if not loop else n) * (m - 1)).reshape(-1, m - 1); i = (np.arange(a.shape[0])[:, None] * m + np.arange(m - 1)).ravel(); k = n * m; return np.concatenate([np.stack([i, (i + m) % k, (i + m + 1) % k], 1), np.stack([i, (i + m + 1) % k, i + 1], 1)])


def lumps(P, size, seed, k=7):
    """A slow unevenness over a place, the same every time: about −1 to 1."""
    r = np.random.default_rng(seed); s = np.zeros(len(P))
    for i in range(k): f = r.normal(0, 1, 3); f /= np.linalg.norm(f); s += np.sin(P @ f * (2 * math.pi / (size * r.uniform(0.6, 1.7))) + r.uniform(0, 6.28))
    return s / math.sqrt(k) * 0.9


def soft(pile, key, c, s, r=0.06, puff=0.0, n=18, turn=0, tilt=0, roll=0, crease=0.0, seed=0, about=None):
    """A stuffed block: rounded all over, its faces swelling out by so much, with a little unevenness."""
    s = np.array(s, float); half = s / 2; t = np.linspace(-1, 1, n + 1); t = np.sign(t) * (1 - (1 - np.abs(t)) ** 1.5); U, V = np.meshgrid(t, t, indexing='ij'); Ps, Is, at = [], [], 0; I0 = net(n + 1, n + 1)
    for ax in range(3):
        for sg in (-1, 1):
            q = np.zeros((n + 1, n + 1, 3)); a, b = (ax + 1) % 3, (ax + 2) % 3; q[..., ax] = sg; q[..., a] = U; q[..., b] = V; Ps.append(q.reshape(-1, 3)); Is.append((I0 if sg > 0 else I0[:, ::-1]) + at); at += (n + 1) ** 2
    P, I = weld(np.concatenate(Ps), np.concatenate(Is)); P = P * half; r = min(r, half.min() * 0.98); inner = half - r; q = np.clip(P, -inner, inner); d = P - q; L = np.linalg.norm(d, axis=1, keepdims=True); d = d / np.maximum(L, 1e-9); P = q + d * r
    if puff: u = np.clip(np.abs(P) / half, 0, 1); f = np.stack([(1 - u[:, (k + 1) % 3] ** 2.6) * (1 - u[:, (k + 2) % 3] ** 2.6) for k in range(3)], 1) ** 0.75; P = P + d * f * puff * (np.abs(d) > 0.3)
    if crease: P = P + d * (lumps(P, 0.22, seed) * 0.6 + lumps(P, 0.07, seed + 1) * 0.4)[:, None] * crease
    P = turned(P, 0, tilt, roll, c)
    if turn: q = np.array([*(about or c[:2]), 0]); P = turned(P - q, turn) + q
    pile.add(key, P, I); return P


def tube(pile, key, pts, r, n=10, loop=False):
    """A round line through points."""
    p = np.asarray(pts, float); m = len(p); d = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if loop else np.gradient(p, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); up = np.where(np.abs(d[:, 2:3]) < 0.95, [[0, 0, 1.0]], [[1.0, 0, 0]]); s = np.cross(d, up); s /= np.linalg.norm(s, axis=1, keepdims=True); u = np.cross(s, d); a = np.arange(n) / n * 2 * math.pi
    r = np.broadcast_to(np.asarray(r, float), (m,)); P = p[:, None] + (np.cos(a)[None, :, None] * s[:, None] + np.sin(a)[None, :, None] * u[:, None]) * r[:, None, None]; I = []
    for i in range(m if loop else m - 1):
        j = (i + 1) % m
        for k in range(n): l = (k + 1) % n; I += [[i * n + k, j * n + k, j * n + l], [i * n + k, j * n + l, i * n + l]]
    pile.add(key, P.reshape(-1, 3), np.array(I))


def curve(pts, n=60):
    """A smooth line through a few points."""
    p = np.asarray(pts, float); t = np.linspace(0, len(p) - 1.001, n); i = t.astype(int); u = (t - i)[:, None]; g = lambda k: p[np.clip(k, 0, len(p) - 1)]; a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2); return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3)


def lathe(pile, key, c, prof, n=44, turn=0):
    """Turned on a wheel: (how far out, how high) from the bottom up."""
    q = np.array(prof, float); a = np.arange(n) / n * 2 * math.pi; P = np.stack([np.outer(np.cos(a), q[:, 0]), np.outer(np.sin(a), q[:, 0]), np.broadcast_to(q[:, 1], (n, len(q)))], -1).reshape(-1, 3) + np.array(c); pile.add(key, P, net(n, len(q), True))


def pillow(pile, key, c, w, h, t, turn=0, tilt=0, roll=0, n=30, seed=0, edge=None):
    """A square cushion: fat in the middle, pinched at the corners, piped round if that is asked for."""
    a = np.linspace(-1, 1, n + 1); U, V = np.meshgrid(a, a, indexing='ij'); X = U * w / 2 * (1 - 0.075 * (1 - V ** 2)); Z = V * h / 2 * (1 - 0.075 * (1 - U ** 2)); T = t / 2 * np.clip((1 - np.abs(U) ** 2.4) * (1 - np.abs(V) ** 2.4), 0, 1) ** 0.5; Q = np.stack([X, np.zeros_like(X), Z], -1).reshape(-1, 3); wr = (lumps(Q, 0.16, seed) * 0.0045 + lumps(Q, 0.06, seed + 3) * 0.002) * np.clip(T.ravel() / (t / 2) * 1.5, 0, 1); I = net(n + 1, n + 1)
    F, B = Q.copy(), Q.copy(); F[:, 1] = T.ravel() + wr; B[:, 1] = -T.ravel() + wr; P, J = weld(np.concatenate([F, B]), np.concatenate([I[:, ::-1], I + len(F)])); pile.add(key, turned(P, turn, tilt, roll, c), J)
    if edge: E = np.concatenate([Q.reshape(n + 1, n + 1, 3)[:, 0], Q.reshape(n + 1, n + 1, 3)[-1, 1:], Q.reshape(n + 1, n + 1, 3)[::-1, -1][1:], Q.reshape(n + 1, n + 1, 3)[0, ::-1][1:-1]]); tube(pile, edge, turned(E, turn, tilt, roll, c), 0.0045, 8, True)


def cloth(pile, key, line, wide, along=(1, 0, 0), thick=0.007, fold=0.012, n=40, seed=1, fringe=None):
    """A throw laid over whatever a line runs over, with the folds that hang in it."""
    p = curve(line, 90); a = np.array(along, float); m = len(p); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); up = np.cross(d, a); up /= np.linalg.norm(up, axis=1, keepdims=True); up *= np.sign(up[len(up) // 2, 2] or 1); s = np.linspace(-0.5, 0.5, n); r = np.random.default_rng(seed); L = np.linspace(0, 1, m); hang = 0.35 + 0.65 * np.abs(L * 2 - 1) ** 1.5
    w = sum(np.sin(s * wide * f + ph + 0.6 * np.sin(L[:, None] * 3 + ph)) * k for f, ph, k in ((38, r.uniform(0, 6), 0.6), (61, r.uniform(0, 6), 0.35), (17, r.uniform(0, 6), 0.5))) * fold * hang[:, None]; narrow = 1 - 0.10 * np.abs(L * 2 - 1); P = p[:, None] + a * (s * wide)[None, :, None] * narrow[:, None, None] + up[:, None] * (w + fold)[..., None]; q = P + up[:, None] * thick; I = net(m, n)
    pile.add(key, np.concatenate([P.reshape(-1, 3), q.reshape(-1, 3)]), np.concatenate([I, I[:, ::-1] + m * n]))
    if fringe:
        for e, k in ((P[0], 0), (P[-1], -1)):
            for i in range(0, n, 1): b = e[i]; o = -d[0] if k == 0 else d[-1]; tube(pile, fringe, [b, b + o * 0.03 + a * r.normal(0, 0.004), b + o * 0.06 + a * r.normal(0, 0.008)], [0.0026, 0.003, 0.0012], 5)


def drape(pile, key, x0, x1, y, z0, z1, folds=9, deep=0.045, along='x', seed=0, n=140, m=26):
    """A curtain hanging in folds, gathered a little tighter at the top."""
    r = np.random.default_rng(seed); t = np.linspace(0, 1, n); z = np.linspace(0, 1, m); ph = 2 * math.pi * folds * t + 0.7 * np.sin(2 * math.pi * t * 1.7 + r.uniform(0, 6)); amp = deep * (0.8 + 0.35 * np.sin(2 * math.pi * t * 2.3 + r.uniform(0, 6))); a = x0 + (x1 - x0) * t; Z, _ = np.meshgrid(z, t); off = np.sin(ph)[:, None] * amp[:, None] * (0.55 + 0.45 * (1 - z) ** 0.7)[None] + 0.006 * np.sin(z * 9 + ph[:, None] * 0.5); go = np.cos(ph)[:, None] * 0.35 * amp[:, None]
    A = np.broadcast_to(a[:, None] + go, Z.shape); P = np.stack([A, y + off, z0 + (z1 - z0) * Z], -1) if along == 'x' else np.stack([y + off, A, z0 + (z1 - z0) * Z], -1); pile.add(key, P.reshape(-1, 3), net(n, m))


def bigleaf(L, W, bend, cup, n=10, m=7):
    """One broad leaf lying along x, drooping at its tip and cupped along the middle."""
    t = np.linspace(0, 1, n); w = W / 2 * np.clip(np.sin(math.pi * t ** 0.72), 0.02, 1) ** 0.8; s = np.linspace(-1, 1, m); X = np.repeat((L * t * np.cos(bend * t * 0.8))[:, None], m, 1); Y = w[:, None] * s[None]; Z = -(L * np.sin(bend * t * 0.8) * t)[:, None] + cup * np.abs(s)[None] * w[:, None] + 0.008 * np.sin(t * 22)[:, None] * np.abs(s)[None]; return np.stack([X, Y, Z], -1).reshape(-1, 3), net(n, m)


def plant(pile, c, high=1.5, leaves_=46, seed=2):
    """A tall houseplant with broad leaves, in a pot."""
    r = np.random.default_rng(seed); x, y, z = c; lathe(pile, 'potty', c, [(0.0, 0.0), (0.13, 0.0), (0.145, 0.02), (0.185, 0.30), (0.19, 0.33), (0.178, 0.335), (0.165, 0.30), (0.0, 0.29)]); lathe(pile, 'soilish', (x, y, z + 0.293), [(0.0, 0.004), (0.166, 0.0)])
    for k in range(3):
        a = k * 2.1 + 0.4; top = np.array([x + 0.16 * math.cos(a), y + 0.16 * math.sin(a), z + high * (1 - 0.16 * k)]); s = curve([(x + 0.03 * math.cos(a), y + 0.03 * math.sin(a), z + 0.28), (x + 0.07 * math.cos(a + 0.4), y + 0.07 * math.sin(a + 0.4), z + high * 0.45), tuple(top)], 40); tube(pile, 'stalk', s, np.linspace(0.013, 0.006, 40), 8)
        for i in range(leaves_ // 3):
            q = s[int(39 * (0.30 + 0.70 * (i + r.random()) / (leaves_ // 3)))]; P, I = bigleaf(r.uniform(0.20, 0.32), r.uniform(0.12, 0.19), r.uniform(0.3, 1.3), r.uniform(0.15, 0.35)); up = 1 - (q[2] - z) / high; P = turned(P + np.array([0.03, 0, 0]), math.degrees(i * 2.4 + a), 0, -r.uniform(18, 62) + 40 * up, q); pile.add('leafy' if r.random() < 0.8 else 'leafy2', P, I)


def book(pile, key, x, y, z, w, d, h, turn=0): block(pile, key, x - w / 2, y - d / 2, z, x + w / 2, y + d / 2, z + 0.003, 0.0008, turn, (x, y)); block(pile, key, x - w / 2, y - d / 2, z + h - 0.003, x + w / 2, y + d / 2, z + h, 0.0008, turn, (x, y)); block(pile, key, x - w / 2, y - d / 2, z, x - w / 2 + 0.004, y + d / 2, z + h, 0.0008, turn, (x, y)); block(pile, 'paper', x - w / 2 + 0.003, y - d / 2 + 0.004, z + 0.003, x + w / 2 - 0.004, y + d / 2 - 0.004, z + h - 0.003, 0, turn, (x, y))


# ───────── the electrics, as they really look ─────────
def onto(P, x, y, z, face):
    """Something drawn flat (x along the wall, y out of it, z up) put on a wall that faces this way."""
    a = {'+y': 0, '-x': 90, '-y': 180, '+x': -90}[face]; return turned(P, a) + np.array([x, y, z])


def socket(pile, x, y, z, face='+y', plug=0, white='plateW'):
    """A double socket: plate, two rockers, the holes, and a plug in one side of it if that is asked for."""
    q = Pile(); block(q, white, -0.073, 0, -0.043, 0.073, 0.009, 0.043, 0.004, seg=4)
    for s in (-1, 1):
        cx = s * 0.0355; block(q, white, cx - 0.030, 0.0085, -0.036, cx + 0.030, 0.0105, 0.036, 0.0015)
        for hx, hz, w, h in ((0, 0.012, 0.004, 0.0085), (-0.0112, -0.010, 0.0075, 0.0045), (0.0112, -0.010, 0.0075, 0.0045)): block(q, 'hole', cx + hx - w / 2, 0.0100, hz - h / 2 - 0.004, cx + hx + w / 2, 0.01085, hz + h / 2 - 0.004)
        block(q, white, cx - 0.007 + s * 0.012, 0.010, 0.020, cx + 0.007 + s * 0.012, 0.0135, 0.035, 0.0014); block(q, 'redbit', cx - 0.005 + s * 0.012, 0.0135, 0.031, cx + 0.005 + s * 0.012, 0.0137, 0.0335)
    for s in (-1, 1): round_(q, 'chrome', (s * 0.0605, 0.0088, 0), (s * 0.0605, 0.0098, 0), 0.0032, n=14)
    if plug: s = plug; block(q, 'plugB', s * 0.0355 - 0.024, 0.0105, -0.034, s * 0.0355 + 0.024, 0.040, 0.014, 0.007, seg=4); tube(q, 'plugB', curve([(s * 0.0355, 0.026, -0.033), (s * 0.0355, 0.030, -0.10), (s * 0.05, 0.05, -0.24), (s * 0.10, 0.09, -(z - 0.012)), (s * 0.34, 0.20, -(z - 0.006)), (s * 0.62, 0.30, -(z - 0.006))], 50), 0.0034, 8)
    for k, ps in q.q.items():
        for P, I, C in ps: pile.add(k, onto(P, x, y, z, face), I)


def walllight(pile, x, y, z, face='+y'):
    """A brass arm with an opal globe on it."""
    q = Pile(); a = np.arange(1); round_(q, 'brass', (0, 0, 0), (0, 0.018, 0), 0.055, n=48); round_(q, 'brass', (0, 0.018, 0), (0, 0.026, 0), 0.047, 0.040, n=48); tube(q, 'brass', curve([(0, 0.02, 0), (0, 0.075, 0.002), (0, 0.125, 0.022), (0, 0.135, 0.065)], 30), 0.0075, 14); round_(q, 'brass', (0, 0.135, 0.062), (0, 0.135, 0.088), 0.026, 0.034, n=36)
    t = np.linspace(-1.22, math.pi / 2, 26); lathe(q, 'opal', (0, 0.135, 0.165), [(0.085 * math.cos(v), 0.085 * math.sin(v)) for v in t])
    for k, ps in q.q.items():
        for P, I, C in ps: pile.add(k, onto(P, x, y, z, face), I)


def reel(pile, x, y, turn=0):
    """The extension lead that had to do before: four holes on the floor, and its cable off across the room."""
    q = Pile(); block(q, 'plateW', -0.15, -0.032, 0, 0.15, 0.032, 0.038, 0.008, seg=4)
    for i in range(4): c = -0.105 + i * 0.07; block(q, 'hole', c - 0.018, -0.019, 0.0375, c + 0.018, 0.019, 0.0385, 0.002)
    block(q, 'plugB', -0.127, -0.024, 0.038, -0.083, 0.024, 0.068, 0.007, seg=4); block(q, 'plugW', -0.057, -0.024, 0.038, -0.013, 0.024, 0.068, 0.007, seg=4)
    for k, ps in q.q.items():
        for P, I, C in ps: pile.add(k, turned(P, turn, at=(x, y, 0)), I)


# ───────── stuff ─────────
def fabric(name, rgb, vary=0.10, weave=0.35, scale=430, sheen=0.35, rough=0.95):
    """Woven stuff: a fine bump, and its colour never quite even."""
    m = bpy.data.materials.get(name)
    if m: return m
    n = N(name); p = n.place(); a = n.noise(scale, 2, 0.6, p); b = n.noise(9, 3, 0.6, p); c = n.noise(scale * 0.35, 2, 0.6, p); k = n.math('ADD', n.math('MULTIPLY', b, 0.5), n.math('MULTIPLY', c, 0.5)); col = n.mix(k, tuple(v * (1 - vary * 2) for v in rgb), tuple(min(1, v * (1 + vary * 2)) for v in rgb)); return n.out(n.solid(col, rough, bump=a, strength=weave, dist=0.0016, sheen=sheen, spec=0.2))


def shown(name, file, rough=0.6, emit=0.0):
    n = N(name); uv = n.add('ShaderNodeUVMap', uv_map='uv'); t = n.add('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{TEX}/{file}', check_existing=True); n.t.links.new(uv.outputs[0], t.inputs[0]); return n.out(n.solid(t.outputs[0], rough, spec=0.3, coat=0.25, **(dict(emit=t.outputs[0], glow=emit) if emit else {})))


def picture_at(name, file, corners, into=None, **kw):
    """A drawn picture on a flat place: its corners from bottom left, round to top left."""
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(c) for c in corners], [], [(0, 1, 2, 3)]); u = me.uv_layers.new(name='uv'); u.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); me.materials.append(shown(name, file, **kw)); o = bpy.data.objects.new(name, me); (into or bpy.context.scene.collection).objects.link(o); return o


def framed(pile, name, file, x, y, z, w, h, face='+y', mat=0.06, wood='frameO'):
    """A print behind glass, with a mount, in a thin wooden frame."""
    q = Pile(); f = 0.016; block(q, 'mount', -w / 2, 0.004, -h / 2, w / 2, 0.012, h / 2)
    for a in ((-w / 2 - f, -h / 2 - f, w / 2 + f, -h / 2), (-w / 2 - f, h / 2, w / 2 + f, h / 2 + f), (-w / 2 - f, -h / 2, -w / 2, h / 2), (w / 2, -h / 2, w / 2 + f, h / 2)): block(q, wood, a[0], 0.0, a[1], a[2], 0.026, a[3], 0.002)
    for k, ps in q.q.items():
        for P, I, C in ps: pile.add(k, onto(P, x, y, z, face), I)
    c = np.array([(w / 2 - mat, 0.0125, -h / 2 + mat), (-w / 2 + mat, 0.0125, -h / 2 + mat), (-w / 2 + mat, 0.0125, h / 2 - mat), (w / 2 - mat, 0.0125, h / 2 - mat)]); picture_at(name, file, onto(c, x, y, z, face))


def stuff(M):
    """What the room is made of, added to the paints of the house."""
    M['sofaF'] = fabric('sofaF', (0.52, 0.455, 0.365)); M['sofaP'] = fabric('sofaP', (0.45, 0.39, 0.31), 0.05); M['cushA'] = fabric('cushA', (0.55, 0.245, 0.045), 0.08, 0.3, 300, 0.5); M['cushN'] = fabric('cushN', (0.022, 0.050, 0.075), 0.12, 0.3, 300, 0.6); M['cushC'] = fabric('cushC', (0.62, 0.57, 0.49), 0.06, 0.6, 120); M['throwF'] = fabric('throwF', (0.05, 0.105, 0.125), 0.2, 0.6, 160, 0.6); M['chairF'] = fabric('chairF', (0.42, 0.175, 0.035), 0.12, 0.5, 220, 0.6)
    M['curt'] = N('curt'); n = M['curt']; c = (0.60, 0.55, 0.47); b = n.solid(c, 0.95, bump=n.noise(300, 2, 0.6, n.place()), strength=0.25, dist=0.0015, sheen=0.3); t = n.add('ShaderNodeBsdfTranslucent'); t.inputs[0].default_value = (*c, 1); s = n.add('ShaderNodeMixShader'); s.inputs[0].default_value = 0.25; n.t.links.new(b, s.inputs[1]); n.t.links.new(t.outputs[0], s.inputs[2]); M['curt'] = n.out(s.outputs[0])
    M['oakW'] = paint('oakW', (0.33, 0.20, 0.105), 0.42, coat=0.12); M['oakD'] = paint('oakD', (0.13, 0.07, 0.035), 0.45, coat=0.1); M['frameO'] = paint('frameO', (0.40, 0.26, 0.14), 0.45); M['mount'] = paint('mount', (0.82, 0.80, 0.75), 0.9); M['brass'] = paint('brass', (0.78, 0.52, 0.22), 0.24, 1.0); M['potty'] = paint('potty', (0.62, 0.58, 0.52), 0.65); M['soilish'] = paint('soilish', (0.03, 0.022, 0.016), 1.0); M['stalk'] = paint('stalk', (0.12, 0.10, 0.05), 0.8)
    M['leafy'] = paint('leafy', (0.028, 0.105, 0.030), 0.32, coat=0.15); M['leafy2'] = paint('leafy2', (0.065, 0.17, 0.040), 0.34, coat=0.15); M['paper'] = paint('paper', (0.78, 0.75, 0.68), 0.95); M['mug'] = paint('mug', (0.70, 0.67, 0.60), 0.3, coat=0.3); M['tea'] = paint('tea', (0.10, 0.035, 0.010), 0.1); M['bookA'] = paint('bookA', (0.02, 0.055, 0.085), 0.6); M['bookB'] = paint('bookB', (0.55, 0.22, 0.05), 0.6); M['bookC'] = paint('bookC', (0.62, 0.58, 0.50), 0.7)
    M['plateW'] = paint('plateW', (0.86, 0.86, 0.85), 0.28, coat=0.35); M['hole'] = paint('hole', (0.008, 0.008, 0.009), 0.7); M['redbit'] = paint('redbit', (0.75, 0.03, 0.02), 0.4); M['plugB'] = paint('plugB', (0.012, 0.012, 0.013), 0.4); M['plugW'] = paint('plugW', (0.75, 0.75, 0.73), 0.4); M['feature'] = fabric('feature', (0.042, 0.088, 0.098), 0.05, 0.22, 90, 0.0, 0.88); M['shadeF'] = lampcloth('shadeF'); M['opal'] = glow('opal', (1.0, 0.70, 0.40), 0.0); M['floor.laminate'] = M['floor.boards'] = picture('oak', 0.7, coat=0.1, key='oakfloor')
    return M


def lampcloth(name, rgb=(1.0, 0.60, 0.28)):
    """A linen shade with its lamp behind it: brighter through the middle than at the ends."""
    n = N(name); p = n.place(); a = n.noise(260, 2, 0.7, p); e = n.add('ShaderNodeEmission', name='GLOW'); e.inputs[0].default_value = (*rgb, 1); e.inputs[1].default_value = 0; d = n.add('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (0.75, 0.68, 0.55, 1); s = n.add('ShaderNodeAddShader'); n.t.links.new(d.outputs[0], s.inputs[0]); n.t.links.new(e.outputs[0], s.inputs[1]); return n.out(s.outputs[0])


RINGS = None
def unringed(t, I, C):
    """The app rings each fitting in the colour of its circuit: here they are plain."""
    if C is None: return I
    c = C[I].mean(1); mx, mn = c.max(1), c.min(1); return I[(mx - mn) < 0.35 * np.maximum(mx, 1e-3)]


def house_round(t, M):
    """The house itself about the room, with the wall behind the sofa painted."""
    s = shell(t)
    for k in list(s.q):
        b, st, kind = k.split('|')
        if kind == 'things': s.q[k] = [(P, without(P, unringed(t, I, C), [(1.6, -2.6, 1.7, 2.9, -1.4, 2.42)]), C) for P, I, C in s.q[k]]
    s.q = {k: [x for x in v if len(x[1])] for k, v in s.q.items()}; s.q = {k: v for k, v in s.q.items() if v}; s.add('House|0|feature', [(LEFT, BACK + 0.0015, 0), (RIGHT, BACK + 0.0015, 0), (RIGHT, BACK + 0.0015, 2.42), (LEFT, BACK + 0.0015, 2.42)], [[1, 0, 3], [1, 3, 2]]); return s.down(lambda k: paint_for(M, k), '')


BACK, LEFT, RIGHT, FRONT = -3.95, 0.11, 4.45, -0.11
def room(M, new=False, tidy=True):
    """The furniture. `new` puts the socket and the light on the wall, and takes the extension lead away."""
    p, h = Pile(), Pile()   # soft things, shaded smooth; hard things
    # sofa: three seats against the back wall
    x0, x1, yb = 0.80, 2.98, BACK + 0.06; w = x1 - x0; arm = 0.20; deep = 0.96; yf = yb + deep
    soft(p, 'sofaF', ((x0 + x1) / 2, yb + deep / 2, 0.245), (w - 0.04, deep - 0.04, 0.21), 0.05, 0.006); soft(p, 'sofaF', ((x0 + x1) / 2, yb + 0.14, 0.50), (w - 0.30, 0.26, 0.66), 0.09, 0.015, tilt=5, crease=0.003)
    for i, x in enumerate((x0 + arm / 2, x1 - arm / 2)): soft(p, 'sofaF', (x, yb + deep / 2 + 0.005, 0.40), (arm, deep, 0.50), 0.085, 0.012, crease=0.003, seed=i)
    n = 3; k = (w - 2 * arm) / n
    for i in range(n):
        x = x0 + arm + (i + 0.5) * k; q = soft(p, 'sofaF', (x, yb + 0.22 + 0.375, 0.425), (k - 0.008, 0.76, 0.17), 0.055, 0.026, n=24, crease=0.0035, seed=10 + i); soft(p, 'sofaF', (x, yb + 0.33, 0.70), (k - 0.012, 0.20, 0.47), 0.085, 0.045, n=24, tilt=13, crease=0.005, seed=20 + i)
        a, b, r = (k - 0.008) / 2, 0.38, 0.05; pts = [(x + sx * (a - r) + r * math.cos(t) * 1, yb + 0.595 + sy * (b - r) + r * math.sin(t), 0.487) for sx, sy, t0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 3 * math.pi / 2)) for t in np.linspace(t0, t0 + math.pi / 2, 8)]; tube(p, 'sofaP', pts, 0.0055, 8, True)
    for x in (x0 + 0.09, x1 - 0.09):
        for y in (yb + 0.09, yf - 0.09): round_(h, 'oakD', (x, y, 0), (x, y, 0.15), 0.014, 0.022, 20)
    pillow(p, 'cushA', (x0 + 0.42, yb + 0.55, 0.735), 0.46, 0.46, 0.17, 10, 20, 6, seed=1, edge='cushA'); pillow(p, 'cushN', (x1 - 0.45, yb + 0.55, 0.735), 0.48, 0.48, 0.18, -12, 21, -7, seed=2, edge='cushN'); pillow(p, 'cushC', (x1 - 0.80, yb + 0.61, 0.70), 0.50, 0.32, 0.15, 6, 24, 3, seed=3)
    cloth(p, 'throwF', [(1.95, yf + 0.02, 0.20), (1.95, yf + 0.005, 0.40), (1.95, yf - 0.05, 0.515), (1.95, yb + 0.62, 0.518), (1.95, yb + 0.47, 0.56), (1.95, yb + 0.40, 0.82), (1.95, yb + 0.30, 0.955), (1.95, yb + 0.16, 0.90)], 0.46, fringe='throwF') if False else cloth(p, 'throwF', [(x1 - 0.30, yb + 0.66, 0.525), (x1 - 0.215, yb + 0.66, 0.56), (x1 - 0.175, yb + 0.66, 0.655), (x1 - 0.10, yb + 0.66, 0.672), (x1 - 0.015, yb + 0.66, 0.645), (x1 + 0.018, yb + 0.66, 0.52), (x1 + 0.022, yb + 0.66, 0.32), (x1 + 0.03, yb + 0.66, 0.17)], 0.44, (0, 1, 0), fringe='throwF')
    # an open book left on the other arm
    for s in (-1, 1): soft(h, 'paper', (x0 + 0.10 + s * 0.052, yb + 0.60, 0.672), (0.10, 0.155, 0.014), 0.004, 0.004, 6, roll=s * 7)
    block(h, 'bookB', x0 - 0.008, yb + 0.518, 0.660, x0 + 0.208, yb + 0.682, 0.664, 0.001)
    # rug, and a round table on it
    rx0, rx1, ry0, ry1 = 0.75, 3.45, -2.95, -1.10; import tex2
    rug = Pile(); block(rug, 'k', rx0, ry0, 0.0, rx1, ry1, 0.010, 0.004); rug.down({'k': paint('rugback', (0.42, 0.37, 0.29), 1.0)}, 'rug ')
    r = np.random.default_rng(3); m = 260000; x, y = r.uniform(rx0, rx1, m), r.uniform(ry0, ry1, m); dk = tex2.rugness(x - rx0, y - ry0)[:, None]; tone = r.uniform(0.72, 1.15, m)[:, None]; col = (np.array([0.60, 0.545, 0.45]) * (1 - dk) + np.array([0.045, 0.060, 0.070]) * dk) * tone; a = r.uniform(0, 6.283, m); hi = r.uniform(0.008, 0.017, m); wd = 0.0021; lean = r.normal(0, 0.007, (m, 2)); A = np.stack([x - np.cos(a) * wd, y - np.sin(a) * wd, np.full(m, 0.009)], 1); B = np.stack([x + np.cos(a) * wd, y + np.sin(a) * wd, np.full(m, 0.009)], 1); C = np.stack([x + lean[:, 0], y + lean[:, 1], 0.009 + hi], 1)
    n_ = N('rugpile'); vc = n_.add('ShaderNodeVertexColor', layer_name='col'); lay('rug pile', np.stack([A, B, C], 1).reshape(-1, 3), np.arange(m * 3).reshape(-1, 3), n_.out(n_.solid(vc.outputs[0], 1.0, spec=0.1, sheen=0.2)), np.repeat(col, 3, 0))
    tx, ty = 2.02, -2.0; lathe(h, 'oakW', (tx, ty, 0), [(0.0, 0.365), (0.395, 0.365), (0.415, 0.375), (0.42, 0.388), (0.412, 0.400), (0.40, 0.404), (0.0, 0.404)], 72)
    for i in range(3): a = i * 2.094 + 0.5; round_(h, 'oakD', (tx + 0.36 * math.cos(a), ty + 0.36 * math.sin(a), 0.01), (tx + 0.27 * math.cos(a), ty + 0.27 * math.sin(a), 0.37), 0.013, 0.02, 20)
    book(h, 'bookA', tx - 0.12, ty + 0.03, 0.404, 0.27, 0.20, 0.028, 12); book(h, 'bookC', tx - 0.115, ty + 0.035, 0.432, 0.23, 0.17, 0.022, 4)
    lathe(h, 'mug', (tx + 0.16, ty + 0.15, 0.404), [(0.0, 0.0), (0.036, 0.0), (0.040, 0.004), (0.041, 0.088), (0.039, 0.090), (0.036, 0.088), (0.0355, 0.070), (0.0, 0.069)]); lathe(h, 'tea', (tx + 0.16, ty + 0.15, 0.476), [(0.0, 0.001), (0.036, 0.0)]); tube(h, 'mug', curve([(tx + 0.198, ty + 0.15, 0.475), (tx + 0.228, ty + 0.15, 0.468), (tx + 0.228, ty + 0.15, 0.434), (tx + 0.199, ty + 0.15, 0.424)], 20), 0.0055, 10)
    lathe(h, 'potty', (tx + 0.10, ty - 0.17, 0.404), [(0.0, 0.0), (0.045, 0.0), (0.062, 0.03), (0.066, 0.07), (0.050, 0.125), (0.024, 0.16), (0.022, 0.185), (0.027, 0.195), (0.021, 0.19), (0.018, 0.16), (0.0, 0.155)])
    r = np.random.default_rng(9)
    for i in range(7): a, l = r.uniform(0, 6.28), r.uniform(0.10, 0.20); top = np.array([tx + 0.10 + l * math.cos(a), ty - 0.17 + l * math.sin(a), 0.404 + r.uniform(0.38, 0.55)]); s = curve([(tx + 0.10, ty - 0.17, 0.58), (tx + 0.10 + l * 0.35 * math.cos(a), ty - 0.17 + l * 0.35 * math.sin(a), 0.75), tuple(top)], 20); tube(p, 'stalk', s, 0.0016, 5); [p.add('dry', *(lambda P, I: (turned(P, r.uniform(0, 360), 0, r.uniform(-70, -20), s[j]), I))(*bigleaf(0.055, 0.02, 0.5, 0.2, 5, 3))) for j in range(6, 20)]
    M['dry'] = paint('dry', (0.52, 0.36, 0.17), 0.8)
    # an easy chair by the side window
    cx, cy = 0.72, -1.72; e = dict(turn=-62, about=(cx, cy))
    soft(p, 'chairF', (cx, cy, 0.30), (0.74, 0.74, 0.16), 0.07, 0.01, crease=0.003, **e); soft(p, 'chairF', (cx, cy + 0.02, 0.435), (0.56, 0.62, 0.15), 0.065, 0.03, crease=0.004, seed=4, **e); soft(p, 'chairF', (cx, cy - 0.31, 0.60), (0.70, 0.17, 0.62), 0.085, 0.03, tilt=12, crease=0.004, seed=5, **e)
    for s in (-1, 1): soft(p, 'chairF', (cx + s * 0.335, cy + 0.0, 0.46), (0.12, 0.70, 0.36), 0.058, 0.008, crease=0.003, seed=6 + s, **e)
    for sx in (-1, 1):
        for sy in (-1, 1): q = turned(np.array([[sx * 0.29, sy * 0.29, 0.0], [sx * 0.26, sy * 0.26, 0.24]]), -62) + np.array([cx, cy, 0]); round_(h, 'oakD', q[0], q[1], 0.012, 0.02, 18)
    pillow(p, 'cushC', tuple(turned(np.array([[0.02, -0.14, 0.62]]), -62)[0] + np.array([cx, cy, 0])), 0.42, 0.42, 0.15, -62, 18, 4, seed=7)
    # plant, lamp, pictures, curtains
    plant(p, (0.42, -3.50, 0), 1.62, 48)
    lx, ly = 4.02, -3.52; lathe(h, 'black', (lx, ly, 0), [(0.0, 0.0), (0.15, 0.0), (0.152, 0.010), (0.146, 0.018), (0.02, 0.026), (0.0, 0.026)]); round_(h, 'black', (lx, ly, 0.02), (lx, ly, 1.46), 0.010, n=16); lathe(p, 'shadeF', (lx, ly, 1.34), [(0.205, 0.0), (0.165, 0.30)], 60); lathe(h, 'brass', (lx, ly, 1.44), [(0.0, 0.0), (0.022, 0.0), (0.022, 0.05), (0.0, 0.05)])
    framed(h, 'art hills', 'art-hills.png', 2.36, BACK + 0.0015, 1.58, 1.02, 0.72, '+y'); framed(h, 'art stones', 'art-stones.png', LEFT, -3.02, 1.55, 0.44, 0.58, '+x'); framed(h, 'art leaf', 'art-leaf.png', LEFT, -0.72, 1.55, 0.44, 0.58, '+x')
    for a, b in ((1.02, 1.42), (2.98, 3.38)): drape(p, 'curt', a, b, FRONT - 0.07, 0.02, 2.24, 5, seed=int(a * 10))
    for a, b in ((-2.92, -2.58), (-1.42, -1.08)): drape(p, 'curt', a, b, LEFT + 0.08, 0.02, 2.24, 5, along='y', seed=int(-a * 10))
    round_(h, 'black', (0.85, FRONT - 0.07, 2.26), (3.55, FRONT - 0.07, 2.26), 0.012, n=14); round_(h, 'black', (LEFT + 0.08, -3.06, 2.26), (LEFT + 0.08, -0.94, 2.26), 0.012, n=14)
    for q in ((0.85, FRONT - 0.07, 2.26), (3.55, FRONT - 0.07, 2.26), (LEFT + 0.08, -3.06, 2.26), (LEFT + 0.08, -0.94, 2.26)): t = np.linspace(-math.pi / 2, math.pi / 2, 12); lathe(h, 'black', q, [(0.024 * math.cos(v), 0.024 * math.sin(v)) for v in t], 20)
    # sideboard and television, on the wall by the way in
    block(h, 'oakW', 4.03, -2.95, 0.14, 4.44, -1.25, 0.56, 0.006); [block(h, 'oakD', 4.028, -2.95 + i * 0.567 + 0.004, 0.15, 4.034, -2.95 + (i + 1) * 0.567 - 0.004, 0.55, 0.001) for i in range(3)]; [round_(h, 'oakD', (x, y, 0), (x, y, 0.15), 0.012, 0.018, 16) for x in (4.09, 4.38) for y in (-2.87, -1.33)]
    block(h, 'black', 4.395, -2.76, 0.70, 4.43, -1.44, 1.45, 0.006); block(h, 'screen', 4.391, -2.752, 0.708, 4.396, -1.448, 1.442)
    # the light over the middle of the room: an opal dome close up to the ceiling, turned low
    dome = Pile(); lathe(dome, 'brass', (2.25, -2.0, 2.365), [(0.0, 0.0), (0.165, 0.0), (0.17, 0.006), (0.17, 0.036), (0.0, 0.036)], 60); t = np.linspace(-math.pi / 2, 0, 16); lathe(dome, 'opal2', (2.25, -2.0, 2.37), [(0.155 * math.cos(v), 0.075 * math.sin(v)) for v in t], 60); M['opal2'] = glow('opal2', (1.0, 0.66, 0.36), 1.6)
    for o in dome.down(M, 'dome ', smooth=True).values(): o.visible_shadow = False
    if new:
        socket(h, 3.30, BACK + 0.0015, 0.45, '+y', plug=-1); walllight(h, 1.30, BACK + 0.0015, 1.80)
        tube(h, 'plugB', curve([(3.30 + 0.42, BACK + 0.30, 0.006), (3.80, BACK + 0.36, 0.006), (lx - 0.12, ly + 0.02, 0.008), (lx - 0.10, ly, 0.02)], 30), 0.0034, 8) if False else None
    else:
        reel(h, 3.34, BACK + 0.42, 14); tube(h, 'plugB', curve([(3.235, BACK + 0.40, 0.06), (3.30, BACK + 0.30, 0.02), (3.52, BACK + 0.22, 0.006), (3.80, BACK + 0.34, 0.006), (lx - 0.13, ly, 0.006)], 40), 0.0034, 8); tube(h, 'plugW', curve([(3.485, BACK + 0.46, 0.012), (3.60, BACK + 0.62, 0.006), (3.52, -2.95, 0.006), (3.66, -2.45, 0.006), (3.92, -2.25, 0.006), (4.0, -1.9, 0.006)], 60), 0.0040, 8); tube(h, 'plugW', curve([(3.305, BACK + 0.41, 0.06), (3.22, BACK + 0.52, 0.03), (3.12, -3.0, 0.006), (3.05, -2.7, 0.0085)], 30), 0.0026, 8)
    p.down(M, 'soft ', smooth=True); h.down(M, 'hard '); return p


LAMPS = {}
def lights(M, on=1.0, window=1.0, up=1.0):
    """How the room is lit: a lamp in the corner, a little from above, what is left of the day at the windows."""
    a = lamp('POINT', (4.02, -3.52, 1.50), 34 * on, WARM, 0.07, name='floor lamp'); b = lamp('SPOT', (4.02, -3.52, 1.60), 95 * on, WARM, 0.05, (4.02, -3.52, 3.0), 'floor lamp up'); b.data.spot_size = 2.0; b.data.spot_blend = 0.8; c = lamp('SPOT', (4.02, -3.52, 1.40), 95 * on, WARM, 0.05, (4.02, -3.52, 0.0), 'floor lamp down'); c.data.spot_size = 2.1; c.data.spot_blend = 0.8
    d = lamp('AREA', (2.25, -2.0, 2.34), 20 * up, (1.0, 0.62, 0.32), 0.9, (2.25, -2.0, 0), 'over'); d.data.shape = 'DISK'; e = lamp('POINT', (2.25, -2.0, 2.24), 3 * up, WARM, 0.10, name='globe')
    f = lamp('AREA', (0.10, -2.0, 1.5), 13 * window, (0.36, 0.52, 1.0), 1.1, (3, -2.0, 1.1), 'day side'); g = lamp('AREA', (2.2, -0.10, 1.5), 12 * window, (0.36, 0.52, 1.0), 1.5, (2.2, -3, 1.0), 'day front'); bpy.data.materials['shadeF'].node_tree.nodes['GLOW'].inputs[1].default_value = 2.6 * on
    for o in (d, f, g): o.visible_camera = False; o.visible_glossy = False
    for o in (a, b, c, e): o.visible_camera = False
    k = lamp('AREA', (5.3, -1.3, 2.34), 26 * on, WARM, 0.5, (5.3, -1.3, 0), 'hall'); k.data.shape = 'DISK'; k.visible_camera = False
    LAMPS.update(lamp=(a, b, c), over=(d, e), day=(f, g)); return LAMPS


def newlight(M, v=1.0):
    """The new wall light, from off to on."""
    if 'new' not in LAMPS: k = lamp('POINT', (1.30, BACK + 0.135, 1.965), 34, WARM, 0.085, name='wall light'); k.visible_camera = False; LAMPS['new'] = (k,)
    LAMPS['new'][0].data.energy = 34 * v; bpy.data.materials['opal'].node_tree.nodes['GLOW'].inputs[1].default_value = 7.5 * v


def outside_(M):
    """What there is to see from its windows: a hedge, trees and a dusk sky."""
    P = Pile(); sheet(P, 'grass', -40, -40, 50, 40, -0.06); P.down(dict(grass=picture('grass', 1.0)), 'out '); g = leaf_mat('hedgeleaf', (0.07, 0.135, 0.032), 0.25); dark = paint('hedgein', (0.006, 0.012, 0.004), 1.0); hedge('hedgeS', -3.6, -9, -2.9, 4, 1.7, g, dark, 3, 60000); hedge('hedgeF', -3, 6.2, 11.7, 6.9, 1.15, g, dark, 4, 60000); trees(M, leave=(3, 5, 7, 9, 10, 12, 13, 14))
    dusk((1.0, 0.44, 0.17), (0.40, 0.34, 0.47), (0.05, 0.11, 0.29), 0.75, 0.9)

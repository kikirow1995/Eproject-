# The site developers' film: a wall that had just been plastered, cut open again to move a socket.
# python chase.py look [seconds…] | roll
import os, sys; from living import *; from roll import roll
look = sys.argv[1] == 'look'
sc = light(*((960, 540, 24) if look else (1920, 1080, 48)))
R = np.random.default_rng(7)
NEW, OLD, Z0 = -0.37, 0.43, 0.47          # where the new box and the old one are, and how high
BOX = (0.0675, 0.0365)                     # half a double box

# ───────── noise ─────────
def noise(shape, step, seed, octaves=4, rough=0.55):
    """Smooth unevenness over a net of places, about −1 to 1; step is how big its largest lumps are, in places."""
    from scipy.ndimage import zoom
    r = np.random.default_rng(seed); out = np.zeros(shape); a = 1.0; s = step
    for _ in range(octaves):
        g = r.normal(0, 1, (int(shape[0] / s) + 4, int(shape[1] / s) + 4)); z = zoom(g, s, order=3)
        ox, oy = (int(r.integers(0, max(1, z.shape[k] - shape[k]))) for k in (0, 1)); out += a * z[ox:ox + shape[0], oy:oy + shape[1]]; a *= rough; s = max(1.0, s / 2)
    return out / 1.7
def step_(x, a, b): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)

# ───────── the wall ─────────
D = 0.0013; Xa = np.arange(-1.40, 1.40 + D, D); Za = np.arange(-0.01, 1.30 + D, D); FULL = (len(Xa), len(Za))
def lines_(a, lo, hi, far=7): i = np.arange(len(a)); return np.unique(np.r_[i[::far], i[(a > lo) & (a < hi)], i[-1]])
ix, iz = lines_(Xa, -0.60, 0.56), lines_(Za, 0.33, 0.61); X, Zs = Xa[ix], Za[iz]; XX, ZZ = np.meshgrid(X, Zs, indexing='ij'); sh = XX.shape; print('net', sh, flush=True)
def net_noise(step, seed, octaves=4, rough=0.55): return noise(FULL, step, seed, octaves, rough)[np.ix_(ix, iz)]
big, mid, fine, tiny = net_noise(64, 1), net_noise(26, 2), net_noise(10, 3), net_noise(4.5, 4)
def rect(cx, cz, hx, hz): qx, qz = np.abs(XX - cx) - hx, np.abs(ZZ - cz) - hz; return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0)
run = rect((NEW + OLD) / 2, Z0, (OLD - NEW) / 2, 0.0005)
# how far outside the broken plaster, and how far outside the cut in the blockwork
plaster = np.minimum(run - 0.037, rect(NEW, Z0, BOX[0] + 0.017, BOX[1] + 0.016)) - 0.0135 * big - 0.0085 * mid - 0.0040 * fine - 0.0014 * tiny
neat = rect(OLD, Z0, BOX[0] + 0.0012, BOX[1] + 0.0012); plaster = np.where(XX > OLD - 0.02, np.minimum(np.where(XX < OLD - BOX[0] + 0.004, plaster, 1), neat), plaster)
cut = np.minimum(np.minimum(run - 0.0165 - 0.003 * mid - 0.0018 * fine, rect(NEW, Z0, BOX[0] + 0.004, BOX[1] + 0.004) - 0.002 * fine), neat)
T = 0.0125; edge = 0.0016 + 0.0034 * np.clip(0.5 + 0.8 * mid, 0, 1)
down = T * step_(-plaster, -0.0003, edge * 1.5) + (0.0009 * fine + 0.0006 * tiny) * step_(-plaster, 0.001, 0.004)
deep = step_(-cut, -0.001, 0.0032) * (plaster < 0); inbox = np.minimum(rect(NEW, Z0, *BOX), neat)
down += deep * (0.021 + 0.0022 * mid + 0.0018 * fine + 0.0009 * tiny) + 0.018 * step_(-inbox, 0, 0.003) * (plaster < 0)
# trowel marks, slow hollows, and the paper-thin cracks that run off from the edge
flat = 1 - step_(-plaster, -0.004, 0.0); tro = net_noise(170, 9, 3) * 0.0016 + net_noise(55, 10, 2) * 0.00050 + 0.00035 * np.sin((XX * math.cos(0.5) + ZZ * math.sin(0.5) + 0.02 * net_noise(120, 12, 2)) * 2 * math.pi / 0.085) * np.clip(net_noise(200, 11, 2), 0, 1)
crack = np.full(sh, 1.0)
for x0, z0, a, L in ((-0.20, 0.555, 1.35, 0.10), (0.02, 0.405, -1.9, 0.085), (0.30, 0.525, 0.8, 0.10), (-0.50, 0.44, -2.6, 0.09), (0.17, 0.41, -1.2, 0.07), (-0.05, 0.53, 2.0, 0.09)):
    px, pz = x0, z0
    for k in range(26): a += R.normal(0, 0.22); nx, nz = px + math.cos(a) * L / 26, pz + math.sin(a) * L / 26; d = np.hypot(XX - px, ZZ - pz); w = 0.0011 * (1 - k / 27); crack = np.minimum(crack, np.clip(d / max(w, 0.0004), 0, 1)) if w > 0 else crack; px, pz = nx, nz
P = np.stack([XX, down + tro * flat + 0.0006 * (1 - crack) * flat, ZZ], -1).reshape(-1, 3)
# what colour each place is
skim, coat, blk, joint = np.array([0.70, 0.475, 0.355]), np.array([0.43, 0.315, 0.255]), np.array([0.31, 0.305, 0.295]), np.array([0.46, 0.44, 0.41])
m = net_noise(210, 21, 4); C = skim * (1 + 0.12 * m[..., None] + 0.05 * net_noise(40, 22, 3)[..., None]); damp = np.clip(net_noise(170, 23, 3) * 0.8 - 0.30 + 0.7 * (0.40 - ZZ), 0, 1)[..., None]; C = C * (1 - 0.36 * damp)
C = np.where((down > 0.0012)[..., None], np.array([0.76, 0.565, 0.45]) * (1 + 0.08 * fine[..., None]), C); C = np.where((down > 0.0036)[..., None], np.array([0.56, 0.40, 0.32]) * (1 + 0.22 * fine[..., None] + 0.12 * tiny[..., None]), C)
bz = (ZZ - 0.448) % 0.225; row = np.floor((ZZ - 0.448) / 0.225); bx = (XX + 0.11 + 0.225 * (row % 2)) % 0.45; mortar = ((bz < 0.010) | (bx < 0.010))[..., None]
stone = blk * (1 + 0.16 * mid[..., None] + 0.20 * tiny[..., None] + 0.12 * fine[..., None]); C = np.where((down > T - 0.0016)[..., None], np.where(mortar, joint * (1 + 0.12 * tiny[..., None]), stone), C); C = np.where((deep > 0.6)[..., None], np.where(mortar, joint * 1.08, np.array([0.40, 0.385, 0.365]) * (1 + 0.16 * tiny[..., None] + 0.1 * mid[..., None])), C)
dust = np.clip(np.exp(-np.maximum(plaster, 0) / 0.014) * (0.55 + 0.4 * mid) + np.exp(-np.maximum(plaster, 0) / 0.05) * (ZZ < Z0) * 0.35, 0, 1)[..., None] * (plaster > 0)[..., None]; C = C * (1 - 0.42 * dust) + np.array([0.80, 0.70, 0.62]) * 0.42 * dust; C = C * (0.45 + 0.55 * crack[..., None]) if True else C; C = np.clip(C, 0, 1).reshape(-1, 3)

def meshed(name, P, I, mat, C=None, smooth=True):
    me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', np.asarray(P, np.float32).ravel()); me.loops.add(len(I) * 3); me.loops.foreach_set('vertex_index', np.asarray(I, np.int32).ravel()); me.polygons.add(len(I)); me.polygons.foreach_set('loop_start', np.arange(0, len(I) * 3, 3, dtype=np.int32)); me.update(calc_edges=True)
    if smooth: me.shade_smooth()
    if C is not None: a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([C, np.ones((len(C), 1))], 1).astype(np.float32).ravel())
    me.materials.append(mat); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def coloured(name, rough=0.86, bump=0.10, scale=900):
    n = N(name); a = n.add('ShaderNodeVertexColor', layer_name='c'); b = n.add('ShaderNodeBsdfPrincipled'); n.t.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = 0.25
    g = n.add('ShaderNodeNewGeometry'); t = n.add('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 3; n.t.links.new(g.outputs['Position'], t.inputs['Vector']); u = n.add('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; u.inputs['Distance'].default_value = 0.001; n.t.links.new(t.outputs[0], u.inputs['Height']); n.t.links.new(u.outputs[0], b.inputs['Normal']); return n.out(b.outputs[0])
PL = coloured('plaster'); meshed('wall', P, net(sh[0], sh[1])[:, ::-1], PL, C)
# ───────── boxes, cable, tools ─────────
steel = paint('steelbox', (0.66, 0.67, 0.68), 0.40, 0.72)
MM = dict(steel=steel, rubber=paint('grommet', (0.012, 0.012, 0.013), 0.6), sheath=paint('sheath', (0.235, 0.24, 0.25), 0.48), brown=paint('core-br', (0.115, 0.045, 0.018), 0.42), blue=paint('core-bl', (0.02, 0.09, 0.40), 0.42), gy=paint('core-e', (0.10, 0.36, 0.05), 0.45), copper=paint('copper', (0.80, 0.36, 0.18), 0.25, 1.0), white=paint('plate', (0.80, 0.80, 0.79), 0.32), slot=paint('slot', (0.01, 0.01, 0.01), 0.6), red=paint('neon', (0.55, 0.02, 0.015), 0.35), clip=paint('clip', (0.72, 0.72, 0.70), 0.45), handle=paint('ash', (0.42, 0.24, 0.10), 0.5), head=paint('head', (0.30, 0.31, 0.33), 0.45, 1.0), bol=paint('bol', (0.42, 0.43, 0.45), 0.38, 1.0), guard=paint('guard', (0.75, 0.30, 0.02), 0.5))
Q = Pile()
def backbox(cx, d0=0.0015, d1=0.036):
    hx, hz = BOX; t = 0.0012
    block(Q, 'steel', cx - hx, d1 - t, Z0 - hz, cx + hx, d1, Z0 + hz, 0.0004)
    for a, b, c, d in ((cx - hx, Z0 - hz, cx - hx + t, Z0 + hz), (cx + hx - t, Z0 - hz, cx + hx, Z0 + hz), (cx - hx, Z0 - hz, cx + hx, Z0 - hz + t), (cx - hx, Z0 + hz - t, cx + hx, Z0 + hz)): block(Q, 'steel', a, d0, b, c, d1, d, 0.0004)
    for s in (-1, 1): block(Q, 'steel', cx + s * (hx - 0.007) - 0.006, d0 + 0.0012, Z0 - 0.007, cx + s * (hx - 0.007) + 0.006, d0 + 0.0028, Z0 + 0.007, 0.0004); tube(Q, 'slot', [(cx + s * (hx - 0.0085), d0 + 0.0004, Z0), (cx + s * (hx - 0.0085), d0 + 0.004, Z0)], 0.0017, 14)
    for a, b in ((-0.03, 0.0), (0.0, 0.0), (0.03, 0.0)): tube(Q, 'slot', [(cx + a, d1 - 0.0022, Z0 + b), (cx + a, d1 - 0.0012, Z0 + b)], 0.0098, 24); tube(Q, 'steel', [(cx + a, d1 - 0.0025, Z0 + b), (cx + a, d1 - 0.0013, Z0 + b)], 0.0090, 24)
backbox(NEW); backbox(OLD)
def flat_(key, pts, a, b, n=16):
    """A flat cable: a wide, a narrow; b across it."""
    p = np.asarray(pts, float); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); s = np.zeros_like(p); w = np.array([0, 0, 1.0])
    for i in range(len(p)): w = w - d[i] * (w @ d[i]); w /= np.linalg.norm(w); s[i] = w
    u = np.cross(s, d); q = np.arange(n) / n * 2 * math.pi; ca, sa = np.sign(np.cos(q)) * np.abs(np.cos(q)) ** 0.75, np.sign(np.sin(q)) * np.abs(np.sin(q)) ** 0.75; V = p[:, None] + ca[None, :, None] * s[:, None] * a + sa[None, :, None] * u[:, None] * b; I = []
    for i in range(len(p) - 1):
        for k in range(n): l = (k + 1) % n; I += [[i * n + k, (i + 1) * n + k, (i + 1) * n + l], [i * n + k, (i + 1) * n + l, i * n + l]]
    Q.add(key, V.reshape(-1, 3), np.array(I))
way_ = curve([(OLD - BOX[0] - 0.004, 0.024, Z0), (0.27, 0.023, Z0 - 0.004), (0.12, 0.018, Z0 + 0.003), (-0.03, 0.020, Z0 - 0.003), (-0.17, 0.021, Z0 + 0.003), (NEW + BOX[0] + 0.012, 0.022, Z0), (NEW + BOX[0] - 0.012, 0.022, Z0), (NEW + 0.022, 0.018, Z0 - 0.001), (NEW - 0.004, 0.000, Z0 - 0.004), (NEW - 0.020, -0.028, Z0 - 0.014), (NEW - 0.030, -0.052, Z0 - 0.034)], 150)
flat_('sheath', way_, 0.0050, 0.0028); tube(Q, 'rubber', [(NEW + BOX[0] - 0.003, 0.022, Z0), (NEW + BOX[0] + 0.003, 0.022, Z0)], 0.0092, 24)
for x in (0.30, 0.08, -0.10): i = int(np.argmin(np.abs(way_[:, 0] - x))); q = way_[i]; block(Q, 'clip', x - 0.0035, q[1] - 0.0048, q[2] - 0.0068, x + 0.0035, q[1] + 0.004, q[2] + 0.0068, 0.0012); tube(Q, 'head', [(x, q[1] - 0.0066, q[2] + 0.0086), (x, q[1] + 0.004, q[2] + 0.0086)], 0.0017, 10); block(Q, 'clip', x - 0.003, q[1] - 0.004, q[2] + 0.005, x + 0.003, q[1] + 0.003, q[2] + 0.0115, 0.001)
E = way_[-1]; dr = way_[-1] - way_[-4]; dr /= np.linalg.norm(dr)
for key, o, pts in (('brown', (0, 0, 0.0026), [(-0.014, -0.030, -0.006), (-0.036, -0.048, 0.006), (-0.052, -0.052, 0.022)]), ('blue', (0, 0, -0.0026), [(-0.010, -0.028, -0.026), (-0.026, -0.042, -0.040), (-0.046, -0.046, -0.044)]), ('gy', (0, 0, 0), [(0.000, -0.030, -0.030), (-0.004, -0.048, -0.050), (-0.016, -0.060, -0.064)])):
    c_ = curve([E - dr * 0.01 + np.array(o), E + dr * 0.004 + np.array(o)] + [E + np.array(o) + np.array(v) for v in pts], 44); tube(Q, key, c_, 0.0021 if key != 'gy' else 0.0018, 12); d2 = c_[-1] - c_[-3]; d2 /= np.linalg.norm(d2); tube(Q, 'copper', [c_[-1] - d2 * 0.001, c_[-1] + d2 * 0.011], 0.0011, 10)
# the old socket's front, off, leaning on the wall
F = Pile(); block(F, 'white', -0.073, -0.0095, -0.043, 0.073, 0, 0.043, 0.0032)
for s in (-1, 1):
    c = s * 0.036; block(F, 'slot', c - 0.0021, -0.0098, 0.004, c + 0.0021, -0.0092, 0.0125, 0.0003); [block(F, 'slot', c + q * 0.011 - 0.0033, -0.0098, -0.0125, c + q * 0.011 + 0.0033, -0.0092, -0.0085, 0.0003) for q in (-1, 1)]; block(F, 'white', s * 0.014 - 0.0055, -0.0122, 0.020, s * 0.014 + 0.0055, -0.009, 0.034, 0.0012); block(F, 'red', s * 0.014 - 0.0035, -0.0125, 0.031, s * 0.014 + 0.0035, -0.012, 0.0335, 0.0004); tube(F, 'steel', [(s * 0.060, -0.0101, 0), (s * 0.060, -0.009, 0)], 0.0034, 20)
def moved(pile, turn, tilt, roll_, at):
    for key, parts in pile.q.items():
        for q in parts: Q.add(key, turned(np.asarray(q[0]), turn, tilt, roll_, at), np.asarray(q[1]))
moved(F, -9, -17, 3, (0.585, -0.030, 0.048))

# ───────── the floor, what fell on it, and the tools ─────────
gx, gy = np.meshgrid(np.linspace(-3, 3, 420), np.linspace(-2.6, 0.02, 260), indexing='ij'); q = np.stack([gx, gy, np.zeros_like(gx)], -1).reshape(-1, 3); near_ = np.exp(q[:, 1] / 0.16) * np.exp(-((q[:, 0] - 0.0) / 0.62) ** 2); q[:, 2] += near_ * 0.006 * np.clip(1 + lumps(q, 0.09, 41), 0, 2) + 0.0012 * lumps(q, 0.05, 42) * near_; base = np.array([0.33, 0.30, 0.265]) * (1 + 0.10 * lumps(q, 0.7, 43) + 0.06 * lumps(q, 0.06, 44))[:, None]; w = np.clip(near_ * 1.5 + 0.28 * np.exp(q[:, 1] / 0.6) * (0.7 + 0.5 * lumps(q, 0.2, 45)), 0, 1)[:, None]; meshed('floor', q, net(420, 260), coloured('screed', 0.9, 0.2, 500), np.clip(base * (1 - w) + np.array([0.70, 0.58, 0.50]) * w, 0, 1))
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1); bm.verts.ensure_lookup_table(); IV = np.array([v.co[:] for v in bm.verts]); II = np.array([[v.index for v in f_.verts] for f_ in bm.faces]); bm.free()
Pv, Pi, Pc, at = [], [], [], 0
for k in range(620):
    s = 0.0022 + 0.017 * R.random() ** 4.2; x = R.normal(0.02, 0.36); y = -0.004 - s - abs(R.normal(0, 0.075)) * (1.7 if s < 0.006 else 1.0); sc_ = np.array([1, R.uniform(0.6, 1), R.uniform(0.28, 0.75)]) * s; V = IV.copy()
    for _ in range(9): n_ = R.normal(0, 1, 3); n_ /= np.linalg.norm(n_); V = V - np.maximum(V @ n_ - R.uniform(0.42, 0.78), 0)[:, None] * n_
    V = V * sc_; V = turned(V, R.uniform(0, 360), R.uniform(-25, 25), R.uniform(-25, 25)); V[:, 2] -= V[:, 2].min() * 0.92; V += (x, y, 0.004 * math.exp(y / 0.16) * math.exp(-(x / 0.62) ** 2)); col = (np.array([0.70, 0.50, 0.39]), np.array([0.46, 0.34, 0.28]), np.array([0.36, 0.35, 0.335]))[int(R.choice(3, p=(0.38, 0.32, 0.30)))] * R.uniform(0.82, 1.15); Pv.append(V); Pi.append(II + at); at += len(IV); Pc.append(np.tile(np.clip(col, 0, 1), (len(IV), 1)))
meshed('rubble', np.concatenate(Pv), np.concatenate(Pi), coloured('rubble', 0.92, 0.3, 700), np.concatenate(Pc), smooth=False)
# a bolster and a club hammer
H = Pile(); tube(H, 'bol', [(-0.10, 0, 0), (0.045, 0, 0)], 0.0085, 6); block(H, 'bol', 0.045, -0.012, -0.0070, 0.062, 0.012, 0.0070, 0.002); V = np.array([(0.058, -0.012, -0.007), (0.058, 0.012, -0.007), (0.058, 0.012, 0.007), (0.058, -0.012, 0.007), (0.128, -0.033, -0.0012), (0.128, 0.033, -0.0012), (0.128, 0.033, 0.0012), (0.128, -0.033, 0.0012)]); H.add('bol', V, np.array([[0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7], [4, 5, 6], [4, 6, 7]])); lathe(H, 'guard', (0, 0, 0), [(0.0085, -0.074), (0.027, -0.071), (0.029, -0.066), (0.027, -0.061), (0.014, -0.057), (0.013, 0.0), (0.0085, 0.002)], 28)
G2 = Pile()
for key, parts in H.q.items():
    for q in parts:
        v = np.asarray(q[0]); v = v[:, [2, 1, 0]] * (1, 1, 1) if key == 'guard' else v; G2.add(key, v, np.asarray(q[1]))
moved(G2, 90, 0, 0, (0, 0, 0)) if False else None
B2 = Pile()
for key, parts in G2.q.items():
    for q in parts: v = np.asarray(q[0]); B2.add(key, np.stack([v[:, 1], v[:, 2] * 1.0, -v[:, 0]], 1), np.asarray(q[1]))      # blade down
moved(B2, 8, 15, 5, (-0.60, -0.052, 0.128))
K = Pile(); block(K, 'head', -0.022, -0.052, -0.022, 0.022, 0.052, 0.022, 0.0045); tube(K, 'handle', curve([(0.0, 0, 0), (0.10, 0, 0), (0.20, 0.002, 0), (0.255, 0, 0)], 30), np.interp(np.linspace(0, 1, 30), [0, 0.12, 0.6, 0.9, 1], [0.0105, 0.0125, 0.0135, 0.0165, 0.0145]), 18); moved(K, 172, 0, 0, (0.27, -0.150, 0.0235))
[o.data.set_sharp_from_angle(angle=math.radians(38)) for o in Q.down(MM, 'k|', smooth=True).values()]

# ───────── light and where it is seen from ─────────
sky_ = gradient((0.010, 0.012, 0.018), (0.016, 0.020, 0.030), (0.026, 0.034, 0.050), 1.0)
lamp('AREA', (-1.25, -0.27, 0.86), 25, (1.0, 0.70, 0.40), 0.10, (0.1, 0.0, 0.42), 'work'); lamp('AREA', (1.7, -1.9, 1.7), 15, (0.50, 0.68, 1.0), 1.3, (0, 0, 0.45), 'window')
WAY = [(0.0, (0.22, -1.50, 0.66, 0.05, 0.0, 0.345, 33)), (2.4, (0.06, -1.32, 0.61, -0.03, 0.0, 0.365, 33)), (5.2, (-0.14, -1.12, 0.555, -0.12, 0.0, 0.395, 33))]
def path(t): p = spline(WAY, t); return p[:3], p[3:6], p[6]
c = Cam(33, 5.6)
if look:
    for s in [float(q) for q in sys.argv[2:]] or (0.3, 4.8): c.look(*path(s)); print(s, round(shoot((os.environ['FILMS'] + f'/b3d/out/chase-{s:.0f}.png')), 1), flush=True)
else: roll('chase', 0, 156, c, path, 26)

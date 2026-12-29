# The film sets: a building out of the app put up with surfaces drawn by code (tex.py), made quick to render, with the
# street, planting and furniture round it. Each paint is one mesh, its picture laid in metres.
import sys, os, math, random, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../make'))      # tex2.py is there
import numpy as np, bpy, bmesh
from mathutils import Matrix, Vector
from kit import *
TEX = os.environ.get('TEX', (os.environ['FILMS'] + '/tex'))
SIZE = dict(brick=(3.6, 1.8), buff=(3.6, 1.8), stone=(3.6, 1.8), slate=(3.6, 2.88), blocks=(2.4, 2.4), flags=(3, 3), tarmac=(2.4, 2.4), slabs=(3.6, 3.6), boards=(4.2, 2.4), grass=(4, 4), cladding=(3.6, 1.8), render=(2.4, 2.4), carpet=(2.4, 2.4), plaster=(2.4, 2.4), concrete=(2.4, 2.4), soil=(2.4, 2.4), gravel=(2.4, 2.4))
ROUGH = dict(brick=0.88, buff=0.88, stone=0.9, slate=0.55, blocks=0.72, flags=0.7, tarmac=0.7, slabs=0.75, boards=0.34, grass=0.95, cladding=0.75, render=0.92, carpet=1.0, plaster=0.93, concrete=0.8, soil=1.0, gravel=0.95)


def light(w=1920, h=1080, spp=16, threads=0, look='AgX - Medium High Contrast'):
    sc = fresh(w, h, spp, 30, look, threads); c = sc.cycles
    c.use_light_tree = False; c.max_bounces = 4; c.diffuse_bounces = 2; c.glossy_bounces = 2; c.transmission_bounces = 1; c.transparent_max_bounces = 16
    c.adaptive_threshold = 0.05; c.adaptive_min_samples = max(6, spp // 2); c.sample_clamp_indirect = 3; c.sample_clamp_direct = 12
    c.use_auto_tile = False; c.texture_limit = 'OFF' if 'OFF' in [e.identifier for e in c.bl_rna.properties['texture_limit'].enum_items] else c.texture_limit
    return sc


def picture(name, bump=1.0, rough=None, tint=None, coat=0.0, spec=0.4, wet=0.0, key=None):
    """A surface with one of the drawn pictures on it."""
    n = N(key or name); uv = n.add('ShaderNodeUVMap', uv_map='uv'); t = n.add('ShaderNodeTexImage', interpolation='Linear')
    t.image = bpy.data.images.load(f'{TEX}/{name}.png', check_existing=True); n.t.links.new(uv.outputs[0], t.inputs[0]); col = t.outputs[0]
    if tint: m = n.add('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); m.inputs[0].default_value = 1; n.t.links.new(col, m.inputs[6]); m.inputs[7].default_value = (*tint, 1); col = m.outputs[2]
    b = n.add('ShaderNodeBsdfPrincipled'); n.t.links.new(col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = (ROUGH[name] if rough is None else rough); b.inputs['Coat Weight'].default_value = coat; b.inputs['Specular IOR Level'].default_value = spec; b.inputs['Coat Roughness'].default_value = 0.12
    if bump:
        q = n.add('ShaderNodeTexImage'); q.image = bpy.data.images.load(f'{TEX}/{name}-n.png', check_existing=True); q.image.colorspace_settings.name = 'Non-Color'; n.t.links.new(uv.outputs[0], q.inputs[0])
        m = n.add('ShaderNodeNormalMap', uv_map='uv'); m.inputs[0].default_value = bump; n.t.links.new(q.outputs[0], m.inputs[1]); n.t.links.new(m.outputs[0], b.inputs['Normal'])
    m = n.out(b.outputs[0]); m['size'] = SIZE[name]; return m


def paint(name, rgb, rough=0.5, metal=0.0, coat=0.0, spec=0.5, emit=None, glow=0.0, sheen=0.0):
    m = bpy.data.materials.get(name)
    if m: return m
    n = N(name); return n.out(n.solid(tuple(rgb), rough, metal, coat=coat, spec=spec, sheen=sheen, emit=emit, glow=glow))


def glow(name, rgb, power):
    m = bpy.data.materials.get(name)
    if m: return m
    n = N(name); e = n.add('ShaderNodeEmission', name='GLOW'); e.inputs[0].default_value = (*rgb, 1); e.inputs[1].default_value = power; return n.out(e.outputs[0])


def pane(name='pane', tint=(0.92, 0.95, 0.96), more=0.04, rough=0.0):
    n = N(name); f = n.add('ShaderNodeFresnel'); f.inputs[0].default_value = 1.5; t = n.add('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (*tint, 1); g = n.add('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = rough
    m = n.add('ShaderNodeMixShader'); n.t.links.new(n.math('ADD', n.math('MULTIPLY', f.outputs[0], 0.9), more), m.inputs[0]); n.t.links.new(t.outputs[0], m.inputs[1]); n.t.links.new(g.outputs[0], m.inputs[2]); return n.out(m.outputs[0])


def ghost(name, rgb=(0.30, 0.52, 1.0), face=0.018, rim=0.30, see=0.985):
    """What a wall turns into: nearly nothing face on, a little light where it is seen along."""
    n = N(name); w = n.add('ShaderNodeLayerWeight'); w.inputs[0].default_value = 0.3; t = n.add('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (see, see, 1, 1); e = n.add('ShaderNodeEmission', name='GHOST'); e.inputs[0].default_value = (*rgb, 1)
    n.t.links.new(n.math('ADD', n.math('MULTIPLY', n.math('POWER', w.outputs['Facing'], 3.0), rim), face), e.inputs[1]); a = n.add('ShaderNodeAddShader'); n.t.links.new(t.outputs[0], a.inputs[0]); n.t.links.new(e.outputs[0], a.inputs[1]); return n.out(a.outputs[0])


# ───────── one mesh to a paint ─────────
class Pile:
    """Triangles heaped up under each paint, put down as one thing each."""
    def __init__(self): self.q = {}
    def add(self, key, pos, idx, col=None):
        self.q.setdefault(key, []).append((np.asarray(pos, np.float32), np.asarray(idx, np.int64).reshape(-1, 3), None if col is None else np.asarray(col, np.float32)))
    def down(self, mats, name='', into=None, smooth=False):
        out = {}
        for key, parts in self.q.items():
            at, P, I, C = 0, [], [], []
            for p, i, c in parts: P.append(p); I.append(i + at); C.append(c if c is not None else np.ones((len(p), 3), np.float32)); at += len(p)
            mat = mats[key] if not callable(mats) else mats(key)
            if mat is None: continue
            out[key] = lay(f'{name}{key}', np.concatenate(P), np.concatenate(I), mat, np.concatenate(C), into, smooth)
        return out


def lay(name, P, I, mat, C=None, into=None, smooth=False, faces=3):
    me = bpy.data.meshes.new(name); nf = len(I); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.loops.add(nf * 3); me.loops.foreach_set('vertex_index', I.astype(np.int32).ravel())
    me.polygons.add(nf); me.polygons.foreach_set('loop_start', np.arange(0, nf * 3, 3, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.full(nf, smooth))
    if C is not None and not np.all(C == 1): a = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER'); c = np.c_[C[I.ravel()], np.ones(nf * 3, np.float32)]; a.data.foreach_set('color', c.astype(np.float32).ravel())
    W, H = mat.get('size', (1, 1)) if mat else (1, 1); u = me.uv_layers.new(name='uv'); u.data.foreach_set('uv', flatways(P, I, W, H).ravel())
    me.update(calc_edges=True); me.validate(); me.materials.append(mat); o = bpy.data.objects.new(name, me); (into or bpy.context.scene.collection).objects.link(o); return o


def flatways(P, I, W, H):
    """Where each corner is on the picture: along and up whatever face it is on, in metres."""
    a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; n = np.cross(b - a, c - a); L = np.linalg.norm(n, axis=1, keepdims=True); n = n / np.maximum(L, 1e-12)
    flat = np.abs(n[:, 2]) > 0.985; t = np.stack([-n[:, 1], n[:, 0], np.zeros(len(n))], 1); t[flat] = (1, 0, 0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); up = np.cross(n, t); up[flat] = (0, 1, 0)
    # the same way along whichever side of it is seen, so a wall's bricks meet at the corners
    s = np.where(np.abs(t[:, :1]) > np.abs(t[:, 1:2]), np.sign(t[:, :1]), np.sign(t[:, 1:2])); s[s == 0] = 1; Q = P[I]; u = np.einsum('ijk,ik->ij', Q, t * s) / W; v = np.einsum('ijk,ik->ij', Q, up * np.where(up[:, 2:3] < 0, -1, 1)) / H
    return np.stack([u, v], -1).astype(np.float32)


def world_of(t, m):
    """One of the app's meshes at its place in the film: corners, triangles, colours."""
    p = t.floats(m['pos'], 3).astype(np.float64); M = np.array(m['matrix'], float).reshape(4, 4).T; w = p @ M[:3, :3].T + M[:3, 3]; w = np.stack([w[:, 0], -w[:, 2], w[:, 1]], 1); i = t.ints(m['idx']).astype(np.int64); i = i[: len(i) // 3 * 3].reshape(-1, 3)
    if np.linalg.det(M[:3, :3]) < 0: i = i[:, ::-1]
    return w, i, (t.floats(m['col'], m['colN'])[:, :3] if 'col' in m else None)


def building(t, want=None, name=lambda m, k: k):
    """Everything of the building in piles by paint. `name` says which pile (None leaves it out)."""
    P = Pile()
    for m in t.j['meshes']:
        k = paint_of(m)
        if want and not want(m, k): continue
        q = name(m, k)
        if q: P.add(q, *world_of(t, m))
    return P


def edges_of(P, I, angle=28, near=1e-3):
    """The edges of a solid that would be drawn: where two faces meet at a corner, or where there is only one."""
    q = np.round(P / near).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); J = inv[I]; V = P[first]
    n = np.cross(V[J[:, 1]] - V[J[:, 0]], V[J[:, 2]] - V[J[:, 0]]); L = np.linalg.norm(n, axis=1); ok = L > 1e-9; J, n = J[ok], n[ok] / L[ok][:, None]
    e = np.concatenate([J[:, [0, 1]], J[:, [1, 2]], J[:, [2, 0]]]); f = np.tile(np.arange(len(J)), 3); e = np.sort(e, 1); k = e[:, 0] * (len(V) + 1) + e[:, 1]; o = np.argsort(k, kind='stable'); k, e, f = k[o], e[o], f[o]
    cut = np.r_[True, k[1:] != k[:-1]]; s = np.flatnonzero(cut); cnt = np.diff(np.r_[s, len(k)]); keep = np.zeros(len(s), bool); keep[cnt == 1] = True; two = cnt >= 2; c = np.einsum('ij,ij->i', n[f[s[two]]], n[f[s[two] + 1]]); keep[two] = c < math.cos(math.radians(angle))
    return V[e[s[keep]]]


def lines(E, r=0.008, least=0.05):
    """A thin square bar along each edge."""
    d = E[:, 1] - E[:, 0]; L = np.linalg.norm(d, axis=1); E, d, L = E[L > least], d[L > least], L[L > least]; d = d / L[:, None]; a = np.where(np.abs(d[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]]); s = np.cross(d, a); s /= np.linalg.norm(s, axis=1, keepdims=True); u = np.cross(d, s)
    P = np.stack([E[:, k] + (s * x + u * y) * r for k in (0, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1); base = (np.arange(len(E)) * 8)[:, None, None]
    F = np.array([[0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]); return P.reshape(-1, 3), (F[None] + base).reshape(-1, 3)


# ───────── things by hand ─────────
_unit = {}
def block(pile, key, x0, y0, z0, x1, y1, z1, bev=0.0, turn=0.0, about=None, seg=2):
    """A box from corner to corner, its edges eased, in Blender's own x, y, z."""
    s = (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)); c = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); b = min(bev, min(s) * 0.45); k = (round(s[0], 4), round(s[1], 4), round(s[2], 4), round(b, 4), seg)
    if k not in _unit:
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bmesh.ops.scale(bm, vec=Vector(s), verts=bm.verts)
        if b > 1e-4: bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=b, segments=seg, profile=0.5, affect='EDGES')
        bmesh.ops.triangulate(bm, faces=bm.faces); bm.verts.index_update(); _unit[k] = (np.array([v.co[:] for v in bm.verts]), np.array([[v.index for v in f.verts] for f in bm.faces])); bm.free()
    P, I = _unit[k]; P = P + np.array(c)
    if turn: q = about or c; a = math.radians(turn); R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]); P = (P - np.array([q[0], q[1], 0])) @ R.T + np.array([q[0], q[1], 0])
    pile.add(key, P, I)


def round_(pile, key, a, b, r, r2=None, n=20, cap=True):
    a, b = np.array(a, float), np.array(b, float); d = (b - a) / np.linalg.norm(b - a); q = np.array([0, 0, 1.0]) if abs(d[2]) < 0.9 else np.array([1.0, 0, 0]); s = np.cross(d, q); s /= np.linalg.norm(s); u = np.cross(d, s); t = np.arange(n) / n * 2 * math.pi; ring = np.cos(t)[:, None] * s + np.sin(t)[:, None] * u; r2 = r if r2 is None else r2
    P = np.concatenate([a + ring * r, b + ring * r2, [a], [b]]); I = [];
    for i in range(n):
        j = (i + 1) % n; I += [[i, j, n + j], [i, n + j, n + i]]
        if cap: I += [[2 * n, j, i], [2 * n + 1, n + i, n + j]]
    pile.add(key, P, I)


def sheet(pile, key, x0, y0, x1, y1, z): pile.add(key, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [[0, 1, 2], [0, 2, 3]])


def scatter(P, I, n, seed=0):
    """Places over a surface, evenly by its size, and the way each faces."""
    r = np.random.default_rng(seed); a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; N_ = np.cross(b - a, c - a); A = np.linalg.norm(N_, axis=1); k = r.choice(len(I), n, p=A / A.sum()); u, v = r.random(n), r.random(n); w = u + v > 1; u[w], v[w] = 1 - u[w], 1 - v[w]
    return a[k] + (b[k] - a[k]) * u[:, None] + (c[k] - a[k]) * v[:, None], N_[k] / np.maximum(A[k][:, None], 1e-9)


def leaves(name, at, out, size, mat, seed=0, into=None, long=1.6, lie=0.5, bend=0.25):
    """Many small leaves in one mesh: each a pair of triangles folded down the middle, facing more or less outwards."""
    r = np.random.default_rng(seed); n = len(at); way = out + r.normal(0, lie, (n, 3)); way /= np.linalg.norm(way, axis=1, keepdims=True); q = r.normal(0, 1, (n, 3)); s = np.cross(way, q); s /= np.linalg.norm(s, axis=1, keepdims=True); u = np.cross(way, s); k = (size * r.uniform(0.6, 1.35, n))[:, None]
    A, B = at - u * k * long / 2, at + u * k * long / 2; C, D = at + s * k / 2 + way * k * bend, at - s * k / 2 + way * k * bend; P = np.stack([A, C, B, D], 1).reshape(-1, 3); b = (np.arange(n) * 4)[:, None, None]; I = (np.array([[0, 1, 2], [0, 2, 3]])[None] + b).reshape(-1, 3); tone = np.repeat(r.uniform(0.6, 1.25, n), 4)[:, None] * np.ones(3); warm = np.repeat(r.random(n), 4)[:, None]; col = tone * (np.array([1, 1, 1]) * (1 - 0.35 * warm) + np.array([1.5, 1.05, 0.5]) * 0.35 * warm); return lay(name, P, I, mat, col, into)


def leaf_mat(name, rgb, thru=0.35, rough=0.55):
    m = bpy.data.materials.get(name)
    if m: return m
    n = N(name); a = n.add('ShaderNodeVertexColor', layer_name='col'); x = n.add('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); x.inputs[0].default_value = 1; n.t.links.new(a.outputs[0], x.inputs[6]); x.inputs[7].default_value = (*rgb, 1); b = n.add('ShaderNodeBsdfPrincipled'); n.t.links.new(x.outputs[2], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = 0.3
    t = n.add('ShaderNodeBsdfTranslucent'); n.t.links.new(x.outputs[2], t.inputs[0]); s = n.add('ShaderNodeMixShader'); s.inputs[0].default_value = thru; n.t.links.new(b.outputs[0], s.inputs[1]); n.t.links.new(t.outputs[0], s.inputs[2]); return n.out(s.outputs[0])


def tree(name, at, high, wide, leaf, bark, seed=0, count=26000, size=0.085, into=None):
    """A tree grown by code: a trunk that forks, and leaves in clumps about the ends."""
    r = np.random.default_rng(seed); W = Pile(); ends = []; at = np.array(at, float)
    def grow(p, d, L, w, deep):
        q = p + d * L; mid = (p + q) / 2 + r.normal(0, L * 0.05, 3); round_(W, 'bark', p, mid, w, w * 0.86, 7, False); round_(W, 'bark', mid, q, w * 0.86, w * 0.7, 7, False)
        if deep >= 2: ends.append(q)
        if deep == 5: return
        for i in range(r.integers(2, 4) if deep else 5):
            a = r.uniform(0, 2 * math.pi) if deep else i / 5 * 2 * math.pi + r.uniform(-0.3, 0.3); lean = r.uniform(0.35, 0.8); s = np.cross(d, [0.3, 0.5, 0.8]); s /= np.linalg.norm(s); u = np.cross(d, s); e = d * math.cos(lean) + (s * math.cos(a) + u * math.sin(a)) * math.sin(lean) * wide; e[2] += 0.12; e /= np.linalg.norm(e); grow(q, e, L * r.uniform(0.62, 0.82), w * 0.62, deep + 1)
    grow(at, np.array([0, 0, 1.0]), high * 0.27, high * 0.022, 0); W.down({'bark': bark}, name + ' ', into, True); E = np.array(ends); k = r.integers(0, len(E), count); o = r.normal(0, 1, (count, 3)); o /= np.linalg.norm(o, axis=1, keepdims=True); rad = high * 0.085 * r.random(count) ** 0.5; P = E[k] + o * rad[:, None] * np.array([1, 1, 0.75]); return leaves(name + ' leaves', P, o * 0.7 + np.array([0, 0, 0.5]), size, leaf, seed + 1, into)


def hedge(name, x0, y0, x1, y1, high, leaf, dark, seed=0, count=60000, size=0.034, into=None):
    P = Pile(); block(P, 'k', x0 + 0.04, y0 + 0.04, 0, x1 - 0.04, y1 - 0.04, high - 0.04, 0.05); q = P.q['k'][0]; P.down({'k': dark}, name + ' in ', into); p, n = scatter(q[0], q[1], count, seed); r = np.random.default_rng(seed); lump = 0.05 * np.sin(p[:, 0] * 5.1 + seed) * np.sin(p[:, 1] * 4.3) + 0.03 * np.sin(p[:, 0] * 13 + p[:, 2] * 9); keep = p[:, 2] > 0.03; p = p + n * (r.uniform(-0.03, 0.06, len(p)) + lump * 0.6)[:, None]; return leaves(name, p[keep], n[keep], size, leaf, seed, into, 1.5, 0.6)


def lawn(name, x0, y0, x1, y1, z, mat, per=1500, high=0.045, seed=0, into=None, near=None, reach=9.0):
    """Blades of grass, thinner on the ground the further they are from where they are looked at."""
    r = np.random.default_rng(seed); n = int(abs(x1 - x0) * abs(y1 - y0) * per); x, y = r.uniform(min(x0, x1), max(x0, x1), n), r.uniform(min(y0, y1), max(y0, y1), n)
    if near is not None: d = np.hypot(x - near[0], y - near[1]); k = r.random(n) < np.clip((reach / np.maximum(d, 0.1)) ** 2, 0.06, 1); x, y = x[k], y[k]; big = np.clip(d[k] / reach, 1, 3.4); n = len(x)
    else: big = np.ones(n)
    a = r.uniform(0, 2 * math.pi, n); h = high * r.uniform(0.55, 1.4, n) * (0.7 + 0.3 * big); w = 0.0042 * big; lean = r.normal(0, 0.35, (n, 2)) * h[:, None]; A = np.stack([x - np.cos(a) * w, y - np.sin(a) * w, np.full(n, z)], 1); B = np.stack([x + np.cos(a) * w, y + np.sin(a) * w, np.full(n, z)], 1); C = np.stack([x + lean[:, 0], y + lean[:, 1], z + h], 1); P = np.stack([A, B, C], 1).reshape(-1, 3); I = np.arange(n * 3).reshape(-1, 3); stripe = 0.86 + 0.28 * ((np.floor(x / 0.55) % 2)); t = r.uniform(0.7, 1.2, n) * stripe; col = np.repeat(t, 3)[:, None] * np.ones(3); col[0::3] *= 0.55; col[1::3] *= 0.55; return lay(name, P, I, mat, col, into)


def passes(sc, position=False, vector=False):
    v = sc.view_layers[0]; v.use_pass_position = position; v.use_pass_vector = vector


def dusk(low, mid, high, strength=1.0, cloud=0.5, under=(1.0, 0.42, 0.24), top=(0.10, 0.10, 0.17), sunward=(0.35, -1.0), warm=0.6, seed=0.0, cover=0.5, stars=0.0):
    """A sky with a warm low edge on the side the sun went, and long thin cloud lit from beneath."""
    w = bpy.data.worlds.new('sky'); bpy.context.scene.world = w; w.use_nodes = True; n = N('sky', w.node_tree); bg = n.t.nodes.get('Background') or n.add('ShaderNodeBackground')
    tc = n.add('ShaderNodeTexCoord'); p = n.add('ShaderNodeSeparateXYZ'); n.t.links.new(tc.outputs['Generated'], p.inputs[0]); z = p.outputs[2]
    L = math.hypot(*sunward); side = n.math('ADD', n.math('MULTIPLY', p.outputs[0], sunward[0] / L), n.math('MULTIPLY', p.outputs[1], sunward[1] / L)); near = n.math('MULTIPLY', n.math('ADD', side, 1.0), 0.5)
    base = n.ramp(z, (0.0, low), (0.17, mid), (0.60, high)); cool = n.ramp(z, (0.0, tuple(0.55 * m + 0.25 * l for m, l in zip(mid, low))), (0.2, tuple(0.6 * m + 0.4 * h for m, h in zip(mid, high))), (0.6, high)); col = n.mix(n.math('MULTIPLY', n.math('POWER', near, 2.0), 1.0, clamp=True), cool, base)
    if cloud:
        d = n.math('ADD', n.math('MAXIMUM', z, 0.0), 0.12); c = n.add('ShaderNodeCombineXYZ'); n.t.links.new(n.math('DIVIDE', p.outputs[0], d), c.inputs[0]); n.t.links.new(n.math('MULTIPLY', n.math('DIVIDE', p.outputs[1], d), 2.2), c.inputs[1]); c.inputs[2].default_value = seed
        a = n.noise(0.75, 7, 0.6, c.outputs[0], 0.5); k = n.math('MULTIPLY', n.math('SMOOTH_MAX', n.math('SUBTRACT', a, 1 - cover), 0.0, 0.06), 3.2, clamp=True); fade = n.math('MULTIPLY', n.math('MULTIPLY', n.math('MINIMUM', n.math('MULTIPLY', z, 9.0), 1.0), k), cloud, clamp=True)
        lit = n.mix(n.math('MULTIPLY', n.math('POWER', near, 1.5), n.math('MAXIMUM', n.math('SUBTRACT', 1.0, n.math('MULTIPLY', z, 2.4)), 0.12), clamp=True), top, under); col = n.mix(fade, col, lit)
    n.t.links.new(col, bg.inputs[0]); bg.inputs[1].default_value = strength; return bg

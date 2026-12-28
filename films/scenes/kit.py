# The film renderer's box of bits: a building as it is in the app, put up in Blender with proper materials and light.
# Everything is made by code. Places are metres; the app's (x, up, down-the-plan) is Blender's (x, -y, z).
import json, math, os, random, time
import numpy as np
import bpy, bmesh
from mathutils import Matrix, Vector, Euler

TURN = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
SOLIDS = ['wall', 'top', 'roof', 'sheeting', 'flat', 'felt', 'dormer', 'joinery', 'brick', 'render', 'block', 'metal', 'timber', 'stone']
AMBER = (1.0, 0.42, 0.045)


def here(p):
    return Vector((p[0], -p[2], p[1]))


def fresh(w=1920, h=1080, spp=24, fps=30, look='AgX - Medium High Contrast', threads=0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    c = sc.cycles
    c.device = 'CPU'
    c.samples = spp
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.03
    c.adaptive_min_samples = max(6, spp // 3)
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.denoising_prefilter = 'FAST'
    c.max_bounces = 5
    c.diffuse_bounces = 2
    c.glossy_bounces = 2
    c.transmission_bounces = 2
    c.transparent_max_bounces = 24
    c.volume_bounces = 0
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 4
    c.blur_glossy = 1
    c.use_light_tree = True
    sc.render.use_persistent_data = True
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
    sc.render.fps = fps
    if threads:
        sc.render.threads_mode, sc.render.threads = 'FIXED', threads
    sc.view_settings.view_transform = 'AgX'
    try:
        sc.view_settings.look = look
    except TypeError:
        pass
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    return sc


# ───────── materials ─────────
class N:
    """A material's nodes, written the short way."""

    def __init__(self, name, tree=None):
        if tree is None:
            self.m = bpy.data.materials.new(name)
            self.m.use_nodes = True
            tree = self.m.node_tree
            tree.nodes.clear()
        self.t = tree

    def add(self, kind, **kw):
        n = self.t.nodes.new(kind)
        for k, v in kw.items():
            setattr(n, k, v)
        return n

    def put(self, node, **kw):
        for k, v in kw.items():
            s = node.inputs[k.replace('_', ' ')] if k.replace('_', ' ') in node.inputs else node.inputs[k]
            self.give(s, v)
        return node

    def give(self, sock, v):
        if hasattr(v, 'is_output') or isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        elif sock.type == 'RGBA' and len(v) == 3:
            sock.default_value = (*v, 1)
        else:
            sock.default_value = v

    def math(self, op, a, b=None, c=None, clamp=False):
        n = self.add('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.give(n.inputs[0], a)
        if b is not None:
            self.give(n.inputs[1], b)
        if c is not None:
            self.give(n.inputs[2], c)
        return n.outputs[0]

    def mix(self, f, a, b):
        n = self.add('ShaderNodeMix', data_type='RGBA')
        self.give(n.inputs[0], f)
        self.give(n.inputs[6], a)
        self.give(n.inputs[7], b)
        return n.outputs[2]

    def ramp(self, f, *stops):
        n = self.add('ShaderNodeValToRGB')
        self.give(n.inputs[0], f)
        e = n.color_ramp.elements
        while len(e) < len(stops):
            e.new(0.5)
        for q, (at, col) in zip(e, stops):
            q.position = at
            q.color = (*col, 1) if hasattr(col, '__len__') else (col, col, col, 1)
        return n.outputs[0]

    def noise(self, scale, detail=3, rough=0.55, vec=None, dist=0.0):
        n = self.add('ShaderNodeTexNoise')
        self.put(n, Scale=scale, Detail=detail, Roughness=rough, Distortion=dist)
        if vec is not None:
            self.t.links.new(vec, n.inputs['Vector'])
        return n.outputs[0]

    def place(self):
        return self.add('ShaderNodeNewGeometry').outputs['Position']

    def onwall(self):
        """Along the wall and up it, in metres, whichever way the wall faces."""
        g = self.add('ShaderNodeNewGeometry')
        p = self.add('ShaderNodeSeparateXYZ')
        n = self.add('ShaderNodeSeparateXYZ')
        self.t.links.new(g.outputs['Position'], p.inputs[0])
        self.t.links.new(g.outputs['True Normal'], n.inputs[0])
        side = self.math('GREATER_THAN', self.math('ABSOLUTE', n.outputs[0]), 0.7)
        u = self.math('ADD', self.math('MULTIPLY', p.outputs[1], side), self.math('MULTIPLY', p.outputs[0], self.math('SUBTRACT', 1.0, side)))
        c = self.add('ShaderNodeCombineXYZ')
        self.t.links.new(u, c.inputs[0])
        self.t.links.new(p.outputs[2], c.inputs[1])
        return c.outputs[0]

    def solid(self, colour, rough=0.6, metal=0.0, bump=None, strength=0.4, dist=0.01, coat=0.0, spec=0.5, sheen=0.0, emit=None, glow=0.0):
        b = self.add('ShaderNodeBsdfPrincipled')
        self.give(b.inputs['Base Color'], colour)
        self.give(b.inputs['Roughness'], rough)
        b.inputs['Metallic'].default_value = metal
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Specular IOR Level'].default_value = spec
        b.inputs['Sheen Weight'].default_value = sheen
        if emit is not None:
            self.give(b.inputs['Emission Color'], emit)
            self.give(b.inputs['Emission Strength'], glow)
        if bump is not None:
            q = self.add('ShaderNodeBump')
            q.inputs['Strength'].default_value = strength
            q.inputs['Distance'].default_value = dist
            self.t.links.new(bump, q.inputs['Height'])
            self.t.links.new(q.outputs[0], b.inputs['Normal'])
        return b.outputs[0]

    def out(self, surface):
        o = self.add('ShaderNodeOutputMaterial')
        self.t.links.new(surface, o.inputs[0])
        return self.m


class Mats(dict):
    """The paints of the app, as they would really be. `reveal` turns whatever it is given to into glass, with a bright edge where it has got to."""

    def __init__(self, reveal=False):
        super().__init__()
        self.reveal = reveal

    def __missing__(self, k):
        self[k] = m = self.make(k)
        return m

    def finish(self, n, surface, thin=True, k=''):
        """What is taken away as the plane of the reveal goes by, leaving the edges of it like glass."""
        if not self.reveal or not thin:
            return n.out(surface)
        g = n.add('ShaderNodeNewGeometry')
        d = n.add('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        way = n.add('ShaderNodeCombineXYZ', name='WAY')
        n.t.links.new(g.outputs['Position'], d.inputs[0])
        n.t.links.new(way.outputs[0], d.inputs[1])
        at = n.add('ShaderNodeValue', name='REVEAL')
        at.outputs[0].default_value = -1e4
        wob = n.math('MULTIPLY', n.math('SUBTRACT', n.noise(1.7, 3, 0.6, g.outputs['Position']), 0.5), 0.5)
        gone = n.math('SUBTRACT', at.outputs[0], n.math('ADD', d.outputs['Value'], wob))  # > 0 where it has gone by
        clear = n.math('SMOOTH_MIN', n.math('MULTIPLY', n.math('MAXIMUM', gone, 0.0), 2.2), 1.0, 0.1)
        lw = n.add('ShaderNodeLayerWeight')
        lw.inputs[0].default_value = 0.35
        see = n.add('ShaderNodeBsdfTransparent')
        see.inputs[0].default_value = (0.93, 0.96, 1.0, 1)
        rim = n.add('ShaderNodeEmission')
        rim.name = 'RIM'
        rim.inputs[0].default_value = (0.32, 0.55, 1.0, 1)
        rim.inputs[1].default_value = 0.22
        glass = n.add('ShaderNodeMixShader')
        n.t.links.new(n.math('MULTIPLY', n.math('POWER', lw.outputs['Facing'], 2.2), 0.5), glass.inputs[0])
        n.t.links.new(see.outputs[0], glass.inputs[1])
        n.t.links.new(rim.outputs[0], glass.inputs[2])
        both = n.add('ShaderNodeMixShader')
        n.t.links.new(clear, both.inputs[0])
        n.t.links.new(surface, both.inputs[1])
        n.t.links.new(glass.outputs[0], both.inputs[2])
        # the bright line of it going by
        edge = n.math('MAXIMUM', n.math('SUBTRACT', 1.0, n.math('MULTIPLY', n.math('ABSOLUTE', gone), 9.0)), 0.0)
        hot = n.add('ShaderNodeEmission')
        hot.name = 'EDGE'
        hot.inputs[0].default_value = (*AMBER, 1)
        n.t.links.new(n.math('MULTIPLY', n.math('POWER', edge, 2.0), 9.0), hot.inputs[1])
        add = n.add('ShaderNodeAddShader')
        n.t.links.new(both.outputs[0], add.inputs[0])
        n.t.links.new(hot.outputs[0], add.inputs[1])
        return n.out(add.outputs[0])

    def make(self, k):
        n = N(k)
        base = k.split('.')[0]
        if k == 'brick':
            w = n.onwall()
            b = n.add('ShaderNodeTexBrick', offset=0.5, squash=1.0)
            n.put(b, Vector=w, Scale=1.0, Mortar_Size=0.0055, Mortar_Smooth=0.35, Bias=-0.1, Brick_Width=0.225, Row_Height=0.075)
            tone = n.noise(0.6, 2, 0.5, n.place())
            red = n.ramp(n.noise(9, 4, 0.7, w), (0.2, (0.17, 0.055, 0.032)), (0.5, (0.30, 0.095, 0.05)), (0.8, (0.40, 0.155, 0.085)))
            dark = n.ramp(n.noise(13, 4, 0.7, w), (0.25, (0.105, 0.04, 0.03)), (0.75, (0.26, 0.085, 0.05)))
            n.put(b, Color1=red, Color2=dark, Mortar=(0.36, 0.32, 0.27))
            col = n.mix(n.math('MULTIPLY', tone, 0.35), b.outputs[0], n.mix(0.5, b.outputs[0], (0.12, 0.08, 0.06)))
            up = n.math('ADD', n.math('SUBTRACT', 1.0, b.outputs[1]), n.math('MULTIPLY', n.noise(60, 4, 0.7, w), 0.35))
            return self.finish(n, n.solid(col, 0.86, bump=up, strength=0.7, dist=0.012), k=k)
        if k == 'render':
            w = n.place()
            col = n.ramp(n.noise(1.4, 5, 0.6, w), (0.2, (0.62, 0.57, 0.48)), (0.8, (0.76, 0.71, 0.62)))
            return self.finish(n, n.solid(col, 0.9, bump=n.noise(55, 5, 0.75, w), strength=0.35, dist=0.006), k=k)
        if k in ('metal', 'sheeting'):
            w = n.onwall()
            s = n.add('ShaderNodeSeparateXYZ')
            n.t.links.new(w, s.inputs[0])
            rib = n.math('PINGPONG', n.math('MULTIPLY', s.outputs[0], 1.0), 0.1)
            up = n.math('SMOOTH_MIN', n.math('MULTIPLY', rib, 24), 1.0, 0.2)
            col = (0.17, 0.21, 0.26) if k == 'metal' else (0.12, 0.14, 0.17)
            return self.finish(n, n.solid(n.mix(n.noise(2, 3, 0.6, w), col, tuple(x * 1.25 for x in col)), 0.42, 0.55, bump=up, strength=0.9, dist=0.03), k=k)
        if k in ('roof',):
            uv = n.add('ShaderNodeUVMap')
            g = n.add('ShaderNodeNewGeometry')
            p = n.add('ShaderNodeSeparateXYZ')
            n.t.links.new(g.outputs['Position'], p.inputs[0])
            nn = n.add('ShaderNodeSeparateXYZ')
            n.t.links.new(g.outputs['True Normal'], nn.inputs[0])
            side = n.math('GREATER_THAN', n.math('ABSOLUTE', nn.outputs[0]), n.math('ABSOLUTE', nn.outputs[1]))
            across = n.math('ADD', n.math('MULTIPLY', p.outputs[1], side), n.math('MULTIPLY', p.outputs[0], n.math('SUBTRACT', 1.0, side)))
            slope = n.math('DIVIDE', p.outputs[2], n.math('SQRT', n.math('MAXIMUM', n.math('SUBTRACT', 1.0, n.math('MULTIPLY', nn.outputs[2], nn.outputs[2])), 0.02)))
            c = n.add('ShaderNodeCombineXYZ')
            n.t.links.new(across, c.inputs[0])
            n.t.links.new(slope, c.inputs[1])
            b = n.add('ShaderNodeTexBrick', offset=0.5)
            n.put(b, Vector=c.outputs[0], Scale=1.0, Mortar_Size=0.006, Mortar_Smooth=0.2, Brick_Width=0.3, Row_Height=0.24, Color1=(0.052, 0.058, 0.07), Color2=(0.096, 0.1, 0.112), Mortar=(0.012, 0.013, 0.016))
            saw = n.math('FRACT', n.math('DIVIDE', slope, 0.24))
            up = n.math('SUBTRACT', n.math('ADD', n.math('SUBTRACT', 1.0, saw), n.math('MULTIPLY', n.noise(30, 4, 0.7, c.outputs[0]), 0.25)), n.math('MULTIPLY', b.outputs[1], 0.8))
            col = n.mix(n.math('MULTIPLY', n.noise(1.1, 4, 0.65, g.outputs['Position']), 0.6), b.outputs[0], (0.075, 0.082, 0.07))
            return self.finish(n, n.solid(col, 0.62, bump=up, strength=0.95, dist=0.03), k=k)
        if k == 'glass':
            lw = n.add('ShaderNodeFresnel')
            lw.inputs[0].default_value = 1.5
            t = n.add('ShaderNodeBsdfTransparent')
            t.inputs[0].default_value = (0.93, 0.96, 0.97, 1)
            g = n.add('ShaderNodeBsdfGlossy')
            g.inputs['Roughness'].default_value = 0.02
            m = n.add('ShaderNodeMixShader')
            n.t.links.new(n.math('ADD', n.math('MULTIPLY', lw.outputs[0], 0.9), 0.03), m.inputs[0])
            n.t.links.new(t.outputs[0], m.inputs[1])
            n.t.links.new(g.outputs[0], m.inputs[2])
            return self.finish(n, m.outputs[0], k=k)
        if k in ('joinery', 'things', 'stair', 'tape'):
            a = n.add('ShaderNodeVertexColor', layer_name='col')
            s = n.solid(a.outputs[0], 0.38 if k != 'stair' else 0.55, coat=0.15)
            return self.finish(n, s, thin=k == 'joinery', k=k)
        if k == 'wall':
            return self.finish(n, n.solid(n.mix(n.noise(3, 3, 0.6, n.place()), (0.80, 0.77, 0.71), (0.86, 0.835, 0.785)), 0.92, bump=n.noise(90, 3, 0.7, n.place()), strength=0.12, dist=0.003), k=k)
        if k in ('ceiling', 'dormer', 'felt'):
            return self.finish(n, n.solid((0.86, 0.85, 0.82) if k != 'felt' else (0.3, 0.27, 0.22), 0.95), k=k)
        if k == 'top':
            return self.finish(n, n.solid((0.05, 0.07, 0.1), 0.8), k=k)
        if k in ('joist',) or base == 'planks':
            w = n.place()
            return self.finish(n, n.solid(n.ramp(n.noise(4, 6, 0.65, w, 1.5), (0.3, (0.30, 0.17, 0.075)), (0.7, (0.46, 0.29, 0.14))), 0.7), thin=True, k=k)
        if k in ('slab', 'flat', 'foot'):
            return self.finish(n, n.solid(n.ramp(n.noise(2.4, 5, 0.65, n.place()), (0.25, (0.20, 0.20, 0.20)), (0.75, (0.33, 0.33, 0.32))), 0.9), thin=k != 'slab', k=k)
        if base == 'floor':
            kind = k.split('.')[1]
            w = n.place()
            if kind in ('boards', 'laminate'):
                b = n.add('ShaderNodeTexBrick', offset=0.37)
                n.put(b, Vector=w, Scale=1.0, Mortar_Size=0.0016, Brick_Width=1.4, Row_Height=0.13, Color1=(0.36, 0.205, 0.10), Color2=(0.47, 0.29, 0.155), Mortar=(0.10, 0.055, 0.03))
                m = n.add('ShaderNodeMapping')
                m.inputs['Scale'].default_value = (1.2, 22, 1)
                n.t.links.new(w, m.inputs[0])
                grain = n.noise(2.4, 6, 0.6, m.outputs[0], 0.8)
                return n.out(n.solid(n.mix(n.math('MULTIPLY', grain, 0.7), b.outputs[0], (0.23, 0.125, 0.06)), 0.34, coat=0.12, bump=n.math('SUBTRACT', 1.0, b.outputs[1]), strength=0.3, dist=0.003))
            if kind == 'carpet':
                return n.out(n.solid(n.mix(n.noise(140, 3, 0.8, w), (0.42, 0.40, 0.375), (0.56, 0.535, 0.50)), 1.0, sheen=0.3, bump=n.noise(230, 3, 0.8, w), strength=0.6, dist=0.006))
            if kind == 'tiles':
                b = n.add('ShaderNodeTexBrick', offset=0.0)
                n.put(b, Vector=w, Scale=1.0, Mortar_Size=0.004, Brick_Width=0.6, Row_Height=0.6, Color1=(0.52, 0.50, 0.47), Color2=(0.585, 0.565, 0.53), Mortar=(0.30, 0.29, 0.27))
                return n.out(n.solid(b.outputs[0], 0.22, coat=0.2, bump=n.math('SUBTRACT', 1.0, b.outputs[1]), strength=0.4, dist=0.003))
            return n.out(n.solid(n.ramp(n.noise(1.6, 6, 0.65, w), (0.3, (0.27, 0.27, 0.265)), (0.72, (0.38, 0.38, 0.37))), 0.55))
        if k == 'shade':
            t = n.add('ShaderNodeBsdfTransparent')
            return n.out(t.outputs[0])
        return n.out(n.solid((0.5, 0.5, 0.5), 0.8))


# ───────── what is out of the app ─────────
class Taken:
    def __init__(self, path):
        self.j = json.load(open(path + '.json'))
        raw = open(path + '.bin', 'rb').read()
        self.f = np.frombuffer(raw[: len(raw) // 4 * 4], dtype=np.float32)
        self.u = np.frombuffer(raw[: len(raw) // 4 * 4], dtype=np.uint32)

    def floats(self, r, n):
        return self.f[r[0] // 4: r[0] // 4 + r[1]].reshape(-1, n)

    def ints(self, r):
        return self.u[r[0] // 4: r[0] // 4 + r[1]]


def paint_of(m):
    k = m['paint']
    if k.startswith('solids.'):
        k = SOLIDS[int(k.split('.')[1])]
    return k.replace('clad.', '')


def mesh_of(t, m, name, mat):
    pos = t.floats(m['pos'], 3)
    idx = t.ints(m['idx']).astype(np.int64)
    idx = idx[: len(idx) // 3 * 3]
    # what is the same place is the same corner, so that edges are edges
    me = bpy.data.meshes.new(name)
    nf = len(idx) // 3
    me.vertices.add(len(pos))
    me.vertices.foreach_set('co', pos.ravel())
    me.loops.add(len(idx))
    me.loops.foreach_set('vertex_index', idx.astype(np.int32))
    me.polygons.add(nf)
    me.polygons.foreach_set('loop_start', np.arange(0, nf * 3, 3, dtype=np.int32))
    if 'col' in m:
        c = t.floats(m['col'], m['colN'])[idx]
        c = np.concatenate([c[:, :3], np.ones((len(c), 1), np.float32)], 1)
        a = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER')
        a.data.foreach_set('color', c.astype(np.float32).ravel())
    if 'uv' in m:
        uv = me.uv_layers.new(name='uv')
        uv.data.foreach_set('uv', t.floats(m['uv'], 2)[idx].astype(np.float32).ravel())
    me.update(calc_edges=True)
    me.validate()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    M = Matrix([m['matrix'][i::4] for i in range(4)])
    o.matrix_world = TURN @ M
    return o


def coll(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    return c


def put_up(t, mats, skip=('shade', 'foot'), want=None, garden=True, into=None):
    """The whole of it, each part in a collection of its own: 'House:0', 'House:roof', 'garden'."""
    got = {}
    for i, m in enumerate(t.j['meshes']):
        k = paint_of(m)
        if k in skip or m['part'] in skip or (want and not want(m, k)):
            continue
        if m['part'] in ('garden', 'roads'):
            if not garden:
                continue
            key = m['part']
        else:
            key = f"{m['b']}:{'roof' if m['storey'] == 99 else m['storey']}"
        if key not in got:
            got[key] = coll(key, into)
        mat = mats[k] if m['part'] not in ('garden', 'roads') else garden_mat(mats, m)
        got[key].objects.link(mesh_of(t, m, f"{key}/{m['part']}/{k}/{i}", mat))
    return got


def garden_mat(mats, m):
    k = f"garden.{m.get('colour')}.{'map' if m.get('map') else 'plain'}.{int('col' in m)}"
    if k in mats:
        return mats[k]
    n = N(k)
    if 'col' in m:
        a = n.add('ShaderNodeVertexColor', layer_name='col').outputs[0]
        mats[k] = n.out(n.solid(a, 0.85, bump=n.noise(40, 4, 0.7, n.place()), strength=0.4, dist=0.01))
    else:
        c = m.get('colour') or 'aaaaaa'
        rgb = tuple((int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))
        mats[k] = n.out(n.solid(rgb, 0.85))
    return mats[k]


# ───────── cables ─────────
def lin(hexc):
    c = hexc.lstrip('#')
    return tuple((int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))


def cable_mat(colour, power=6.0, name='cable'):
    """A cable with current going along it: how far along is its own distance from the board, in metres."""
    n = N(name)
    a = n.add('ShaderNodeAttribute', attribute_name='far')
    on = n.add('ShaderNodeValue', name='ON')       # how far from the board it has got to
    on.outputs[0].default_value = 1e4
    t = n.add('ShaderNodeValue', name='TIME')
    lit = n.math('SMOOTH_MIN', n.math('MULTIPLY', n.math('MAXIMUM', n.math('SUBTRACT', on.outputs[0], a.outputs['Fac']), 0.0), 3.0), 1.0, 0.1)
    head = n.math('MAXIMUM', n.math('SUBTRACT', 1.0, n.math('MULTIPLY', n.math('ABSOLUTE', n.math('SUBTRACT', on.outputs[0], a.outputs['Fac'])), 1.6)), 0.0)
    wave = n.math('POWER', n.math('SUBTRACT', 1.0, n.math('FRACT', n.math('SUBTRACT', n.math('DIVIDE', a.outputs['Fac'], 3.2), t.outputs[0]))), 7.0)
    e = n.add('ShaderNodeEmission')
    e.name = 'GLOW'
    e.inputs[0].default_value = (*colour, 1)
    k = n.add('ShaderNodeValue', name='POWER')
    k.outputs[0].default_value = power
    n.t.links.new(n.math('MULTIPLY', k.outputs[0], n.math('ADD', n.math('MULTIPLY', lit, n.math('ADD', 0.35, n.math('MULTIPLY', wave, 1.5))), n.math('MULTIPLY', head, 5.0))), e.inputs[1])
    return n.out(e.outputs[0])


def cables(t, r=0.02, power=6.0, colours=None, into=None, only=None, soft=0.06):
    """Every cable at the place it runs in the app, one object to a circuit, each point knowing how far it is from the board."""
    js = t.j['cables']
    far = {}
    spots = {s['id']: s for s in t.j['spots']}
    boards = [Vector(here(s['at'])) for s in t.j['spots'] if s['is'] == 'board']
    by = {}
    for c in js:
        if only and not only(c):
            continue
        runs, cur = [], []
        for q in c['path']:
            if q is None:
                if len(cur) > 1:
                    runs.append(cur)
                cur = []
            else:
                cur.append(here(q))
        if len(cur) > 1:
            runs.append(cur)
        by.setdefault((c['circuit'], c['colour']), []).extend(runs)
    out = []
    c0 = coll('cables', into)
    for (name, colour), runs in by.items():
        # from whichever board is nearest any end of it, outwards along the runs
        ends = [r[0] for r in runs] + [r[-1] for r in runs]
        start = min(ends, key=lambda e: min((e - b).length for b in boards) if boards else 0)
        reach = {}
        key = lambda v: (round(v.x * 8), round(v.y * 8), round(v.z * 8))
        reach[key(start)] = 0.0
        left = list(range(len(runs)))
        length = lambda r: sum((r[i] - r[i - 1]).length for i in range(1, len(r)))
        order = []
        while left:
            best = None
            for i in left:
                for flip in (0, 1):
                    e = runs[i][-1] if flip else runs[i][0]
                    d = min((reach[k] + (Vector((k[0] / 8, k[1] / 8, k[2] / 8)) - e).length * 1.0 for k in reach), default=0)
                    if best is None or d < best[0]:
                        best = (d, i, flip)
            d, i, flip = best
            left.remove(i)
            r0 = runs[i][::-1] if flip else runs[i]
            order.append((d, r0))
            reach[key(r0[-1])] = min(reach.get(key(r0[-1]), 1e9), d + length(r0))
        verts, faces, fars = [], [], []
        for d, r0 in order:
            tube(r0, r, d, verts, faces, fars, soft)
        me = bpy.data.meshes.new('cable ' + name)
        me.from_pydata(verts, [], faces)
        at = me.attributes.new('far', 'FLOAT', 'POINT')
        at.data.foreach_set('value', np.array(fars, np.float32))
        me.shade_smooth()
        me.materials.append(cable_mat((colours or {}).get(name) or lin(colour), power, 'cable ' + name))
        o = bpy.data.objects.new('cable ' + name, me)
        o['far'] = float(max(fars))
        c0.objects.link(o)
        out.append(o)
    return out


def tube(path, r, start, verts, faces, fars, soft=0.06, sides=8):
    """A round tube along a path, its corners eased, each ring knowing how far along it is."""
    pts = [path[0]]
    for i in range(1, len(path) - 1):
        a, b, c = path[i - 1], path[i], path[i + 1]
        u, w = (a - b), (c - b)
        if u.length < 1e-4 or w.length < 1e-4:
            continue
        k = min(soft, u.length / 2.2, w.length / 2.2)
        p, q = b + u.normalized() * k, b + w.normalized() * k
        for s in (0, 0.25, 0.5, 0.75, 1):
            pts.append((1 - s) ** 2 * p + 2 * s * (1 - s) * b + s * s * q)
    pts.append(path[-1])
    clean = [pts[0]]
    for p in pts[1:]:
        if (p - clean[-1]).length > 1e-3:
            clean.append(p)
    # long straight runs are cut up, so that light goes along them evenly
    pts = [clean[0]]
    for p in clean[1:]:
        d = p - pts[-1]
        n = max(1, int(d.length / 0.25))
        a = pts[-1]
        for i in range(1, n + 1):
            pts.append(a + d * i / n)
    if len(pts) < 2:
        return
    side = None
    far = start
    base = len(verts)
    for i, p in enumerate(pts):
        way = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if side is None:
            side = way.orthogonal().normalized()
        side = (side - way * side.dot(way))
        side = side.normalized() if side.length > 1e-5 else way.orthogonal().normalized()
        up = way.cross(side)
        if i:
            far += (p - pts[i - 1]).length
        for s in range(sides):
            a = 2 * math.pi * s / sides
            verts.append(p + side * math.cos(a) * r + up * math.sin(a) * r)
            fars.append(far)
        if i:
            for s in range(sides):
                b0, b1 = base + (i - 1) * sides + s, base + (i - 1) * sides + (s + 1) % sides
                faces.append((b0, b1, b1 + sides, b0 + sides))


# ───────── sky, sun and camera ─────────
def sky(up=4.0, turn=120, strength=0.3, tint=None, sun=True, size=2.0, air=1.0, dust=1.0):
    w = bpy.data.worlds.new('sky')
    bpy.context.scene.world = w
    w.use_nodes = True
    n = N('sky', w.node_tree)
    bg = n.t.nodes.get('Background') or n.add('ShaderNodeBackground')
    s = n.add('ShaderNodeTexSky')
    kinds = [e.identifier for e in s.bl_rna.properties['sky_type'].enum_items]
    s.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in kinds else 'NISHITA' if 'NISHITA' in kinds else kinds[0]
    s.sun_disc = sun
    s.sun_elevation = math.radians(up)
    s.sun_rotation = math.radians(turn)
    s.sun_size = math.radians(size)
    for k, v in (('air_density', air), ('dust_density', dust), ('aerosol_density', dust)):
        if hasattr(s, k):
            setattr(s, k, v)
    col = s.outputs[0]
    if tint:
        col = n.mix(tint[0], col, tint[1])
    n.t.links.new(col, bg.inputs[0])
    bg.inputs[1].default_value = strength
    return bg, s


def gradient(low, mid, high, strength=1.0, stars=0.0, at=0.0):
    """A plain sky of three colours, from the horizon up: quicker to light by than a real one, and exactly the colours wanted."""
    w = bpy.data.worlds.new('sky')
    bpy.context.scene.world = w
    w.use_nodes = True
    n = N('sky', w.node_tree)
    bg = n.t.nodes.get('Background') or n.add('ShaderNodeBackground')
    tc = n.add('ShaderNodeTexCoord')
    p = n.add('ShaderNodeSeparateXYZ')
    n.t.links.new(tc.outputs['Generated'], p.inputs[0])
    col = n.ramp(n.math('ADD', p.outputs[2], at), (0.0, low), (0.16, mid), (0.62, high))
    n.t.links.new(col, bg.inputs[0])
    bg.inputs[1].default_value = strength
    return bg


def lamp(kind, at, power, colour=(1, 0.78, 0.5), size=0.3, to=None, name='lamp', spread=None):
    d = bpy.data.lights.new(name, kind)
    d.energy = power
    d.color = colour
    if kind == 'AREA':
        d.size = size
        if spread:
            d.spread = spread
    elif kind == 'SUN':
        d.angle = size
    else:
        d.shadow_soft_size = size
    o = bpy.data.objects.new(name, d)
    bpy.context.scene.collection.objects.link(o)
    o.location = at
    if to is not None:
        o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    return o


class Cam:
    def __init__(self, lens=35, fstop=None):
        d = bpy.data.cameras.new('cam')
        self.o = bpy.data.objects.new('cam', d)
        bpy.context.scene.collection.objects.link(self.o)
        bpy.context.scene.camera = self.o
        d.lens = lens
        d.clip_end = 2000
        d.clip_start = 0.02
        if fstop:
            d.dof.use_dof = True
            d.dof.aperture_fstop = fstop
            d.dof.aperture_blades = 7

    def look(self, at, to, lens=None, focus=None, roll=0.0):
        at, to = Vector(at), Vector(to)
        self.o.location = at
        q = (to - at).to_track_quat('-Z', 'Y')
        self.o.rotation_euler = (q.to_matrix() @ Matrix.Rotation(roll, 3, 'Z')).to_euler()
        if lens:
            self.o.data.lens = lens
        if self.o.data.dof.use_dof:
            self.o.data.dof.focus_distance = focus if focus else (to - at).length


# ───────── easing ─────────
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def smooth(x):
    x = clamp(x)
    return x * x * x * (x * (6 * x - 15) + 10)


def over(t, a, b):
    """How far through from a to b, eased."""
    return smooth((t - a) / (b - a)) if b > a else float(t >= b)


def lerp(a, b, k):
    return tuple(x + (y - x) * k for x, y in zip(a, b)) if hasattr(a, '__len__') else a + (b - a) * k


def spline(keys, t):
    """A smooth way through (time, value…) keys."""
    ks = [k[0] for k in keys]
    if t <= ks[0]:
        return keys[0][1]
    if t >= ks[-1]:
        return keys[-1][1]
    i = max(j for j in range(len(ks)) if ks[j] <= t)
    p1, p2 = keys[i][1], keys[i + 1][1]
    p0 = keys[i - 1][1] if i else p1
    p3 = keys[i + 2][1] if i + 2 < len(keys) else p2
    u = (t - ks[i]) / (ks[i + 1] - ks[i])
    span = ks[i + 1] - ks[i]
    m1 = [(b - a) / (ks[i + 1] - (ks[i - 1] if i else ks[i])) * span for a, b in zip(p0, p2)] if i else [0] * len(p1)
    m2 = [(b - a) / ((ks[i + 2] if i + 2 < len(ks) else ks[i + 1]) - ks[i]) * span for a, b in zip(p1, p3)] if i + 2 < len(ks) else [0] * len(p1)
    h = (2 * u ** 3 - 3 * u ** 2 + 1, u ** 3 - 2 * u ** 2 + u, -2 * u ** 3 + 3 * u ** 2, u ** 3 - u ** 2)
    return tuple(h[0] * a + h[1] * m + h[2] * b + h[3] * n for a, m, b, n in zip(p1, m1, p2, m2))


def set_value(name, v):
    """Set a named value in every material that has it."""
    for m in bpy.data.materials:
        if m.node_tree:
            q = m.node_tree.nodes.get(name)
            if q:
                q.outputs[0].default_value = v


def reveal(way, at):
    for m in bpy.data.materials:
        if m.node_tree:
            q = m.node_tree.nodes.get('WAY')
            if q:
                for i in range(3):
                    q.inputs[i].default_value = way[i]
                m.node_tree.nodes['REVEAL'].outputs[0].default_value = at


# ───────── shapes for furnishing ─────────
def box(name, at, size, mat, turn=0.0, bevel=0.02, into=None, seg=3):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=min(bevel, min(size) * 0.49), segments=seg, profile=0.5, affect='EDGES')
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    o.location = at
    o.rotation_euler = (0, 0, turn)
    (into or bpy.context.scene.collection).objects.link(o)
    return o


def rod(name, a, b, r, mat, into=None, sides=20, r2=None):
    a, b = Vector(a), Vector(b)
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r, radius2=r if r2 is None else r2, depth=(b - a).length)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    o.location = (a + b) / 2
    o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    (into or bpy.context.scene.collection).objects.link(o)
    return o


def ball(name, at, r, mat, into=None, scale=(1, 1, 1), sub=3):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    o.location = at
    o.scale = scale
    (into or bpy.context.scene.collection).objects.link(o)
    return o


def plane(name, x0, y0, x1, y1, z, mat, into=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)])
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    (into or bpy.context.scene.collection).objects.link(o)
    return o


def shoot(path):
    sc = bpy.context.scene
    sc.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True)
    return time.time() - t

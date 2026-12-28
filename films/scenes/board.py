# The fuse board of the app's own demo, as somebody's phone would see it: its drawing thrown onto real shapes, so that every label is just where the reading says it is.  python board.py [look]
import os, sys; from living import *
look = 'look' in sys.argv; W, H = 2000, 1500; U = 200.0; PIC = os.environ['FILMS'] + '/pdf/board.png'; OUT = os.environ['FILMS'] + '/b3d/out/'
sc = light(*((1000, 750, 24) if look else (2576, 1932, 40)), threads=0); sc.cycles.max_bounces = 6; sc.cycles.sample_clamp_direct = 12; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = 0.12
img = bpy.data.images.load(PIC)
def thrown(name, rough, bump=0.0, scale=60, gain=1.0, coat=0.0, spec=0.5, tint=None):
    n = N(name); co = n.add('ShaderNodeTexCoord'); t = n.add('ShaderNodeTexImage', interpolation='Cubic', extension='EXTEND'); t.image = img; n.t.links.new(co.outputs['Window'], t.inputs[0]); b = n.add('ShaderNodeBsdfPrincipled')
    gm = n.add('ShaderNodeGamma'); gm.inputs[1].default_value = 1.35; n.t.links.new(t.outputs[0], gm.inputs[0]); g = n.add('ShaderNodeHueSaturation'); g.inputs['Value'].default_value = gain * 1.06; n.t.links.new(gm.outputs[0], g.inputs['Color']); n.t.links.new(g.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Specular IOR Level'].default_value = spec
    if bump:
        q = n.add('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = scale; q.inputs['Detail'].default_value = 5; o = n.add('ShaderNodeTexCoord'); n.t.links.new(o.outputs['Object'], q.inputs['Vector']); u = n.add('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; u.inputs['Distance'].default_value = 0.01; n.t.links.new(q.outputs[0], u.inputs['Height']); n.t.links.new(u.outputs[0], b.inputs['Normal'])
    return n.out(b.outputs[0])
M = dict(wall=thrown('wall', 0.9, 0.9, 14, 0.92), steel=thrown('steel', 0.4, 0.22, 300, 0.86), body=thrown('body', 0.33, 0.04, 200, 0.88), paper=thrown('paper', 0.8, 0.1, 80, 0.93), lever=thrown('lever', 0.3, 0.03, 200, 0.9, 0.25), well=thrown('well', 0.55, 0, 1, 0.55), knob=thrown('knob', 0.28, 0.02, 200, 1.0, 0.3), screw=thrown('screw', 0.25, 0.1, 120, 0.9))
P = Pile(); X = lambda x: x / U; Z = lambda y: (H - y) / U
def bk(key, x0, y0, x1, y1, near, far, bev=0.02): block(P, key, X(x0), near, Z(y1), X(x1), far, Z(y0), bev, seg=4)
# the wall it hangs on, the case with its opening, the lid lifted back
bk('wall', -1500, -1200, 3500, 2700, 1.05, 1.3, 0)
bk('steel', 151, 538, 1849, 1329, 0.0, 1.05, 0.05)
sheet_ = [(X(196), 0.42, Z(69)), (X(1804), 0.42, Z(69)), (X(1849), 0.03, Z(538)), (X(151), 0.03, Z(538))]
me = bpy.data.meshes.new('lid'); back = [(x, y + 0.05, z) for x, y, z in sheet_]; me.from_pydata(sheet_ + back, [], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]); o = bpy.data.objects.new('lid', me); me.materials.append(M['steel']); sc.collection.objects.link(o); b_ = o.modifiers.new('b', 'BEVEL'); b_.width = 0.03; b_.segments = 3
def onlid(x0, y0, x1, y1, key='paper', lift=0.012):
    d = lambda y: 0.03 + (538 - y) / (538 - 69) * 0.39 - lift
    m = bpy.data.meshes.new('label'); m.from_pydata([(X(x0), d(y0), Z(y0)), (X(x1), d(y0), Z(y0)), (X(x1), d(y1), Z(y1)), (X(x0), d(y1), Z(y1))], [], [(3, 2, 1, 0)]); q = bpy.data.objects.new('label', m); m.materials.append(M[key]); sc.collection.objects.link(q); s = q.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.008
onlid(262, 119, 902, 484); onlid(980, 101, 1782, 487)
# the opening: dark, set back, with the row in it
bk('well', 249, 718, 1746, 1138, -0.004, 0.3, 0.0)
X0, Y0, ONE, TALL = 262, 742, 92, 372
def screw(x, y, r=11): round_(P, 'screw', (X(x), -0.075, Z(y)), (X(x), 0.0, Z(y)), r / U, n=28)
def device(x, wide, rcbo=True, blank=False):
    bk('body', x + 2, Y0, x + wide - 2, Y0 + TALL, -0.06, 0.2, 0.022)
    if blank: bk('body', x + 10, Y0 + 12, x + wide - 10, Y0 + TALL - 12, -0.075, 0.2, 0.012); return
    if rcbo:
        mid = x + wide / 2; bk('body', x + 3, Y0 + 52, x + wide - 3, Y0 + 256, -0.24, 0.2, 0.03)
        bk('lever', mid - 25, Y0 + 170, mid + 25, Y0 + 254, -0.243, 0.0, 0.012); lever(mid - 19, Y0 + 174, mid + 19, Y0 + 210); bk('knob', x + 12, Y0 + 264, x + 39, Y0 + 291, -0.125, 0.0, 0.015); screw(mid, Y0 + 26); screw(mid, Y0 + 349)
def lever(x0, y0, x1, y1, key='lever', out=0.2):
    v = [(X(x0), -0.24, Z(y0)), (X(x1), -0.24, Z(y0)), (X(x1), -0.24, Z(y1)), (X(x0), -0.24, Z(y1)), (X(x0) + 0.004, -0.24 - out, Z(y0 + 5)), (X(x1) - 0.004, -0.24 - out, Z(y0 + 5)), (X(x1) - 0.004, -0.24 - out * 0.55, Z(y1 - 3)), (X(x0) + 0.004, -0.24 - out * 0.55, Z(y1 - 3))]
    m = bpy.data.meshes.new('lever'); m.from_pydata(v, [], [(4, 5, 6, 7)[::-1], (0, 1, 5, 4)[::-1], (1, 2, 6, 5)[::-1], (2, 3, 7, 6)[::-1], (3, 0, 4, 7)[::-1]]); q = bpy.data.objects.new('lever', m); m.materials.append(M[key]); sc.collection.objects.link(q); b = q.modifiers.new('b', 'BEVEL'); b.width = 0.018; b.segments = 3; b.limit_method = 'NONE'
for w in range(12): device(X0 + (4 + w) * ONE, ONE, blank=w > 9)
for i in (0, 1):
    x = X0 + i * 2 * ONE; bk('body', x + 2, Y0, x + 2 * ONE - 2, Y0 + TALL, -0.06, 0.2, 0.022); bk('body', x + 3, Y0 + 52, x + 2 * ONE - 3, Y0 + 290, -0.24, 0.2, 0.03); [screw(x + a, Y0 + b) for a in (46, 138) for b in (26, 349)]
bk('lever', X0 + 40, Y0 + 162, X0 + 144, Y0 + 274, -0.243, 0.0, 0.012); lever(X0 + 48, Y0 + 168, X0 + 136, Y0 + 220, 'knob', 0.24)
for a in ((468, 905, 557, 1015), (542 + 0, 905, 610, 1015)): pass
P.down(M, 'board')
# a bulkhead light above and to the left, a window behind, and the phone's own lamp
sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.use_nodes = True; bg = sc.world.node_tree.nodes.get('Background') or sc.world.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = (0.62, 0.70, 0.82, 1); bg.inputs[1].default_value = 0.34
lamp('AREA', (0.4, -7.5, 12.5), 1500, (1.0, 0.86, 0.68), 1.7, (5, 0.3, 3.4)); lamp('AREA', (12.5, -9, 5.5), 420, (0.72, 0.84, 1.0), 4.5, (5, 0, 3.6)); lamp('AREA', (6.4, -26, 4.3), 1500, (1.0, 0.97, 0.92), 0.5, (5.2, 0, 3.7))
c = Cam(216); c.look((5, -60, 3.75), (5, 0, 3.75))
print(round(shoot(OUT + ('board.png' if look else 'board-full.png')), 1), flush=True)

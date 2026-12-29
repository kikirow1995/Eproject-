# The business film: Harbour House, three floors on Quay Street, after dark, in the wet; its open-plan office; its riser.
#   python office.py front off|on|dawn [look [seconds…]]      python office.py inside on|off [look]      python office.py riser [look]
import os, sys; from living import *; from roll import roll
part = sys.argv[1]; how = sys.argv[2] if len(sys.argv) > 2 else 'on'; look = 'look' in sys.argv; OUTP = os.environ['FILMS'] + '/b3d/out/'; dawn = how == 'dawn'; H1, H2 = 3.4, 6.8
sc = light(*((960, 540, 18) if look else (1920, 1080, 26))); sc.cycles.use_light_tree = True; sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 3; sc.cycles.glossy_bounces = 3; sc.cycles.transparent_max_bounces = 14; M = mats(); t = Taken(G + 'office'); r = np.random.default_rng(5); rr = random.Random(5)
SPOTS = t.j['spots']; NIGHT = 0.0 if dawn else 1.0


# ───────── materials of its own ─────────
def wetroad(name, pic, dark=0.55, size=None, dry=0.62, wet=0.05, scale=0.35, cut=0.46):
    """Road or paving after rain: the picture darkened, shining like water where it lies low."""
    n = N(name); uv = n.add('ShaderNodeUVMap', uv_map='uv'); a = n.add('ShaderNodeTexImage'); a.image = bpy.data.images.load(f'{TEX}/{pic}.png', check_existing=True); n.t.links.new(uv.outputs[0], a.inputs[0]); g = n.add('ShaderNodeNewGeometry'); q = n.noise(scale, 6, 0.62, g.outputs['Position'], 0.4); w = n.math('MULTIPLY', n.math('SUBTRACT', q, cut), 7.0, clamp=True)
    m = n.add('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); m.inputs[0].default_value = 1; n.t.links.new(a.outputs[0], m.inputs[6]); n.t.links.new(n.mix(w, (0.95, 0.95, 0.97, 1), (dark, dark, dark * 1.03, 1)), m.inputs[7]); b = n.add('ShaderNodeBsdfPrincipled'); n.t.links.new(m.outputs[2], b.inputs['Base Color']); n.t.links.new(n.math('ADD', wet, n.math('MULTIPLY', n.math('SUBTRACT', 1.0, w), dry - wet)), b.inputs['Roughness']); b.inputs['Specular IOR Level'].default_value = 0.6
    k = n.add('ShaderNodeTexImage'); k.image = bpy.data.images.load(f'{TEX}/{pic}-n.png', check_existing=True); k.image.colorspace_settings.name = 'Non-Color'; n.t.links.new(uv.outputs[0], k.inputs[0]); v = n.add('ShaderNodeNormalMap', uv_map='uv'); n.t.links.new(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, w), 0.9), v.inputs[0]); n.t.links.new(k.outputs[0], v.inputs[1]); n.t.links.new(v.outputs[0], b.inputs['Normal']); o = n.out(b.outputs[0]); o['size'] = SIZE[pic]; return o
def glowpanel(name, power, rgb=(1.0, 0.93, 0.84)): return glow(name, rgb, power)
M.update(frame=paint('frame', (0.028, 0.030, 0.036), 0.35, 0.6), fin=paint('fin', (0.035, 0.038, 0.046), 0.35, 0.6), skin=picture('render', 0.5, tint=(0.74, 0.75, 0.80), key='skin'), band=paint('band', (0.045, 0.048, 0.058), 0.4, 0.4), tile=paint('tile', (0.80, 0.80, 0.79), 0.9), tbar=paint('tbar', (0.88, 0.88, 0.88), 0.4), desk=paint('desk', (0.62, 0.56, 0.48), 0.4, coat=0.1), deskleg=paint('deskleg', (0.06, 0.065, 0.07), 0.4, 0.4), seat=paint('seat', (0.045, 0.06, 0.085), 0.9, sheen=0.3), seat2=paint('seat2', (0.50, 0.25, 0.04), 0.9, sheen=0.3), pmon=paint('pmon', (0.012, 0.013, 0.016), 0.16, coat=0.4), soft=paint('soft', (0.80, 0.80, 0.80), 0.5), carpet2=picture('carpet', 0.6, tint=(0.36, 0.41, 0.50), key='carpet2'), feature=paint('feature', (0.02, 0.10, 0.12), 0.6), lap=paint('lap', (0.4, 0.4, 0.42), 0.3, 0.8), exit=glow('exit', (0.05, 1.0, 0.32), 2.5), em=glow('em', (1.0, 0.95, 0.85), 5.0), leafy=paint('leafy', (0.05, 0.12, 0.03), 0.5), potw=paint('potw', (0.55, 0.55, 0.55), 0.6))
LIGHT_ON = {0: True, 1: how != 'off', 2: True}   # inside: 'off' all of it, 'one' a single panel, 'on' none


def fit_out(P, floors=(0, 1, 2), near=False):
    """Desks, chairs, screens; tables in the café; the desk in reception."""
    def chair(x, y, z, turn, key='seat'):
        q = Pile(); block(q, key, -0.24, -0.23, 0.44, 0.24, 0.23, 0.51, 0.03); block(q, key, -0.22, 0.20, 0.58, 0.22, 0.26, 1.02, 0.03); round_(q, 'deskleg', (0, 0, 0.09), (0, 0, 0.44), 0.025, n=10); block(q, 'deskleg', -0.02, 0.21, 0.42, 0.02, 0.25, 0.7, 0.004)
        for i in range(5): a = i / 5 * 2 * math.pi; round_(q, 'deskleg', (0, 0, 0.10), (0.30 * math.cos(a), 0.30 * math.sin(a), 0.05), 0.018, 0.013, 8); round_(q, 'deskleg', (0.30 * math.cos(a) - 0.02, 0.30 * math.sin(a), 0.028), (0.30 * math.cos(a) + 0.02, 0.30 * math.sin(a), 0.028), 0.028, n=10)
        for sx in (-1, 1): block(q, 'deskleg', sx * 0.27 - 0.02, -0.12, 0.66, sx * 0.27 + 0.02, 0.16, 0.69, 0.006); block(q, 'deskleg', sx * 0.27 - 0.012, 0.0, 0.47, sx * 0.27 + 0.012, 0.03, 0.66, 0.003)
        for k, ps in q.q.items():
            for A, I, C in ps: P.add(k, turned(A, turn, at=(x, y, z)), I)
    def desk(x, y, z, face=1, k=0):
        block(P, 'desk', x - 0.8, y - 0.4, z + 0.715, x + 0.8, y + 0.4, z + 0.74, 0.004)
        for sx in (-1, 1): block(P, 'deskleg', x + sx * 0.74 - 0.025, y - 0.36, z, x + sx * 0.74 + 0.025, y + 0.36, z + 0.03, 0.004); block(P, 'deskleg', x + sx * 0.74 - 0.025, y - 0.03, z + 0.03, x + sx * 0.74 + 0.025, y + 0.03, z + 0.715, 0.004)
        yy = y + face * 0.20
        for dx in ((-0.31, 0.31) if k % 3 else (0.0,)): block(P, 'pmon', x + dx - 0.29, yy - 0.012, z + 0.86, x + dx + 0.29, yy + 0.012, z + 1.20, 0.006); round_(P, 'deskleg', (x + dx, yy + face * 0.032, z + 0.75), (x + dx, yy + face * 0.032, z + 0.98), 0.016, n=10); block(P, 'deskleg', x + dx - 0.11, yy - 0.08, z + 0.74, x + dx + 0.11, yy + 0.08, z + 0.752, 0.003); (rr.random() < 0.42) and block(P, 'screenlit', x + dx - 0.278, yy - face * 0.0135 - 0.0005, z + 0.872, x + dx + 0.278, yy - face * 0.0135 + 0.0005, z + 1.188, 0)
        block(P, 'soft', x - 0.22, y - face * 0.08 - 0.06, z + 0.741, x + 0.22, y - face * 0.08 + 0.06, z + 0.756, 0.004); (k % 2) and round_(P, 'china', (x + 0.55, y - face * 0.05, z + 0.74), (x + 0.55, y - face * 0.05, z + 0.835), 0.038, n=16)
        chair(x + rr.uniform(-0.15, 0.15), y - face * (0.62 + rr.uniform(0, 0.12)), z, (180 if face > 0 else 0) + rr.uniform(-28, 28), 'seat2' if rr.random() < 0.16 else 'seat')
    for fl in floors:
        z = fl * 3.4
        if fl:
            top = 24 if fl == 1 else 16; k = 0
            for row in (-1.9, -5.4):
                for x in np.arange(2.0, top - 1.2, 1.64):
                    if abs((x - 2.0) % 6.56 - 4.92) < 0.1: continue
                    desk(x, row + 0.42, z, -1, k); desk(x, row - 0.42, z, 1, k + 1); k += 2
                    block(P, 'feature', x - 0.8, row - 0.012, z + 0.74, x + 0.8, row + 0.012, z + 1.12, 0.004)
            for x, y in ((0.6, -0.7), (0.6, -7.4), (top - 0.6, -7.4), (12.2, -7.5)): lathe(P, 'potw', (x, y, z), [(0.15, 0), (0.19, 0.4), (0.17, 0.4), (0.165, 0.34)]); [P.add('leafy', turned(np.array([(0, 0, 0), (0.05, 0.02, 0.5), (0, 0.0, 1.0), (-0.05, 0.02, 0.5)]) * np.array([1.3, 1, rr.uniform(0.7, 1.15)]), i * 25, rr.uniform(8, 34), at=(x, y, z + 0.36)), [[0, 1, 2], [0, 2, 3]]) for i in range(22)]
        if fl == 2: block(P, 'desk', 17.6, -5.0, z + 0.72, 22.4, -3.2, z + 0.76, 0.02); [chair(x, y, z, a) for x in (18.3, 19.4, 20.5, 21.6) for y, a in ((-5.4, 180), (-2.8, 0))]; block(P, 'deskleg', 18.4, -4.4, z, 21.6, -3.8, z + 0.72, 0.01)
        if fl == 0:
            block(P, 'feature', 2.0, -6.4, 0, 6.8, -5.7, 1.05, 0.02); block(P, 'desk', 1.9, -6.5, 1.05, 6.9, -5.6, 1.10, 0.01); block(P, 'feature', 0.15, -7.9, 0, 8.85, -7.82, 2.9, 0)
            for x in (1.4, 4.4): block(P, 'sofa', x, -3.2, 0.1, x + 1.9, -2.4, 0.45, 0.05); block(P, 'sofa', x, -3.4, 0.4, x + 1.9, -3.1, 0.85, 0.05)
            for x in (16.4, 18.8, 21.2, 22.9):
                for y in (-1.6, -4.0): lathe(P, 'deskleg', (x, y, 0), [(0.22, 0), (0.22, 0.02), (0.03, 0.04), (0.03, 0.72)], 20); lathe(P, 'desk', (x, y, 0.72), [(0.0, 0), (0.40, 0.0), (0.40, 0.03), (0, 0.03)], 32); [chair(x + 0.62 * math.cos(a), y + 0.62 * math.sin(a), 0, math.degrees(a) - 90, 'seat2') for a in (0.4, 2.6)]
            block(P, 'feature', 16.2, -7.2, 0, 22.8, -6.6, 1.1, 0.02); block(P, 'desk', 16.1, -7.3, 1.1, 22.9, -6.5, 1.15, 0.01)
            for x in np.arange(16.8, 22.6, 1.4): round_(P, 'deskleg', (x, -6.7, 2.2), (x, -6.7, 2.98), 0.006, n=6); lathe(P, 'pendant', (x, -6.7, 2.0), [(0.02, 0.2), (0.10, 0.06), (0.13, 0.0), (0.0, 0.0)], 20)


def tiles(P, z, x0, y0, x1, y1, skip):
    """A tiled ceiling: the bars, and a panel of light where the app has one."""
    for x in np.arange(x0, x1 + 0.01, 0.6): block(P, 'tbar', x - 0.012, y0, z - 0.012, x + 0.012, y1, z + 0.002, 0)
    for y in np.arange(y0, y1 + 0.01, 0.6): block(P, 'tbar', x0, y - 0.012, z - 0.012, x1, y + 0.012, z + 0.002, 0)
def panels(P, storeys, one=None):
    for s in SPOTS:
        k, st, (x, z, y) = s['kind'], s['storey'], s['at']
        if st not in storeys: continue
        z = st * 3.4 + 3.0
        if k == 'panel-light': key = 'one' if one and abs(x - one[0]) < 0.4 and abs(-y - one[1]) < 0.4 else ('pan' if LIGHT_ON[st] else 'panoff'); block(P, key, x - 0.285, -y - 0.285, z - 0.018, x + 0.285, -y + 0.285, z - 0.008, 0); block(P, 'tbar', x - 0.30, -y - 0.30, z - 0.012, x + 0.30, -y + 0.30, z - 0.002, 0)
        elif k == 'downlight': round_(P, 'pan' if LIGHT_ON[st] else 'panoff', (x, -y, z - 0.012), (x, -y, z - 0.004), 0.075, n=20)
        elif k == 'emergency-light': block(P, 'em' if not LIGHT_ON[st] else 'pan', x - 0.16, -y - 0.05, z - 0.05, x + 0.16, -y + 0.05, z - 0.01, 0.01)
        elif k == 'exit-sign': block(P, 'exit', x - 0.2, -y + 0.02, st * 3.4 + 2.22, x + 0.2, -y + 0.05, st * 3.4 + 2.42, 0.005)


def shell_of(want=lambda m, k: True):
    pile = Pile()
    for m in t.j['meshes']:
        k = paint_of(m)
        if m['part'] in ('garden', 'roads', 'things') or k in ('shade', 'foot', 'joist') or k.startswith('planks') or not want(m, k): continue
        P, I, C = world_of(t, m)
        key = 'skin' if k == 'render' else 'wall' if k == 'top' and part == 'inside' else 'carpet2' if k == 'floor.carpet' else k
        if k == 'joinery' and m['part'] != 'close': key = 'joinery'
        if len(I): pile.add(key, P, I, C)
    return pile


def city(M_):
    """The rest of town: blocks with some of their windows lit."""
    P = Pile(); lit = {k: glow('town' + k, c, p) for k, c, p in (('a', (1.0, 0.72, 0.42), 1.5), ('b', (0.75, 0.88, 1.0), 1.1), ('c', (1.0, 0.86, 0.66), 0.7))}
    for x, y, w, d, h in ((-17, -6, 14, 15, 13), (-37, -9, 17, 18, 21), (36, -5, 15, 14, 10), (55, -9, 17, 18, 17), (4, -34, 20, 12, 24), (28, -38, 22, 12, 19), (-24, -40, 20, 12, 31), (-60, -20, 20, 20, 15), (78, -16, 22, 20, 26), (52, -46, 18, 12, 34), (-52, -52, 22, 14, 26)):
        block(P, 'far', x - w / 2, y - d, 0, x + w / 2, y, h, 0)
        for i in range(int(w / 2.1)):
            for j in range(int((h - 1.2) / 3.3)):
                X, Z = x - w / 2 + 0.7 + i * 2.1, 1.0 + j * 3.3; u = rr.random(); P.add('a' if u < 0.16 else 'b' if u < 0.26 else 'c' if u < 0.40 else 'off', [(X, y + 0.02, Z), (X + 1.35, y + 0.02, Z), (X + 1.35, y + 0.02, Z + 1.7), (X, y + 0.02, Z + 1.7)], [[0, 1, 2], [0, 2, 3]])
        for i in range(int(d / 2.4)):
            for j in range(int((h - 1.2) / 3.3)):
                for sx in (-1, 1):
                    X, Y, Z = x + sx * (w / 2 + 0.02), y - d + 0.8 + i * 2.4, 1.0 + j * 3.3; u = rr.random(); P.add('a' if u < 0.14 else 'b' if u < 0.22 else 'c' if u < 0.36 else 'off', [(X, Y, Z), (X, Y + 1.4, Z), (X, Y + 1.4, Z + 1.7), (X, Y, Z + 1.7)], [[0, 1, 2], [0, 2, 3]])
    P.down(dict(far=paint('far', (0.05, 0.052, 0.062), 0.8), off=paint('faroff', (0.010, 0.013, 0.020), 0.08, coat=0.5), **lit), 'town ')


def sky_():
    if dawn: dusk((1.0, 0.58, 0.30), (0.62, 0.52, 0.56), (0.12, 0.24, 0.52), 1.25, 0.95, (1.0, 0.50, 0.26), (0.24, 0.26, 0.38), sunward=(-1.0, -0.35), seed=2.0, cover=0.58)
    else: dusk((0.34, 0.20, 0.20), (0.075, 0.10, 0.21), (0.014, 0.032, 0.105), 0.8, 0.8, (0.42, 0.22, 0.20), (0.03, 0.035, 0.065), sunward=(-1.0, -0.4), seed=2.0, cover=0.55)


if part == 'front':
    P = shell_of(); front_ = Pile()
    # the front of it: metal between the windows, a band at each floor, the parapet, the canopy, its name
    for x in np.arange(0, 24.1, 3.0): block(front_, 'fin', x - 0.07, 0.10, 0.0 if x not in (12.0,) else 3.1, x + 0.07, 0.42, 10.6, 0.01)
    for z in (3.05, 6.45, 9.85): block(front_, 'band', -0.12, 0.10, z, 24.12, 0.22, z + 0.42, 0.01)
    block(front_, 'band', -0.2, -13.2, 10.55, 24.2, 0.45, 10.75, 0.02); block(front_, 'band', 9.3, 0.1, 2.72, 14.7, 2.6, 2.92, 0.02); [round_(front_, 'fin', (x, 2.4, 0), (x, 2.4, 2.72), 0.055, n=20) for x in (9.6, 14.4)]
    for x in (10.2, 11.4, 12.6, 13.8): round_(front_, 'pan', (x, 1.4, 2.712), (x, 1.4, 2.719), 0.07, n=20)
    # the way in: glass doors in a dark frame
    for x0, x1 in ((10.85, 11.98), (12.02, 13.15)): block(front_, 'frame', x0, -0.02, 0.0, x0 + 0.06, 0.04, 2.4, 0.004); block(front_, 'frame', x1 - 0.06, -0.02, 0, x1, 0.04, 2.4, 0.004); block(front_, 'frame', x0, -0.02, 2.33, x1, 0.04, 2.4, 0.004); block(front_, 'frame', x0, -0.02, 0, x1, 0.04, 0.09, 0.004); block(front_, 'glass', x0 + 0.06, 0.0, 0.09, x1 - 0.06, 0.012, 2.33, 0)
    [round_(front_, 'chrome', (x, 0.07, 0.8), (x, 0.07, 1.6), 0.014, n=12) for x in (11.86, 12.14)]
    fit_out(front_); [tiles(front_, z + 3.0, 0, -8, 24, 0, None) for z in (H1, H2)]; panels(front_, (0, 1, 2)); front_.q.pop('screenlit' if False else '', None)
    m = dict(M, brick=M['skin'], flat=M['band'], glass=pane('officeglass', (0.90, 0.95, 0.97), 0.05), pan=glowpanel('pan', 34.0 if not dawn else 16.0), panoff=paint('panoff', (0.5, 0.5, 0.5), 0.6), pendant=glow('pendant', (1.0, 0.68, 0.36), 26.0), screenlit=glow('screenlit', (0.55, 0.75, 1.0), 2.2))
    m['joinery'] = m['frame']; P.down(lambda k: m.get(k) or paint_for(M, k), 'office|'); front_.down(m, 'more|')
    # the letters over the door
    cu = bpy.data.curves.new('name', 'FONT'); cu.body = 'HARBOUR HOUSE'; cu.size = 0.42; cu.extrude = 0.025; cu.align_x = 'CENTER'; cu.space_character = 1.22; cu.font = bpy.data.fonts.load((os.environ['FILMS'] + '/fonts/inter/InterDisplay-SemiBold.ttf')); o = bpy.data.objects.new('name', cu); o.location = (12, 2.6, 3.0); o.rotation_euler = (math.pi / 2, 0, math.pi); sc.collection.objects.link(o); cu.materials.append(glow('letters', (1.0, 0.93, 0.82), 5.0))
    # the ground: paving, the road in the wet, kerbs, planting, chargers, posts
    D = Pile(); sheet(D, 'wetflags', -40, 0.1, 64, 7.6, 0.10); sheet(D, 'wetflags', -40, -14, -0.2, 0.1, 0.10); sheet(D, 'wetflags', 24.2, -14, 64, 0.1, 0.10); block(D, 'kerb', -60, 7.6, -0.1, 84, 7.74, 0.105, 0.012); sheet(D, 'wettar', -120, 7.74, 140, 14.6, 0.0); block(D, 'kerb', -60, 14.6, -0.1, 84, 14.74, 0.105, 0.012); sheet(D, 'wetflags', -120, 14.74, 140, 30, 0.10); sheet(D, 'dark', -200, -90, 220, -14, 0.0)
    for x in np.arange(-60, 84, 4.0): sheet(D, 'line', x, 11.12, x + 2.0, 11.22, 0.004)
    for x0, x1 in ((1.0, 8.2), (15.8, 23.0)): block(D, 'planter', x0, 2.3, 0.1, x1, 3.0, 0.62, 0.015)
    for x0, x1 in ((1.0, 8.2), (15.8, 23.0)):
        n = 5200; X, Y = r.uniform(x0 + 0.06, x1 - 0.06, n), r.uniform(2.36, 2.94, n); h = r.uniform(0.35, 0.85, n); lx, ly = r.normal(0, 0.16, n), r.normal(0, 0.16, n); a = r.uniform(0, 6.28, n); w_ = 0.006; A = np.stack([X - np.cos(a) * w_, Y - np.sin(a) * w_, np.full(n, 0.6)], 1); B = np.stack([X + np.cos(a) * w_, Y + np.sin(a) * w_, np.full(n, 0.6)], 1); C_ = np.stack([X + lx * h * 1.6, Y + ly * h * 1.6, 0.6 + h], 1); lay(f'grasses{x0}', np.stack([A, B, C_], 1).reshape(-1, 3), np.arange(n * 3).reshape(-1, 3), leaf_mat('grassy', (0.20, 0.24, 0.07), 0.35), np.repeat(r.uniform(0.6, 1.3, n), 3)[:, None] * np.ones(3))
        for x in np.arange(x0 + 0.5, x1, 1.55): block(D, 'uplight', x - 0.05, 3.01, 0.2, x + 0.05, 3.03, 0.3, 0)
    for s in SPOTS:
        x, y = s['at'][0], -s['at'][2]
        if s['kind'] == 'lamp-post' and dawn and x > 20: continue
        if s['kind'] == 'lamp-post': yy = 15.6; round_(D, 'post', (x, yy, 0), (x, yy, 1.1), 0.085, 0.08, 24); round_(D, 'post', (x, yy, 1.1), (x, yy, 5.9), 0.052, 0.036, 18); block(D, 'post', x - 0.1, yy - 1.0, 5.9, x + 0.1, yy + 0.06, 5.97, 0.02); block(D, 'led', x - 0.07, yy - 0.94, 5.89, x + 0.07, yy - 0.4, 5.902, 0); lamp('SPOT', (x, yy - 0.7, 5.86), 520 * (0.15 if dawn else 1), (1.0, 0.74, 0.46), 0.14, (x, yy - 1.2, 0), f'street {x}').data.spot_size = 2.5
        if s['kind'] == 'ev-post' and s['is'] == 'point': block(D, 'ev', x - 0.16, y - 0.10, 0.1, x + 0.16, y + 0.10, 1.45, 0.03); block(D, 'evlit', x - 0.10, y + 0.099, 1.10, x + 0.10, y + 0.104, 1.30, 0.01); [round_(D, 'evring', (x + dx, y + 0.10, 0.92), (x + dx, y + 0.106, 0.92), 0.05, n=24) for dx in (-0.07, 0.07)]
    D.down(dict(wetflags=wetroad('wetflags', 'slabs', 0.62, dry=0.5, wet=0.06, scale=0.5, cut=0.47), wettar=wetroad('wettar', 'tarmac', 0.5, dry=0.42, wet=0.03, scale=0.28, cut=0.43), kerb=paint('kerb', (0.36, 0.355, 0.34), 0.5), dark=paint('dark', (0.012, 0.012, 0.014), 0.9), line=paint('line', (0.6, 0.6, 0.58), 0.4), planter=paint('planter', (0.05, 0.053, 0.06), 0.5), uplight=glow('uplight', (1.0, 0.74, 0.44), 12), post=paint('post', (0.05, 0.055, 0.06), 0.4, 0.4), led=glow('led', (1.0, 0.82, 0.60), 40 if not dawn else 14), ev=paint('ev', (0.75, 0.76, 0.78), 0.3, coat=0.3), evlit=glow('evlit', (0.10, 0.55, 1.0), 6), evring=glow('evring', (0.1, 1.0, 0.45), 5)), 'ground ')
    if not dawn: lamp('AREA', (-18, 34, 18), 5200, (0.45, 0.60, 1.0), 12, (12, 0, 4), 'moon')
    else: L = lamp('SUN', (0, 0, 60), 5.0, (1.0, 0.66, 0.40), 0.012, None, 'sun'); L.rotation_euler = Vector((0.62, -0.72, -0.24)).to_track_quat('-Z', 'Y').to_euler()
    city(M); sky_()
    PATH = [(0.0, (-7.0, 26.5, 1.55, 10.6, 0, 4.9, 27)), (7.0, (-2.6, 24.6, 1.9, 11.2, 0, 4.9, 27)), (12.5, (2.4, 23.2, 2.9, 11.6, 0, 4.9, 27))]
    DAWN = [(0.0, (33.0, 19.5, 2.2, 12.6, 0, 5.4, 26)), (8.0, (27.0, 23.0, 6.8, 12.2, 0, 4.9, 26))]
    def path(s): p = spline(DAWN if dawn else PATH, s); return p[:3], p[3:6], p[6]
    c = Cam(27); c.o.data.clip_end = 900
    if look:
        for s in [float(q) for q in sys.argv if q.replace('.', '').isdigit()] or (1.0, 7.0): c.look(*path(s)); print(s, round(shoot(f'{OUTP}office-{how}-{s:.0f}.png'), 1), flush=True)
    elif how == 'off': roll('work-off', 0, 240, c, path, 30)
    elif how == 'on': roll('work-on', 186, 276, c, path, 30)
    else: roll('work-dawn', 0, 240, c, path, 24)

if part == 'inside':
    # the open-plan office on the first floor, one light of it not well
    ONE = (10.5, -4.0); P = shell_of(lambda m, k: m['storey'] == 1 or (m['storey'] == 0 and k == 'ceiling')); Q = Pile(); fit_out(Q, (1,), True); tiles(Q, H1 + 3.0, 0, -8, 24, 0, None); panels(Q, (1,), ONE)
    for x in (5, 10, 13.5, 17, 20.5): block(Q, 'wall', x - 0.056, -8.04, H1, x + 0.056, -7.9475, H1 + 3.0, 0)
    for x in (5.0, 19.0): block(Q, 'soft', x - 0.45, -0.26, H1 + 2.5, x + 0.45, -0.06, H1 + 2.8, 0.04); block(Q, 'pmon', x - 0.40, -0.27, H1 + 2.50, x + 0.40, -0.2, H1 + 2.53, 0.004)
    m = dict(M, brick=M['skin'], ceiling=M['tile'], glass=pane('officeglass', (0.90, 0.95, 0.97), 0.05), pan=glowpanel('pan', 26.0, (1.0, 0.90, 0.77)), one=glow('one', (1.0, 0.90, 0.77), 26.0 if how == 'on' else 0.05), panoff=paint('panoff', (0.5, 0.5, 0.5), 0.6), pendant=glow('pendant', (1.0, 0.68, 0.36), 9.0), screenlit=glow('screenlit', (0.22, 0.45, 0.90), 1.6)); m['joinery'] = M['joinery']
    P.down(lambda k: m.get(k) or paint_for(M, k), 'office|'); Q.down(m, 'more|', smooth=False); D = Pile(); sheet(D, 'dark', -120, 0.3, 140, 40, 0.0); D.down(dict(dark=wetroad('wettar', 'tarmac', 0.5, dry=0.42, wet=0.03, scale=0.28, cut=0.43)), 'ground '); dawn = False; city(M); sky_()
    lamp('AREA', (12, 14, 9), 300, (0.5, 0.65, 1.0), 10, (12, 0, 5), 'out')
    PATH = [(0.0, (1.7, -7.0, 5.05, 12.4, -3.6, 5.02, 21)), (9.0, (3.3, -6.6, 5.0, 13.0, -3.7, 5.02, 21))]
    def path(s): p = spline(PATH, s); return p[:3], p[3:6], p[6]
    c = Cam(21)
    if os.environ.get('PX'):
        c.look(*path(2)); bpy.context.view_layer.update(); px, py = map(float, os.environ['PX'].split(',')); f_ = 960 * 21 / 36; q = c.o.matrix_world.to_3x3(); d = q @ Vector(((px - 480) / f_, (270 - py) / f_, -1)); o_ = c.o.matrix_world.translation.copy()
        for i in range(5):
            hit, loc, nor, idx, ob, _ = sc.ray_cast(bpy.context.view_layer.depsgraph, o_, d.normalized())
            print('HIT', hit, [round(v, 3) for v in loc], [round(v, 2) for v in nor], ob and ob.name, flush=True); o_ = loc + d.normalized() * 0.002
        sys.exit()
    if look: c.look(*path(2)); print(round(shoot(f'{OUTP}office-in-{how}.png'), 1), flush=True)
    else: roll(f'work-in-{how}', 0, 270, c, path, 90, more=(60, 120, 150, 210) if how == 'one' else (30, 60, 120, 150))      # what the windows give back goes a way of its own, and would be seen twice between pictures further apart

if part == 'riser':
    # the riser on the second floor: the board, its trunking and trays, seen from the door
    z = H2; Q = Pile(); X1 = 20.5; Y0, Y1 = -13.0, -8.06
    block(Q, 'blockwork', X1, Y0, z, X1 + 0.1, Y1, z + 3.1, 0); block(Q, 'blockwork', 17.0, Y0 - 0.1, z, X1, Y0, z + 3.1, 0); block(Q, 'blockwork', 16.96, Y0, z, 17.06, Y1, z + 3.1, 0); block(Q, 'blockwork', 17.0, Y1, z, 18.25, Y1 + 0.1, z + 3.1, 0); block(Q, 'blockwork', 19.15, Y1, z, X1, Y1 + 0.1, z + 3.1, 0); sheet(Q, 'conc', 17, Y0, X1, Y1, z); block(Q, 'conc', 17, Y0, z + 3.0, X1, Y1, z + 3.1, 0)
    # the board itself, just the size and in just the place that the app has it: 420 across, 576 high, its middle 1.5 m up
    by = -10.6; bx = X1; [block(Q, 'cab', bx - 0.12, by - 0.21, z + 1.212, bx, by + 0.21, z + 1.788, 0.010), block(Q, 'cabdoor', bx - 0.138, by - 0.198, z + 1.224, bx - 0.12, by + 0.198, z + 1.776, 0.007)]
    for zz in (1.29, 1.50, 1.71): block(Q, 'chrome', bx - 0.142, by + 0.182, z + zz - 0.022, bx - 0.132, by + 0.198, z + zz + 0.022, 0.003)
    round_(Q, 'chrome', (bx - 0.150, by - 0.160, z + 1.50), (bx - 0.137, by - 0.160, z + 1.50), 0.011, n=24); block(Q, 'trunk', bx - 0.11, by - 0.075, z + 1.788, bx, by + 0.075, z + 3.0, 0.004); block(Q, 'trunk', bx - 0.10, Y0, z + 2.55, bx, Y1, z + 2.70, 0.004); block(Q, 'trunk', bx - 0.12, by - 1.35, z, bx, by - 1.05, z + 3.0, 0.004)
    # a ladder of armoured cable up the wall, and an isolator with its light
    for y in (by - 0.90, by - 0.50): block(Q, 'galv', bx - 0.09, y - 0.012, z, bx - 0.03, y + 0.012, z + 3.0, 0.003)
    for k in np.arange(0.15, 3.0, 0.3): block(Q, 'galv', bx - 0.075, by - 0.90, z + k, bx - 0.055, by - 0.50, z + k + 0.03, 0.002)
    for i, y in enumerate((by - 0.85, by - 0.78, by - 0.70, by - 0.63, by - 0.56)): rad = (0.017, 0.022, 0.014, 0.019, 0.012)[i]; pts = curve([(bx - 0.10, y, z), (bx - 0.10, y + 0.004, z + 1.0), (bx - 0.10, y - 0.003, z + 2.0), (bx - 0.10, y, z + 3.0)], 40); tube(Q, 'swa' if i % 2 else 'swa2', pts, rad, 12); [block(Q, 'black', bx - 0.125, y - rad - 0.004, z + k, bx - 0.07, y + rad + 0.004, z + k + 0.018, 0.003) for k in (0.42, 1.02, 1.62, 2.22, 2.82)]
    block(Q, 'iso', bx - 0.11, by + 0.52, z + 1.40, bx, by + 0.70, z + 1.63, 0.012); round_(Q, 'red2', (bx - 0.145, by + 0.61, z + 1.515), (bx - 0.11, by + 0.61, z + 1.515), 0.036, n=36); block(Q, 'red2', bx - 0.162, by + 0.602, z + 1.478, bx - 0.140, by + 0.618, z + 1.552, 0.003); round_(Q, 'trunk2', (bx - 0.05, by + 0.61, z + 1.63), (bx - 0.05, by + 0.61, z + 2.55), 0.0125, n=18)
    block(Q, 'joinery2', 18.25, Y1 - 0.02, z, 18.31, Y1 + 0.12, z + 2.1, 0.004); block(Q, 'joinery2', 19.09, Y1 - 0.02, z, 19.15, Y1 + 0.12, z + 2.1, 0.004)
    # the batten on the ceiling
    block(Q, 'soft', 18.6, by - 0.75, z + 2.92, 18.72, by + 0.75, z + 3.0, 0.01); block(Q, 'tubelit', 18.61, by - 0.73, z + 2.885, 18.71, by + 0.73, z + 2.92, 0.012)
    from PIL import Image, ImageDraw, ImageFont
    F_ = lambda s, w='SemiBold': ImageFont.truetype((os.environ['FILMS'] + f'/fonts/inter/InterDisplay-{w}.ttf'), s)
    im = Image.new('RGB', (900, 300), (240, 240, 238)); d = ImageDraw.Draw(im); d.text((450, 120), 'DB-2', font=F_(170, 'Bold'), fill=(20, 24, 32), anchor='mm'); d.text((450, 244), 'FED FROM MAIN PANEL', font=F_(48), fill=(20, 24, 32), anchor='mm'); im.save(f'{TEX}/label-db2.png')
    im = Image.new('RGB', (600, 700), (250, 200, 0)); d = ImageDraw.Draw(im); d.polygon([(300, 60), (560, 500), (40, 500)], outline=(15, 15, 15), width=34); d.polygon([(330, 170), (240, 330), (300, 330), (262, 450), (370, 290), (306, 290), (352, 170)], fill=(15, 15, 15)); d.text((300, 600), '400 V', font=F_(140, 'Bold'), fill=(15, 15, 15), anchor='mm'); im.save(f'{TEX}/label-danger.png')
    def onface(y0, z0, y1, z1, x): return np.array([(x, y1, z0), (x, y0, z0), (x, y0, z1), (x, y1, z1)])
    picture_at('label', 'label-db2.png', onface(by - 0.10, z + 1.672, by + 0.10, z + 1.739, bx - 0.1385)); picture_at('danger', 'label-danger.png', onface(by - 0.036, z + 1.330, by + 0.036, z + 1.414, bx - 0.1385))
    def painted():
        n = N('blockwork'); uv = n.add('ShaderNodeUVMap', uv_map='uv'); b = n.add('ShaderNodeBsdfPrincipled'); b.inputs['Base Color'].default_value = (0.70, 0.71, 0.69, 1); b.inputs['Roughness'].default_value = 0.55; k = n.add('ShaderNodeTexImage'); k.image = bpy.data.images.load(f'{TEX}/brick-n.png', check_existing=True); k.image.colorspace_settings.name = 'Non-Color'; n.t.links.new(uv.outputs[0], k.inputs[0]); v = n.add('ShaderNodeNormalMap', uv_map='uv'); v.inputs[0].default_value = 0.8; n.t.links.new(k.outputs[0], v.inputs[1]); n.t.links.new(v.outputs[0], b.inputs['Normal']); o = n.out(b.outputs[0]); o['size'] = SIZE['brick']; return o
    m = dict(blockwork=painted(), conc=picture('concrete', 0.5), cab=paint('cab', (0.50, 0.52, 0.55), 0.45, coat=0.1), cabdoor=paint('cabdoor', (0.60, 0.62, 0.65), 0.42, coat=0.15), chrome=M['chrome'], trunk=paint('trunk', (0.52, 0.54, 0.56), 0.35, 0.75), trunk2=paint('trunk2', (0.55, 0.57, 0.6), 0.3, 0.85), galv=paint('galv', (0.58, 0.60, 0.62), 0.38, 0.9), swa=paint('swa', (0.014, 0.014, 0.016), 0.5), swa2=paint('swa2', (0.022, 0.022, 0.025), 0.45), black=M['black'], iso=paint('iso', (0.68, 0.70, 0.72), 0.4), red2=paint('red2', (0.55, 0.02, 0.015), 0.35), joinery2=paint('joinery2', (0.16, 0.18, 0.21), 0.5), soft=M['soft'], tubelit=glow('tubelit', (0.93, 0.97, 1.0), 70)); Q.down(m, 'riser|')
    w = bpy.data.worlds.new('dim'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.06, 0.08, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.4; lamp('AREA', (17.6, -9.4, z + 2.6), 60, (1.0, 0.86, 0.68), 0.8, (19.6, -10.4, z + 1.2), 'corridor')
    J = json.load(open((os.environ['FILMS'] + '/paths/riser.json')))['frames'] if os.path.exists((os.environ['FILMS'] + '/paths/riser.json')) else None
    def path(s): i = max(0, min(len(J) - 1, round(s * 30))); f = J[i]; return (f['x'], -f['z'], z + 1.6), (f['x'] + math.sin(f['yaw']) * 3, -f['z'] - math.cos(f['yaw']) * 3, z + 1.6 + math.tan(f['pitch']) * 3), 24
    c = Cam(24)
    if look:
        for s in (0.2, 4.6): c.look(*path(s)); print(s, round(shoot(f'{OUTP}riser-{s:.0f}.png'), 1), flush=True)
    else: roll('work-riser', 0, 180, c, path, 60)

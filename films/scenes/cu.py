# The opening of the electricians' film: a consumer unit, close to. python cu.py look | off | on | lit | swing
# (swing: just the part of the picture with a lever that is part of the way over, for each picture of the film that needs one; `python trade_film.py swings` lists them first)
# Worked in millimetres, put up fifty to the metre-unit so that nothing is too small for the renderer.
import os, sys; from living import *; from roll import roll
from PIL import Image, ImageDraw, ImageFont
what = sys.argv[1]; k = 0.02; O = os.environ['FILMS'] + '/b3d/out/'; FT = os.environ['FILMS'] + '/fonts/inter/InterDisplay-%s.ttf'; TX = os.environ['FILMS'] + '/tex/'
sc = light(*((960, 540, 24) if what == 'look' else (1920, 1080, 40))); sc.cycles.use_light_tree = True; sc.cycles.glossy_bounces = 3; sc.cycles.max_bounces = 6; sc.cycles.sample_clamp_direct = 20
WAYS = ['DRAWING', 'CALCS', 'TEST SHEET', 'CERTIFICATE', 'QUOTE', 'INVOICE']; RATE = ['B32', 'B32', 'B16', 'B6', 'B40', 'B16']; MAIN = 108

# ── what is printed on it ──
def words(name, w, h, draw, px=48):
    im = Image.new('RGBA', (round(w * px), round(h * px)), (0, 0, 0, 0)); d = ImageDraw.Draw(im); draw(d, px); p = f'{TX}{name}.png'; im.save(p); return p
def f(size, px, weight='SemiBold'): return ImageFont.truetype(FT % weight, round(size * px))
def face_print(rate, rcbo=True):
    def go(d, p):
        ink = (38, 42, 50, 255); d.text((1.6 * p, 1.2 * p), rate, font=f(4.6, p, 'Bold'), fill=ink); d.text((1.7 * p, 6.5 * p), '230V~', font=f(1.5, p, 'Medium'), fill=ink)
        d.rectangle((11.2 * p, 1.8 * p, 15.9 * p, 4.0 * p), outline=ink, width=round(0.14 * p)); d.text((13.55 * p, 2.9 * p), '6000', font=f(1.5, p, 'Medium'), fill=ink, anchor='mm'); d.text((11.2 * p, 6.5 * p), 'Type A', font=f(1.4, p, 'Medium'), fill=ink)
        d.text((8.0 * p, 34.9 * p), 'TEST', font=f(1.35, p, 'Medium'), fill=ink); d.text((8.0 * p, 36.9 * p), '30mA', font=f(2.0, p, 'Bold'), fill=ink); d.text((1.7 * p, 41.0 * p), 'RCBO', font=f(1.7, p, 'SemiBold'), fill=ink); d.line((12 * p, 42 * p, 13.2 * p, 42 * p), fill=ink, width=round(0.15 * p)); d.line((13.2 * p, 42 * p, 14.6 * p, 41.1 * p), fill=ink, width=round(0.15 * p)); d.line((14.8 * p, 42 * p, 16 * p, 42 * p), fill=ink, width=round(0.15 * p))
    return words(f'cu-{rate}', 17.6, 45, go)
def main_print():
    def go(d, p):
        ink = (38, 42, 50, 255); d.text((17.8 * p, 2.6 * p), 'MAIN SWITCH', font=f(2.7, p, 'Bold'), fill=ink, anchor='mt'); d.text((17.8 * p, 6.4 * p), '100A   230V~   AC-22A', font=f(1.5, p, 'Medium'), fill=ink, anchor='mt'); d.text((17.8 * p, 39.6 * p), 'I  ON          O  OFF', font=f(2.2, p, 'SemiBold'), fill=ink, anchor='mt')
    return words('cu-main', 35.6, 45, go)
def strip():
    def go(d, p):
        for i, w in enumerate(WAYS): d.text(((18 * i + 9 + 40) * p, 2.0 * p), str(i + 1), font=f(2.3, p, 'Bold'), fill=(20, 24, 32, 255), anchor='mt'); s = 2.55; F_ = f(s, p, 'SemiBold'); [None for _ in ()]; wd = d.textlength(w, font=F_); F_ = f(s * min(1, 16.2 * p / wd), p, 'SemiBold'); d.text(((18 * i + 9 + 40) * p, 6.9 * p), w, font=F_, fill=(20, 24, 32, 255), anchor='mm')
        for i in range(-2, 9): x = (18 * i + 40) * p; (i <= 6 or i == 8) and d.line((x, 0.8 * p, x, 9.2 * p), fill=(120, 126, 138, 255), width=round(0.12 * p))
        d.text(((MAIN + 18 + 40) * p, 5 * p), 'MAIN SWITCH', font=f(2.9, p, 'Bold'), fill=(20, 24, 32, 255), anchor='mm')
    return words('cu-strip', 224, 10, go, 30)
def decal(name, file, x0, z0, x1, z1, y):
    n = N(name); t = n.add('ShaderNodeTexImage', interpolation='Cubic', extension='CLIP'); t.image = bpy.data.images.load(file, check_existing=True); b = n.add('ShaderNodeBsdfPrincipled'); n.t.links.new(t.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.42; tr = n.add('ShaderNodeBsdfTransparent'); m = n.add('ShaderNodeMixShader'); n.t.links.new(t.outputs[1], m.inputs[0]); n.t.links.new(tr.outputs[0], m.inputs[1]); n.t.links.new(b.outputs[0], m.inputs[2]); mat = n.out(m.outputs[0])
    me = bpy.data.meshes.new(name); me.from_pydata([(x0 * k, y * k, z0 * k), (x1 * k, y * k, z0 * k), (x1 * k, y * k, z1 * k), (x0 * k, y * k, z1 * k)], [], [(0, 1, 2, 3)]); uv = me.uv_layers.new(name='UVMap'); [setattr(uv.data[i], 'uv', q) for i, q in enumerate(((0, 0), (1, 0), (1, 1), (0, 1)))]; me.materials.append(mat); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.visible_shadow = False; return o

# ── what it is made of ──
def plastic(name, rgb, rough=0.34, bumpy=0.02, scale=900, coat=0.0):
    n = N(name); b = n.add('ShaderNodeBsdfPrincipled'); b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = 0.5; b.inputs['Coat Weight'].default_value = coat; q = n.add('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = scale; q.inputs['Detail'].default_value = 3; c = n.add('ShaderNodeTexCoord'); n.t.links.new(c.outputs['Object'], q.inputs['Vector']); u = n.add('ShaderNodeBump'); u.inputs['Strength'].default_value = bumpy; u.inputs['Distance'].default_value = 0.002; n.t.links.new(q.outputs[0], u.inputs['Height']); n.t.links.new(u.outputs[0], b.inputs['Normal']); return n.out(b.outputs[0])
M = dict(steel=plastic('steel', (0.55, 0.57, 0.60), 0.42, 0.35, 260), body=plastic('body', (0.74, 0.75, 0.76), 0.36, 0.03), dark=plastic('dark', (0.012, 0.013, 0.016), 0.4), lever=plastic('lever', (0.018, 0.020, 0.025), 0.30, 0.05, 700, 0.2), red=plastic('red', (0.52, 0.018, 0.012), 0.28, 0.03, 700, 0.3), blue=plastic('blue', (0.02, 0.10, 0.36), 0.32), strip=plastic('strip', (0.86, 0.87, 0.86), 0.5, 0.02), screw=paint('screw', (0.6, 0.62, 0.66), 0.25, 1.0), go=glow('go', (0.05, 1.0, 0.25), 2.2), stop=paint('stop', (0.75, 0.03, 0.02), 0.3), blank=plastic('blank', (0.70, 0.71, 0.72), 0.4))
def bl(p, key, x0, y0, z0, x1, y1, z1, bev=0.4): block(p, key, x0 * k, y0 * k, z0 * k, x1 * k, y1 * k, z1 * k, bev * k, seg=4)
p = Pile(); R = Pile(); X0, X1, Z = -120, 260, 23.2
for a in ((X0, 0, Z, X1, 3, 90), (X0, 0, -90, X1, 3, -Z)): bl(p, 'steel', *a, 0.7)
for a in ((X0, 0, -Z, -36.3, 3, Z), (180.3, 0, -Z, X1, 3, Z)): bl(p, 'steel', *a, 0.7)
bl(p, 'dark', X0, 12, -40, X1, 13, 40, 0)
bl(p, 'strip', -40, -0.55, -37.2, 184, 0.1, -26.8, 0.25)
LEVER, FLAG = {}, {}
def put(p, q, i, on):
    """A lever in its place: at one end of its travel or the other; or, when it is to be seen going over, a thing of its own that turns about its pin."""
    if what == 'swing':
        L = Pile(); [L.add(key, np.array(P, float) - [0, 2.0 * k, 0], I) for key, ps in q.q.items() for P, I, C in ps]; LEVER[i] = list(L.down(M, f'lever{i}|').values())[0]; LEVER[i].location = (0, 2.0 * k, 0); return
    t = math.radians(40 if on else -40); c, s = math.cos(t), math.sin(t)
    for key, ps in q.q.items():
        for P, I, C in ps: P = np.array(P, float); y, z = P[:, 1] - 2.0 * k, P[:, 2].copy(); P[:, 1] = y * c + z * s + 2.0 * k; P[:, 2] = -y * s + z * c; p.add(key, P, I)
def flag(p, i, on, x, f0):
    """The little window that is green when it is on and red when it is off."""
    for v in ((True, False) if what == 'swing' else (on,)):
        q = Pile() if what == 'swing' else p; bl(q, 'go' if v else 'stop', x + 1.0, f0 - 0.08, 4.2, x + 2.3, f0 + 0.2, 8.0, 0.1)
        if what == 'swing': FLAG[i, v] = list(q.down(M, f'flag{i}|').values())[0]
def way(p, i, on, x=None, wide=17.7):
    """One breaker: its body, the well the lever sits in, the lever, its little window and its test button."""
    x = 18 * i if x is None else x; cx = x + 9; f0 = -5.0
    for a in ((x + 0.15, f0, 9.6, x + 17.85, 14, 22.6), (x + 0.15, f0, -22.6, x + 17.85, 14, -9.6), (x + 0.15, f0, -9.8, x + 3.1, 14, 9.8), (x + 14.9, f0, -9.8, x + 17.85, 14, 9.8)): bl(p, 'body', *a, 0.55)
    bl(p, 'dark', x + 2.5, 6.5, -10, x + 15.5, 8, 10, 0)
    q = Pile(); round_(R, 'lever', ((x + 3.5) * k, 2.0 * k, 0), ((x + 14.5) * k, 2.0 * k, 0), 8.6 * k, n=56); bl(q, 'lever', x + 3.7, -13.2, -2.7, x + 14.3, 0.5, 2.7, 1.5); [bl(q, 'lever', x + 4.6, -13.6, z - 0.28, x + 13.4, -12.6, z + 0.28, 0.25) for z in (-1.5, -0.5, 0.5, 1.5)]
    put(p, q, i, on); flag(p, i, on, x, f0); bl(p, 'blue', x + 2.0, f0 - 1.1, -17.6, x + 6.6, f0 + 0.5, -13.0, 0.5)
def main_switch(p, on):
    x = MAIN; f0 = -5.0
    for a in ((x + 0.15, f0, 9.6, x + 35.85, 14, 22.6), (x + 0.15, f0, -22.6, x + 35.85, 14, -9.6), (x + 0.15, f0, -9.8, x + 4.4, 14, 9.8), (x + 31.6, f0, -9.8, x + 35.85, 14, 9.8)): bl(p, 'body', *a, 0.55)
    bl(p, 'dark', x + 4, 6.5, -10, x + 32, 8, 10, 0); q = Pile(); round_(R, 'red', ((x + 4.9) * k, 2.0 * k, 0), ((x + 31.1) * k, 2.0 * k, 0), 8.6 * k, n=56); bl(q, 'red', x + 5.1, -14.6, -3.1, x + 30.9, 0.5, 3.1, 1.7); [bl(q, 'red', x + 7, -15.0, z - 0.3, x + 29, -14.0, z + 0.3, 0.27) for z in (-1.8, -0.6, 0.6, 1.8)]
    put(p, q, 6, on)
def blank(p, x): bl(p, 'blank', x + 0.15, -2.2, -22.6, x + 17.85, 14, 22.6, 0.5); [bl(p, 'blank', x + 3, -2.7, z - 0.35, x + 15, -2.0, z + 0.35, 0.2) for z in (-12, -9, -6, 6, 9, 12)]
ALLON, LIT = what in ('on', 'lit') or 'on' in sys.argv, what == 'lit' or 'lit' in sys.argv
[way(p, i, ALLON) for i in range(6)]; main_switch(p, LIT); [blank(p, x) for x in (-36, -18, 144, 162)]
for x in (-62, 206): round_(p, 'screw', (x * k, -1.6 * k, 0), (x * k, 1 * k, 0), 4.2 * k, n=40); bl(p, 'dark', x - 3.0, -1.72, -0.45, x + 3.0, -1.4, 0.45, 0)
p.down(M, 'cu|', smooth=False); R.down(M, 'round|', smooth=True)
for i in range(6): decal(f'p{i}', face_print(RATE[i]), 18 * i + 0.2, -22.5, 18 * i + 17.8, 22.5, -5.03)
decal('pm', main_print(), MAIN + 0.2, -22.5, MAIN + 35.8, 22.5, -5.03); decal('ps', strip(), -40, -37, 184, -27, -0.58)

# ── light: cold and low until the main switch goes over ──
bg = N('w', bpy.data.worlds.new('w').node_tree if False else None) if False else None
w = bpy.data.worlds.new('dim'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.02, 0.035, 0.075, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.35 if not LIT else 0.9
v = 1.0
lamp('AREA', (-60 * k, -190 * k, 230 * k), 120, (0.50, 0.68, 1.0), 2.2, (60 * k, 0, 0), 'cold')
lamp('AREA', (330 * k, -120 * k, 60 * k), 95, (1.0, 0.52, 0.16), 1.4, (90 * k, 0, 0), 'edge')
lamp('AREA', (40 * k, -260 * k, -150 * k), 16, (0.40, 0.60, 1.0), 3.0, (60 * k, 0, 0), 'under')
b = lamp('AREA', (60 * k, -240 * k, 130 * k), 42, (0.8, 0.88, 1.0), 0.35, (60 * k, 0, 10 * k), 'strip'); b.data.shape = 'RECTANGLE'; b.data.size, b.data.size_y = 7.0, 0.22
if LIT or what == 'swing': house = lamp('AREA', (60 * k, -300 * k, 260 * k), 700, (1.0, 0.80, 0.56), 3.4, (90 * k, 0, 0), 'house')
PATH = [(0.0, (-24, -150, 14, 18, 0, -8, 50)), (2.0, (4, -147, 11, 32, 0, -8.5, 50)), (5.75, (72, -144, 7, 82, 0, -8.5, 50)), (7.2, (100, -146, 4, 108, 0, -7, 50)), (8.8, (120, -134, 4, 125, 0, -5, 50)), (10.6, (125, -112, 6, 126, 0, -3, 50))]
def path(t): q = spline(PATH, t); return tuple(c * k for c in q[:3]), tuple(c * k for c in q[3:6]), q[6]
c = Cam(50); c.o.data.clip_start = 0.02
if what == 'look':
    for t in [float(q) for q in sys.argv if q.replace('.', '').isdigit()] or (0.6, 4.0, 8.6): c.look(*path(t)); print(t, round(shoot(f'{O}cu-{t:.0f}.png'), 1), flush=True)
elif what == 'off': roll('cu-off', 0, 180, c, path, 12)
elif what == 'on': roll('cu-on', 0, 316, c, path, 12)
elif what == 'lit': roll('cu-lit', 294, 316, c, path, 22)
elif what == 'swing':
    import json, time; from mathutils import Matrix
    D = f"{os.environ['FILMS']}/plates/cu-swing"; J = json.load(open(f'{D}/jobs.json')); r = sc.render; im = r.image_settings
    if hasattr(im, 'media_type'): im.media_type = 'IMAGE'
    im.file_format = 'OPEN_EXR'; im.color_mode = 'RGB'; im.color_depth = '16'; r.use_file_extension = False; r.use_border = r.use_crop_to_border = True; r.use_motion_blur = True; r.motion_blur_shutter = 1.0
    try: r.motion_blur_position = 'START'
    except AttributeError: sc.cycles.motion_blur_position = 'START'
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'; t0 = time.time()
    for n, j in enumerate(J):
        p = f"{D}/{j['file']}"
        if os.path.exists(p) or len(sys.argv) > 2 and not any(a in j['file'] for a in sys.argv[2:]): continue
        for i, o in LEVER.items():
            o.animation_data_clear(); a, b = (j['a'], j['b']) if i == j['lever'] else (40, 40) if i < j['lever'] else (-40, -40)
            for f_, v in ((1, a), (2, b)): o.rotation_euler = (-math.radians(v), 0, 0); o.keyframe_insert('rotation_euler', frame=f_)
            for v in (True, False):
                if (i, v) in FLAG: FLAG[i, v].hide_render = v != (a > 0)
        w.node_tree.nodes['Background'].inputs[1].default_value = 0.9 if j['lit'] else 0.35; house.hide_render = not j['lit']; sc.frame_set(1)
        c.o.location = j['at']; c.o.rotation_euler = Matrix(j['rot']).to_euler(); c.o.data.lens = j['long'] * c.o.data.sensor_width / r.resolution_x
        x0, y0, x1, y1 = j['box']; X, Y = r.resolution_x, r.resolution_y; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = (x0 + 0.01) / X, (x1 + 0.01) / X, (Y - y1 + 0.01) / Y, (Y - y0 + 0.01) / Y
        r.filepath = p + '.part'; bpy.ops.render.render(write_still=True); os.replace(p + '.part', p); print(f"{j['file']} {n + 1}/{len(J)} {x1 - x0} x {y1 - y0}, {time.time() - t0:.0f}s so far", flush=True)

# The landing upstairs, whose light keeps flickering. python landing.py look | on | off | photo
import os, sys; from living import *; from roll import roll
what = sys.argv[1]; Z = 2.7; O = os.environ['FILMS'] + '/b3d/out/'
sc = light(*((800, 450, 16) if what == 'look' else (1200, 900, 36) if what == 'photo' else (1920, 1080, 40))); M = stuff(mats()); t = Taken(G + 'house'); t.j['meshes'] = [m for m in t.j['meshes'] if not (m['part'] == 'things' and m['b'] == 'Garden')]
house_round(t, M); front(Pile()).down(M, 'x|'); outside_(M)
p = Pile(); L = (5.4, -2.0)
s = Pile(); a = np.linspace(0, 2 * math.pi, 72, endpoint=False)
lathe(s, 'shadeF', (L[0], L[1], 0), [(0.150, 4.60), (0.158, 4.60), (0.190, 4.86), (0.182, 4.86), (0.150, 4.60)], 72); s.down(M, 'shade ', smooth=True)
lathe(p, 'brass', (L[0], L[1], 0), [(0.151, 4.597), (0.160, 4.597), (0.160, 4.606), (0.151, 4.606), (0.151, 4.597)], 72)
framed(p, 'l1', 'art-stones.png', 4.55, -1.02, Z + 1.55, 0.42, 0.56, '+x'); framed(p, 'l2', 'art-leaf.png', 4.55, -1.66, Z + 1.55, 0.42, 0.56, '+x'); framed(p, 'l3', 'art-hills.png', 4.55, -2.42, Z + 1.55, 0.72, 0.50, '+x')
p.down(M, 'l|', smooth=False)
lit = [lamp('POINT', (L[0], L[1], 4.70), 26, WARM, 0.06, name='bulb'), lamp('SPOT', (L[0], L[1], 4.74), 40, WARM, 0.05, (L[0], L[1], 6), 'up'), lamp('SPOT', (L[0], L[1], 4.68), 60, WARM, 0.05, (L[0], L[1], 0), 'down')]; lit[1].data.spot_size = 2.3; lit[2].data.spot_size = 2.3; lit[1].data.spot_blend = lit[2].data.spot_blend = 0.9
for o in lit: o.visible_camera = False
w = lamp('AREA', (5.4, -0.10, Z + 1.55), 16, (0.36, 0.52, 1.0), 0.9, (5.2, -4, Z + 0.6), 'dusk'); w.visible_camera = False; w.visible_glossy = False
b = lamp('AREA', (7.6, -1.2, Z + 2.2), 12, WARM, 0.4, (7.6, -1.2, 0), 'bedroom'); b.visible_camera = False
h = lamp('AREA', (5.3, -1.6, 2.3), 10, WARM, 0.5, (5.3, -1.6, 5), 'from downstairs'); h.visible_camera = False
full = [o.data.energy for o in lit]
def on(v):
    for o, e in zip(lit, full): o.data.energy = e * v
    bpy.data.materials['shadeF'].node_tree.nodes['GLOW'].inputs[1].default_value = 2.8 * v
def path(q): u = q / 9.0; return (4.99 + 0.03 * u, -3.12 + 0.22 * u, Z + 1.52), (5.32, 0, Z + 1.46), 20
c = Cam(20)
if what == 'look':
    on(1); c.look(*path(0)); shoot(O + 'la-0.png'); on(0); shoot(O + 'la-1.png'); on(1); c.look((4.95, -3.0, Z + 1.35), (5.42, -1.9, Z + 1.98), 30); shoot(O + 'la-2.png')
elif what == 'photo': on(1); c.look((4.95, -3.0, Z + 1.35), (5.42, -1.9, Z + 1.98), 30); shoot(O + 'photo-landing.png')
else: on(1 if what == 'on' else 0); roll('land-' + what, 0, 270, c, path, 90)

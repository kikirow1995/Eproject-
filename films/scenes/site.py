# The developers' film: Orchard Rise, eight plots either side of one road, before anything is built and when it all is.
#   python site.py bare|built open|close [look [seconds…]]        python site.py edges
import os, sys; from living import *; from roll import roll
which = sys.argv[1]; shot = sys.argv[2] if len(sys.argv) > 2 else 'open'; look = 'look' in sys.argv; OUTP = os.environ['FILMS'] + '/b3d/out/'
t = Taken(G + 'site')
PLOTS = [(b['origin']['x'], -b['origin']['y'], b['rotation'], b['finish']) for b in t.j['buildings'] if b['name'].startswith('Plot')]
SUN = (math.cos(math.radians(16)) * math.cos(math.radians(47)), math.cos(math.radians(16)) * math.sin(math.radians(47)), math.sin(math.radians(16)))


def house():
    """One plot's house in its own place: its front along y = 0, going back into less than nothing."""
    pile = Pile()
    for m in t.j['meshes']:
        if m['b'] != 'Plot 1': continue
        k = paint_of(m)
        if k in ('shade', 'foot', 'things'): continue
        P, I, C = world_of(t, m); P = P + np.array([0, 10.0, 0])
        if k == 'joinery': I = without(P, I, LEAVES)
        if len(I): pile.add('skin' if k == 'brick' else k, P, I, C)
    return pile


if which == 'edges':
    # the lines of every plot, for drawing with light: standing (walls and roof) and on the ground (every wall, inside and out)
    h = house(); E = [];
    for k in ('skin', 'roof', 'joinery', 'wall'):
        for P, I, C in h.q.get(k, []):
            e = edges_of(P, I, 30); L = np.linalg.norm(e[:, 1] - e[:, 0], axis=1); E.append((k, e[L > (0.55 if k != 'joinery' else 0.7)]))
    print([(k, len(e)) for k, e in E]); up = np.concatenate([e for k, e in E if k in ('skin', 'roof')])
    wall = [];
    for r in t.j['rooms']:
        if r['b'] != 'Plot 1' or r['storey'] != 0: continue
        q = [(p['x'], -p['y'], 0) for p in r['poly']]; wall += [(q[i], q[(i + 1) % len(q)]) for i in range(len(q))]
    np.savez((os.environ['FILMS'] + '/geo/site-lines.npz'), up=up, wall=np.array(wall, float), plots=np.array([(x, y, r) for x, y, r, _ in PLOTS], float)); print(up.shape, len(wall)); sys.exit()

sc = light(*((960, 540, 14) if look else (1920, 1080, 20))); sc.cycles.use_light_tree = True; sc.cycles.transparent_max_bounces = 12; M = mats(); r = np.random.default_rng(11)


# ───────── what is round about, whichever it is ─────────
def noise2(x, y, seed=0, k=6, size=9.0):
    g = np.random.default_rng(seed); z = np.zeros_like(x); a = 1.0; w = 0
    for i in range(k):
        th = g.uniform(0, 2 * math.pi, 5); ph = g.uniform(0, 2 * math.pi, 5); f = 2 * math.pi / size * 2 ** i; z += a * sum(np.sin((x * math.cos(q) + y * math.sin(q)) * f * g.uniform(0.7, 1.3) + p) for q, p in zip(th, ph)) / 5; w += a; a *= 0.55
    return z / w
def grid(pile, key, x0, y0, x1, y1, step, high):
    X, Y = np.meshgrid(np.arange(x0, x1 + step / 2, step), np.arange(y0, y1 + step / 2, step)); Z = high(X, Y); n, m = X.shape; i = np.arange(n * m).reshape(n, m); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel(); pile.add(key, np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1), np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]))
F = Pile()
for a in ((-440, -440, 500, -29.5), (-440, 29.5, 500, 440), (-440, -29.5, -21, 29.5), (70, -29.5, 500, 29.5)): sheet(F, 'grass', *a, -0.03)
def hills(X, Y): d = np.hypot(X - 25, Y); return np.clip((d - 135) / 170, 0, 1) ** 1.5 * (17 + 10 * noise2(X, Y, 5, 4, 210)) - 0.6
for a in ((-420, 120, 480, 420), (-420, -420, 480, -120), (147.5, -122.5, 480, 122.5), (-420, -122.5, -97.5, 122.5)): grid(F, 'hill', *a, 7.5, hills)
F.down(dict(grass=picture('grass', 1.0), hill=paint('hill', (0.075, 0.115, 0.045), 1.0)), 'fields ')
bark = paint('bark', (0.075, 0.055, 0.042), 0.95); la, lb = leaf_mat('leafA', (0.085, 0.13, 0.035), 0.35), leaf_mat('leafB', (0.14, 0.115, 0.03), 0.4)
tree('treeA', (0, 0, 0), 9.5, 0.9, la, bark, 1, 26000, 0.15); tree('treeB', (0, 0, 0), 7.5, 1.1, lb, bark, 7, 22000, 0.13)
own = [[o for o in bpy.data.objects if o.name.startswith(n)] for n in ('treeA', 'treeB')]
for q in own: 
    for o in q: o.location = (0, 0, -900)
def plant_(x, y, s, k, turn=0.0, up=0.0):
    for o in own[k]: q = bpy.data.objects.new(f'{o.name} at', o.data); q.location = (x, y, -0.05 + up); q.scale = (s, s, s); q.rotation_euler = (0, 0, turn); sc.collection.objects.link(q)
for side in (-1, 1):
    x = -60.0
    while x < 175: y = side * (33 + r.uniform(0, 5) + (0 if x < 75 else r.uniform(-24, 0))); plant_(x, y, r.uniform(0.62, 1.15), int(r.integers(0, 2)), r.uniform(0, 6)); x += r.uniform(5, 11)
for i in range(46): x, y = r.uniform(78, 210), r.uniform(-75, 75); (abs(y) > 7) and plant_(x, y, r.uniform(0.7, 1.25), int(r.integers(0, 2)), r.uniform(0, 6))
for i in range(26): x, y = r.uniform(-120, -45), r.uniform(-70, 70); (abs(y) > 16) and plant_(x, y, r.uniform(0.7, 1.2), int(r.integers(0, 2)), r.uniform(0, 6))
# the sky and the sun: early, over to the left
dusk((1.0, 0.50, 0.17), (0.72, 0.52, 0.50), (0.07, 0.17, 0.44), 1.45, 0.95, (1.0, 0.42, 0.16), (0.20, 0.21, 0.33), sunward=(1.0, 0.55), seed=4.0, cover=0.60)
L = lamp('SUN', (0, 0, 60), 8.0, (1.0, 0.70, 0.42), 0.012, None, 'sun'); L.rotation_euler = Vector([-c for c in SUN]).to_track_quat('-Z', 'Y').to_euler()

if which == 'bare':
    B = Pile(); RUT = [(-1.0, 0.27, 0.0), (0.75, 0.27, 0.0), (1.9, 0.22, 1.7), (3.5, 0.22, 1.7)]
    def earth(X, Y):
        z = 0.30 * noise2(X, Y, 2, 7, 13.0) + 0.05 * noise2(X, Y, 3, 4, 1.1) + 0.03; e = np.minimum(np.minimum(X + 21, 70 - X), np.minimum(Y + 29.5, 29.5 - Y))
        for c, w, ph in RUT: wob = (0.35 + ph * 0.5) * np.sin(X * 0.11 + ph) + (0.2 + ph) * np.sin(X * 0.043 + 1 + ph * 2); d = np.abs(Y - c - wob); k = np.exp(-(d / (w * 0.66)) ** 4) * np.clip(0.62 + 0.9 * noise2(X, Y, 9, 3, 7.0), 0, 1); z = z - k * (0.055 + 0.010 * np.sin(X * 17 + (Y - c - wob) * 12)) + 0.028 * np.exp(-((d - w) / 0.10) ** 2) * (0.6 + 0.6 * noise2(X, Y, 8, 4, 2.0))
        return z * np.clip(e / 1.5, 0, 1) + 0.0
    grid(B, 'earth', -21, -29.5, 70, 29.5, 0.11, earth); sheet(B, 'water', -21, -29.5, 70, 29.5, -0.088)
    for x, y, rot, _ in PLOTS:
        s = -1 if rot else 1
        for a, b in ((0, 0), (9, 0), (9, -7), (0, -7)): X, Y = x + s * a, y + s * b; block(B, 'peg', X - 0.025, Y - 0.025, -0.2, X + 0.025, Y + 0.025, 0.42, 0.004); block(B, 'pegtop', X - 0.0265, Y - 0.0265, 0.34, X + 0.0265, Y + 0.0265, 0.425, 0.004)
    # what has been delivered: bricks on pallets, pipes, a drum of cable
    def pack(x, y, z=0.0, turn=0):
        for i in range(5): block(B, 'pallet', x - 0.55, y - 0.5 + i * 0.22, z + 0.10, x + 0.55, y - 0.38 + i * 0.22, z + 0.13, 0.003, turn, (x, y))
        for i in (-0.5, -0.05, 0.4): block(B, 'pallet', x - 0.55 + (i + 0.5), y - 0.5, z, x - 0.45 + (i + 0.5), y + 0.5, z + 0.10, 0.003, turn, (x, y))
        block(B, 'brick', x - 0.5, y - 0.45, z + 0.13, x + 0.5, y + 0.45, z + 0.98, 0.006, turn, (x, y)); [block(B, 'strap', x + k - 0.012, y - 0.458, z + 0.125, x + k + 0.012, y + 0.458, z + 0.988, 0.004, turn, (x, y)) for k in (-0.25, 0.25)]
    for x, y, z, a in ((-11.2, 7.4, 0, 8), (-9.9, 7.6, 0, 6), (-8.6, 7.7, 0, 10), (-10.6, 7.5, 1.0, 9), (-11.0, 9.0, 0, 4), (13.0, -7.4, 0, -6), (14.3, -7.6, 0, -4), (27.4, 7.2, 0, 3), (28.7, 7.4, 0, 5)): pack(x, y, z, a)
    for row in range(5):
        for i in range(9 - row): round_(B, 'pipe', (-14.6, -9.4 + i * 0.165 + row * 0.082, 0.1 + row * 0.143), (-8.6, -9.0 + i * 0.165 + row * 0.082, 0.1 + row * 0.143), 0.08, n=16, cap=False); round_(B, 'pipein', (-14.59, -9.4 + i * 0.165 + row * 0.082, 0.1 + row * 0.143), (-8.61, -9.0 + i * 0.165 + row * 0.082, 0.1 + row * 0.143), 0.072, n=16, cap=False)
    for x, y, s in ((-15.6, 6.2, 1.0), (-6.1, -7.6, 0.72)):
        for d in (-0.42, 0.36): round_(B, 'pallet', (x + d * s, y, 0.78 * s), (x + (d + 0.06) * s, y + 0.012, 0.78 * s), 0.78 * s, n=48)
        round_(B, 'cable', (x - 0.36 * s, y, 0.78 * s), (x + 0.36 * s, y + 0.07 * s, 0.78 * s), 0.60 * s, n=48); [round_(B, 'cable', (x + (-0.34 + i * 0.068) * s, y + 0.004, 0.78 * s), (x + (-0.30 + i * 0.068) * s, y + 0.005, 0.78 * s), 0.625 * s, n=48) for i in range(10)]
    # wet earth: darker and shinier where it is low
    n = N('earth'); uv = n.add('ShaderNodeUVMap', uv_map='uv'); a = n.add('ShaderNodeTexImage'); a.image = bpy.data.images.load(f'{TEX}/soil.png', check_existing=True); n.t.links.new(uv.outputs[0], a.inputs[0]); b = n.add('ShaderNodeTexImage'); b.image = bpy.data.images.load(f'{TEX}/gravel.png', check_existing=True); n.t.links.new(uv.outputs[0], b.inputs[0])
    g = n.add('ShaderNodeNewGeometry'); sp = n.add('ShaderNodeSeparateXYZ'); n.t.links.new(g.outputs['Position'], sp.inputs[0]); wet = n.math('MULTIPLY', n.math('SUBTRACT', -0.02, sp.outputs[2]), 14.0, clamp=True); big = n.noise(0.22, 5, 0.6, g.outputs['Position'], 0.5); col = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', big, 0.42), 3.0, clamp=True), a.outputs[0], b.outputs[0])
    tint = n.add('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); tint.inputs[0].default_value = 1; n.t.links.new(col, tint.inputs[6]); n.t.links.new(n.mix(wet, (1.22, 0.92, 0.70, 1), (0.50, 0.38, 0.30, 1)), tint.inputs[7]); pb = n.add('ShaderNodeBsdfPrincipled'); n.t.links.new(tint.outputs[2], pb.inputs['Base Color']); n.t.links.new(n.math('SUBTRACT', 0.92, n.math('MULTIPLY', wet, 0.6)), pb.inputs['Roughness']); earth_ = n.out(pb.outputs[0]); earth_['size'] = SIZE['soil']
    B.down(dict(earth=earth_, water=paint('water', (0.02, 0.017, 0.013), 0.03, spec=0.8), peg=paint('peg', (0.46, 0.32, 0.18), 0.8), pegtop=paint('pegtop', (0.95, 0.22, 0.02), 0.5, emit=(0.95, 0.2, 0.02), glow=0.25), pallet=paint('pallet', (0.36, 0.25, 0.14), 0.85), brick=picture('brick', 1.0), strap=paint('strap', (0.02, 0.10, 0.22), 0.3), pipe=paint('pipe', (0.40, 0.135, 0.045), 0.45), pipein=paint('pipein', (0.10, 0.03, 0.012), 0.6), cable=paint('cable', (0.014, 0.014, 0.016), 0.42)), 'bare ')
else:
    # ── the houses: one, put down eight times ──
    h = house(); front(h); [h.q.pop(k, None) for k in ('garagedoor',)]; f1 = 2.7
    for x0, x1, z in ((1.3, 3.1, 0), (7.05, 8.25, 0), (1.3, 3.1, f1), (7.05, 8.25, f1), (5.0, 5.8, f1)):
        for a, b in ((x0 - 0.12, x0 + 0.24), (x1 - 0.24, x1 + 0.12)): drape(h, 'curtain', a, b, -0.24, z + 0.5, z + 2.22, 4, 0.03, n=36, m=6)
    skins = {k: picture(k, s) for k, s in (('brick', 1.0), ('render', 0.6), ('stone', 1.0), ('buff', 1.0))}; skins['timber'] = picture('cladding', 1.0); M['skin'] = skins['brick']; M['doorglass'] = paint('doorglass2', (0.05, 0.07, 0.09), 0.08, coat=0.6)
    doors = [(0.022, 0.085, 0.10), (0.36, 0.03, 0.025), (0.02, 0.05, 0.14), (0.05, 0.10, 0.06)]; made = h.down(lambda k: paint_for(M, k), 'house|'); first = True
    warm = [paint('lit', (1, 0.7, 0.4), 0.9)]; made = list(made.values()) if isinstance(made, dict) else list(made)
    for i, (x, y, rot, fin) in enumerate(PLOTS):
        k = {'timber': 'timber', 'stone': 'stone', 'render': 'render'}.get(fin, 'brick' if i in (0, 7) else 'buff')
        for o in made:
            q = o if i == 0 else bpy.data.objects.new(f'{o.name} {i}', o.data); q.location = (x, y, 0); q.rotation_euler = (0, 0, math.pi if rot else 0)
            if i: sc.collection.objects.link(q)
            nm = o.name.split('|')[-1].split('.')[0]
            if nm == 'skin': q.material_slots[0].link = 'OBJECT'; q.material_slots[0].material = skins[k]
            if nm == 'door': q.material_slots[0].link = 'OBJECT'; q.material_slots[0].material = paint(f'door{i % 4}', doors[i % 4], 0.28, coat=0.5)
        s = -1 if rot else 1
        for rx, ry, z, p in ((2.2, -2.0, 2.28, 1.0), (7.6, -1.2, 2.28, 0.8), (2.2, -1.8, f1 + 2.28, 0.8), (5.4, -2.0, 2.28, 0.6)):
            if r.random() < 0.62: A = lamp('AREA', (x + s * rx, y + s * ry, z), 92 * p, (1.0, 0.66, 0.36), 0.5, (x + s * rx, y + s * ry, 0), f'in {i} {rx}'); A.data.shape = 'DISK'
    # ── the ground they stand on ──
    D = Pile(); sheet(D, 'turf', -21, -29.5, 70, 29.5, -0.02); sheet(D, 'tarmac', -160, -2.75, 200, 2.75, 0.0); sheet(D, 'tarmac', 57.25, -160, 62.75, 160, 0.002)
    for sgn in (-1, 1): sheet(D, 'slabs', -160, min(sgn * 2.90, sgn * 4.7), 57.2, max(sgn * 2.90, sgn * 4.7), 0.10); [block(D, 'kerb', x + 0.004, min(sgn * 2.76, sgn * 2.9), -0.1, x + 0.910, max(sgn * 2.76, sgn * 2.9), 0.105, 0.014) for x in np.arange(-60, 56.8, 0.914)]; block(D, 'kerb', -160, min(sgn * 4.7, sgn * 4.76), -0.1, 57.2, max(sgn * 4.7, sgn * 4.76), 0.11, 0.006)
    for x in np.arange(-60, 57, 3.0): sheet(D, 'line', x, -0.05, x + 1.6, 0.05, 0.004)
    for s_ in (-2.62, 2.62): sheet(D, 'line', 57.3, min(0, s_), 57.5, max(0, s_), 0.006) if s_ < 0 else None
    fz = 0
    for g in t.j['garden']:
        q = [(p['x'], -p['y']) for p in g['pts']]; xs, ys = [p[0] for p in q], [p[1] for p in q]; b = (min(xs), min(ys), max(xs), max(ys))
        if g['kind'] == 'paving':
            wide = b[2] - b[0]; sheet(D, 'blocks' if wide > 2 else 'flags', *b, 0.012)
            for x in (b[0], b[2]): block(D, 'kerb', x - 0.03, b[1], -0.05, x + 0.03, b[3], 0.03, 0.006)
        elif g['kind'] == 'patio': sheet(D, 'flags', *b, 0.012)
        elif g['kind'] == 'fence':
            for (xa, ya), (xb, yb) in zip(q[:-1], q[1:]):
                L_ = math.hypot(xb - xa, yb - ya); ux, uy = (xb - xa) / L_, (yb - ya) / L_; A = math.degrees(math.atan2(uy, ux))
                for d in np.arange(0, L_, 1.83): X, Y = xa + ux * d, ya + uy * d; block(D, 'post', X - 0.05, Y - 0.05, 0, X + 0.05, Y + 0.05, 1.86, 0.006)
                for d in np.arange(0, L_ - 0.05, 0.118): X, Y = xa + ux * (d + 0.059), ya + uy * (d + 0.059); block(D, f'board{int(r.integers(0, 3))}', X - 0.062, Y - 0.011, 0.08, X + 0.062, Y + 0.011, 1.80, 0, A, (X, Y))
                block(D, 'post', (xa + xb) / 2 - L_ / 2, (ya + yb) / 2 - 0.035, 1.80, (xa + xb) / 2 + L_ / 2, (ya + yb) / 2 + 0.035, 1.835, 0.004, A, ((xa + xb) / 2, (ya + yb) / 2))
    # lamp posts, where the app has them
    for s in t.j['spots']:
        if s['kind'] != 'lamp-post': continue
        x, y = s['at'][0], -s['at'][2]; e = -1 if y > 0 else 1; round_(D, 'steel2', (x, y, 0), (x, y, 1.15), 0.085, 0.08, 24); round_(D, 'steel2', (x, y, 1.15), (x, y, 5.75), 0.052, 0.036, 18); round_(D, 'steel2', (x, y, 5.72), (x, y + e * 0.34, 5.86), 0.03, 0.028, 14); block(D, 'steel2', x - 0.11, min(y + e * 0.28, y + e * 0.95), 5.82, x + 0.11, max(y + e * 0.28, y + e * 0.95), 5.89, 0.02); block(D, 'led', x - 0.08, min(y + e * 0.42, y + e * 0.9), 5.812, x + 0.08, max(y + e * 0.42, y + e * 0.9), 5.822, 0)
    block(D, 'pillar', -12.45, 5.95, 0, -11.55, 6.4, 1.25, 0.02); block(D, 'pillar', -12.49, 5.91, 1.25, -11.51, 6.44, 1.31, 0.015)
    D.down(dict(turf=picture('grass', 1.0, key='turf'), tarmac=picture('tarmac', 1.0, 0.6, (1.45, 1.42, 1.40)), slabs=M['slabs'], kerb=paint('kerb', (0.40, 0.395, 0.38), 0.85), line=paint('line', (0.72, 0.72, 0.70), 0.7), blocks=picture('blocks', 1.0), flags=picture('flags', 0.8), post=paint('post', (0.30, 0.20, 0.115), 0.85), board0=paint('board0', (0.36, 0.235, 0.13), 0.85), board1=paint('board1', (0.31, 0.20, 0.11), 0.85), board2=paint('board2', (0.41, 0.275, 0.155), 0.85), steel2=paint('steel2', (0.07, 0.075, 0.085), 0.42, 0.5), led=paint('led', (0.75, 0.76, 0.74), 0.3), pillar=paint('pillar', (0.05, 0.10, 0.065), 0.5)), 'laid ')
    blade = leaf_mat('blade', (0.14, 0.26, 0.045), 0.35)
    for i, g in enumerate(t.j['garden']):
        if g['kind'] == 'lawn':
            ys, xs = [-p['y'] for p in g['pts']], [p['x'] for p in g['pts']]
            if max(abs(v) for v in ys) < 11: lawn(f'lawn{i}', min(xs), min(ys), max(xs), max(ys), -0.02, blade, 1100, 0.06, i)
    # low hedges along the front, new shrubs under the windows and a young tree with its stake for each plot
    hl = leaf_mat('hedgeleaf', (0.075, 0.145, 0.034), 0.25); dark = paint('hedgein', (0.006, 0.012, 0.004), 1.0)
    for i, (x, y, rot, _) in enumerate(PLOTS):
        s = -1 if rot else 1
        for a, b in ((-0.55, 4.55), (6.25, 9.2)): X = sorted((x + s * a, x + s * b)); Y = sorted((y + s * 4.55, y + s * 5.0)); hedge(f'hedge{i}{a}', X[0], Y[0], X[1], Y[1], 0.62, hl, dark, i * 7 + int(a), int(5600 * (b - a)), 0.05)
        for a in np.arange(0.4, 4.6, 0.6): c = np.array([x + s * a, y + s * (0.42 + r.uniform(-0.05, 0.05)), 0.10]); n_ = 420; o = r.normal(0, 1, (n_, 3)); o[:, 2] = np.abs(o[:, 2]); o /= np.linalg.norm(o, axis=1, keepdims=True); leaves(f'shrub{i}{a:.1f}', c + o * r.uniform(0.2, 0.32) * np.array([1, 0.8, 1.15]) * r.uniform(0.6, 1, n_)[:, None], o, 0.05, hl, i)
        X, Y = x + s * 7.7, y + s * 3.1; plant_(X, Y, 0.36, i % 2, i * 1.3); round_(Q := Pile(), 'peg', (X + 0.16, Y, 0), (X + 0.16, Y, 1.25), 0.03, n=10); Q.down(dict(peg=paint('peg', (0.46, 0.32, 0.18), 0.8)), f'stake{i} ')

# ───────── where it is seen from ─────────
OPEN = [(0.0, (-31.0, -7.5, 5.6, 12, 1.5, 3.4, 26)), (2.857, (-29.5, -5.2, 8.8, 12, 0.6, 1.2, 26)), (5.2, (-25.5, -2.6, 9.2, 14, 0.0, 0.8, 26.5)), (7.4, (-16.5, -1.0, 4.6, 18, 0.0, 1.0, 27)), (9.2, (-8.0, -0.9, 2.05, 24, 0.0, 2.1, 27)), (11.6, (1.2, -0.9, 1.75, 30, -0.2, 2.3, 27))]
CLOSE = [(0.0, (73.5, 6.0, 6.0, 34, -0.6, 2.2, 28)), (3.0, (76.0, 10.0, 9.6, 32, -0.8, 1.4, 28)), (7.4, (77.5, 14.5, 14.0, 30, -1.0, 0.8, 28))]
def path(t): p = spline(OPEN if shot == 'open' else CLOSE, t); return p[:3], p[3:6], p[6]
c = Cam(27); c.o.data.clip_end = 1500
if look:
    for s in [float(q) for q in sys.argv if q.replace('.', '').isdigit()] or ((0.3, 3.0, 5.0) if which == 'bare' else (4.5, 8.0, 11.0)): c.look(*path(s)); print(s, round(shoot(f'{OUTP}site-{which}-{s:.0f}.png'), 1), flush=True)
elif shot == 'open': roll('site-bare', 0, 204, c, path, 12) if which == 'bare' else roll('site-built', 84, 348, c, path, 11, more=(231, 234, 265, 308, 311, 320))
else: roll('site-bare2', 0, 96, c, path, 16) if which == 'bare' else roll('site-built2', 24, 222, c, path, 16)

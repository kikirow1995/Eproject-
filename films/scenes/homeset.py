# 8 Orchard Road at dusk, on its street, as it looks from outside and as it is behind the walls.
import os
from stage import *
import scipy.sparse as sp, scipy.sparse.csgraph as csg
G = os.environ['FILMS'] + '/geo/'
WARM = (1.0, 0.60, 0.27)


def pieces(P, I):
    q = np.round(P / 1e-3).astype(np.int64); _, inv = np.unique(q, axis=0, return_inverse=True); J = inv.reshape(-1)[I]; n = J.max() + 1
    return csg.connected_components(sp.coo_matrix((np.ones(len(J) * 2), (np.r_[J[:, 0], J[:, 1]], np.r_[J[:, 1], J[:, 2]])), shape=(n, n)), False)[1][J[:, 0]]


def without(P, I, boxes):
    """Leave out every separate piece that lies wholly in one of these boxes."""
    lab = pieces(P, I); n = lab.max() + 1; lo = np.full((n, 3), 1e9); hi = np.full((n, 3), -1e9)
    for k in range(3): np.minimum.at(lo, lab, P[I[:, k]]); np.maximum.at(hi, lab, P[I[:, k]])
    out = np.zeros(n, bool)
    for b in boxes: out |= (lo >= np.array(b[:3])).all(1) & (hi <= np.array(b[3:])).all(1)
    return I[~out[lab]]


LEAVES = [(4.9, -1.0, 0.0, 5.13, -0.05, 2.0), (12.4, -2.0, 0.0, 13.6, -1.0, 2.1), (15.9, -6.0, -0.01, 17.2, -4.7, 2.1)]


def shell(t):
    """The app's own building in piles by paint, its doors shut."""
    pile = Pile()
    for m in t.j['meshes']:
        k = paint_of(m)
        if m['part'] in ('garden', 'roads') or k in ('shade', 'foot'): continue
        P, I, C = world_of(t, m)
        if k == 'joinery': I = without(P, I, LEAVES)
        if not len(I): continue
        storey = 'roof' if m['storey'] == 99 else str(m['storey']); pile.add(f"{m['b']}|{storey}|{k}", P, I, C)
    return pile


def front(pile):
    """What is put on by hand: doors, gutters, chimney, garage door."""
    p = pile
    # front door, shut: a painted door with two glazed lights over panels, on its frame
    block(p, 'door', 4.955, -0.035, 0.03, 5.845, 0.02, 1.985, 0.004)
    for x0, x1 in ((5.06, 5.37), (5.43, 5.74)):
        block(p, 'doorglass', x0, 0.012, 1.25, x1, 0.026, 1.84, 0.002)
        for a in ((x0 - 0.03, 1.22, x1 + 0.03, 1.25), (x0 - 0.03, 1.84, x1 + 0.03, 1.87)): block(p, 'door', a[0], 0.0, a[1], a[2], 0.034, a[3], 0.004)
        for a in ((x0 - 0.03, 1.25, x0, 1.84), (x1, 1.25, x1 + 0.03, 1.84)): block(p, 'door', a[0], 0.0, a[1], a[2], 0.034, a[3], 0.004)
        for z0, z1 in ((0.2, 0.95),): block(p, 'door', x0, 0.0, z0, x1, 0.032, z1, 0.012); block(p, 'door', x0 + 0.05, 0.0, z0 + 0.05, x1 - 0.05, 0.040, z1 - 0.05, 0.01)
    block(p, 'chrome', 5.27, 0.02, 1.04, 5.53, 0.032, 1.10, 0.004); round_(p, 'chrome', (5.73, 0.02, 1.02), (5.73, 0.075, 1.02), 0.011); block(p, 'chrome', 5.70, 0.066, 1.012, 5.76, 0.082, 1.028, 0.006); block(p, 'chrome', 5.60, 0.070, 1.010, 5.75, 0.084, 1.030, 0.006); round_(p, 'chrome', (5.40, 0.02, 1.52), (5.40, 0.05, 1.52), 0.02)
    # a step, and a canopy over it on two brackets
    block(p, 'slabs', 4.75, 0.12, -0.02, 6.05, 0.85, 0.085, 0.01)
    block(p, 'white', 4.62, 0.10, 2.36, 6.18, 0.98, 2.44, 0.012); block(p, 'lead', 4.58, 0.10, 2.44, 6.22, 1.02, 2.47, 0.008)
    for x in (4.74, 6.02):
        block(p, 'white', x, 0.12, 1.86, x + 0.06, 0.18, 2.36, 0.006); block(p, 'white', x, 0.12, 2.30, x + 0.06, 0.86, 2.36, 0.006)
        for i in range(9): a, b = i / 9 * math.pi / 2, (i + 1) / 9 * math.pi / 2; block(p, 'white', x + 0.01, 0.15 + 0.60 * (1 - math.cos(a)), 1.90 + 0.42 * math.sin(a) - 0.02, x + 0.05, 0.15 + 0.60 * (1 - math.cos(b)) + 0.03, 1.90 + 0.42 * math.sin(b) + 0.03, 0.004)
    # gutters and downpipes, front and back
    for y, s in ((0.44, 1), (-7.44, -1)):
        round_(p, 'black', (-0.42, y + 0.045 * s, 4.86), (9.42, y + 0.045 * s, 4.86), 0.055, n=14)
    for x in (-0.03, 9.05):
        round_(p, 'black', (x, 0.19, 0.1), (x, 0.19, 4.55), 0.034, n=14); round_(p, 'black', (x, 0.19, 4.52), (x, 0.47, 4.80), 0.034, n=14)
        for z in (0.6, 2.4, 4.2): round_(p, 'black', (x, 0.19, z), (x, 0.19, z + 0.05), 0.042, n=14)
    # chimney on the ridge
    block(p, 'brick', 1.15, -3.95, 6.6, 1.95, -3.05, 8.85, 0.0); block(p, 'brick', 1.10, -4.00, 8.50, 2.00, -3.00, 8.66, 0.0); block(p, 'slabs', 1.06, -4.04, 8.85, 2.04, -2.96, 8.93, 0.01); block(p, 'lead', 1.12, -3.98, 7.18, 1.98, -3.02, 7.62, 0.004)
    for y in (-3.75, -3.28): round_(p, 'pot', (1.55, y, 8.92), (1.55, y, 9.32), 0.115, 0.095, 18); round_(p, 'pot', (1.55, y, 9.27), (1.55, y, 9.33), 0.12, 0.12, 18)
    # the garage door: a sectional one, in long ribs
    for i in range(4):
        z = 0.02 + i * 0.52; block(p, 'garagedoor', 13.12, -0.58, z, 15.48, -0.54, z + 0.512, 0.006)
        for k in range(4): block(p, 'garagedoor', 13.14, -0.545, z + 0.03 + k * 0.122, 15.46, -0.528, z + 0.03 + k * 0.122 + 0.102, 0.01)
    # house number and a letter box light
    block(p, 'chrome', 6.18, 0.12, 1.55, 6.32, 0.135, 1.75, 0.006)
    return p


def rooms_in(p):
    """Furniture, room by room: x across, y back from the front (so less than nothing), z up."""
    f1 = 2.7
    def sofa(x, y, w, d, turn=0, z=0, c='sofa'):
        a = (x, y); e = dict(turn=turn, about=a)
        block(p, c, x - w / 2, y - d / 2, z + 0.10, x + w / 2, y + d / 2, z + 0.36, 0.05, **e); block(p, c, x - w / 2, y - d / 2, z + 0.2, x + w / 2, y - d / 2 + 0.22, z + 0.80, 0.08, **e)
        for s in (-1, 1): block(p, c, x + s * w / 2 - (0.2 if s > 0 else 0), y - d / 2, z + 0.12, x + s * w / 2 + (0.2 if s < 0 else 0), y + d / 2, z + 0.60, 0.07, **e)
        n = 3 if w > 1.8 else 2; k = (w - 0.4) / n
        for i in range(n): block(p, c + '2', x - w / 2 + 0.2 + i * k + 0.01, y - d / 2 + 0.2, z + 0.34, x - w / 2 + 0.2 + (i + 1) * k - 0.01, y + d / 2 + 0.02, z + 0.48, 0.05, **e); block(p, c + '2', x - w / 2 + 0.2 + i * k + 0.02, y - d / 2 + 0.16, z + 0.46, x - w / 2 + 0.2 + (i + 1) * k - 0.02, y - d / 2 + 0.36, z + 0.86, 0.07, **e)
    def bed(x, y, w, l, turn, z, c='duvet'):
        e = dict(turn=turn, about=(x, y)); block(p, 'wood', x - w / 2 - 0.04, y - l / 2, z + 0.08, x + w / 2 + 0.04, y + l / 2, z + 0.30, 0.02, **e); block(p, 'cloth', x - w / 2, y - l / 2 + 0.03, z + 0.28, x + w / 2, y + l / 2 - 0.02, z + 0.52, 0.06, **e); block(p, c, x - w / 2 - 0.05, y - l / 2 + 0.55, z + 0.36, x + w / 2 + 0.05, y + l / 2 + 0.03, z + 0.60, 0.07, **e); block(p, 'throw', x - w / 2 - 0.06, y + l / 2 - 0.65, z + 0.38, x + w / 2 + 0.06, y + l / 2 - 0.1, z + 0.615, 0.06, **e); block(p, 'headboard', x - w / 2 - 0.08, y - l / 2 - 0.06, z + 0.05, x + w / 2 + 0.08, y - l / 2 + 0.03, z + 1.1, 0.03, **e)
        for i in range(2 if w > 1.2 else 1): k = w / (2 if w > 1.2 else 1); block(p, 'cloth', x - w / 2 + i * k + 0.06, y - l / 2 + 0.08, z + 0.50, x - w / 2 + (i + 1) * k - 0.06, y - l / 2 + 0.50, z + 0.66, 0.07, **e)
    def drawers(x0, y0, x1, y1, z, h, n=3, c='wood', face='+y'):
        block(p, c, x0, y0, z + 0.02, x1, y1, z + h, 0.01)
        for i in range(n):
            a, b = z + 0.05 + i * (h - 0.08) / n, z + 0.05 + (i + 1) * (h - 0.08) / n - 0.015
            if face == '+y': block(p, c, x0 + 0.02, y1 - 0.005, a, x1 - 0.02, y1 + 0.015, b, 0.004)
            if face == '-y': block(p, c, x0 + 0.02, y0 - 0.015, a, x1 - 0.02, y0 + 0.005, b, 0.004)
            if face == '-x': block(p, c, x0 - 0.015, y0 + 0.02, a, x0 + 0.005, y1 - 0.02, b, 0.004)
            if face == '+x': block(p, c, x1 - 0.005, y0 + 0.02, a, x1 + 0.015, y1 - 0.02, b, 0.004)
    def lampstand(x, y, z, h, r=0.16):
        round_(p, 'black', (x, y, z), (x, y, z + 0.02), 0.13); round_(p, 'black', (x, y, z), (x, y, z + h), 0.012, n=8); round_(p, 'lampshade', (x, y, z + h - 0.03), (x, y, z + h + 0.24), r, r * 0.72, 24, False)
    def picture_(x0, y, z0, x1, z1, c, side=1): block(p, 'black', x0, y, z0, x1, y + 0.025 * side, z1, 0.003); block(p, c, x0 + 0.03, y + 0.02 * side, z0 + 0.03, x1 - 0.03, y + 0.03 * side, z1 - 0.03, 0)
    def picx(x, y0, z0, y1, z1, c, side=1): block(p, 'black', x, y0, z0, x + 0.025 * side, y1, z1, 0.003); block(p, c, x + 0.02 * side, y0 + 0.03, z0 + 0.03, x + 0.03 * side, y1 - 0.03, z1 - 0.03, 0)
    def curtain(x0, x1, y, z0, z1, c='curtain'):
        n = max(4, int((x1 - x0) / 0.07))
        for i in range(n): a = x0 + (x1 - x0) * i / n; b = x0 + (x1 - x0) * (i + 1) / n; o = 0.03 if i % 2 else 0; block(p, c, a - 0.008, y - 0.045 - o, z0, b + 0.008, y - 0.005 - o, z1, 0.02)
    # front windows: living room, study, bedroom 1, landing, bedroom 3
    for x0, x1, z in ((1.1, 3.3, 0), (6.9, 8.4, 0), (1.1, 3.3, f1), (6.9, 8.4, f1)):
        w = 0.36; curtain(x0 - 0.12, x0 - 0.12 + w, -0.16, z + 0.06, z + 2.22); curtain(x1 + 0.12 - w, x1 + 0.12, -0.16, z + 0.06, z + 2.22); round_(p, 'black', (x0 - 0.2, -0.17, z + 2.25), (x1 + 0.2, -0.17, z + 2.25), 0.014, n=10)
    # living room
    sofa(2.15, -3.35, 2.3, 0.95); sofa(0.72, -1.55, 1.05, 0.9, -90, c='chair'); block(p, 'rug', 0.95, -2.75, 0.005, 3.35, -0.95, 0.022, 0.004); block(p, 'wood', 1.6, -2.15, 0.36, 2.7, -1.55, 0.40, 0.01)
    for x in (1.66, 2.6): block(p, 'black', x, -2.1, 0.02, x + 0.04, -1.6, 0.37, 0.004)
    block(p, 'wood', 4.02, -2.75, 0.12, 4.38, -1.15, 0.50, 0.01); block(p, 'screen', 4.33, -2.62, 0.62, 4.37, -1.28, 1.36, 0.006); lampstand(0.42, -3.55, 0, 1.45, 0.2); picx(0.13, -3.1, 1.25, -2.75, 1.75, 'art1'); picture_(1.4, -3.87, 1.35, 2.05, 1.95, 'art2'); picture_(2.2, -3.87, 1.35, 2.85, 1.95, 'art3')
    block(p, 'book', 1.75, -1.98, 0.40, 2.0, -1.78, 0.44, 0.003, 12); round_(p, 'pot', (2.45, -1.85, 0.40), (2.45, -1.85, 0.52), 0.05, 0.065)
    # hall
    block(p, 'wood', 4.62, -1.15, 0.75, 4.92, -0.35, 0.79, 0.006); picx(4.6, -0.95, 1.2, -0.5, 1.85, 'mirror')
    # study
    block(p, 'wood', 7.0, -0.95, 0.72, 8.5, -0.35, 0.755, 0.006); [block(p, 'black', x, y, 0, x + 0.04, y + 0.04, 0.72, 0.004) for x in (7.02, 8.44) for y in (-0.92, -0.42)]; block(p, 'screen', 7.45, -0.55, 0.88, 8.05, -0.52, 1.24, 0.006); block(p, 'black', 7.70, -0.58, 0.755, 7.80, -0.50, 0.9, 0.004); round_(p, 'chair', (7.75, -1.35, 0.44), (7.75, -1.35, 0.52), 0.23, 0.23); block(p, 'chair', 7.52, -1.62, 0.6, 7.98, -1.55, 1.08, 0.04); round_(p, 'black', (7.75, -1.35, 0.06), (7.75, -1.35, 0.44), 0.03); [round_(p, 'black', (7.75, -1.35, 0.06), (7.75 + 0.3 * math.cos(a), -1.35 + 0.3 * math.sin(a), 0.05), 0.02) for a in np.arange(5) * 1.2566]
    for k in range(5): block(p, 'wood', 6.42, -2.28, 0.1 + k * 0.42, 8.0, -2.02, 0.13 + k * 0.42, 0.004)
    r = random.Random(4)
    for k in range(4):
        x = 6.48
        while x < 7.9:
            w, h = r.uniform(0.02, 0.05), r.uniform(0.18, 0.29)
            if r.random() < 0.86: block(p, r.choice(['book', 'book2', 'book3', 'cloth', 'throw']), x, -2.24, 0.13 + k * 0.42, x + w, -2.08, 0.13 + k * 0.42 + h, 0.002)
            x += w + 0.003
    # kitchen and dining: units along the inner wall, an island, a table by the back doors
    for x0, x1 in ((0.75, 3.3), (4.35, 5.0)):
        block(p, 'unit', x0, -4.72, 0.1, x1, -4.14, 0.87, 0.004); block(p, 'black', x0, -4.68, 0, x1, -4.14, 0.1, 0); block(p, 'worktop', x0 - 0.01, -4.76, 0.87, x1 + 0.01, -4.12, 0.91, 0.004); n = max(1, round((x1 - x0) / 0.6))
        for i in range(n): a = x0 + (x1 - x0) * i / n; b = x0 + (x1 - x0) * (i + 1) / n; block(p, 'unit', a + 0.004, -4.745, 0.12, b - 0.004, -4.72, 0.86, 0.003); block(p, 'unit', a + 0.004, -4.48, 1.45, b - 0.004, -4.14, 2.15, 0.004)
    block(p, 'steel', 3.72, -4.74, 0.0, 4.32, -4.14, 0.91, 0.006); block(p, 'screen', 3.78, -4.755, 0.2, 4.26, -4.735, 0.62, 0.006); block(p, 'screen', 3.74, -4.70, 0.91, 4.30, -4.18, 0.916, 0.002)
    block(p, 'wood', 0.95, -6.35, 0.72, 2.35, -5.45, 0.76, 0.01); [block(p, 'wood', x, y, 0, x + 0.06, y + 0.06, 0.72, 0.006) for x in (1.0, 2.24) for y in (-6.3, -5.56)]
    for x, y, a in ((1.3, -5.25, 180), (2.0, -5.25, 180), (1.3, -6.55, 0), (2.0, -6.55, 0)):
        e = dict(turn=a, about=(x, y)); block(p, 'chair', x - 0.21, y - 0.2, 0.43, x + 0.21, y + 0.2, 0.47, 0.015, **e); block(p, 'chair', x - 0.21, y - 0.21, 0.55, x + 0.21, y - 0.18, 0.9, 0.015, **e); [block(p, 'black', x + sx * 0.18 - 0.012, y + sy * 0.17 - 0.012, 0, x + sx * 0.18 + 0.012, y + sy * 0.17 + 0.012, 0.44, 0.004, **e) for sx in (-1, 1) for sy in (-1, 1)]
    # utility and cloakroom
    block(p, 'white', 8.27, -6.98, 0.0, 8.87, -6.42, 0.85, 0.01); round_(p, 'screen', (8.26, -6.7, 0.45), (8.24, -6.7, 0.45), 0.17); block(p, 'worktop', 6.45, -6.88, 0.87, 8.88, -6.38, 0.91, 0.004); block(p, 'white', 8.72, -6.5, 1.4, 8.88, -6.08, 2.1, 0.02); block(p, 'china', 6.9, -3.86, 0.0, 7.28, -3.2, 0.42, 0.06) ; block(p, 'china', 6.88, -3.88, 0.4, 7.3, -3.66, 0.82, 0.03); block(p, 'china', 8.45, -2.95, 0.72, 8.87, -2.55, 0.86, 0.05)
    # bedrooms
    bed(1.15, -1.75, 1.6, 2.05, 90, f1); drawers(0.12, -0.75, 0.52, -0.35, f1, 0.5, 2, face='+x'); drawers(0.12, -3.05, 0.52, -2.72, f1, 0.5, 2, face='+x'); lampstand(0.32, -0.55, f1 + 0.5, 0.26, 0.13); lampstand(0.32, -2.88, f1 + 0.5, 0.26, 0.13); drawers(3.85, -2.85, 4.38, -0.55, f1, 2.1, 1, 'unit', '-x')
    bed(8.05, -1.95, 1.0, 1.95, -90, f1, 'throw2'); drawers(6.45, -3.25, 7.0, -2.75, f1, 1.9, 1, 'unit', '+x'); block(p, 'wood', 6.42, -0.8, f1 + 0.7, 7.05, -0.3, f1 + 0.73, 0.006)
    bed(8.0, -4.3, 1.0, 1.95, -90, f1, 'throw'); drawers(6.45, -6.86, 7.4, -6.35, f1, 1.95, 1, 'unit'); bed(1.2, -5.7, 1.5, 2.0, 90, f1, 'throw2'); drawers(0.2, -4.0, 1.4, -3.4, f1, 2.05, 1, 'unit', '-y')
    # bathroom
    block(p, 'china', 4.02, -6.86, f1, 5.7, -6.12, f1 + 0.56, 0.05); block(p, 'china', 4.02, -5.3, f1 + 0.72, 4.42, -4.8, f1 + 0.88, 0.05); block(p, 'china', 5.55, -4.9, f1, 5.95, -4.32, f1 + 0.42, 0.06); block(p, 'china', 5.53, -4.5, f1 + 0.4, 5.97, -4.3, f1 + 0.85, 0.03); picx(4.02, -5.35, f1 + 1.2, -4.75, f1 + 1.85, 'mirror')
    return p


def mats():
    M = {}
    M['brick'] = picture('brick', 1.0); M['render'] = picture('render', 0.6); M['roof'] = picture('slate', 1.0, tint=(1.0, 0.90, 0.76)); M['slabs'] = picture('slabs', 0.8); M['lead'] = paint('lead', (0.13, 0.14, 0.155), 0.55, 0.3); M['white'] = paint('white', (0.80, 0.79, 0.76), 0.4); M['black'] = paint('black', (0.016, 0.017, 0.02), 0.4); M['door'] = paint('door', (0.022, 0.085, 0.10), 0.28, coat=0.5); M['chrome'] = paint('chrome', (0.62, 0.62, 0.64), 0.2, 1.0); M['pot'] = paint('pot', (0.42, 0.19, 0.11), 0.85); M['garagedoor'] = paint('garagedoor', (0.045, 0.055, 0.068), 0.42, coat=0.15); M['doorglass'] = glow('doorglass', (1.0, 0.66, 0.34), 0.0)
    M['sofa'] = paint('sofa', (0.10, 0.145, 0.19), 0.95, sheen=0.4); M['sofa2'] = paint('sofa2', (0.125, 0.175, 0.225), 0.95, sheen=0.4); M['chair'] = paint('chair', (0.42, 0.22, 0.07), 0.8, sheen=0.3); M['chair2'] = paint('chair2', (0.50, 0.27, 0.09), 0.8, sheen=0.3); M['rug'] = paint('rug', (0.55, 0.50, 0.42), 1.0, sheen=0.3); M['wood'] = paint('wood', (0.33, 0.19, 0.09), 0.42, coat=0.1); M['screen'] = paint('screen', (0.008, 0.009, 0.012), 0.12, coat=0.5); M['cloth'] = paint('cloth', (0.82, 0.80, 0.76), 0.95, sheen=0.3); M['duvet'] = paint('duvet', (0.66, 0.70, 0.74), 0.95, sheen=0.3); M['throw'] = paint('throw', (0.60, 0.30, 0.10), 0.95, sheen=0.4); M['throw2'] = paint('throw2', (0.14, 0.30, 0.34), 0.95, sheen=0.4); M['headboard'] = paint('headboard', (0.16, 0.19, 0.24), 0.9, sheen=0.4); M['lampshade'] = glow('lampshade', (1.0, 0.70, 0.40), 0.0)
    M['book'] = paint('book', (0.45, 0.10, 0.07), 0.7); M['book2'] = paint('book2', (0.08, 0.20, 0.32), 0.7); M['book3'] = paint('book3', (0.10, 0.25, 0.16), 0.7); M['unit'] = paint('unit', (0.58, 0.62, 0.60), 0.45); M['worktop'] = paint('worktop', (0.70, 0.68, 0.64), 0.25, coat=0.2); M['steel'] = paint('steel', (0.45, 0.46, 0.48), 0.3, 0.9); M['china'] = paint('china', (0.86, 0.86, 0.85), 0.15, coat=0.5); M['curtain'] = paint('curtain', (0.62, 0.56, 0.47), 0.95, sheen=0.4); M['mirror'] = paint('mirror', (0.8, 0.8, 0.8), 0.03, 1.0)
    M['art1'] = paint('art1', (0.65, 0.42, 0.16), 0.7); M['art2'] = paint('art2', (0.10, 0.26, 0.34), 0.7); M['art3'] = paint('art3', (0.70, 0.62, 0.48), 0.7)
    n = N('joinery'); a = n.add('ShaderNodeVertexColor', layer_name='col'); M['joinery'] = n.out(n.solid(a.outputs[0], 0.4, coat=0.15)); M['things'] = M['joinery']; M['stair'] = M['joinery']
    M['wall'] = paint('wall', (0.80, 0.775, 0.72), 0.95); M['ceiling'] = paint('ceiling', (0.86, 0.85, 0.82), 0.95); M['top'] = paint('top', (0.4, 0.38, 0.35), 0.95); M['felt'] = M['dormer'] = paint('felt', (0.2, 0.18, 0.15), 0.95); M['slab'] = M['flat'] = picture('concrete', 0.4); M['joist'] = paint('joist', (0.40, 0.25, 0.12), 0.8); M['glass'] = pane()
    M['floor.boards'] = M['floor.laminate'] = picture('boards', 0.5, coat=0.15); M['floor.carpet'] = picture('carpet', 0.6); M['floor.tiles'] = picture('flags', 0.3, 0.3, (1.0, 1.0, 1.02), key='tiles'); M['floor.concrete'] = picture('concrete', 0.4, key='conc2')
    return M


def paint_for(M, key):
    k = key.split('|')[-1]; return M.get(k) or (M['joist'] if k.startswith('planks') else M['wall'])


def garden(M, into=None, cam=(4, 17), thick=1.0):
    P = Pile()
    # what is laid: front path, drive, patio, lawns' soil, beds, pavement, kerb, road
    sheet(P, 'blocks', 4.8, 0.0, 6.0, 7.0, 0.012); sheet(P, 'blocks', 12.0, -0.5, 16.6, 7.0, 0.012)
    for x0, x1 in ((4.72, 4.80), (6.0, 6.08), (11.92, 12.0), (16.6, 16.68)): block(P, 'kerb', x0, 0.1, -0.05, x1, 7.0, 0.03, 0.01)
    sheet(P, 'grass', -60, -60, 80, 7.0, -0.03); sheet(P, 'soil', -1, 0.1, 4.72, 0.62, 0.03); sheet(P, 'soil', 6.08, 0.1, 9.0, 0.62, 0.03); sheet(P, 'gravel', 9.1, -10, 12.0, 0.4, 0.005); sheet(P, 'flags', 0, -10, 9, -7.1, 0.01)
    sheet(P, 'slabs', -80, 7.0, 90, 8.85, 0.02); block(P, 'kerb', -80, 8.85, -0.2, 90, 8.98, 0.02, 0.015); sheet(P, 'tarmac', -80, 8.98, 90, 15.0, -0.10); block(P, 'kerb', -80, 15.0, -0.2, 90, 15.13, 0.02, 0.015); sheet(P, 'slabs', -80, 15.13, 90, 17.2, 0.02); sheet(P, 'grass', -80, 17.2, 90, 60, 0.0)
    for x in range(-80, 90, 1): block(P, 'joint', x - 0.004, 8.84, -0.1, x + 0.004, 8.984, 0.0215, 0)
    # a round iron cover and a gully in the road
    round_(P, 'iron', (1.8, 11.4, -0.12), (1.8, 11.4, -0.092), 0.33, n=40); block(P, 'iron', 8.6, 9.0, -0.12, 9.1, 9.42, -0.09, 0.005); [block(P, 'black', 8.65 + i * 0.055, 9.04, -0.1, 8.68 + i * 0.055, 9.38, -0.088, 0) for i in range(8)]
    m = dict(blocks=picture('blocks', 1.0), kerb=paint('kerb', (0.36, 0.355, 0.34), 0.85), grass=picture('grass', 1.0), soil=picture('soil', 1.0), gravel=picture('gravel', 1.0), flags=picture('flags', 0.8), slabs=M['slabs'], tarmac=picture('tarmac', 1.0, 0.42), joint=paint('joint', (0.12, 0.12, 0.12), 0.9), iron=paint('iron', (0.055, 0.055, 0.06), 0.45, 0.6), black=M['black']); P.down(m, 'ground ', into)
    g = leaf_mat('blade', (0.13, 0.25, 0.045), 0.3); h = leaf_mat('hedgeleaf', (0.07, 0.135, 0.032), 0.25); dark = paint('hedgein', (0.006, 0.012, 0.004), 1.0); red = leaf_mat('flower', (0.62, 0.17, 0.24), 0.3); lav = leaf_mat('lavender', (0.33, 0.22, 0.55), 0.3)
    lawn('lawn1', -1, 0.62, 4.72, 6.2, -0.03, g, 5200, seed=1, into=into, near=cam, reach=13); lawn('lawn2', 6.08, 0.62, 11.9, 6.2, -0.03, g, 5200, seed=2, into=into, near=cam, reach=13)
    hedge('hedge1', -1, 6.2, 4.5, 6.82, 1.12, h, dark, 3, int(90000 * thick), into=into); hedge('hedge2', 6.35, 6.2, 11.7, 6.82, 1.12, h, dark, 4, int(90000 * thick), into=into)
    hedge('hedgeL', -1.7, 0.6, -1.1, 6.8, 1.12, h, dark, 5, int(50000 * thick), into=into); hedge('hedgeR', 16.9, 0.0, 17.5, 6.8, 1.12, h, dark, 6, int(50000 * thick), into=into)
    # borders under the windows: low mounds of leaf with some flowers
    r = np.random.default_rng(8)
    for i, (x0, x1) in enumerate(((-0.9, 4.6), (6.2, 8.9))):
        for k in range(int((x1 - x0) / 0.42)):
            c = np.array([x0 + 0.21 + k * 0.42, 0.36 + r.uniform(-0.08, 0.08), 0.12]); s = r.uniform(0.18, 0.30); n = 900; o = r.normal(0, 1, (n, 3)); o[:, 2] = np.abs(o[:, 2]); o /= np.linalg.norm(o, axis=1, keepdims=True); P_ = c + o * s * np.array([1, 0.8, 1.15]) * r.uniform(0.6, 1, n)[:, None]; leaves(f'bush{i}{k}', P_, o, 0.035, h, k, into)
            if k % 2: q = o[:260]; leaves(f'bloom{i}{k}', c + q * s * np.array([1.05, 0.85, 1.35]), q, 0.026, (red if k % 4 == 1 else lav), k + 90, into, 1.0, 0.9)
    # low path lights, as in the app
    L = Pile()
    for y in (1.6, 3.7, 5.8): round_(L, 'black', (4.55, y, 0), (4.55, y, 0.62), 0.045, n=20); round_(L, 'pathglow', (4.55, y, 0.50), (4.55, y, 0.585), 0.0465, n=20); round_(L, 'black', (4.55, y, 0.60), (4.55, y, 0.64), 0.06, n=20)
    L.down(dict(black=M['black'], pathglow=glow('pathglow', (1, 0.66, 0.32), 14)), 'bollard ', into)


def neighbours(solid, extra, M, into=None):
    """The rest of the street: the same house again, in other bricks, some of its windows lit."""
    houses = coll('street', into); buff, ren, st = picture('buff', 1.0), M['render'], picture('stone', 1.0); warm = glow('farwindow', (1.0, 0.62, 0.30), 1.4); dark = paint('darkwindow', (0.02, 0.026, 0.035), 0.06, coat=0.6)
    r = random.Random(3)
    for i, (dx, walls) in enumerate(((-24.5, buff), (25.5, M['brick']), (-47, ren), (50, st), (-70, M['brick']), (74, buff))):
        for o in solid:
            k = o.name.split('|')[-1].split('.')[0]
            if k not in ('brick', 'render', 'roof', 'joinery', 'stone', 'timber', 'lead', 'white', 'black', 'pot', 'garagedoor', 'door'): continue
            q = bpy.data.objects.new(f'far{i} {o.name}', o.data); q.location = (dx, 0, 0); houses.objects.link(q)
            if k == 'brick': q.material_slots[0].link = 'OBJECT'; q.material_slots[0].material = walls
        P = Pile()
        for x0, x1, z0, z1 in ((1.32, 3.08, 0.92, 2.08), (7.07, 8.23, 0.92, 2.08), (1.32, 3.08, 3.62, 4.78), (7.07, 8.23, 3.62, 4.78), (5.02, 5.78, 3.62, 4.78)): P.add('w' if r.random() < 0.5 else 'd', [(x0 + dx, -0.02, z0), (x1 + dx, -0.02, z0), (x1 + dx, -0.02, z1), (x0 + dx, -0.02, z1)], [[0, 1, 2], [0, 2, 3]])
        P.down(dict(w=warm, d=dark), f'far{i} panes ', houses)
    return houses


def trees(M, into=None, thick=1.0, leave=()):
    bark = paint('bark', (0.075, 0.055, 0.042), 0.95); a = leaf_mat('leafA', (0.085, 0.13, 0.035), 0.35); b = leaf_mat('leafB', (0.13, 0.12, 0.03), 0.4); out = []
    kinds = [tree('treeA', (0, 0, 0), 9.5, 0.9, a, bark, 1, int(42000 * thick), 0.12, into), tree('treeB', (0, 0, 0), 7.5, 1.1, b, bark, 7, int(36000 * thick), 0.105, into)]
    own = [[o for o in bpy.data.objects if o.name.startswith(n)] for n in ('treeA', 'treeB')]
    spots = [(-7.5, -14, 1.0, 0), (20.5, -13, 1.15, 1), (-14, 4.0, 0.62, 1), (21.8, 3.6, 0.66, 0), (13.5, -19, 1.2, 0), (2.5, -20, 1.1, 1), (-22, -18, 1.3, 0), (34, -17, 1.25, 1), (-36, -14, 1.2, 1), (47, -15, 1.2, 0), (8, -26, 1.4, 0), (-12, -27, 1.4, 1), (25, -28, 1.5, 0), (-50, -20, 1.4, 0), (62, -20, 1.4, 1)]
    for i, (x, y, s, k) in enumerate(spots):
        if i in leave: continue
        for o in own[k]:
            q = o if i == k else bpy.data.objects.new(f'{o.name} {i}', o.data)
            if i != k: (into or bpy.context.scene.collection).objects.link(q)
            q.location = (x, y, -0.05); q.scale = (s, s, s); q.rotation_euler = (0, 0, i * 1.7)
    return out


def lampposts(M, xs=(-9.5, 19.5), y=8.55, into=None, lit=True):
    P = Pile()
    for x in xs:
        round_(P, 'post', (x, y, 0), (x, y, 1.2), 0.07, 0.068, 20); round_(P, 'post', (x, y, 1.2), (x, y, 5.6), 0.045, 0.032, 16); block(P, 'post', x - 0.09, y - 0.05, 5.56, x + 0.09, y + 0.62, 5.64, 0.02); block(P, 'led', x - 0.06, y + 0.12, 5.552, x + 0.06, y + 0.56, 5.562, 0)
        if lit: lamp('SPOT', (x, y + 0.35, 5.5), 420, (1.0, 0.80, 0.58), 0.12, (x, y + 0.9, 0), f'street {x}').data.spot_size = 2.4
    P.down(dict(post=paint('post', (0.05, 0.055, 0.06), 0.5, 0.4), led=glow('led', (1.0, 0.86, 0.68), 40)), 'lamp post ', into)


ROOMS = {'Living room': (2.25, -2.0, 0, 1.0), 'Hall': (5.4, -1.9, 0, 0.6), 'Study': (7.65, -1.2, 0, 0.7), 'Kitchen': (3.2, -5.5, 0, 1.0), 'Utility': (7.65, -5.5, 0, 0.6), 'Cloakroom': (7.65, -3.2, 0, 0.4), 'Bedroom 1': (2.25, -1.6, 2.7, 0.9), 'Landing': (5.4, -1.9, 2.7, 0.5), 'Bedroom 3': (7.65, -1.7, 2.7, 0.7), 'Bedroom 4': (7.65, -5.2, 2.7, 0.7), 'Bedroom 2': (1.9, -5.4, 2.7, 0.8), 'Bathroom': (5.1, -5.7, 2.7, 0.6)}


def roomlights(M, power=62):
    out = {}
    for k, (x, y, z, w) in ROOMS.items():
        L = lamp('AREA', (x, y, z + 2.30), power * w, WARM, 0.5, (x, y, z), 'room ' + k); L.data.shape = 'DISK'; L['full'] = power * w; out[k] = L
    P = Pile()
    for k, (x, y, z, w) in ROOMS.items(): round_(P, k, (x, y, z + 2.33), (x, y, z + 2.38), 0.17, 0.15, 28)
    P.down({k: glow('fitting ' + k, (1.0, 0.72, 0.42), 0.0) for k in ROOMS}, 'fitting '); return out


def shine(lights, k, v, power=9.0):
    """How brightly a room is lit, 0 to 1."""
    lights[k].data.energy = lights[k]['full'] * v; bpy.data.materials['fitting ' + k].node_tree.nodes['GLOW'].inputs[1].default_value = power * v

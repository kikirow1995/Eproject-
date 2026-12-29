# The businesses' film: "Know your building". A dark office and three questions; the lights come on; and the whole building opens up.
from board import *
import work_said as Z, glob
F = 'work'; LONG = Z.LONG; C = Clock(F)
at = {k: said(F, k, v) for k, v in Z.VOICE.items()}
def w_(i, *n): return [at[i][k] for k in n]
@lru_cache(None)
def P(n): return Plate(n)
GOLD = np.array([1.0, 0.56, 0.12], np.float32); STEEL = np.array([0.36, 0.60, 1.0], np.float32)
FOOT_ = 'The people, buildings and prices shown are examples.'
def foot(c, a=0.85, y0=640): g = skia.GradientShader.MakeLinear([skia.Point(0, y0), skia.Point(0, H)], [skia.Color4f(0.012, 0.02, 0.04, 0).toColor(), skia.Color4f(0.012, 0.02, 0.04, a).toColor()], [0, 0.62]); c.drawRect(skia.Rect.MakeLTRB(0, y0, W, H), skia.Paint(Shader=g))
def under(a, k=0.66, y0=690, deep=300): y = np.arange(H, dtype=np.float32)[:, None, None]; return a * (1 - k * np.clip((y - y0) / deep, 0, 1))


# ───────── the building as light ─────────
_L = np.load(f'{S}/geo/office-lines.npz'); _G = json.load(open(f'{S}/geo/office.json'))
def slabs(h):
    """How many floors up a height is: what is above a ceiling belongs to the floor it hangs from until the next floor's own."""
    h = np.asarray(h, np.float64); return np.clip((h - 3.09) / 0.05, 0, 1) + np.clip((h - 6.49) / 0.05, 0, 1)
def lifted(q, gap): o = np.array(q, np.float64); o[..., 2] += gap * slabs(o[..., 2]); return o
def pieces(q, most=1.2):
    o = []
    for a, b in q: n = max(1, int(math.ceil(np.linalg.norm(b - a) / most))); o += [(a + (b - a) * k / n, a + (b - a) * (k + 1) / n) for k in range(n)]
    return np.array(o)
_seg = {}
for _s in (0, 1, 2):
    for _k, _v in (('skin', 0.62), ('floor', 0.85), ('top', 0.26), ('post', 0.42), ('stair', 0.24)):
        _q = _L[f'{_k}{_s}']
        if len(_q): _seg[(_k, _s)] = (pieces(_q, 1.0), _v, _s)
_seg[('roof', 2)] = (pieces(_L['roof'], 1.0), 0.9, 3)
_seg = {k: (q.reshape(-1, 2, 3), v, s) for k, (q, v, s) in _seg.items()}
GRID = pieces([((x, -40.0, -0.12), (x, 34.0, -0.12)) for x in range(-36, 64, 3)] + [((-36.0, y, -0.12), (63.0, y, -0.12)) for y in range(-40, 35, 3)] if False else np.array([((x, -40.0, -0.12), (x, 34.0, -0.12)) for x in range(-36, 64, 3)] + [((-36.0, y, -0.12), (63.0, y, -0.12)) for y in range(-40, 35, 3)], np.float64), 3.0); GRID_V = 0.24 * np.exp(-((GRID[:, :, 0].mean(1) - 12) / 26) ** 2 - ((GRID[:, :, 1].mean(1) + 4) / 22) ** 2)
ALL_Q = np.concatenate([q for q, _, _ in _seg.values()]); ALL_V = np.concatenate([np.full(len(q), v) for q, v, _ in _seg.values()]); ALL_S = np.concatenate([np.full(len(q), s) for q, _, s in _seg.values()])
ROOMS_ = [(r['storey'], np.array([(p['x'], -p['y'], r['up']) for p in r['poly']], np.float64), r['name']) for r in _G['rooms'] if r['b'] == 'Harbour House']
BOARDS_ = [(s['name'], (s['at'][0], -s['at'][2], s['at'][1])) for s in _G['spots'] if s['is'] == 'board']
LAMPS_ = [(s['kind'], (s['at'][0], -s['at'][2], s['at'][1])) for s in _G['spots'] if s['is'] == 'point' and s['kind'] in ('panel-light', 'downlight', 'batten', 'emergency-light') and s['b'] == 'Harbour House']
RUN = Current('office', only=lambda k: 'Garden' not in k['circuit'] and 'EV' not in k['circuit'])
def look_at(p, to):
    z = np.asarray(p, float) - np.asarray(to, float); z /= np.linalg.norm(z); x = np.cross([0, 0, 1.0], z); x /= np.linalg.norm(x); return np.stack([x, np.cross(z, x), z], 1)
def cam_(v): return np.array(v[:3], float), look_at(v[:3], v[3:6]), v[6]
def lines3(a, cam, q, v, col, thick=0.018, least=1.0, power=1.0):
    ok = v > 0.01
    if not ok.any(): return a
    q, v = q[ok], v[ok]; p0, z0 = seen(q[:, 0], cam, W, H); p1, z1 = seen(q[:, 1], cam, W, H); k = (z0 > 0.3) & (z1 > 0.3); r0, r1 = np.maximum(thick / np.maximum(z0, 0.1) * cam[2], least), np.maximum(thick / np.maximum(z1, 0.1) * cam[2], least); fade = np.minimum(1, thick / np.maximum(z0, 0.1) * cam[2] / least) ** 0.4
    c = np.broadcast_to(np.asarray(col, np.float32), (len(q), 3)) if np.ndim(col) == 1 else np.asarray(col)[ok]
    return glowlines(a, np.concatenate([p0, p1, r0[:, None], r1[:, None]], 1)[k], (c * (v * fade * power)[:, None])[k], 1.0, 6.0)
def filled(a, cam, polys, col, k):
    """Flat shapes in the world, filled with a little light: polys = [corners]; k: how much, each."""
    for q, v in zip(polys, k):
        if v <= 0.002: continue
        p, z = seen(q, cam, W, H)
        if (z < 0.3).any(): continue
        p = np.clip(p, -4000, 6000); x0, y0 = np.maximum(np.floor(p.min(0)).astype(int) - 2, 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + 3, [W, H])
        if x1 <= x0 or y1 <= y0: continue
        m = np.zeros((y1 - y0, x1 - x0), np.float32); cv2.fillPoly(m, [((p - [x0, y0]) * 16).astype(np.int32)], 1.0, cv2.LINE_AA, 4); a[y0:y1, x0:x1] += m[..., None] * np.asarray(col, np.float32) * v
    return a
def quad(p, s=0.6): x, y, z = p; h = s / 2; return np.array([(x - h, y - h, z), (x + h, y - h, z), (x + h, y + h, z), (x - h, y + h, z)])


def building(a, cam, gap=0.0, reach=99.0, hot=None, lines=1.0, slab=1.0, boards=0.0, wires=0.0, run=0.0, t=0.0, lamps=None, ground=0.0):
    """All of it. reach: how far up it is drawn yet; boards, wires: how bright; run: how far the current has got; lamps(i, place): how bright each light is."""
    q = lifted(ALL_Q, gap); lo, z = ALL_Q[:, :, 2].min(1), ALL_Q[:, :, 2].max(1); v = ALL_V * lines * np.clip((reach - lo) / (z - lo + 0.25), 0, 1); col = np.broadcast_to(STEEL, (len(q), 3)).copy(); e = np.exp(-np.clip(reach - z, 0, 99) / 0.55)[:, None] * (1.0 if hot is None else hot); col = col * (1 - e * 0.9) + GOLD * e * 5.0
    if slab: a = filled(a, cam, [lifted(r, gap) for _, r, _ in ROOMS_], (0.10, 0.20, 0.42), [0.105 * slab * clamp((reach - r[0, 2]) / 0.8) for _, r, _ in ROOMS_])
    if ground: a = lines3(a, cam, GRID, GRID_V * ground, STEEL * [0.8, 0.9, 1.0], 0.012, 0.8, 0.8)
    a = lines3(a, cam, q, v, col, 0.018, 1.0, 0.95)
    if wires > 0 and run > 0:
        A, B = RUN.A, RUN.B; RUN.A, RUN.B = lifted(A, gap), lifted(B, gap); a = RUN.light(a, cam, run, t, wires, 0.016, 1.05, 7.0, 2.4, 0.55, None, None, 0.75, 9.0, 8.0); RUN.A, RUN.B = A, B
    if lamps:
        k = [(p, lamps(i, p), kind) for i, (kind, p) in enumerate(LAMPS_)]; k = [(p, v, kind) for p, v, kind in k if v > 0]
        if k: a = filled(a, cam, [lifted(quad((p[0], p[1], p[2] - 0.02), 0.6 if kind == 'panel-light' else 0.26), gap) for p, _, kind in k], (1.0, 0.86, 0.62), [1.9 * v for _, v, _ in k]); a = RUN.flash(a, cam, [(lifted(np.array(p), gap), 0.55 * v) for p, v, _ in k], (1.0, 0.80, 0.48), 0.20)
    return a


# where whoever is looking stands: from the street, up and round it as its floors come apart, and back
STREET = 186.0                                   # the street's camera goes on by itself: its frame at the time the lights are seen from outside
def street_f(t): return STREET + (t - Z.OUTSIDE) * 27
@lru_cache(None)
def GLASS():
    def eye(t): p, r, f = P('work-on').pose(street_f(t)); return (*p, *(p - r[:, 2] * 26), f)
    return Way([(11.05, eye(11.05)), (12.7, (-11.0, 26.0, 15.0, 21.4, 0.3, 7.4, 1175)), (14.6, (-15.5, 24.5, 18.5, 21.1, 2.4, 7.8, 1130)), (15.75, (-18.0, 22.5, 16.5, 20.2, 2.6, 4.8, 1215)), (16.8, (-20.0, 21.0, 15.6, 19.6, 2.6, 4.2, 1250))], loose=True, start=speed(eye, 11.05))
def glass_cam(t):
    if t <= 11.05: return P('work-on').pose(street_f(t))
    return cam_(GLASS()(t))
gap_ = Way([(Z.PART[0] - 0.1, 0.0), (Z.PART[1] + 0.05, 5.3), (13.8, 5.2), (Z.JOIN[0], 5.2), (Z.JOIN[1], 0.0)])
def tag(c, x, y, s, u, a=1.0, size=30, col=AMBER, ink=(26, 18, 3), up=46, dx=0.0):
    """A name on a line that comes up out of its place."""
    if u <= 0 or a <= 0: return
    e = out(u, 3); k = smooth(u * 2.2) * a; c.drawLine(x, y, x + dx * e, y - up * e, skia.Paint(AntiAlias=True, StrokeWidth=2.6, Color4f=rgb(col, 0.9 * k))); x += dx * e; w = width(s, size, 'SemiBold') + size * 1.15; h = size * 1.62; yy = y - up * e - h / 2
    c.drawRRect(rr(x - w / 2, yy - h / 2 + 3, w, h, h / 2), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0, 0, 0, 0.4 * k), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 9))); c.drawRRect(rr(x - w / 2, yy - h / 2, w, h, h / 2), skia.Paint(AntiAlias=True, Color4f=rgb(col, k))); text(c, s, x, yy + size * 0.35, size, 'SemiBold', ink, k, 'c', -0.01)
W5 = [Words('This is your *building.*', 92, 250, at['b5'][0], Z.GATHER[0] + 0.25, 84, at=w_('b5', 0, 1, 2, 3), shadow=0.9), Words('Every *board.*', 92, 400, at['b5'][4], Z.GATHER[0] + 0.25, 84, at=w_('b5', 4, 5), shadow=0.9), Words('Every *circuit.*', 92, 500, at['b5'][6], Z.GATHER[0] + 0.25, 84, at=w_('b5', 6, 7), shadow=0.9), Words('Every *light.*', 92, 600, at['b5'][8], Z.GATHER[0] + 0.25, 84, at=w_('b5', 8, 9), shadow=0.9), Words('In *one place.*', 92, 750, at['b5'][10], Z.GATHER[0] + 0.25, 84, at=w_('b5', 10, 11, 12), shadow=0.9)]
NIGHT = np.array([0.0040, 0.0070, 0.0150], np.float32)
@lru_cache(2)
def dark_(): x, y = grid(); d = np.hypot((x - 1230) / 900, (y - 560) / 620); return (NIGHT * 0.45 + np.array([0.010, 0.022, 0.055], np.float32) * np.exp(-d ** 2 * 1.3)[..., None]).astype(np.float32)
def apart(t):
    """The building by itself, from the lights coming on, seen from the street, to the whole of it apart in the air and back together; and its boards: where, and how much of each."""
    cam = glass_cam(t); g = gap_(t); out_ = smooth(ramp(t, 10.75, 11.75)); a = dark_() * out_
    if out_ < 1: b, z, _ = P('work-on').frame(street_f(t)); a = a + b * (1 - out_) ** 1.6
    a = a.copy(); up = -0.2 + 11.4 * inout(ramp(t, *Z.TRACE)) + 20 * ramp(t, Z.TRACE[1] - 0.1, Z.TRACE[1] + 0.4) ** 2; keep = 0.30 + 0.70 * smooth(ramp(t, 10.8, 11.6)); full = 1 - 0.35 * smooth(ramp(t, Z.CIRCUITS, Z.CIRCUITS + 0.5))
    v = lambda i, p: smooth(ramp(t, (t0 := Z.LAMPS + 0.012 * (24 - p[0]) + 0.05 * round(p[2] / 3.4)) - 0.04, t0 + 0.06)) * (0.85 + 2.2 * math.exp(-max(0, t - t0) * 6))
    a = building(a, cam, g, up, None, keep * full, out_, 0, 1.7, max(0.0, (t - Z.CIRCUITS) * 95), t, v if t > Z.LAMPS - 0.05 else None, out_)
    # its boards
    pts = [lifted(np.array(p), g) for _, p in BOARDS_]; k = [ramp(t, Z.BOARDS - 0.12 + i * 0.07, Z.BOARDS + 0.3 + i * 0.07) for i in range(4)]; a = RUN.flash(a, cam, [(p, smooth(u * 6) * (3.0 + 14 * math.exp(-u * 5))) for p, u in zip(pts, k)], (1.0, 0.62, 0.20), 0.24)
    return under(tone(a, 1.55, 1.08, (1, 1, 1), 0.20), 0.55 * (1 - out_)), cam, pts, k
def opened(t, n):
    a, cam, pts, k = apart(t); p = Page(finish(a, n, 1.0, 0.24)); c = p.c; q, z = seen(np.array(pts), cam, W, H); off = 1 - smooth(ramp(t, 14.9, 15.2))
    for (name, _), (x, y), u in zip(BOARDS_, q, k): tag(c, x, y - 8, name, u, off, 29, up={'Main panel': 58, 'DB-G': 44}.get(name, 34), dx={'Main panel': 118, 'DB-G': -52}.get(name, 0))
    for q_ in W5: q_.draw(c, t)
    return p.done()


# ───────── 1. the street, and somebody in there with a torch ─────────
GLASS_ = [np.array([(x, -0.06, 3.76), (x + 2.5, -0.06, 3.76), (x + 2.5, -0.06, 5.94), (x, -0.06, 5.94)]) for x in np.arange(0.25, 22, 3.0)]
def behind_glass(name, k, cam):
    """The front windows of the first floor as they are in another picture, brought to this camera by the plane they are in; and where they are."""
    A, _ = P(name).key(k); ca = P(name).pose(k); q = np.array([(0.0, 0.0, 3.4), (24.0, 0.0, 3.4), (24.0, 0.0, 6.2), (0.0, 0.0, 6.2)]); a, _ = seen(q, ca, W, H); b, _ = seen(q, cam, W, H); M = cv2.getPerspectiveTransform(a.astype(np.float32), b.astype(np.float32)); o = cv2.warpPerspective(A, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); m = np.zeros((H, W), np.float32)
    for g in GLASS_: p, z = seen(g, cam, W, H); (z > 0.5).all() and cv2.fillPoly(m, [(p * 16).astype(np.int32)], 1.0, cv2.LINE_AA, 4)
    return np.maximum(o, 0), m
def beam(x, y, r):
    """A torch's round of light: hot in the middle, a faint rim, and a little spilt round it."""
    X, Y = grid(); d = np.hypot(X - x, Y - y) / r; return 1.35 * np.exp(-(d / 0.42) ** 2) + 0.52 * np.exp(-(d / 0.92) ** 2.6) + 0.05 * np.exp(-((d - 0.92) / 0.17) ** 2) + 0.17 * np.exp(-(d / 2.4) ** 2)
TORCH = np.array([0.90, 0.97, 1.06], np.float32)
W1 = Words('Which *breaker* feeds this?', 92, 962, at['b1'][0], 2.45, 96, at=at['b1'], shadow=0.9)
WHO = Way([(-0.4, (22.6, 4.9)), (0.7, (20.0, 5.35)), (1.5, (16.6, 4.75)), (2.2, (13.6, 5.3)), (3.1, (9.4, 4.8))], loose=True)
def street(t, n):
    """Somebody is in there in the dark, with a torch, looking for the board."""
    a, z, cam = P('work-off').frame(t * 30); a = a.copy(); on_, m = behind_glass('work-on', 186, cam); x, h = WHO(t); x += 0.14 * math.sin(t * 7.1); h += 0.07 * math.sin(t * 8.7 + 1)
    (q, s), (d, _) = seen(np.array([[x, -0.3, h], [x + 0.9, -0.3, 4.75]]), cam, W, H); X, Y = grid(); R = 1.02 / d * cam[2]; b = beam(q[0], q[1], R); wash = 0.10 * np.exp(-((X - q[0]) / (R * 2.6)) ** 2)
    a = a + np.minimum(on_, 1.4) * (m * (b * 2.4 + wash * 1.3))[..., None].astype(np.float32) * TORCH; f = max(0.0, math.sin(t * 2.7 - 0.5)) ** 8; hand = np.zeros((H, W, 3), np.float32); hand = RUN.flash(hand, cam, [((x + 0.9, -0.3, 4.75), 3.2 + 26.0 * f)], (0.86, 0.94, 1.0), 0.045); a = a + hand * m[..., None]
    if f > 0.02: e = np.exp(-(np.abs(Y - s[1]) / 2.2) - np.abs(X - s[0]) / 150) + 0.25 * np.exp(-((X - s[0]) ** 2 + (Y - s[1]) ** 2) / (2 * 46.0 ** 2)); a = a + (e * f * 0.75)[..., None].astype(np.float32) * np.array([0.72, 0.86, 1.0], np.float32)
    a = tone(a, 1.6, 1.08, (1, 1, 1), 0.16); a = under(a, 0.62); p = Page(finish(a, n, 1.4, 0.30)); W1.draw(p.c, t); return p.done()


# ───────── 2. in the dark; and the lights come on ─────────
W2 = [Words('When was it last *tested?*', 92, 962, at['b2'][0], at['b3'][0] - 0.30, 96, at=at['b2'], shadow=0.9), Words("Where's the *certificate?*", 92, 962, at['b3'][0], at['b4'][0] - 0.30, 96, at=at['b3'], shadow=0.9), Words("You *shouldn't* have to ask.", 92, 962, at['b4'][0], 9.6, 96, at=at['b4'], shadow=0.9)]
SEEK = Way([(2.6, (1500, 640, 200)), (3.3, (1180, 610, 205)), (4.1, (760, 600, 195)), (4.9, (560, 520, 200)), (5.5, (900, 700, 215)), (6.2, (1330, 640, 205)), (6.9, (1010, 470, 200)), (7.6, (930, 330, 190)), (8.3, (965, 250, 180)), (9.3, (970, 235, 180))], loose=True)
ROWS_X = [22.5 - 3 * i for i in range(8)]
def rows_on(w, t):
    """How much of the light of the whole room each place has yet, with only some of its rows on."""
    x = w[..., 0]; tot = np.zeros(x.shape, np.float32); on_ = np.zeros(x.shape, np.float32); mine = np.zeros(x.shape, np.float32)
    for x0, t0 in zip(ROWS_X, Z.ROWS):
        k = 1 / (3.4 + (x - x0) ** 2) ** 1.2; tot += k
        if t >= t0: u = t - t0; g = smooth(u / 0.11) * (1 + 0.35 * math.exp(-u * 6)); on_ += k * g; mine += (np.abs(x - x0) < 1.5) * g
    return on_ / tot, mine
def inside_f(t): return (t - Z.IN + 0.2) * 30 * 0.8
def within(t, n):
    f = inside_f(t); a, z, cam = P('work-in-off').frame(f); a = a.copy()
    b, _, _ = P('work-in-on').frame(f); torch = 1 - smooth(ramp(t, Z.LIGHTS + 0.05, Z.LIGHTS + 0.45)); spot = 0
    if torch > 0: x, y, r_ = SEEK(t); x += 9 * math.sin(t * 5.1) + 5 * math.sin(t * 9.3); y += 7 * math.sin(t * 6.3 + 1) + 4 * math.sin(t * 10.1); spot = np.minimum(b, 0.55) * (beam(x, y, r_) * 1.25 * torch)[..., None].astype(np.float32) * TORCH
    if t < Z.LIGHTS: a = a + spot
    else: w = where(z, cam); own = np.clip((b.max(-1) - 0.8) / 0.4, 0, 1) * (w[..., 2] > 6.0); ks, kh = rows_on(w, t); ks = ks[..., None].astype(np.float32); kh = kh[..., None].astype(np.float32); own = own[..., None].astype(np.float32); c_ = a * (1 - np.minimum(ks, 1)) + (b * (1 - own) + np.minimum(b, 0.42) * own) * ks; a = c_ * (1 - own * np.minimum(kh, 1)) + b * own * kh + spot
    a = tone(a, 1.6, 1.06, (1, 1, 1), 0.16); a = under(a, 0.66); p = Page(finish(a, n, 1.4, 0.26)); [q.draw(p.c, t) for q in W2]; return p.done()


# ───────── 4. type it, and be there ─────────
FIND = Take('work-find', [(Z.PHONE - 0.2, 2), (Z.TYPE, 11), (Z.TYPE + 0.8, 34), (Z.TAP - 0.12, 51), (Z.TAP, 54), (Z.THERE - 0.03, 56), (Z.THERE, 57), (Z.THERE + 4.16, 57 + 125)])
RISER = json.load(open(f'{S}/paths/riser.json'))['frames']
BOX = (12.2, 57, 325.8, 42)
HOLD = Way([(Z.PHONE, (*aim(175, 78, 1250, 330, 860), 4, -13, 0.5)), (Z.TYPE + 0.2, (*aim(175, 78, 1262, 322, 880), 2, -8, 0.2)), (Z.TAP + 0.02, (*aim(195, 160, 1270, 430, 900), 0.5, -3, 0)), (Z.THERE, (RISER[0]['cx'], RISER[0]['cy'], RISER[0]['wide'], 0, 0, 0))], stop=(*((RISER[1][q] - RISER[0][q]) * 30 for q in ('cx', 'cy', 'wide')), 0, 0, 0))
def held(t):
    if t < Z.THERE: return HOLD(t)
    k = clamp((t - Z.THERE) * 30, 0, len(RISER) - 1); i = min(int(k), len(RISER) - 2); u = k - i; return tuple(mix(RISER[i][q], RISER[i + 1][q], u) for q in ('cx', 'cy', 'wide')) + (0, 0, 0)
W6 = [Words("Type what you're|*looking for…*", 92, 470, at['b6'][0], at['b6'][5] - 0.20, 92, go=0.2, at=w_('b6', 0, 1, 2, 3, 4), shadow=0.9), Words("and you're *standing*|in front of it.", 92, 440, at['b6'][5], 22.5, 92, at=w_('b6', *range(5, 12)), shadow=0.95)]
def flat_(m, q): return np.array([(p.x(), p.y()) for p in m.mapPoints([skia.Point(float(x), float(y)) for x, y in q])])
@lru_cache(1)
def gather_():
    """Where each piece of the building goes to: its own bit of the edge of the box that is typed in."""
    cam = glass_cam(Z.GATHER[0]); a, _ = seen(ALL_Q[:, 0], cam, W, H); b, _ = seen(ALL_Q[:, 1], cam, W, H); mid_ = (a + b) / 2; c0 = np.array([mid_[:, 0].mean(), mid_[:, 1].mean()]); ang = np.arctan2(mid_[:, 1] - c0[1], mid_[:, 0] - c0[0]); n = len(ang); pos = np.empty(n); pos[np.argsort(ang)] = np.arange(n) / n
    pm = skia.PathMeasure(skia.Path.RRect(rr(BOX[0] - 195, BOX[1] + 47 - 422, BOX[2], BOX[3], 11)), True); L = pm.getLength(); on_ = lambda v: np.array([(p.x(), p.y()) for p in (pm.getPosTan(float((k % 1.0) * L))[0] for k in v)]); return a, b, on_(pos + 0.55), on_(pos + 0.55 + 1.7 / n), np.random.default_rng(3).uniform(0, 1, n)
def find(t, n):
    """All of it goes into the box that is typed in; what is typed is found; and there it is, as if standing in front of it."""
    hold = held(t); there = t >= Z.THERE; u_ = ramp(t, Z.THERE + 0.02, Z.THERE + 0.86); stage_ = smooth(ramp(t, Z.GATHER[0] + 0.1, Z.GATHER[1] + 0.2)); a = None
    if u_ < 1:
        a = dark_() * 1.0
        if t < Z.GATHER[1] + 0.12:
            A, B, A2, B2, r_ = gather_(); m = matrix(hold[0], hold[1], hold[2] / 390, hold[3:])(0); A2, B2 = flat_(m, A2), flat_(m, B2); k = inout(np.clip((t - Z.GATHER[0] - r_ * 0.22) / (Z.GATHER[1] - Z.GATHER[0] - 0.22), 0, 1)) if False else np.clip((t - Z.GATHER[0] - r_ * 0.24) / (Z.GATHER[1] - Z.GATHER[0] - 0.24), 0, 1); k = (k * k * (3 - 2 * k))[:, None]; bend = np.sin(np.pi * k) * np.array([[60.0, -90.0]]) * (r_[:, None] - 0.3)
            p0, p1 = A + (A2 - A) * k + bend, B + (B2 - B) * k + bend; v = ALL_V * (1 - 0.55 * k[:, 0]) * (1 - smooth(ramp(t, Z.GATHER[1] - 0.05, Z.GATHER[1] + 0.12))); col = STEEL * (1 - k) + GOLD * k * 1.5; w_0 = np.full(len(v), 1.15); a = glowlines(a.copy(), np.concatenate([p0, p1, w_0[:, None], w_0[:, None]], 1), col * v[:, None], 1.0, 6.0); g = 1 - smooth(ramp(t, Z.GATHER[0], Z.GATHER[0] + 0.35))
            if g > 0:
                cam = glass_cam(t); a = lines3(a, cam, GRID, GRID_V * g, STEEL * [0.8, 0.9, 1.0], 0.012, 0.8, 0.8); a = filled(a, cam, [q for _, q, _ in ROOMS_], (0.10, 0.20, 0.42), [0.07 * g] * len(ROOMS_)); RUN.light(a, cam, 1e3, t, 1.1 * g * g, 0.016, 1.05, 7.0, 2.4, 0.55, None, None, 0.75, 9.0, 8.0); a = RUN.flash(a, cam, [(p, 0.5 * g) for _, p in LAMPS_], (1.0, 0.80, 0.48), 0.20)
            a = tone(a, 1.55, 1.08, (1, 1, 1), 0.20)
        else: a = tone(a, 1.55, 1.08, (1, 1, 1), 0.20)
        k = smooth(ramp(t, Z.GATHER[0], Z.GATHER[0] + 0.3))      # it is let go of, and not dropped
        if k < 1: a = over_(apart(t)[0], a, k)
    if there:
        f = clamp((t - Z.THERE) * 30, 0, 180) * 0.62; b, z, cam = P('work-riser').frame(f); b = tone(b, 1.6, 1.06, (1, 1, 1), 0.12)
        if u_ < 1:
            x, y = grid(); d = np.hypot(x - hold[0], (y - hold[1]) * 1.02); R = 210 + 1700 * inout(u_); m = np.clip((R - d) / 26, 0, 1)[..., None]; e = np.exp(-((d - R) / 7) ** 2) + 0.36 * np.exp(-((d - R) / 46) ** 2); a = a * (1 - m) + b * m; a = streaks(a, AMBER, (e * (1 - u_) ** 0.35)[..., None])
        else: a = b
        a = under_left(a, 0.62 * smooth(ramp(t, Z.THERE, Z.THERE + 0.5)))
    p = Page(finish(a, n, 1.2, 0.26)); c = p.c
    if not there or u_ < 0.35: st = stage_ * (1 - u_ / 0.35 if there else 1); stage(c, t, a=st) if st > 0.02 else None
    al = smooth(ramp(t, Z.PHONE - 0.22, Z.PHONE + 0.22)); tilt = hold[3:]
    if t < Z.DOWN[1] + 0.3: phone(c, FIND, t, *hold[:3], tilt, a=al, glare=0.03, clock='08:42', hand=smooth(ramp(t, 16.6, 16.9)))
    if t < Z.TYPE + 0.3:   # the box itself is there before the phone is
        g = smooth(ramp(t, Z.GATHER[1] - 0.45, Z.GATHER[1])) * (1 - smooth(ramp(t, Z.GATHER[1] + 0.1, Z.GATHER[1] + 0.7)))
        if g > 0.01:
            c.save(); c.concat(matrix(hold[0], hold[1], hold[2] / 390, tilt)(0)); q = rr(BOX[0] - 195, BOX[1] + 47 - 422, BOX[2], BOX[3], 11)
            c.drawRRect(q, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=5, Color4f=rgb(AMBER, 0.5 * g), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 5))); c.drawRRect(q, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=1.8, Color4f=rgb((255, 214, 130), g))); c.restore()
    for q in W5 + W6: q.draw(c, t)
    return p.done()
def under_left(a, k=0.5, x1=1150):
    x = np.arange(W, dtype=np.float32)[None, :, None]; return a * (1 - k * np.clip(1 - x / x1, 0, 1) ** 0.8)


# ───────── 5. every asset, and its own record ─────────
ASSET_ = [(s['kind'], (s['at'][0], -s['at'][2], s['at'][1])) for s in _G['spots'] if s['is'] == 'asset' and s['kind'] != 'ahu'] + [(s['kind'], (s['at'][0], -s['at'][2], s['at'][1])) for s in _G['spots'] if s['is'] == 'point' and s['kind'] in ('emergency-light', 'exit-sign', 'air-con', 'data-cabinet', 'water-heater', 'cctv')] + [('board', p) for _, p in BOARDS_]
AHU = np.array([18.85, -12.2, 1.05]); PANEL = np.array([9.0, -1.4, 1.5])
def ahu_lines(t):
    """The air handling unit in the plant room, as light: its case on legs, the fan going round, its door, and the ducts up to the ceiling."""
    x0, x1, xm, y0, y1, z0, z1 = 17.75, 19.95, 18.95, -12.7, -11.7, 0.22, 1.86; o = []
    def box(a, b, c, d, e, f): q = [(x, y, z) for x in (a, b) for y in (c, d) for z in (e, f)]; [o.append((q[i], q[k])) for i in range(8) for k in range(i + 1, 8) if sum(abs(u - v) > 1e-6 for u, v in zip(q[i], q[k])) == 1]
    box(x0, x1, y0, y1, z0, z1); box(x0, xm, y0, y1, z0, z1); [o.append(((x, y, 0), (x, y, z0))) for x in (x0 + 0.1, x1 - 0.1) for y in (y0 + 0.1, y1 - 0.1)]; box(18.0, 18.7, -12.5, -11.95, z1, 3.0); box(19.2, 19.75, -12.5, -11.95, z1, 3.0)
    f = lambda R, a, cx=(xm + x1) / 2, cz=1.04: (cx + R * math.cos(a), y1 + 0.01, cz + R * math.sin(a))
    for R in (0.42, 0.40, 0.12): o += [(f(R, i / 32 * math.tau), f(R, (i + 1) / 32 * math.tau)) for i in range(32)]
    for i in range(7): a = i / 7 * math.tau + t * 5.2; o += [(f(0.12, a), f(0.26, a + 0.20)), (f(0.26, a + 0.20), f(0.40, a + 0.28))]
    o += [((x, y1 + 0.01, z0 + 0.12), (x, y1 + 0.01, z1 - 0.12)) for x in (x0 + 0.12, xm - 0.12)] + [((x0 + 0.12, y1 + 0.01, z), (xm - 0.12, y1 + 0.01, z)) for z in (z0 + 0.12, z1 - 0.12)] + [((x0 + 0.26, y1 + 0.01, 1.12 + 0.075 * i), (xm - 0.26, y1 + 0.01, 1.12 + 0.075 * i)) for i in range(7)] + [((xm - 0.20, y1 + 0.03, 0.92), (xm - 0.20, y1 + 0.03, 0.74))]
    return np.array(o, np.float64)
FAR5, IN5, ON5, BACK5, OFF5 = (-10.5, 24.0, 14.8, 17.8, -3.8, 4.1, 1330), (15.4, -4.7, 3.05, 19.85, -12.2, 2.30, 1170), (16.6, -5.1, 2.80, 19.80, -12.2, 2.26, 1190), (33.0, 25.0, 14.2, 11.2, -4.4, 1.0, 1290), (35.2, 23.0, 13.2, 11.0, -4.4, 1.0, 1300)
def GO5(t):
    """In from the street to the one thing in the plant room; there for as long as it is spoken of; and out again to all of it."""
    lin = lambda a, b, u: tuple(mix(p, q, u) for p, q in zip(a, b))
    ease = lambda u: u * u * u * (u * (6 * u - 15) + 10); far, by, back_ = lin((-12.8, 25.3, 16.2, 17.7, -3.1, 4.4, 1330), FAR5, ramp(t, 22.8, 25.2)), lin(IN5, ON5, ramp(t, 24.0, 30.0)), lin(BACK5, OFF5, ramp(t, 28.4, 31.5)); e = ease(ramp(t, 23.25, 25.2))
    return lin(tuple(mix(p, q, k) for p, q, k in zip(far, by, (e, e, e ** 1.15, e ** 0.8, e ** 0.8, e ** 0.8, e))), back_, ease(ramp(t, 28.4, 30.15)))
REC = Take('work-asset', [(0, 100)]); LIST = Take('work-asset', [(0, 260)]); RECORD = (281, 340, 1838, 812); ROW = dict(what=253, when=452, due=551)
W7 = [Words('Every *asset*|carries its|own *record.*', 92, 222, at['b7'][0], 28.68, 88, at=w_('b7', 0, 1, 2, 3, 4, 5), shadow=0.95)] + [Words(s, 92, y, t0, 28.68, 60, 'SemiBold', at=ts, shadow=0.95) for s, y, t0, ts in (('*What* it is.', 610, at['b7'][6], w_('b7', 6, 7, 8)), ('*When* it went in.', 696, at['b7'][9], w_('b7', 9, 10, 11, 12)), ("When it's next *due.*", 782, at['b7'][13], w_('b7', 13, 14, 15, 16)))]
W8 = [Words('So *nothing* creeps up on you.', 92, 978, at['b8'][0], 30.75, 88, at=at['b8'], shadow=0.95)]
def row_(c, y, u, x0=37, x1=937, h=50):
    """One line of the record, lit as it is spoken of."""
    if u <= 0: return
    e = out(u, 3); w = (x1 - x0 + 30) * e; q = rr(x0 - 15, y - h / 2, w, h, 12); c.drawRRect(q, skia.Paint(AntiAlias=True, Color4f=rgb(AMBER, 0.20))); c.drawRRect(q, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=2.6, Color4f=rgb(AMBER, 0.95)))
    if u < 1: c.drawRRect(q, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=12, Color4f=rgb(AMBER, 0.5 * (1 - u)), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 8)))
def led(c, x0, y0, x1, y1, u, a=1.0, col=AMBER):
    """A line of light from a thing to what is said about it."""
    if u <= 0 or a <= 0: return
    xm = x0 + (x1 - x0) * 0.42; lines_on(c, [(x0, y0), (xm, y1), (x1, y1)], a, 3.2, col, close=False, u=out(u, 3)); dot(c, x0, y0, 7, a, col, ring=min(1.0, u))
def assets(t, n):
    cam = cam_(GO5(t)); near_ = smooth(ramp(t, 24.2, 25.0)) * (1 - smooth(ramp(t, 28.75, 29.7))); a = dark_() * 1.0; s0 = ALL_S == 0
    q = ALL_Q; z = seen(q.mean(1), cam, W, H)[1]; v = ALL_V * np.where(s0, 1 - 0.45 * near_, 1 - 0.93 * near_) * np.clip((z - 1.6) / 3.0, 0, 1); a = lines3(a, cam, GRID, GRID_V * (1 - 0.5 * near_) * np.clip((seen(GRID.mean(1), cam, W, H)[1] - 2) / 5, 0, 1), STEEL * [0.8, 0.9, 1.0], 0.012, 0.8, 0.8); a = filled(a, cam, [r_ for _, r_, _ in ROOMS_], (0.10, 0.20, 0.42), [0.085 * (1 if st == 0 else 1 - near_) for st, _, _ in ROOMS_]); a = lines3(a, cam, q, v * 0.72, STEEL, 0.018, 1.0, 0.95)
    # what is there to look after: each a point of light
    turn = lambda p: ramp(t, 29.12 + 0.028 * np.linalg.norm(np.array(p) - AHU), 29.34 + 0.028 * np.linalg.norm(np.array(p) - AHU)); it, gr = [], []; big = mix(0.15, 0.055, near_)
    for i, (kind, p) in enumerate(ASSET_):
        u = t - (23.72 + 0.016 * (24 - p[0]) + 0.05 * (p[2] / 3.4))
        if u <= 0: continue
        g = turn(p); k = smooth(u / 0.1) * (0.9 + 5 * math.exp(-u * 6)) * (1 - 0.62 * near_ * (np.linalg.norm(np.array(p) - AHU) > 6)); it.append((p, k * (1 - g))); gr.append((p, (1.1 + 7 * math.exp(-max(0, g * 0.22 / 0.22) * 5) * (0 < g < 1)) * g))
    a = RUN.flash(a, cam, it, (1.0, 0.62, 0.20), big); a = RUN.flash(a, cam, gr, (0.10, 0.95, 0.42), 0.15)
    wake = smooth(ramp(t, 24.3, 25.0)); hot = smooth(ramp(t, 24.9, 25.2)) * (1 - 0.0); far_ = smooth(ramp(t, 29.0, 29.8)); U = ahu_lines(t); a = lines3(a, cam, U, np.full(len(U), 1.15 * max(wake, 0.0)), STEEL * (1 - hot * 0.85) + GOLD * hot * 1.35, 0.012, 1.0, 0.95); beat_ = 0.5 + 0.5 * math.cos((t - 29.2) * math.tau * 1.8 / 2)
    if t > 28.9: a = RUN.flash(a, cam, [(AHU, 7.0 * far_ * (0.75 + 0.25 * beat_)), (PANEL, 7.0 * far_ * (0.75 + 0.25 * beat_))], (1.0, 0.56, 0.12), 0.20)
    elif t > 23.7: a = RUN.flash(a, cam, [(PANEL, 0.9 * (1 - near_) * smooth(ramp(t, 23.7, 23.95)))], (1.0, 0.62, 0.20), 0.15)
    a = tone(a, 1.55, 1.08, (1, 1, 1), 0.20); a = under(a, 0.5 * far_, 760, 260); p = Page(finish(a, n, 1.0, 0.24)); c = p.c
    # its record
    fold_ = ramp(t, 28.62, 29.05); u = ramp(t, Z.CARD, Z.CARD + 0.6)
    if t > Z.CARD - 0.12 and fold_ < 1:
        (h,), _ = seen(np.array([[19.0, -11.7, 1.86]]), cam, W, H); e = spring(u, 1.25) if u < 1 else 1.0; k = 1 - inout(fold_); s = 0.555 * (0.55 + 0.45 * e) * (0.72 + 0.28 * k); cw, ch = RECORD[2] * s, RECORD[3] * s; x0, y1 = 848, 566; led(c, h[0], h[1] - 4, h[0] - 90, y1 - 30, ramp(t, Z.CARD - 0.12, Z.CARD + 0.2), 1 - fold_)
        def rows(c): row_(c, ROW['what'], ramp(t, Z.WHAT, Z.WHAT + 0.4)); row_(c, ROW['when'], ramp(t, Z.WHEN, Z.WHEN + 0.4)); row_(c, ROW['due'], ramp(t, Z.DUE, Z.DUE + 0.4))
        if u > 0: card(c, shot('work-asset', 100), RECORD, x0 + cw / 2 * (1 - 0.0) + (1 - k) * 120, y1 - ch / 2 + (1 - k) * 80, s, (2.0, -9 + 5 * ramp(t, 24.8, 28.6), 0), smooth(u * 2.4) * k, 40, rows, 1.0, 0.25)
    if t > 29.25:
        for i, (at_, x, src, t0) in enumerate(((AHU, 1500, (168, 360, 717, 274), 29.66), (PANEL, 1500, (909, 360, 718, 274), 29.96))):
            u = ramp(t, t0, t0 + 0.5)
            if u <= 0: continue
            (h,), _ = seen(np.array([at_]), cam, W, H); e = spring(u, 1.4); y = 236 + i * 262; s = 0.80 * (0.7 + 0.3 * e); led(c, h[0], h[1], x - 717 * s / 2 + 8, y, ramp(t, t0 - 0.12, t0 + 0.2)); card(c, shot('work-asset', 260), src, x, y, s, (0, 0, 0), smooth(u * 2.4), 26, None, 1.0, 0.0); c.drawRRect(rr(x - 717 * s / 2, y - 137 * s, 717 * s, 274 * s, 26 * s), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=3, Color4f=rgb(AMBER, 0.9 * smooth(u * 2))))
    for q_ in W7 + W8: q_.draw(c, t)
    return p.done()


# ───────── 6. one of the lights is out: point at it, say so, pick a day ─────────
class Held(Take):
    """While the tablet is held up to the room, what is on it goes by at the one pace, and with it the room."""
    def n(self, t): return max(0.0, (t - Z.RISE) * Z.PACE) if t < Z.AWAY else super().n(t)
FA = Held('work-fault', Z.SAYS); FROOM = json.load(open(f'{S}/paths/fault.json')); FFR = FROOM['frames']; DEAD = np.array([10.5, -4.0, 6.38])
NEAR6 = Way([(Z.AWAY, (FFR[57]['cx'], FFR[57]['cy'], FFR[57]['wide'], 0, 0, 0)), (34.55, (1060, 470, 1330, 1.5, -5, 0)), (35.3, (1030, 455, 1390, 1.0, -3, 0)), (36.7, (1000, 440, 1430, 0.5, 1.5, 0)), (38.3, (985, 435, 1450, 0.5, 3, 0))], start=(*((FFR[57][q] - FFR[56][q]) * Z.PACE for q in ('cx', 'cy', 'wide')), 0, 0, 0))
def tab6(t):
    if t >= Z.AWAY: return NEAR6(t)
    k = FA.n(t); i = min(int(k), len(FFR) - 2); u = k - i; return tuple(mix(FFR[i][q], FFR[i + 1][q], u) for q in ('cx', 'cy', 'wide')) + (0, 0, 0)
def room6(t):
    """The room goes by at the pace of what is on the tablet, so that the two keep together."""
    v = Z.PACE; d = Z.RISE - t; u = t - Z.AWAY
    return 100 - v * d + 9.3 * d * d if d > 0 else 100 + FA.n(t) if u < 0 else 157 + 7 * u + (v - 7) * 0.3 * (1 - math.exp(-u / 0.3))
W9 = [Words("Something's *failed?*", 92, 978, at['b9'][0], at['b9'][2] - 0.20, 96, go=0.2, at=w_('b9', 0, 1), shadow=0.95), Words('*Point* to it,', 92, 978, at['b9'][2], at['b9'][5] - 0.20, 96, go=0.2, at=w_('b9', 2, 3, 4), shadow=0.95), Words("*say* what's wrong,", 92, 978, at['b9'][5], at['b9'][8] - 0.20, 96, go=0.2, at=w_('b9', 5, 6, 7), shadow=0.95), Words('and *choose a day* that keeps you *open.*', 92, 978, at['b9'][8], 37.4, 88, at=w_('b9', *range(8, 16)), shadow=0.95)]
def corners(c, x, y, r_, u, a=1.0, col=AMBER):
    if u <= 0 or a <= 0: return
    e = spring(u, 1.8); R = r_ * (1.9 - 0.9 * e); a = a * smooth(u * 3); s = skia.Path(); l = R * 0.42
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): s.moveTo(x + sx * R, y + sy * (R * 0.62 - l * 0.8)); s.lineTo(x + sx * R, y + sy * R * 0.62); s.lineTo(x + sx * (R - l), y + sy * R * 0.62)
    for w1, al, bl in ((13, 0.35, 8), (4.6, 1.0, 0)):
        pt = skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=w1, StrokeCap=skia.Paint.kRound_Cap, StrokeJoin=skia.Paint.kRound_Join, Color4f=rgb(col, al * a)); bl and pt.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, bl)); c.drawPath(s, pt)
def fault(t, n):
    a, z, cam = P('work-in-one').frame(room6(t)); on_ = Z.lit(t)
    if on_ > 0: b, _, _ = P('work-in-on').frame(room6(t)); a = a + (b - a) * on_
    a = tone(a, 1.6, 1.06, (1, 1, 1), 0.14); near_ = smooth(ramp(t, Z.AWAY, 34.6)); a = under(a, 0.74, 740, 240)
    if near_ > 0: a = soft(a, 15 * near_) * (1 - 0.52 * near_)
    p = Page(finish(a, n, 1.3, 0.26 + 0.12 * near_)); c = p.c; (q,), _ = seen(np.array([DEAD]), cam, W, H); h = tab6(t)
    if t > Z.RISE: tablet(c, FA, t, h[0], h[1], h[2], h[3:], 1.0, 1.0, None, 0.02, smooth(ramp(t, 33.1, 33.35)))
    corners(c, q[0], q[1], mix(104, 62, inout(ramp(t, 32.62, 33.0))), ramp(t, 31.94, 32.44), 1 - smooth(ramp(t, Z.POINT - 0.02, Z.POINT + 0.16)))   # the same light in the room and on the tablet: the mark stays where it is as the one comes up over the other
    foot(c, 0.90 * smooth(ramp(t, 31.8, 32.3)), 800)
    # sent: said once more, large, by a tick beside the words
    for q_ in W9: q_.draw(c, t)
    v = ramp(t, Z.SENT + 0.12, Z.SENT + 0.62); c = getattr(c, 'real', c)
    if v > 0 and comp.LAYER != 'under':
        e = spring(v, 2.0); x = 92 + width('and choose a day that keeps you open.', 88, 'SemiBold', -0.022) + 92; a_ = 1 - smooth(ramp(t, 37.4, 37.68)); c.save(); c.translate(x, 948); c.scale(e, e); c.drawCircle(0, 0, 44, skia.Paint(AntiAlias=True, Color4f=rgb(GREEN, 0.4 * a_), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 18))); c.drawCircle(0, 0, 40, skia.Paint(AntiAlias=True, Color4f=rgb(GREEN, a_))); tk = skia.Path(); tk.moveTo(-17, 2); tk.lineTo(-5, 14); tk.lineTo(19, -13); drawn(c, tk, ramp(t, Z.SENT + 0.22, Z.SENT + 0.5), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=9, StrokeCap=skia.Paint.kRound_Cap, StrokeJoin=skia.Paint.kRound_Join, Color4f=rgb((4, 40, 22), a_))); c.restore()
    return p.done()


# ───────── 7. a change: where it goes, what it costs, yes ─────────
QU, YE = Take('work-quote', [(Z.QUOTE - 0.4, 0), (38.75, 8), (39.32, 30), (39.42, 33), (39.65, 38), (41.45, 141), (42.6, 170)]), Take('work-yes', [(40.0, 4), (Z.YES - 0.5, 14), (Z.YES, 32), (Z.YES + 0.10, 35), (43.8, 110)])
QCARD = (368, 213, 1800, 286); TOAST = (831, 1236, 738, 96)
FULL_ = 2082; SEE = Way([(Z.QUOTE - 0.4, (1262, 470, 1060, 5, -19, 0)), (38.9, (1258, 490, 1120, 3.5, -14, 0)), (39.3, (1250, 505, 1160, 2.5, -11, 0)), (40.1, (W / 2 - (633.5 - 600) * FULL_ / 1200, H / 2 - (436.5 - 375) * FULL_ / 1200, FULL_, 0, 0, 0)), (41.4, (W / 2 - (633.5 - 600) * FULL_ / 1200, H / 2 - (436.5 - 375) * FULL_ / 1200, FULL_ * 1.012, 0, 0, 0))])
W10 = [Words('Planning|a *change?*', 92, 470, at['b10'][0], 39.35, 96, at=w_('b10', 0, 1, 2), shadow=0.95), Words('See it *in place,*', 92, 978, at['b10'][3], at['b10'][7] - 0.20, 92, go=0.2, at=w_('b10', 3, 4, 5, 6), shadow=0.95), Words('see the *price,*', 92, 978, at['b10'][7], at['b10'][10] - 0.20, 92, go=0.2, at=w_('b10', 7, 8, 9), shadow=0.95), Words('and say *yes.*', 92, 978, at['b10'][10], 43.05, 92, at=w_('b10', 10, 11, 12), shadow=0.95)]
def quote(t, n):
    p = lay(t, n, 1180, 430); c = p.c; k = smooth(ramp(t, 40.3, 40.8)); hold = SEE(t)
    dim = k; laptop(c, QU, t, hold[0], hold[1], hold[2], hold[3:], 1.0, 1.0 if hold[2] < 1900 else 0.0, None, 0.03 * (1 - ramp(t, 39.4, 39.8)), 1 - smooth(ramp(t, 39.36, 39.5)), base=True)
    if t > 39.4: foot(c, 0.92 * smooth(ramp(t, 39.4, 39.9)), 700)
    p.s.flushAndSubmit()
    if dim > 0: a = p.a[..., :3].astype(np.float32) / 255; b = soft(a, 13 * dim); p = Page(finish(b * (1 - 0.62 * dim) + np.array([0.010, 0.020, 0.045], np.float32) * dim, n, 0.8, 0.2 * dim)); c = p.c
    # the quote itself comes to the front
    u = ramp(t, 40.36, 40.95); done = ramp(t, Z.YES + 0.08, Z.YES + 0.6)
    if u > 0:
        e = spring(u, 1.2); s = 0.86 * (0.80 + 0.20 * e) * (1 - 0.0 * done); x, y = 960, 420 + (1 - e) * 160; off = smooth(ramp(t, Z.YES + 0.10, Z.YES + 0.32))
        def on_card(c):
            if done > 0: c.drawRect(skia.Rect.MakeLTRB(4, 172, 1796, 282), skia.Paint(Color4f=rgb((21, 27, 39), smooth(done * 4))))
            v = ramp(t, Z.PRICE + 0.2, Z.PRICE + 0.65); q = rr(1576, 32, 212, 74, 20)
            if v > 0: c.drawRRect(q, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=5, Color4f=rgb(AMBER, smooth(v * 2)))); c.drawRRect(q, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=20, Color4f=rgb(AMBER, 0.45 * (1 - v)), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 12)))
            fx, fy, down, on_ = YE.finger(t); fx, fy = fx * 2 - QCARD[0], fy * 2 - QCARD[1]
            if t > 40.95:
                for tx, ty, w0 in YE.taps(t):
                    if w0 >= 0: e_ = out(w0, 3); c.drawCircle(tx * 2 - QCARD[0], ty * 2 - QCARD[1], 16 + 74 * e_, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=8 * (1 - 0.6 * w0), Color4f=rgb(AMBER, 0.95 * (1 - w0) ** 1.4)))
                c.save(); c.translate(fx, fy); g = 3.6 * (1 - 0.1 * down); c.scale(g, g); a_ = smooth(ramp(t, 40.95, 41.15)); c.drawPath(arrow(), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(1, 1, 1, a_))); c.drawPath(arrow(), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=1.1, Color4f=skia.Color4f(0.03, 0.04, 0.07, a_))); c.restore()
        hh = mix(QCARD[3], 188, inout(done)); card(c, shot('work-yes', int(min(32, YE.n(t)))), (*QCARD[:3], hh), x, y - 40 * inout(done), s, (4 * (1 - e), 0, 0), smooth(u * 2.4), 24, on_card, 1.0, 0.22)
        if done > 0:   # accepted: a green line round it, a tick, and what the app says
            w_0, h_0 = QCARD[2] * s, hh * s; yy = y - 40 * inout(done); q = rr(x - w_0 / 2, yy - h_0 / 2, w_0, h_0, 24 * s); a_ = smooth(done * 2.5); path = skia.Path.RRect(q)
            for w1, al, bl in ((16, 0.45, 10), (5, 1.0, 0)):
                pt = skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=w1, Color4f=rgb(GREEN, al)); bl and pt.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, bl)); drawn(c, path, inout(done), pt)
            v = ramp(t, Z.YES + 0.22, Z.YES + 0.72)
            if v > 0: e_ = spring(v, 2.0); c.save(); c.translate(x, yy + h_0 / 2); c.scale(e_, e_); c.drawCircle(0, 0, 64, skia.Paint(AntiAlias=True, Color4f=rgb(GREEN, 0.4), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 22))); c.drawCircle(0, 0, 56, skia.Paint(AntiAlias=True, Color4f=rgb(GREEN))); tk = skia.Path(); tk.moveTo(-24, 2); tk.lineTo(-7, 20); tk.lineTo(26, -18); drawn(c, tk, ramp(t, Z.YES + 0.34, Z.YES + 0.62), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=12, StrokeCap=skia.Paint.kRound_Cap, StrokeJoin=skia.Paint.kRound_Join, Color4f=rgb((4, 40, 22)))); c.restore()
            v = ramp(t, Z.YES + 0.42, Z.YES + 0.95)
            if v > 0: e_ = out(v, 4); card(c, shot('work-yes', 100), TOAST, x, yy + h_0 / 2 + 170 + 40 * (1 - e_), 0.92, (0, 0, 0), smooth(v * 2), 24, None, 0.8, 0.0)
    for q in W10: q.draw(c, t)
    return p.done()


# ───────── 8. one of them, or all of them; and what anybody asks to see ─────────
PLACES = [(45, x, 106.0, 327.5) for x in (184, 488, 792)] + [(66, x, 415.5, 328.0) for x in (184, 488, 792)] + [(100, x, 215.5, 328.0) for x in (184, 488, 792)] + [(154, x, 100.5, 310.0) for x in (184, 488, 792)]
SEAT = [0, 3, 4, 2, 7, 8, 5, 9, 6, 10, 1, 11]   # the one that is seen first is in the middle of the wall
WALL = Way([(43.0, (0, 0, 2.06)), (Z.FIFTY - 0.1, (0, 0, 2.16)), (Z.FIFTY + 0.95, (159, 177, 0.985)), (48.4, (159, 177, 0.92))])
W11 = [Words('One *shop,*', 92, 978, at['b11'][0], at['b11'][2] - 0.20, 96, go=0.2, at=w_('b11', 0, 1), shadow=0.95), Words('or *fifty sites.*', 92, 978, at['b11'][2], at['b11'][5] - 0.20, 96, go=0.2, at=w_('b11', 2, 3, 4), shadow=0.95), Words('Ready for the *inspector,*', 92, 978, at['b11'][5], at['b11'][9] - 0.20, 92, go=0.2, at=w_('b11', 5, 6, 7, 8), shadow=0.95), Words('the *insurer,*', 92, 978, at['b11'][9], at['b11'][11] - 0.20, 92, go=0.2, at=w_('b11', 9, 10), shadow=0.95), Words('and *Monday morning.*', 92, 978, at['b11'][11], Z.END_ - 0.12, 96, at=w_('b11', 11, 12, 13), shadow=0.95)]
def pg(i): return pic(f'{S}/pdf/work-pg-{i}.png')
def places(t, n):
    p = lay(t, n, 960, 420, 1.0); c = p.c; X, Y, k = WALL(t); away = inout(ramp(t, Z.READY - 0.05, Z.READY + 0.55)); W0, H0, G = 292, 328, 26
    for i, g in enumerate(SEAT):
        f, x, y, h = PLACES[g]; col, row = i % 6, i // 6; first = i == 2; u = 1.0 if first else ramp(t, Z.FIFTY + 0.02 * (abs(col - 2) + row) , Z.FIFTY + 0.5 + 0.05 * (abs(col - 2) + row))
        if first: u = ramp(t, 43.1, 43.85)
        if u <= 0: continue
        e = spring(u, 1.25) if first else out(u, 3); cx, cy = 960 + ((col - 2) * (W0 + G) - X) * k, 455 + (row * (H0 + G) - Y + (h - H0) / 2) * k; z = 1 - 0.10 * away
        lift_ = (1 - e) * (110 if first else 60); card(c, shot('work-sites', f), (x * 2, y * 2, W0 * 2, h * 2), 960 + (cx - 960) * z, 455 + (cy - 455) * z + lift_, k * z / 2, ((-24 * (1 - e)) if first else 0, 0, 0), smooth(u * 2.2) * (1 - 0.0 * away), 28, None, 0.8, 0.20)
    if away > 0:
        p.s.flushAndSubmit(); a = p.a[..., :3].astype(np.float32) / 255; b = soft(a, 12 * away); p = Page(finish(b * (1 - 0.66 * away) + np.array([0.008, 0.016, 0.036], np.float32) * away, n, 0.8, 0.2 * away)); c = p.c
    foot(c, 0.9, 760)
    for i, (num, x0, t0, tl) in enumerate(((2, 1300, Z.INSURER, (2, -15, 2.2)), (1, 760, Z.READY + 0.05, (2, 12, -1.6)))):
        u = ramp(t, t0, t0 + 0.7)
        if u <= 0: continue
        im = pg(num); e = out(u, 4); s = 830 / im.height(); d = t - t0; card(c, im, (0, 0, im.width(), im.height()), x0 + (1 - e) * (340 if num == 2 else -340) + d * 5, 452 + (1 - e) * 220 - d * 4, s * (1 + 0.012 * d), (tl[0], tl[1] * (1.4 - 0.4 * e), tl[2]), smooth(u * 2.4), 10, None, 1.0, 0.0)
    for q in W11: q.draw(c, t)
    return p.done()


# ───────── 9. morning; and the end ─────────
def dawn_f(t): return clamp((t - Z.MORNING + 0.3) * 23.4, 0, 240)
def morning(t, n):
    a, _, _ = P('work-dawn').frame(dawn_f(t)); a = tone(a, 1.6, 1.06, (1, 1, 1), 0.14); e = smooth(ramp(t, Z.END_ - 0.25, Z.END_ + 0.5))
    a = under(a, 0.62 * (1 - e))
    if e > 0: a = soft(a, 26 * e) * (1 - 0.78 * e * np.array([1.0, 0.97, 0.90], np.float32))
    p = Page(finish(a, n, 1.2, 0.26 + 0.12 * e)); c = p.c; W11[-1].draw(c, t)
    end_card(c, t, Z.END_ + 0.05, 'Know your *building.*', name_at=at['b12'][0], line_at=w_('b12', 2, 3, 4), foot=FOOT_); return p.done()


CUTS = [(0.0, street, None), (Z.IN, within, (0.4, 1)), (Z.OUTSIDE, opened, (0.5, 1)), (Z.GATHER[0], find, None), (Z.ASSETS, assets, (0.7, 1)), (Z.FAULT, fault, (0.5, 1)), (Z.QUOTE, quote, (0.7, 1)), (Z.SITES, places, (0.6, 1)), (Z.MORNING, morning, (0.7, 1))]
def frame(n):
    t = C.now(n); i = max(k for k in range(len(CUTS)) if CUTS[k][0] - (CUTS[k][2][0] / 2 if CUTS[k][2] else 0) <= t); t0, f, how = CUTS[i]
    if how and t < t0 + how[0] / 2:
        u = ramp(t, t0 - how[0] / 2, t0 + how[0] / 2); a = CUTS[i - 1][1](t, n).astype(np.float32) / 255; b = f(t, n).astype(np.float32) / 255; return np.clip(wipe(a, b, u, how[1]) * 255 + 0.5, 0, 255).astype(np.uint8)
    return f(t, n)


if __name__ == '__main__': run('work', frame, LONG)

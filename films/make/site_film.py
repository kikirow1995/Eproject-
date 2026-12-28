# The site developers' film: "Walk it before you build it". A street that is only lines on bare ground; then it is there, and you are in it.
from board import *
import site_said as Z, glob
F = 'site'; LONG = Z.LONG
at = {k: said(F, k, v) for k, v in Z.VOICE.items()}
def w_(i, *n): return [at[i][k] for k in n]
@lru_cache(None)
def P(n): return Plate(n)
GOLD = np.array([1.0, 0.56, 0.12], np.float32)
def foot(c, a=0.85, y0=640): g = skia.GradientShader.MakeLinear([skia.Point(0, y0), skia.Point(0, H)], [skia.Color4f(0.012, 0.02, 0.04, 0).toColor(), skia.Color4f(0.012, 0.02, 0.04, a).toColor()], [0, 0.62]); c.drawRect(skia.Rect.MakeLTRB(0, y0, W, H), skia.Paint(Shader=g))


# ───────── the site as lines ─────────
_L = np.load(f'{S}/geo/site-lines.npz'); PLOTS = _L['plots']
def placed(q, plot):
    x0, y0, r = plot; c, s = math.cos(math.radians(r)), math.sin(math.radians(r)); o = np.array(q, np.float64); X, Y = o[..., 0].copy(), o[..., 1].copy(); o[..., 0] = x0 + c * X - s * Y; o[..., 1] = y0 + s * X + c * Y; return o
def pieces(q, most=0.6):
    """Lines cut into short pieces: (pieces, which line each is of, how far along it)."""
    o, w, d = [], [], []
    for i, (a, b) in enumerate(q):
        n = max(1, int(math.ceil(np.linalg.norm(b - a) / most)))
        for k in range(n): o.append((a + (b - a) * k / n, a + (b - a) * (k + 1) / n)); w.append(i); d.append((k + 0.5) / n)
    return np.array(o), np.array(w), np.array(d)
FLOOR = [np.array(placed(_L['wall'] + [0, 0, 0.03], p)) for p in PLOTS]; FRAME = [np.array(placed(_L['up'], p)) for p in PLOTS]
def road_lines():
    r = []
    for y in (-2.75, 2.75, -4.75, 4.75): r += [((-24, y, 0.05), (57.2, y, 0.05)), ((62.8, y, 0.05), (66, y, 0.05))]
    for x in (57.25, 62.75): r += [((x, -24, 0.05), (x, -2.75, 0.05)), ((x, 2.75, 0.05), (x, 24, 0.05))]
    return np.array(r, np.float64)
ROAD = pieces(road_lines(), 1.6); FLOORS = [pieces(q, 1.2) for q in FLOOR]; FRAMES = [pieces(q, 0.5) for q in FRAME]
def wires(a, cam, q, v, col=GOLD, thick=0.03, least=1.1, power=1.0):
    """Lines in the world added to the picture as light. v: how bright each is."""
    ok = v > 0.01
    if not ok.any(): return a
    q, v = q[ok], v[ok]; p0, z0 = seen(q[:, 0], cam, W, H); p1, z1 = seen(q[:, 1], cam, W, H); k = (z0 > 0.3) & (z1 > 0.3); r0, r1 = np.maximum(thick / np.maximum(z0, 0.1) * cam[2], least), np.maximum(thick / np.maximum(z1, 0.1) * cam[2], least); fade = np.minimum(1, thick / np.maximum(z0, 0.1) * cam[2] / least) ** 0.4
    return glowlines(a, np.concatenate([p0, p1, r0[:, None], r1[:, None]], 1)[k], (np.asarray(col)[None] * (v * fade * power)[:, None])[k], 1.0, 6.5)
def lit(d, u, hot=3.2): return (d < u) * (0.75 + hot * np.exp(-np.clip(u - d, 0, 9) / 0.10))


# ───────── 1. to 3. bare ground; the finished street; every plot, road and lamp post ─────────
POSTS = [(-8.0, -5.2), (6.5, 5.2), (21.0, -5.2), (35.5, 5.2), (50.0, -5.2), (63.6, 5.2)]
def rising(t): return -34 + 128 * (1 - (1 - ramp(t, *Z.RISE)) ** 1.35)
def street(t):
    """The street at a moment, in light, with the camera it is seen by."""
    f = t * 30
    if t < Z.RISE[0]: a, z, cam = P('site-bare').frame(f); a = a.copy()
    else:
        b, zb, cam = P('site-built').frame(f)
        if t < Z.RISE[1]:
            a, za, _ = P('site-bare').frame(f); R = rising(t); wb, wa = where(zb, cam), where(za, cam); db = R - (wb[..., 0] + 2.1 * np.maximum(wb[..., 2], 0)); da = R - wa[..., 0]
            sky = zb > 3000; m = np.where(sky, za > 3000, db > 0)[..., None]; a = np.where(m, b, a).astype(np.float32); wide = 0.10 + 0.008 * np.minimum(zb, 200); e = np.where(sky, 0, np.exp(-(db / wide) ** 2) * 5.0 + 0.55 * np.exp(-(np.maximum(db, 0) / (5 * wide + 0.6)))) * m[..., 0]
            wide = 0.10 + 0.008 * np.minimum(za, 200); e = e + np.where(za > 3000, 0, np.exp(-(da / wide) ** 2) * 2.0 + 0.30 * np.exp(-np.maximum(-da, 0) / 2.2) * (da < 0)) * ~m[..., 0]; a = a + GOLD * e[..., None].astype(np.float32)
        else: a = b.copy()
    if t < Z.RISE[1]:
        R = rising(t) if t > Z.RISE[0] else -99; far = -30 + 110 * out(ramp(t, -0.55, 2.7), 2)
        for i, (q, w, d) in enumerate(FLOORS): x = PLOTS[i][0]; u = ramp(far, x - 8, x + 26) * 1.6 - 0.25 * (w / 24); a = wires(a, cam, q, lit(d, u) * (q[:, 0, 0] > R), power=1.5)
        q, w, d = ROAD; a = wires(a, cam, q, (q[:, 0, 0] < far) * (q[:, 0, 0] > R) * (0.45 + 2.0 * np.exp(-np.clip(far - q[:, 0, 0], 0, 99) / 5)), (0.42, 0.62, 1.0), 0.035, 1.0, 1.0)
        # and the walls that are to come, standing up out of the plan as the light gets near
        if t > 2.3:
            for q, w, d in FRAMES: x = q[:, 0, 0]; v = np.clip(1 - (x - R) / 26, 0, 1) * (x + 2.1 * q[:, 0, 2] > R) * ramp(t, 2.3, 3.2); a = wires(a, cam, q, v * 0.9, thick=0.02, least=1.0)
    if t > Z.ROADS - 0.1:
        q, w, d = ROAD; far = -20 + 95 * inout(ramp(t, Z.ROADS, Z.ROADS + 0.85)); off = 1 - smooth(ramp(t, 9.5, 10.1)); a = wires(a, cam, q, (np.abs(q[:, 0, 1]) < 3.1) * (q[:, 0, 0] < far) * (0.9 + 5 * np.exp(-np.clip(far - q[:, 0, 0], 0, 99) / 4)) * off, GOLD, 0.045, 1.3, 1.5)
    if t > Z.LAMPS[0] - 0.05:
        it = [((x, y * 0.86, 5.80), 0.0 if t < t0 else 2.0 + 9 * math.exp(-(t - t0) * 6)) for (x, y), t0 in zip(POSTS, Z.LAMPS)]; it = [(p, v) for p, v in it if v > 0]
        if it: KSPOT.flash(a, cam, it, (1.0, 0.70, 0.30), 0.16)
    return a, cam
class _Spot: flash = Current.flash
KSPOT = _Spot.__new__(_Spot)
W1 = [Words('Before the first *brick* is laid…', 92, 962, at['d1'][0], Z.RISE[0] + 0.02, 92, at=at['d1'], shadow=0.9), Words('walk through the *finished site.*', 92, 962, at['d2'][0], 6.3, 92, at=at['d2'], shadow=0.9)]
W3 = [Words('Every *plot.*', 92, 962, at['d3'][0], 9.98, 88, at=w_('d3', 0, 1), shadow=0.9), Words('Every *road.*', 660, 962, at['d3'][2], 9.98, 88, at=w_('d3', 2, 3), shadow=0.9), Words('Every *lamp post.*', 1232, 962, at['d3'][4], 9.98, 88, at=w_('d3', 4, 5, 6), shadow=0.9)]
def flag(c, x, y, s, k, name, down):
    """A plot's name on a tag, on a line that comes down to its roof."""
    e = spring(ramp(k, 0, 1), 1.6); a = smooth(k * 2.2); w = width(name, 40, 'SemiBold') + 46
    c.drawLine(x, y + 26 * s, x, y + 26 * s + (down - y - 26 * s) * out(k, 3), skia.Paint(AntiAlias=True, StrokeWidth=max(1.4, 2.6 * s), Color4f=rgb(AMBER, 0.95 * a))); c.save(); c.translate(x, y); c.scale(s * e, s * e)
    c.drawRRect(rr(-w / 2, -30, w, 58, 29), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0, 0, 0, 0.35 * a), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 10))); c.drawRRect(rr(-w / 2, -32, w, 60, 30), skia.Paint(AntiAlias=True, Color4f=rgb(AMBER, a))); text(c, name, 0, 12, 40, 'SemiBold', (26, 18, 3), a, 'c', -0.01); c.restore()
def opening(t, n):
    a, cam = street(t); a = tone(a, 1.55, 1.10, (1.03, 1.0, 0.97), 0.18); y = np.arange(H, dtype=np.float32)[:, None, None]; a = a * (1 - 0.66 * np.clip((y - 690) / 300, 0, 1)); p = Page(finish(a, n, 1.2, 0.26)); c = p.c
    if t > Z.PLOTS_[0]:
        off = 1 - smooth(ramp(t, 9.45, 9.85)); it = []
        for i, t0 in enumerate(Z.PLOTS_):
            x0, y0, r = PLOTS[i]; side = -1 if r == 0 else 1; X = x0 + 4.5 * (1 if r == 0 else -1); Y = y0 + side * 2.2; (q,), (z,) = seen(np.array([[X, Y, 8.9]]), cam, W, H); (g,), _ = seen(np.array([[X, Y, 6.7]]), cam, W, H)
            if z > 3 and t > t0: it.append((z, q, g, i, t0))
        for z, q, g, i, t0 in sorted(it, key=lambda v: -v[0]): flag(c, q[0], max(q[1], 60), clamp(30 / z, 0.44, 1.12), ramp(t, t0, t0 + 0.4) * off, f'Plot {i + 1}', g[1])
    for q in W1 + W3: q.draw(c, t)
    return p.done()


# ───────── 4. in at the door of Plot 1, and into its kitchen ─────────
WA, WB = Take('site-walk-a', [(9.8, 0), (16.8, 210)]), Take('site-walk-b', [(13.6, 0), (20.3, 201)]); UP = W / 1200
_flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
@lru_cache(5)
def still(name, n):
    """A frame of the walk, with the moments just before it mixed in where it moves quickly: as a camera would have it. Between the
    moments that were filmed, more are made from how each part of the picture has moved, so that a fast turn smears and never steps."""
    d = f'{S}/clips/{name}'; fs = sorted(glob.glob(f'{d}/raw/{n:04d}_*.jpg')) + [f'{d}/{n:04d}.jpg']; q = [cv2.resize(cv2.imread(f), (W, H), interpolation=cv2.INTER_AREA) for f in fs]
    if len(q) == 1: return q[0][..., ::-1].astype(np.float32) / 255
    lin = [(v.astype(np.float32) / 255) ** 2.2 for v in q]; g = [cv2.cvtColor(cv2.resize(v, (W // 2, H // 2), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY) for v in q]; s = lin[0] * 0.5 + lin[-1] * 0.5; c = 1.0; X, Y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    for a, b, ga, gb in zip(lin, lin[1:], g, g[1:]):
        fl = cv2.resize(_flow.calc(ga, gb, None), (W, H), interpolation=cv2.INTER_LINEAR) * 2; far = float(np.percentile(np.abs(fl).max(-1), 98)); k = int(clamp(math.ceil(far / 3.0), 1, 12))
        for m in range(1, k):
            u = m / k; s += (1 - u) * cv2.remap(a, X - fl[..., 0] * u, Y - fl[..., 1] * u, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) + u * cv2.remap(b, X + fl[..., 0] * (1 - u), Y + fl[..., 1] * (1 - u), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); c += 1
        if b is not lin[-1]: s += b; c += 1
    return (s / c)[..., ::-1] ** (1 / 2.2)
def on(take, t, pts): q, z = eyes(take, t, pts); return q * UP, z
SOCK = [(1.0, 1.1, 14.0), (2.6, 1.1, 14.0), (0.0, 0.45, 13.4), (0.0, 0.45, 16.4), (4.8, 0.45, 17.0)]; SWIT = [(3.5, 1.2, 14.0), (5.95, 1.2, 14.0)]; LITE = [(4.8, 2.4, 15.5), (3.2, 2.4, 15.5), (1.6, 2.4, 15.5)]
def ring(c, x, y, r, u, a=1.0, col=AMBER):
    if u <= 0 or a <= 0: return
    e = spring(u, 2.0); c.drawCircle(x, y, r * e, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=11, Color4f=rgb(col, 0.28 * a), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 8))); c.drawCircle(x, y, r * e, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=4.4, Color4f=rgb(col, a)))
    if u < 1: c.drawCircle(x, y, r + 60 * out(u, 3), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=3 * (1 - u) + 0.3, Color4f=rgb(col, a * (1 - u))))
def chip(c, x, y, s, u, a=1.0, size=34):
    if u <= 0 or a <= 0: return
    k = smooth(u * 2) * a; w = width(s, size, 'SemiBold') + 40; e = (1 - out(u, 3)) * 16; c.drawRRect(rr(x - w / 2, y - size * 0.86 + e, w, size * 1.62, size * 0.81), skia.Paint(AntiAlias=True, Color4f=rgb(AMBER, k))); text(c, s, x, y + size * 0.32 + e, size, 'SemiBold', (26, 18, 3), k, 'c', -0.01)
W4 = [Words('Step *inside,*', 92, 956, at['d4'][0], at['d4'][2] - 0.3, 100, at=w_('d4', 0, 1), shadow=0.9), Words('and see where every *socket,*|*switch* and *light* is going.', 92, 858, at['d4'][2], 16.95, 88, at=w_('d4', *range(2, 12)), shadow=0.9)]
W5 = [Words('Move one *now,*', 92, 858, at['d5'][0], 20.2, 92, at=w_('d5', 0, 1, 2), shadow=0.9), Words('and it costs you *nothing.*', 92, 958, at['d5'][3], 20.2, 92, at=w_('d5', 3, 4, 5, 6, 7), shadow=0.9)]
def walk(t, n):
    na, nb_ = int(clamp(round(WA.n(t)), 0, WA.c['n'] - 1)), int(clamp(round(WB.n(t)), 0, WB.c['n'] - 1))
    if t < Z.CABLES[0]: a = still('site-walk-a', na)
    elif t > Z.CABLES[1]: a = still('site-walk-b', nb_)
    else: a = wipe(still('site-walk-a', na), still('site-walk-b', nb_), ramp(t, *Z.CABLES), 1, 0.16, soft_=26)
    y = np.arange(H, dtype=np.float32)[:, None, None]; a = a * (1 - 0.80 * smooth(ramp(t, 10.9, 11.6)) * np.clip((y - 650) / 330, 0, 1)); p = Page(finish(a, n, 1.0, 0.14)); c = p.c; take = WA if t < Z.CABLES[1] else WB
    if Z.SOCKET - 0.1 < t < 16.9:
        off = 1 - smooth(ramp(t, 16.5, 16.85))
        for name, t0, pts, r in (('Socket', Z.SOCKET, SOCK, 40), ('Switch', Z.SWITCH, SWIT, 36), ('Light', Z.LIGHT, LITE, 44)):
            q, z = on(take, t, pts); told = False
            for i, ((x, y_), d) in enumerate(zip(q, z)):
                if d < 0.6 or not (150 < x < W - 60 and 110 < y_ < 860): continue
                u = ramp(t, t0 + i * 0.05, t0 + i * 0.05 + 0.42); R = clamp(r * 3.4 / d, 17, 52); ring(c, x, y_, R, u, off)
                if not told and u > 0 and x < W - 420: told = True; chip(c, x, y_ - R - 34, name, ramp(t, t0 + 0.06, t0 + 0.4), off * (1 - 0.0 * u))
    if t > 17.2:
        c.save(); c.scale(UP, UP); pointer(c, WB, t, 1.0, 1.7); c.restore(); (q,), _ = on(WB, t, [(2.6 - 0.78 * smooth(ramp(t, Z.HOLD, Z.DROP)), 1.1, 14.0)]); u = ramp(t, Z.FREE - 0.05, Z.FREE + 0.45)
        if u > 0: e = spring(u, 1.9); a_ = smooth(u * 2.4); ring(c, q[0], q[1], 74, u, 1.0, GREEN); c.save(); c.translate(q[0], q[1] - 150); c.scale(e, e); c.drawRRect(rr(-104, -66, 208, 116, 58), skia.Paint(AntiAlias=True, Color4f=rgb(GREEN, a_))); text(c, '£0', 0, 24, 88, 'Bold', (4, 34, 18), a_, 'c', -0.03); c.restore()
    for q in W4 + W5: q.draw(c, t)
    return p.done()


# ───────── 5. after the plasterer has been ─────────
W5B = [Words("Move it *after the plasterer's been…*", 92, 962, at["d5b"][0], at["d5b"][6] - 0.16, 88, at=w_("d5b", *range(6)), shadow=0.95), Words("and you know what *that* costs.", 92, 962, at["d5b"][6], 25.3, 88, at=w_("d5b", *range(6, 12)), shadow=0.95)]
_r = np.random.default_rng(4); DUST = np.c_[_r.uniform(0, W, 170), _r.uniform(-H, H, 170), _r.uniform(0.8, 3.4, 170), _r.uniform(24, 120, 170), _r.uniform(0, 6.28, 170)]
HITS = [Z.CHASE + 0.02, Z.CHASE + 0.74, Z.CHASE + 1.45]
def chase(t, n):
    a, _, _ = P('chase').frame(clamp((t - Z.CHASE + 0.25) * 29, 0, 156)); a = tone(a, 1.75, 1.04, (1, 1, 1), 0.12); x = y = 0.0
    for t0 in HITS:
        u = t - t0
        if 0 <= u < 0.6: e = math.exp(-u * 13); x += math.sin(u * 88) * 7 * e; y += math.cos(u * 74) * 11 * e
    if abs(x) + abs(y) > 0.05: a = cv2.warpAffine(a, np.float32([[1.014, 0, x - W * 0.007], [0, 1.014, y - H * 0.007]]), (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    g = np.arange(H, dtype=np.float32)[:, None, None]; a = a * (1 - 0.74 * np.clip((g - 760) / 240, 0, 1)); p = Page(finish(a, n, 1.4, 0.36)); c = p.c; T = t - Z.CHASE + 1.2
    for X, Y, r, v, ph in DUST:
        yy = (Y + v * T * 1.5 + H) % (H + 80) - 40; xx = X + 22 * math.sin(T * 0.8 + ph); k = 0.26 * (0.5 + 0.5 * math.sin(ph * 3)) * clamp(1.4 - xx / W); c.drawCircle(xx, yy, r, skia.Paint(AntiAlias=True, Color4f=rgb((255, 226, 196), k), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 0.6 + r * 0.35)))
    for q in W5B: q.draw(c, t)
    return p.done()


# ───────── 6. the whole street from above: first fix, second fix, tested, signed off ─────────
TA, TB = Take('site-top-a', [(25.2, 0), (29.85, 138)]), Take('site-top-b', [(25.2, 0), (29.85, 138)])
@lru_cache(None)
def geo(): return json.load(open(f'{S}/geo/site.json'))
@lru_cache(None)
def runs():
    """Every plot's cables, each from its board outward: (plot, colour, places)."""
    o = []; b = {f'Plot {i + 1}': placed([[4.5, -3.5, 1.4]], p)[0] for i, p in enumerate(PLOTS)}
    for k in geo()['cables']:
        q = np.array(k['path'], np.float64); m = q.mean(0); i = min(range(8), key=lambda i: (b[f'Plot {i + 1}'][0] - m[0]) ** 2 + (-b[f'Plot {i + 1}'][1] - m[2]) ** 2)
        if m[1] > -0.2: h = k['colour'].lstrip('#'); o.append((i, tuple(int(h[j:j + 2], 16) for j in (0, 2, 4)), q))
    return o
@lru_cache(None)
def lamps(): return [(int(s['b'].split()[-1]) - 1, s['at']) for s in geo()['spots'] if s['is'] == 'point' and s['kind'] in ('light', 'downlight', 'outside-light') and s['b'].startswith('Plot')]
BOX = [(x, h, y) for x in (-0.3, 9.3) for y in (0.3, -7.3) for h in (-0.05, 5.4)] + [(x, 7.9, -3.5) for x in (-0.3, 9.3)]
def hull(i, t):
    q = placed(np.array([(x, y, h) for x, h, y in BOX]), PLOTS[i]); p, z = on(TA, t, np.c_[q[:, 0], q[:, 2], -q[:, 1]]); return cv2.convexHull(p.astype(np.float32))[:, 0]
def crown(i, t):
    q = placed(np.array([[4.5, -3.5, 7.7]]), PLOTS[i]); (p,), (z,) = on(TA, t, np.c_[q[:, 0], q[:, 2], -q[:, 1]]); return p[0], p[1], z
W6 = [Words(s, x, 968, t0, 29.55, 84, at=ts, shadow=0.95) for s, x, t0, ts in (('*First* fix.', 92, Z.FIRST, w_('d6', 0, 1)), ('*Second* fix.', 520, at['d6'][2], w_('d6', 2, 3)), ('*Tested.*', 1058, at['d6'][4], w_('d6', 4)), ('*Signed* off.', 1430, at['d6'][5], w_('d6', 5, 6)))]
ORDER = [0, 1, 2, 3, 4, 5, 6, 7]
def tick(c, x, y, s, u, a=1.0, col=(4, 40, 22)):
    p = skia.Path(); p.moveTo(-0.42, 0.02); p.lineTo(-0.12, 0.32); p.lineTo(0.44, -0.30); c.save(); c.translate(x, y); c.scale(s, s); drawn(c, p, u, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=0.19, StrokeCap=skia.Paint.kRound_Cap, StrokeJoin=skia.Paint.kRound_Join, Color4f=rgb(col, a))); c.restore()
def paper(c, x, y, s, a=1.0, u=1.0):
    """A certificate, small, with its tick."""
    c.save(); c.translate(x, y); c.scale(s, s); c.drawRRect(rr(-34, -43, 68, 88, 7), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0, 0, 0, 0.5 * a), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 7))); c.drawRRect(rr(-34, -46, 68, 90, 7), skia.Paint(AntiAlias=True, Color4f=rgb((250, 250, 247), a))); c.drawRRect(rr(-34, -46, 68, 17, 5), skia.Paint(AntiAlias=True, Color4f=rgb(AMBER, a)))
    for i, w in enumerate((46, 38, 46)): c.drawRRect(rr(-23, -18 + i * 11, w, 4.6, 2.3), skia.Paint(AntiAlias=True, Color4f=rgb((168, 176, 190), a)))
    c.drawCircle(19, 27, 17, skia.Paint(AntiAlias=True, Color4f=rgb(GREEN, a))); tick(c, 19, 27, 21, u, a); c.restore()
def above(t, n):
    a, b = still('site-top-a', int(clamp(round(TA.n(t)), 0, 138))), still('site-top-b', int(clamp(round(TB.n(t)), 0, 138))); m = np.zeros((H, W), np.float32)
    for j, i in enumerate(ORDER):
        u = smooth(ramp(t, Z.FIRST + j * 0.05, Z.FIRST + j * 0.05 + 0.22))
        if u > 0: q = np.zeros((H, W), np.float32); cv2.fillConvexPoly(q, (hull(i, t) * 16).astype(np.int32), float(u), cv2.LINE_AA, 4); m = np.maximum(m, q)
    m = cv2.GaussianBlur(m, (0, 0), 3)[..., None]; a = a * (1 - m) + b * m; dark = 0.42 * smooth(ramp(t, Z.FIRST - 0.1, Z.FIRST + 0.5)); a = a * (1 - dark) * (1 - np.array([0.10, 0.04, -0.06], np.float32) * (dark > 0)); y = np.arange(H, dtype=np.float32)[:, None, None]; a = a * (1 - 0.82 * np.clip((y - 760) / 230, 0, 1)); p = Page(finish(a, n, 1.0, 0.2)); c = p.c
    # the cables, out from each board
    by = {}
    for i, col, q in runs():
        u = ramp(t, Z.FIRST + i * 0.05 + 0.02, Z.FIRST + i * 0.05 + 0.75)
        if u <= 0: continue
        s, z = on(TB, t, q); path = skia.Path(); path.moveTo(*s[0]); [path.lineTo(*v) for v in s[1:]]
        if u < 1: g = skia.PathMeasure(path, False); path = skia.Path(); g.getSegment(0, g.getLength() * u, path, True)
        by.setdefault(col, skia.Path()).addPath(path)
    fade = 1 - 0.45 * smooth(ramp(t, Z.TESTED, Z.TESTED + 0.6))
    for col, path in by.items():
        c.drawPath(path, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=8, Color4f=rgb(col, 0.30 * fade), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 5), BlendMode=skia.BlendMode.kPlus)); c.drawPath(path, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=2.1, Color4f=rgb(tuple(int(v + (255 - v) * 0.35) for v in col), 0.95 * fade)))
    # the lights, on
    if t > Z.SECOND:
        pts = lamps(); q, z = on(TB, t, [v for _, v in pts])
        for (i, _), (x, y_), d in zip(pts, q, z):
            t0 = Z.SECOND + 0.12 + i * 0.05; v = 0 if t < t0 else 0.75 + 1.4 * math.exp(-(t - t0) * 6)
            if v > 0: r = clamp(210 / d, 3, 12); c.drawCircle(x, y_, r * 3.6, skia.Paint(AntiAlias=True, Color4f=rgb((255, 196, 96), clamp(0.42 * v)), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, r * 1.5), BlendMode=skia.BlendMode.kPlus)); c.drawCircle(x, y_, r * 0.75, skia.Paint(AntiAlias=True, Color4f=rgb((255, 244, 214), clamp(v))))
    # tested, and then signed for
    for z, i in sorted([(crown(i, t)[2], i) for i in range(8)], reverse=True):
        x, y_, z = crown(i, t); s = clamp(27 / z, 0.62, 1.35); t1, t2 = Z.TESTED + i * 0.045, Z.SIGNED + 0.05 + i * 0.05; u, v = ramp(t, t1, t1 + 0.38), ramp(t, t2, t2 + 0.42)
        if u > 0 and v < 0.35: e = spring(u, 1.9) * s * (1 - v); c.drawCircle(x, y_ - 30 * s, 40 * e, skia.Paint(AntiAlias=True, Color4f=rgb(GREEN, 1), )); tick(c, x, y_ - 30 * s, 52 * e, ramp(t, t1 + 0.08, t1 + 0.32))
        if v > 0: e = spring(v, 1.7) * s; paper(c, x, y_ - 34 * s - 16 * out(v, 3) * s, e * 1.12, smooth(v * 3), ramp(t, t2 + 0.16, t2 + 0.42))
    for q in W6: q.draw(c, t)
    return p.done()


# ───────── 7. how far every plot has got ─────────
PG = Take('site-progress', Z.PAGE); FULL = [100, 100, 88, 74, 61, 40, 22, 8]
W7 = [Words('See how far', 92, 330, at['d6b'][0], 34.2, 84, at=w_('d6b', 0, 1, 2)), Words('*every plot*|*has got,*', 92, 432, at['d6b'][3], 34.2, 84, at=w_('d6b', 3, 4, 5, 6)), Words('without leaving|your desk.', 92, 640, at['d6b'][7], 34.2, 66, at=w_('d6b', 7, 8, 9, 10), colour=SOFT)]
def progress(t, n):
    p = lay(t, n, 1300, 470); c = p.c
    x, y, w, a, b, g = Way([(29.3, (*aimed(PG, 600, 330, 1400, 640, 1200), 7, -15, 1.6)), (30.1, (*aimed(PG, 600, 330, 1340, 540, 1360), 3, -8, 0.8)), (30.8, (*aimed(PG, 640, 370, 1368, 540, 1480), 2, -6, 0.5)), (32.3, (*aimed(PG, 640, 380, 1370, 540, 1500), 2, -5, 0.4)), (34.4, (*aimed(PG, 640, 420, 1372, 540, 1530), 1, -4, 0.3))])(t)
    def over(c):
        # the bars fill as the page comes to rest
        k = PG.n(t)
        if not 34 < k < 80: return
        dy = 0
        for i, v in enumerate(FULL):
            Y = 132 + i * 76.1; u = out(ramp(t, 30.66 + i * 0.045, 31.5 + i * 0.045), 3); on_ = k >= 52
            if on_ and u < 1: c.drawRRect(rr(789, Y - 4.8, 221, 9.6, 4.8), skia.Paint(AntiAlias=True, Color=skia.ColorSetRGB(38, 48, 64))); c.drawRRect(rr(789, Y - 4.8, max(9.6, 221 * v / 100 * u), 9.6, 4.8), skia.Paint(AntiAlias=True, Color4f=rgb((52, 211, 153) if v == 100 else AMBER)))
    laptop(c, PG, t, x, y, w, (a, b, g), smooth(ramp(t, 29.3, 29.6)), over=over, base=t < 31, glare=0.02); shadow_left(c, 0, 960, 0.95)
    for q in W7: q.draw(c, t)
    return p.done()


# ───────── 8. point at it, say it, and it is with them ─────────
EX = Take('site-explain', Z.SAY)
W8 = [Words('*Spotted* something?', 92, 984, at['d7'][0], at['d7'][2] - 0.16, 92, at=w_('d7', 0, 1), shadow=0.95), Words('*Point* at it,', 92, 984, at['d7'][2], at['d7'][9] - 0.18, 92, at=w_('d7', 2, 3, 4), shadow=0.95), Words('*say* what needs doing,', 92 + width('Point at it, ', 92, 'SemiBold') + 6, 984, at['d7'][5], at['d7'][9] - 0.18, 92, at=w_('d7', 5, 6, 7, 8), shadow=0.95), Words("and it's with *your electrician.*", 92, 984, at['d7'][9], 40.36, 92, at=w_('d7', 9, 10, 11, 12, 13), shadow=0.95)]
def explain(t, n):
    p = lay(t, n, 960, 480, 1.15); c = p.c
    x, y, w, a, b, g = Way([(34.1, (1040, 640, 1240, 12, -15, 2)), (34.9, (*aimed(EX, 597, 417, 960, 470, 1330), 5, -6, 0.8)), (35.7, (*aimed(EX, 597, 417, 965, 480, 1380), 3, -4, 0.5)), (36.36, (*aimed(EX, 640, 470, 960, 500, 1610), 2, -2, 0.3)), (36.95, (*aimed(EX, 612, 340, 960, 450, 1760), 1, 0, 0)), (37.8, (*aimed(EX, 612, 340, 960, 450, 1790), 1, 1, 0)), (38.35, (*aimed(EX, 612, 470, 960, 480, 1560), 2, 3, -0.3)), (39.0, (*aimed(EX, 612, 480, 960, 480, 1580), 2, 3, -0.3)), (39.5, (*aimed(EX, 612, 640, 960, 560, 1660), 2, 1, 0)), (40.8, (*aimed(EX, 612, 650, 960, 560, 1720), 1, 0, 0))])(t)
    tablet(c, EX, t, x, y, w, (a, b, g), smooth(ramp(t, 34.05, 34.4)), hand=1 - smooth(ramp(t, 39.4, 39.6))); foot(c, 0.96, 770)
    for q in W8: q.draw(c, t)
    u = ramp(t, at['d7'][13] + 0.22, at['d7'][13] + 0.7)
    if u > 0: e = spring(u, 1.8); X = 92 + width("and it's with your electrician.", 92, 'SemiBold') + 76; c.drawCircle(X, 952, 42 * e, skia.Paint(AntiAlias=True, Color4f=rgb(GREEN, smooth(u * 3)))); tick(c, X, 952, 54 * e, ramp(t, at['d7'][13] + 0.33, at['d7'][13] + 0.66))
    return p.done()


# ───────── 9. what is handed over ─────────
SHEET = [('site-certs', 60), ('site-board', 24), ('site-assets', 0)]
W9 = [Words('And at *handover,*', 92, 978, at['d8'][0], at['d8'][3] - 0.14, 84, at=w_('d8', 0, 1, 2), shadow=0.9), Words('every *certificate,*', 92, 978, at['d8'][3], at['d8'][5] - 0.14, 84, at=w_('d8', 3, 4), shadow=0.9), Words('every *circuit*', 92, 978, at['d8'][5], at['d8'][7] - 0.14, 84, at=w_('d8', 5, 6), shadow=0.9), Words('and every *asset* is there.', 92, 978, at['d8'][7], at['d8'][12] - 0.2, 84, at=w_('d8', 7, 8, 9, 10, 11), shadow=0.9)]
W9P = Words('Plot by *plot.*', 960, 1006, at['d8'][12], 47.4, 84, 'SemiBold', 'c', at=w_('d8', 12, 13, 14), shadow=0.9)
def handed(t, n):
    # the finished street behind, going soft and dark as what is handed over comes in front of it
    T = Z.SHEETS; a, _, _ = P('site-built').frame(86 + (t - 40.1) * 15); a = tone(a, 1.5, 1.08, (1.03, 1.0, 0.97), 0.16); k = smooth(ramp(t, T[0] - 0.25, T[0] + 0.55)); g = np.arange(H, dtype=np.float32)[:, None, None]; a = a * (1 - 0.70 * (1 - k) * np.clip((g - 700) / 290, 0, 1))
    if k > 0: a = bokeh(a, 24 * k, 1 - 0.80 * k); a = a * (1 - k * np.array([0.52, 0.28, -0.12], np.float32))
    p = Page(finish(a, n, 1.2, 0.30)); c = p.c
    # where each sheet is: (how far through the scene, (x, y, how wide, turned))
    ways = [[(T[0] - 0.1, (2500, 520, 1100, -34)), (T[0] + 0.5, (960, 452, 1230, -4)), (T[1] - 0.1, (930, 448, 1260, 0)), (T[1] + 0.5, (330, 410, 760, 26)), (T[2] + 0.5, (300, 410, 740, 28)), (45.5, (300, 410, 740, 28)), (46.0, (352, 330, 570, 0)), (47.7, (352, 326, 580, 0))],
            [(T[1] - 0.1, (2500, 520, 1100, -34)), (T[1] + 0.5, (1010, 452, 1230, -3)), (T[2] - 0.1, (980, 448, 1260, 0)), (T[2] + 0.5, (960, 400, 900, 8)), (45.5, (950, 400, 900, 8)), (46.0, (960, 330, 570, 0)), (47.7, (960, 326, 580, 0))],
            [(T[2] - 0.1, (2500, 520, 1100, -34)), (T[2] + 0.5, (1340, 462, 1120, -9)), (45.5, (1330, 458, 1140, -8)), (46.0, (1568, 330, 570, 0)), (47.7, (1568, 326, 580, 0))]]
    for i, (name, k) in enumerate(SHEET):
        if t < T[i] - 0.1: continue
        im = shot(name, k); x, y, w, b = Way(ways[i])(t); front = max(j for j in range(3) if t >= T[j] - 0.1) == i or t > 45.6; f = math.exp(-max(0, t - 46.0) * 5) if t > 46.0 else 0
        card(c, im, (0, 0, im.width(), im.height()), x, y, w / im.width(), (2, b, 0), 1.0, 26, None if front else (lambda c, im=im: c.drawRect(skia.Rect.MakeWH(im.width(), im.height()), skia.Paint(Color4f=skia.Color4f(0.01, 0.015, 0.03, 0.42 * smooth(ramp(t, T[i] + 1.1, T[i] + 1.8)))))), edge=AMBER, line=0.45 + 0.5 * f)
    # plot by plot
    if t > 45.6:
        for i in range(8):
            u = ramp(t, 45.62 + i * 0.035, 45.62 + i * 0.035 + 0.35); v = ramp(t, Z.EIGHT[i], Z.EIGHT[i] + 0.36); e = spring(u, 1.5); x = 190 + i * 220; y = 748; w, h = 190, 170; a = smooth(u * 2)
            if u <= 0: continue
            c.save(); c.translate(x, y); c.scale(e, e); g = math.exp(-max(0, t - Z.EIGHT[i]) * 5) if v > 0 else 0; c.drawRRect(rr(-w / 2, -h / 2, w, h, 24), skia.Paint(AntiAlias=True, Color4f=rgb((17, 27, 48), 0.96 * a))); c.drawRRect(rr(-w / 2, -h / 2, w, h, 24), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=3.4, Color4f=rgb(GREEN if v > 0 else (96, 118, 160), (0.55 + 0.45 * g) if v > 0 else 0.5 * a)))
            text(c, f'Plot {i + 1}', 0, -30, 38, 'SemiBold', WHITE, a, 'c', -0.01)
            if v > 0: k = spring(v, 2.0); c.drawCircle(0, 30, 36 * k, skia.Paint(AntiAlias=True, Color4f=rgb(GREEN))); tick(c, 0, 30, 46 * k, ramp(t, Z.EIGHT[i] + 0.08, Z.EIGHT[i] + 0.32))
            else: c.drawCircle(0, 30, 34, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=3, Color4f=rgb((96, 118, 160), 0.6 * a)))
            c.restore()
    foot(c, 0.92 * (1 - smooth(ramp(t, 45.5, 45.8))), 800)
    for q in W9: q.draw(c, t)
    W9P.draw(c, t); return p.done()


# ───────── 10. once on the screen, and then for real ─────────
def closing_street(t):
    f = (t - 47.35) * 30 * 0.70
    if t < Z.BUILT[0]: a, za, cam = P('site-bare2').frame(f); a = a.copy()
    else:
        b, zb, cam = P('site-built2').frame(f)
        if t < Z.BUILT[1]:
            a, za, _ = P('site-bare2').frame(f); R = -80 + 122 * (1 - (1 - ramp(t, *Z.BUILT)) ** 1.5); wb, wa = where(zb, cam), where(za, cam); db = R - (-wb[..., 0] + 2.1 * np.maximum(wb[..., 2], 0)); da = R + wa[..., 0]; sky = zb > 3000; m = np.where(sky, za > 3000, db > 0)[..., None]; a = np.where(m, b, a).astype(np.float32)
            wide = 0.10 + 0.008 * np.minimum(zb, 200); e = np.where(sky, 0, np.exp(-(db / wide) ** 2) * 5.0 + 0.55 * np.exp(-(np.maximum(db, 0) / (5 * wide + 0.6)))) * m[..., 0]; wide = 0.10 + 0.008 * np.minimum(za, 200); e = e + np.where(za > 3000, 0, np.exp(-(da / wide) ** 2) * 2.0 + 0.30 * np.exp(-np.maximum(-da, 0) / 2.2) * (da < 0)) * ~m[..., 0]; a = a + GOLD * e[..., None].astype(np.float32)
        else: a = b.copy()
    if t < Z.BUILT[1]:
        R = -80 + 122 * (1 - (1 - ramp(t, *Z.BUILT)) ** 1.5) if t > Z.BUILT[0] else -999; u0 = ramp(t, *Z.DRAWN)
        for i, (q, w, d) in enumerate(FRAMES):
            x = -q[:, 0, 0]; h = q[:, 0, 2] / 7.8; k = np.clip(u0 * 2.3 - (7 - i) * 0.11 - h * 0.55 - d * 0.10, 0, 1); a = wires(a, cam, q, (k > 0) * (0.75 + 3.0 * np.exp(-k * 9)) * (x + 2.1 * q[:, 0, 2] > R), thick=0.026, least=1.1, power=1.25)
        q, w, d = ROAD; far = 80 - 110 * inout(ramp(t, 47.6, 49.2)); a = wires(a, cam, q, (q[:, 0, 0] > far) * (-q[:, 0, 0] > R) * 0.8, (0.42, 0.62, 1.0), 0.035, 1.0, 1.0)
    return a, cam
W10 = [Words('Build it *once,* on screen.', 92, 962, at['d9'][0], at['d9'][5] - 0.12, 92, at=w_('d9', 0, 1, 2, 3, 4), shadow=0.95), Words('Then build it *right.*', 92, 962, at['d9'][5], 51.95, 92, at=w_('d9', 5, 6, 7, 8), shadow=0.95)]
def closing(t, n):
    a, _ = closing_street(min(t, 56.5)); a = tone(a, 1.55, 1.10, (1.03, 1.0, 0.97), 0.18); k = smooth(ramp(t, Z.END_ - 0.35, Z.END_ + 0.7)); y = np.arange(H, dtype=np.float32)[:, None, None]; a = a * (1 - 0.66 * (1 - k) * np.clip((y - 690) / 300, 0, 1))
    if k > 0: a = bokeh(a, 26 * k, 1 - 0.74 * k)
    p = Page(finish(a, n, 1.2, 0.28, 1 - smooth(ramp(t, LONG - 0.7, LONG - 0.05)))); [q.draw(p.c, t) for q in W10]
    end_card(p.c, t, Z.END_, 'Walk it *before* you build it.', name_at=at['d10'][0] - 0.05, line_at=at['d10'][2:], y0=440, foot='The people, homes and prices shown are examples.'); return p.done()


# from when, what, and how it takes over from what was there: (how long, which way)
CUTS = [(0.0, opening, None), (Z.WALK, walk, (0.55, 1)), (Z.CHASE, chase, (0.10, 1)), (Z.TOP, above, (0.45, -1)), (Z.PROGRESS, progress, (0.5, 1)), (Z.EXPLAIN, explain, (0.45, -1)), (Z.HAND, handed, (0.45, 1)), (Z.CLOSE, closing, (0.5, -1))]
def frame(n):
    t = n / FPS; i = max(k for k in range(len(CUTS)) if CUTS[k][0] - (CUTS[k][2][0] / 2 if CUTS[k][2] else 0) <= t); t0, f, how = CUTS[i]
    if how and t < t0 + how[0] / 2:
        u = ramp(t, t0 - how[0] / 2, t0 + how[0] / 2); a = CUTS[i - 1][1](t, n).astype(np.float32) / 255; b = f(t, n).astype(np.float32) / 255; return np.clip(wipe(a, b, u, how[1]) * 255 + 0.5, 0, 255).astype(np.uint8)
    return f(t, n)


if __name__ == '__main__': run('site', frame, LONG)

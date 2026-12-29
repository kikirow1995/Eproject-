# The electricians' film: "Draw it once". Six jobs clicked on one at a time; then one switch does the lot.
from board import *
import trade_said as Z
F = 'trade'; LONG = Z.LONG; C = Clock(F)
at = {k: said(F, k, v) for k, v in Z.VOICE.items()}
def w_(i, *n): return [at[i][k] for k in n]
@lru_cache(None)
def P(n): return Plate(n)
K_ = 0.02   # the consumer unit's own places are in millimetres, this many of the picture's to each


# ───────── 1. six jobs, one at a time; and then one switch ─────────
CUW = Way(Z.CU, start=(1.12,), stop=(0.6,))
SWING = f'{S}/plates/cu-swing'
def swings():
    """The film's pictures that find a lever part of the way over: which lever, in which light, how it stands as the picture is begun and ended, and the part of the picture to be done again."""
    out = []
    for n in range(C.pic(Z.MAIN + 0.3)):
        t = C.now(n); f = clamp(CUW(t) * 30, 0, 316); cam = P('cu-on').pose(f)
        for i in range(7):
            a, b = Z.swing(t, i), Z.swing(C.now(n + 0.5), i); going = a > -40 and not (a == b == 40.0) or b > -40 and a <= -40
            for lit in (0, 1):
                if not (going and (lit == 0 or Z.lit(t) > 0) or i == 6 and lit == 0 and a > -40 and Z.lit(t) < 1) or lit and i < 6: continue
                x0, x1 = 18 * i, 18 * i + (36 if i == 6 else 18); q, _ = seen(np.array([(x, y, z) for x in (x0, x1) for y in (-15, 0) for z in (-19 if i == 6 else -16, 17 if i == 6 else 15)], float) * K_, cam, W, H); lo, hi = np.floor(q.min(0)).astype(int), np.ceil(q.max(0)).astype(int)
                box = [int(max(0, lo[0])), int(max(0, lo[1])), int(min(W, hi[0])), int(min(H, hi[1]))]
                if box[2] - box[0] > 8 and box[3] - box[1] > 8: out.append(dict(n=n, lever=i, lit=lit, a=a, b=b, at=[float(v) for v in cam[0]], rot=[[float(v) for v in r] for r in cam[1]], long=float(cam[2]), box=box, file=f'{n:04d}-{i}-{"lit" if lit else "dim"}.exr'))
    return out
@lru_cache(None)
def LEVERS(): return {(j['n'], j['lever'], j['lit']): j for j in json.load(open(f'{SWING}/jobs.json'))} if os.path.exists(f'{SWING}/jobs.json') else {}
@lru_cache(8)
def patch(file):
    import OpenEXR
    with OpenEXR.File(f'{SWING}/{file}') as e: ch = e.channels(); return next(v.pixels for k, v in ch.items() if k.upper() in ('RGB', 'RGBA')).astype(np.float32)[..., :3]
def lever(a, t, i, lit=0):
    """The board with that lever as it stands at that moment, where it is part of the way over."""
    j = LEVERS().get((C.pic(t), i, lit))
    if j is None or a.shape[0] == 1: return a
    x0, y0, x1, y1 = j['box']; q = patch(j['file']); h, w = y1 - y0, x1 - x0; e = 9.0; r = lambda n: np.clip(np.minimum(np.arange(n) + 0.5, n - 0.5 - np.arange(n)) / e, 0, 1); u, v = r(w), r(h)
    if x0 == 0: u[:w // 2] = 1
    if x1 == W: u[w // 2:] = 1
    if y0 == 0: v[:h // 2] = 1
    m = (v[:, None] * u[None])[..., None]; a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - m) + q * m; return a
def cu(t):
    f = clamp(CUW(t) * 30, 0, 316); off, on = P('cu-off'), P('cu-on')
    if f <= 179.5 and t < Z.CLICKS[5] + 0.1:
        a, z, cam = on.frame(f); a = a.copy(); b, _, _ = off.frame(f); w = where(z, cam) / K_; x = w[..., 0]
        for i in range(6):
            if Z.swing(t, i) <= 0: m = (((x > 18 * i) | (i == 0)) & ((x < 18 * (i + 1)) | (i == 5)))[..., None]; a = np.where(m, b, a)
        for i in range(6): a = lever(a, t, i)
    else: a, z, cam = on.frame(f); a = a.copy(); w = where(z, cam) / K_; x = w[..., 0]
    # the name of each lights up as it is said, and stays lit a little
    strip = (w[..., 2] > -37.2) & (w[..., 2] < -26.8) & (w[..., 1] > -2)
    if strip.any():
        for i, t0 in enumerate(Z.CLICKS):
            v = smooth(ramp(t, t0 - 0.03, t0 + 0.05)) * (0.55 + 2.3 * math.exp(-max(0, t - t0) * 5.0))
            if v > 0: m = strip & (x > 18 * i + 0.3) & (x < 18 * i + 17.7); a[m] = a[m] * (1 + np.array([1.0, 0.48, 0.02], np.float32) * v * 2.6)
    a = lever(a, t, 6); k = Z.lit(t)
    if k > 0: b, _, _ = P('cu-lit').frame(max(f, 294)); b = lever(b.copy(), t, 6, 1); a = a * (1 - k) + b * k * (1 + 0.9 * smooth(ramp(t, Z.MAIN, Z.MAIN + 0.12)) * math.exp(-max(0, t - Z.MAIN - 0.1) * 6))
    if t < 0.6: a = a * (0.72 + 0.28 * smooth(t / 0.6))
    return a, cam
def kick(t):
    """The knock of each switch, felt by the camera."""
    x = y = 0.0
    for t0, k in [(v, 1.0) for v in Z.CLICKS] + [(Z.MAIN, 2.4)]:
        u = t - t0
        if 0 <= u < 0.6: e = math.exp(-u * 11) * k; x += math.sin(u * 52) * 1.0 * e; y += math.sin(u * 60) * 2.6 * e
    return x, y
ONCE = Words('What if you only had to do it *once?*', 104, 962, at['e2'][0], Z.MAIN + 0.12, 88, at=at['e2'], shadow=0.9)
def opening(t, n):
    a, _ = cu(t); a = tone(a, 2.05, 1.06, (1.0, 1.0, 1.0), 0.16); dx, dy = kick(t)
    if a.shape[0] > 1: a = cv2.warpAffine(a, np.float32([[1.006, 0, dx - W * 0.003], [0, 1.006, dy - H * 0.003]]), (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    if t > 6.0: k = smooth(ramp(t, 6.0, 6.6)) * (1 - ramp(t, 9.0, 9.3)); y = np.arange(H, dtype=np.float32)[:, None, None]; a = a * (1 - 0.55 * k * np.clip((y - 700) / 330, 0, 1))
    p = Page(finish(a, n)); ONCE.draw(p.c, t); return p.done()


# ───────── 2. the current goes everywhere at once ─────────
KH = Current('house', 'Consumer unit'); SPOTS = [(s['w'], s['d']) for s in KH.spots]
def rush(t, n):
    f = clamp(212 + (t - 9.35) * 34, 150, 350); a, z, cam = P('home-glass').frame(f); a = a.copy() * np.array([0.62, 0.86, 1.28], np.float32) * 0.92; r = 58 * ramp(t, 9.45, 11.0) ** 1.35
    KH.light(a, cam, r, t, 1.5, thick=0.014, head=11.0, tail=2.4, flow=0.9, speed=16.0, tint=((1.0, 0.60, 0.16), 0.35)); KH.flash(a, cam, [(w, 0.25 + 3.0 * math.exp(-(r - d) * 0.35)) for w, d in SPOTS if r > d], (1.0, 0.58, 0.14), 0.045)
    return Page(finish(tone(a, 1.7, 1.12, (1, 1, 1), 0.2), n)).done()


# ───────── 3. drawn, or traced ─────────
DRAW = Take('trade-draw', Z.DRAW)
W3 = [Words('Draw the job|*in minutes,*', 92, 300, at['e3'][0], at['e3'][5] - 0.30, 92, at=w_('e3', 0, 1, 2, 3, 4)), Words('or *trace over*|the plan you\'ve|been given.', 92, 470, at['e3'][5], 15.9, 82, at=w_('e3', 5, 6, 7, 8, 9, 10, 11, 12))]
def drawn_(t, n):
    p = lay(t, n, 1260, 470); c = p.c
    x, y, w, a, b, g = Way([(10.8, (1120, 640, 900, 16, -14, 3)), (11.6, (*aimed(DRAW, 600, 392, 1380, 560, 1500), 5, -7, 1.0)), (13.2, (*aimed(DRAW, 610, 400, 1405, 548, 1590), 2, -4, 0.4)), (16.5, (*aimed(DRAW, 615, 405, 1405, 545, 1680), 0, -2.5, 0.2))])(t)
    laptop(c, DRAW, t, x, y, w, (a, b, g), smooth(ramp(t, 10.8, 11.1)), glare=0.02); shadow_left(c, 0, 1000, 0.96 * smooth(ramp(t, 11.2, 11.8)))
    for q in W3: q.draw(c, t)
    return p.done()


# ───────── 4. a socket, and the cable that finds its own way ─────────
WIRE = Take('trade-wire', Z.WIRE); PATH = np.array(WIRE.c['path'][0][::-1], np.float64); SEG = np.linalg.norm(np.diff(PATH, axis=0), axis=1); LEN = float(SEG.sum())
def along_(u):
    """The cable as far as it has got, in short pieces."""
    d = u * LEN; r = [PATH[0]]; s = 0.0
    for a, b, l in zip(PATH[:-1], PATH[1:], SEG):
        n = max(1, int(l / 0.12)); e = min(1.0, (d - s) / max(l, 1e-6))
        if e <= 0: break
        r += [a + (b - a) * e * i / n for i in range(1, n + 1)]; s += l
        if e < 1: break
    return np.array(r)
W4 = [Words('Drop in *a socket,*', 92, 836, at['e4'][0], at['e4b'][0] - 0.32, 92, at=w_('e4', 0, 1, 2, 3), shadow=0.8), Words('and the cable *finds its own way back.*', 92, 940, at['e4'][4], at['e4b'][0] - 0.32, 72, at=w_('e4', *range(4, 12)), shadow=0.8)]
def wired(t, n):
    p = Page(None, (10, 14, 22)); c = p.c; s = Way([(15.8, 2080), (18.0, 2080), (22.9, 2180)])(t)
    def light(c):
        u = inout(ramp(t, *Z.RUN)) if t > Z.RUN[0] else 0; dark = 0.52 * smooth(ramp(t, Z.RUN[0] - 0.1, Z.RUN[0] + 0.4)) * (1 - smooth(ramp(t, Z.RUN[1] + 0.5, Z.RUN[1] + 1.3)))
        if dark > 0: c.drawRect(skia.Rect.MakeLTRB(68, 52, 1200, 675), skia.Paint(Color4f=skia.Color4f(0.02, 0.035, 0.08, dark)))
        if u <= 0: return
        q, z = eyes(WIRE, t, along_(u)); ok = z > 0.12; q = q[ok]
        if len(q) < 2: return
        c.save(); c.clipRect(skia.Rect.MakeLTRB(68, 52, 1200, 675)); k = 1 + 0.5 * math.sin((t - Z.RUN[1]) * 9) * (u >= 1) * math.exp(-(t - Z.RUN[1]) * 1.2); lines_on(c, [tuple(v) for v in q], 1.0, 5.4 * k, AMBER, False); lines_on(c, [tuple(v) for v in q], 1.0, 2.0, (255, 240, 212), False, False)
        dot(c, *q[-1], 5.5, 1 - ramp(t, Z.RUN[1], Z.RUN[1] + 0.25), (255, 226, 170))
        c.restore()
    laptop(c, WIRE, t, *aimed(WIRE, 634, 363.5, 960, 540, s), (0, 0, 0), 1, 0, light, 0, 1, False)
    g = skia.GradientShader.MakeLinear([skia.Point(0, 640), skia.Point(0, H)], [skia.Color4f(0.01, 0.02, 0.04, 0).toColor(), skia.Color4f(0.01, 0.02, 0.04, 0.82).toColor()]); c.drawRect(skia.Rect.MakeLTRB(0, 640, W, H), skia.Paint(Shader=g))
    p = Page(finish(p.done().astype(np.float32) / 255, n, 1.0, 0.16))
    for q in W4: q.draw(p.c, t)
    # what comes of it, without being asked
    e = at['e4b']; off = 1 - smooth(ramp(t, 22.5, 22.8)); c = getattr(p.c, 'real', p.c)
    if comp.LAYER == 'under': return p.done()
    for i, (head, sub) in enumerate((('Routed.', 'up the wall and through the ceiling'), ('Measured.', f'{LEN * ramp(t, e[1], e[1] + 0.45):.1f} m, socket to board'), ('Counted.', 'on the materials list, and in the price'))):
        u = ramp(t, e[i], e[i] + 0.4)
        if u > 0: x = 92 + i * 600; k = out(u, 4); text(c, head, x, 900 + (1 - k) * 34, 92, 'SemiBold', AMBER if i == 1 else WHITE, smooth(u * 1.8) * off, blur=(1 - k) * 6, shadow=0.8); text(c, sub, x + 4, 958, 31, 'Medium', SOFT, smooth(ramp(t, e[i] + 0.12, e[i] + 0.5)) * off, track=-0.005, shadow=0.8)
    return p.done()


# ───────── 5. on foot, with the floor up ─────────
WA, WB = Take('trade-walk-a', [(22.45, 1), (26.85, 107)]), Take('trade-walk-b', [(22.45, 1), (26.85, 107)]); ALONE = (80 / 1200, 52 / 675, 1187.7 / 1200, 1)      # the app without the bars round its edge
OWN = ((0, 16, 102, 96, 20), (1594, 16, W - 1594, 330, 20), (1842, 696, W - 1842, 360, 20), (134, 840, 208, 208, 104), (953, 533, 14, 14, 7))      # Tools, the small map, the buttons beside it, the stick, and the dot in the middle
W5 = [Words('Walk the job,', 92, 850, at['e5'][0], 26.05, 100, at=w_('e5', 0, 1, 2), shadow=0.85), Words("*before you've lifted a board.*", 92, 956, at['e5'][3], 26.05, 80, at=w_('e5', 3, 4, 5, 6, 7), shadow=0.85)]
def onfoot(t, n):
    a = still(WA, t, crop=ALONE, own=OWN); u = ramp(t, Z.LIFT, Z.LIFT + 0.8)
    if u > 0: b = still(WB, t, crop=ALONE, own=OWN)
    if u > 0 and a.shape[0] > 1:
        x, y = grid(); d = np.sqrt((x - W * 0.53) ** 2 + ((y - H * 1.02) * 1.25) ** 2); R = 1750 * u ** 1.25; m = np.clip((R - d) / 26, 0, 1)[..., None]; a = a * (1 - m) + b * m; e = np.exp(-((d - R) / 7) ** 2) + 0.42 * np.exp(-((d - R) / 46) ** 2) + 0.22 * np.exp(-((R - d) / 190).clip(0)) * (d < R); a = streaks(a, AMBER, (e * (1 - u ** 5))[..., None])
    y = np.arange(H, dtype=np.float32)[:, None, None]; a = a * (1 - 0.80 * np.clip((y - 640) / 400, 0, 1) ** 1.1)
    p = Page(finish(a, n, 1.0, 0.16)); [q.draw(p.c, t) for q in W5]; return p.done()


# ───────── 6. the sums ─────────
CALC = Take('trade-calc', Z.CALC); BOX = (140, 84, 920, 1252); CS = CALC.c['scale']
W6 = [Words('Volt drop,', 92, 330, at['e6'][0], at['e6'][7] - 0.3, 104, at=w_('e6', 0, 1)), Words('Zs', 92, 452, at['e6'][2], at['e6'][7] - 0.3, 104, at=w_('e6', 2)), Words('and *cable size,*', 92, 574, at['e6'][4], at['e6'][7] - 0.3, 104, at=w_('e6', 4, 5, 6)), Words('worked out|to *BS 7671*', 92, 440, at['e6'][7], 32.3, 104, at=w_('e6', 7, 8, 9, 10, 12)), Words('as you go.', 92, 668, at['e6'][14], 32.3, 104, at=w_('e6', 14, 15, 16))]
def sums(t, n):
    p = lay(t, n, 1330, 470); c = p.c
    # which spot of the sheet is where, and how large
    px, py, fx, fy, s, b = Way([(26.2, (836, 520, 1360, 640, 1.30, -16)), (26.9, (836, 540, 1365, 540, 1.74, -7)), (27.3, (836, 544, 1365, 540, 1.76, -7)), (27.75, (630, 850, 1335, 530, 1.30, -6)), (28.2, (418, 1150, 1300, 520, 1.70, -5)), (28.55, (414, 1146, 1300, 520, 1.71, -5)), (29.0, (630, 850, 1335, 530, 1.30, -6)), (29.45, (836, 560, 1365, 540, 1.66, -6)), (32.9, (836, 575, 1365, 540, 1.76, -4))])(t)
    x0, y0, w, h = BOX; cx, cy = fx + (x0 + w / 2 - px) * s, fy + (y0 + h / 2 - py) * s
    def over(c):
        # the figure that was failing, and that then passes
        c.save(); c.scale(CS, CS); c.translate(-x0, -y0)
        k = ramp(t, 26.8, 27.1) * (1 - smooth(ramp(t, 27.35, 27.6))); lines_on(c, [(626, 496), (1050, 496), (1050, 638), (626, 638)], k * (0.7 + 0.3 * math.cos(t * 12)), 2.6, (255, 107, 107))
        k = 1 - ramp(t, 31.8, 32.2); [lines_on(c, [(622, y1), (1044, y1), (1044, y2), (622, y2)], k * ramp(t, Z.PASS[i] - 0.05, Z.PASS[i] + 0.2), 2.4, GREEN) for i, (y1, y2) in enumerate(((290, 412), (418, 558), (566, 838)))]
        pointer(c, CALC, t, bump(t, 27.5, 27.8, 28.6, 28.9), 1.5); c.restore()
    card(c, CALC.image(t), tuple(v * CS for v in BOX), cx, cy, s / CS, (3, b, 0.4), smooth(ramp(t, 26.2, 26.5)), 18 * CS, over, edge=(130, 175, 255), line=0.3); shadow_left(c, 0, 900, 0.93)
    for q in W6: q.draw(c, t)
    return p.done()


# ───────── 7. a photograph of the board ─────────
SHOT = pic(f'{S}/b3d/out/board-full.png'); BT = Take('trade-board', Z.BOARD); BSC = BT.c['scale']
WAYSB = json.load(open(f'{S}/pdf/ways.json'))
W7 = [Words('*No drawing?*', 92, 210, at['e7'][0], at['e7'][2] - 0.20, 112, go=0.2, at=w_('e7', 0, 1), shadow=0.9), Words('Photograph|*the board.*', 92, 210, at['e7'][2], at['e7'][5] - 0.20, 112, go=0.2, at=w_('e7', 2, 3, 4), shadow=0.9), Words('It reads|the circuits in,', 92, 330, at['e7'][5], at['e7'][10] - 0.20, 86, go=0.2, at=w_('e7', 5, 6, 7, 8, 9), shadow=0.9), Words('*ready for you|to check.*', 92, 330, at['e7'][10], 38.2, 86, at=w_('e7', 10, 11, 12, 13, 14), shadow=0.9)]
PUT = Z.READ - 0.45      # when what was seen through the camera becomes a photograph, and is put down
THROUGH = Way([(32.1, 1.10), (Z.SNAP, 1.0), (PUT, 0.99)])
def dusk(c, a): c.drawRect(skia.Rect.MakeWH(W, 500), skia.Paint(Shader=skia.GradientShader.MakeLinear([skia.Point(0, 0), skia.Point(0, 500)], [skia.Color4f(0.01, 0.015, 0.03, 0.95 * a).toColor(), skia.Color4f(0.01, 0.015, 0.03, 0.84 * a).toColor(), skia.Color4f(0.01, 0.015, 0.03, 0).toColor()], [0, 0.62, 1])))
def photo(t, n):
    SW, SH = SHOT.width(), SHOT.height(); s0 = W / SW * 1.02
    if t < PUT:
        # through the camera: held in a hand, and coming to rest
        p = Page(None, (8, 10, 14)); c = p.c; wob = 1 - smooth(ramp(t, 32.2, Z.SNAP)); dx = 26 * wob * math.sin(t * 3.1); dy = 18 * wob * math.cos(t * 2.3); s = s0 * THROUGH(t)
        c.save(); c.translate(W / 2 + dx, H / 2 + dy + 6); c.rotate(-1.2 * wob); c.scale(s, s); c.translate(-SW / 2, -SH / 2); c.drawImage(SHOT, 0, 0, skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear)); c.restore()
        dusk(c, 1); lock = smooth(ramp(t, Z.SNAP - 0.35, Z.SNAP - 0.1)); m = mix(-34, 0, lock); brackets(c, 168 + m, 470 + m * 0.7, 1584 - 2 * m, 548 - 1.4 * m, 0.95 * bump(t, 32.5, 32.8, PUT - 0.3, PUT)); u = t - Z.SNAP
        if -0.05 <= u < 0.8: c.drawRect(skia.Rect.MakeWH(W, H), skia.Paint(Color4f=skia.Color4f(1, 1, 1, 0.8 * smooth((u + 0.05) / 0.07) * math.exp(-max(0, u) * 7))))
        p = Page(finish(p.done().astype(np.float32) / 255, n, 1.0, 0.22 * (1 - smooth(ramp(t, Z.SNAP, PUT)))))
        for q in W7: q.draw(p.c, t)
        return p.done()
    p = lay(t, n, 1300, 480); c = p.c; r = smooth(ramp(t, Z.READY - 0.3, Z.READY + 0.08))
    if r < 1:
        # the picture on the bench, read from left to right, and each way written down as it is found
        x, y, s, b = Way([(PUT, (960, 546, s0 * 0.99, 0)), (Z.READ + 0.2, (1180, 330, 0.415, -6)), (Z.READY + 0.1, (1180, 330, 0.425, -5))])(t); scan = ramp(t, Z.READ + 0.1, Z.READ + 1.0); v = 330 * inout(ramp(t, PUT, Z.READ + 0.12))
        def over(c):
            c.translate(0, -v); X = SW * (0.05 + 0.90 * scan)
            for i, (bx, by, bw, bh) in enumerate(WAYSB):
                u = ramp(X, bx + bw * 0.2, bx + bw * 1.6)
                if u > 0: lines_on(c, [(bx, by), (bx + bw, by), (bx + bw, by + bh), (bx, by + bh)], u, 7, AMBER)
            if 0 < scan < 1: q = skia.Paint(AntiAlias=True, Shader=skia.GradientShader.MakeLinear([skia.Point(X - 420, 0), skia.Point(X, 0)], [rgb(AMBER, 0).toColor(), rgb(AMBER, 0.42).toColor()])); c.drawRect(skia.Rect.MakeLTRB(X - 420, 0, X, SH), q); c.drawRect(skia.Rect.MakeLTRB(X - 5, 0, X + 5, SH), skia.Paint(Color4f=rgb((255, 232, 190), 1)))
        card(c, SHOT, (0, v, SW, SH - 2 * v), x, y, s, (2 * v / 330, b, 0), 1 - r, 40, over); dusk(c, 1 - smooth(ramp(t, PUT, Z.READ)))
        for i, (name, dev, mm) in enumerate(ROWS):
            t0 = Z.READ + 0.15 + 0.90 * (WAYSB[i][0] / SW - 0.05) / 0.90; u = ramp(t, t0, t0 + 0.28)
            if u <= 0: continue
            e = out(u, 4); col, row = i // 5, i % 5; xx = 668 + col * 560 + (1 - e) * -40; yy = 676 + row * 68; k = smooth(u * 1.6) * (1 - r); c.drawRRect(rr(xx, yy - 40, 536, 58, 12), skia.Paint(AntiAlias=True, Color4f=rgb((24, 34, 56), 0.94 * k))); c.drawRRect(rr(xx, yy - 40, 536, 58, 12), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=1.4, Color4f=rgb(ELEC, 0.35 * k)))
            text(c, str(i + 1), xx + 34, yy, 27, 'Bold', AMBER, k, 'c', 0); text(c, name, xx + 62, yy, 27, 'SemiBold', WHITE, k, track=-0.008); text(c, f'{dev}  ·  {mm} mm²', xx + 516, yy, 24, 'Medium', SOFT, k, 'r', 0)
    if r > 0:
        px, py, fx, fy, w = Way([(Z.READY - 0.35, (640, 450, 1240, 580, 1420)), (37.4, (640, 455, 1235, 545, 1640)), (38.0, (760, 470, 1280, 540, 1860)), (39.0, (770, 480, 1285, 540, 1900))])(t); laptop(c, BT, t, *aimed(BT, px, py, fx, fy, w), (1.5, -5, 0.3), r, base=False, glare=0.02); shadow_left(c, 0, 900, 0.93 * r)
    for q in W7: q.draw(c, t)
    return p.done()
ROWS = [('Cooker', 'B32', '6'), ('Shower', 'B40', '10'), ('Kitchen sockets', 'B32', '2.5'), ('Ground floor sockets', 'B32', '2.5'), ('First floor sockets', 'B32', '2.5'), ('Ground floor lights', 'B6', '1.5'), ('First floor lights', 'B6', '1.5'), ('Smoke alarms', 'B6', '1.5'), ('Immersion heater', 'B16', '2.5'), ('Garage', 'B20', '4')]


# ───────── 8. shot by shot ─────────
EXP = Take('trade-explain', Z.EXPLAIN)
W8 = [Words('Mark up|*the work,*', 92, 270, at['e8'][0], at['e8'][7] - 0.28, 84, at=w_('e8', 0, 1, 2, 3)), Words('shot', 92, 474, at['e8'][4], at['e8'][7] - 0.28, 84, at=w_('e8', 4)), Words('by shot,', 92, 562, at['e8'][5], at['e8'][7] - 0.28, 84, at=w_('e8', 5, 6)), Words('and *send it*|to whoever\'s|doing it.', 92, 400, at['e8'][7], 42.65, 84, at=w_('e8', 7, 8, 9, 10, 11, 12, 13))]
def shots(t, n):
    p = lay(t, n, 1300, 480); c = p.c
    x, y, w, a, b, g = Way([(38.0, (1330, 620, 1140, 7, -14, 1.8)), (38.7, (*aimed(EXP, 640, 400, 1280, 540, 1290), 3, -8, 0.8)), (39.05, (*aimed(EXP, 655, 400, 1280, 540, 1330), 3, -7, 0.6)), (39.6, (*aimed(EXP, 560, 340, 1270, 540, 1640), 2, -6, 0.5)), (40.6, (*aimed(EXP, 560, 345, 1270, 540, 1690), 2, -5, 0.5)), (41.2, (*aimed(EXP, 590, 390, 1300, 540, 1560), 2, -6, 0.5)), (41.9, (*aimed(EXP, 597, 390, 1330, 540, 1800), 2, -5, 0.4)), (43.4, (*aimed(EXP, 597, 385, 1330, 540, 1880), 1, -4, 0.3))])(t)
    tablet(c, EXP, t, x, y, w, (a, b, g), smooth(ramp(t, 38.0, 38.3))); shadow_left(c, 0, 880, 0.93)
    for q in W8: q.draw(c, t)
    return p.done()


# ───────── 9. the price ─────────
PRC = Take('trade-price', Z.PRICE)
W9 = [Words('Price it', 92, 330, at['e9'][0], 45.5, 112, at=w_('e9', 0, 1)), Words('*straight from|the drawing.*', 92, 454, at['e9'][2], 45.5, 88, at=w_('e9', 2, 3, 4, 5))]
TOTAL = 7465.28      # as it stands on the quote in the take, and on the paperwork from papers.mjs
def price(t, n):
    p = lay(t, n, 1300, 480); c = p.c
    x, y, w, a, b, g = Way([(42.7, (*aimed(PRC, 640, 400, 1340, 660, 1300), 7, -14, 1.4)), (43.4, (*aimed(PRC, 640, 430, 1300, 540, 1760), 2, -7, 0.6)), (44.3, (*aimed(PRC, 640, 430, 1300, 540, 1800), 2, -6, 0.6)), (44.8, (*aimed(PRC, 520, 260, 1470, 440, 2000), 2, -5, 0.4)), (46.2, (*aimed(PRC, 520, 262, 1480, 440, 2060), 1, -4, 0.3))])(t)
    laptop(c, PRC, t, x, y, w, (a, b, g), smooth(ramp(t, 42.7, 43.0)), base=False, glare=0.02); shadow_left(c, 0, 900, 0.93)
    # the total, running up as the list goes by
    u = ramp(t, 43.45, 44.95); k = smooth(ramp(t, 43.4, 43.75)); v = TOTAL * (1 - (1 - u) ** 2.2); hit = math.exp(-max(0, t - 44.95) * 5) if t > 44.95 else 0
    text(c, f'£{v:,.2f}', 88, 742, 118 * (1 + 0.035 * hit), 'SemiBold', WHITE if u < 1 else AMBER, k, track=-0.03); c.drawRRect(rr(92, 790, 560 * out(u, 2), 5, 2.5), skia.Paint(AntiAlias=True, Color4f=rgb(AMBER, k))); text(c, 'materials, labour and VAT, in one quote', 92, 848, 31, 'Medium', SOFT, k, track=-0.005)
    for q in W9: q.draw(c, t)
    return p.done()


# ───────── 10. readings that land ─────────
TST = Take('trade-test', Z.TEST); CK = 220 / 72.0; CELLS = [('0.12', 546.4, 354.9), ('0.49', 681.2, 354.9), ('26', 705.4, 354.9)]
W10 = [Words('Test it, and your *readings*|*land on the certificate.*', 92, 900, at['e10'][0], 49.5, 92, lead=1.11, at=w_('e10', *range(9)), shadow=0.9)]
def tests(t, n):
    p = lay(t, n, 960, 420); c = p.c; pg = page('cert-4')
    u = smooth(ramp(t, 46.85, 47.4)); s = Way([(46.8, 0.52), (47.6, 0.66), (48.6, 0.92), (49.9, 0.96)])(t); fx, fy = Way([(46.8, (1700, 470)), (47.6, (1290, 430)), (48.6, (1130, 400)), (49.9, (1120, 396))])(t); px, py = Way([(46.8, (421, 298)), (47.6, (500, 330)), (48.6, (596, 356)), (49.9, (596, 356))])(t); tilt = Way([(46.8, (10, -24, 3)), (47.7, (4, -7, 1)), (48.7, (2, -3, 0.3)), (49.9, (1, -1.5, 0.2))])(t)
    cx, cy = fx + (841.89 / 2 - px) * CK * s, fy + (595.28 / 2 - py) * CK * s; m = matrix(cx, cy, s, tilt)(0)
    def spot(x, y): q = m.mapXY((x - 841.89 / 2) * CK, (y - 595.28 / 2) * CK); return q.x(), q.y()
    lands = [Z.LAND + 0.30 + i * 0.17 for i in range(3)]
    def over(c):
        for (v, x, y), t1 in zip(CELLS, lands):
            if t < t1: c.drawRect(skia.Rect.MakeXYWH((x - 8.6) * CK, (y - 4.6) * CK, 17.2 * CK, 9.4 * CK), skia.Paint(Color=skia.ColorSetRGB(255, 255, 255)))
            else: e = math.exp(-(t - t1) * 2.2); c.drawRect(skia.Rect.MakeXYWH((x - 9.2) * CK, (y - 5.4) * CK, 18.4 * CK, 11.0 * CK), skia.Paint(AntiAlias=True, Color4f=rgb(AMBER, (0.20 + 0.55 * e) * smooth(ramp(t, t1, t1 + 0.07))), BlendMode=skia.BlendMode.kMultiply))
        k = ramp(t, lands[0] - 0.3, lands[0]); lines_on(c, [(22 * CK, 348.6 * CK), (806 * CK, 348.6 * CK), (806 * CK, 361.2 * CK), (22 * CK, 361.2 * CK)], 0.9 * k, 3.4, (235, 150, 20), glow=False)
    card(c, pg, (0, 0, pg.width(), pg.height()), cx, cy, s, tilt, u, 6, over, line=0)
    hx, hy, hw, hb = Way([(45.6, (960, 760, 540, 16)), (46.2, (*aim(195, 262, 960, 420, 720), 6)), (46.85, (*aim(195, 262, 960, 420, 740), 4)), (47.5, (*aim(195, 250, 500, 420, 640), 8)), (48.3, (*aim(195, 250, 250, 420, 520), 12)), (49.9, (*aim(195, 250, 236, 420, 520), 11))])(t)
    phone(c, TST, t, hx, hy, hw, (0, hb, -1), smooth(ramp(t, 45.6, 45.95)))
    # the numbers, on their way
    hm = matrix(hx, hy, hw / 390, (0, hb, -1))(0); q0 = hm.mapXY(195 - 195, 278 + 47 - 422)
    for i, ((v, x, y), t1) in enumerate(zip(CELLS, lands)):
        k = ramp(t, t1 - 0.62, t1)
        if 0 < k < 1:
            e = inout(k); X, Y = spot(x, y); ax, ay = q0.x() + (i - 1) * 90, q0.y(); bx, by = mix(ax, X, e), mix(ay, Y, e) - math.sin(math.pi * e) * 210; size = mix(66, 7.0 * CK * s * 1.05, e); a = smooth(clamp((ay - by - 26) / 44)) if k < 0.6 else 1.0; text(c, v, bx, by + size * 0.35, size, 'Bold', AMBER, a, 'c', -0.01, shadow=0.9 * (1 - e)); dot(c, bx, by, 3 + 7 * (1 - e), 0.35 * (1 - e) * a)      # seen from when it is clear of the box: the last reading is still in there
        elif 0 <= t - t1 < 0.5: X, Y = spot(x, y); r = (t - t1) / 0.5; c.drawCircle(X, Y, 16 + 90 * out(r, 3), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=5 * (1 - r) + 0.3, Color4f=rgb((235, 150, 20), 0.9 * (1 - r))))
    g = skia.GradientShader.MakeLinear([skia.Point(0, 700), skia.Point(0, H)], [skia.Color4f(0.012, 0.02, 0.04, 0).toColor(), skia.Color4f(0.012, 0.02, 0.04, 0.96).toColor()], [0, 0.42]); c.drawRect(skia.Rect.MakeLTRB(0, 700, W, H), skia.Paint(Shader=g))
    for q in W10: q.draw(c, t)
    return p.done()


# ───────── 11. the invoice ─────────
W11 = [Words('And the *invoice?*', 92, 430, at['e11'][0], 52.5, 92, at=w_('e11', 0, 1, 2)), Words("That's *already|written.*", 92, 560, at['e11'][3], 52.5, 92, at=w_('e11', 3, 4, 5))]
def invoice(t, n):
    p = lay(t, n, 1330, 470); c = p.c; q_, i_ = page('quote-1'), page('inv-1'); w, h = q_.width(), q_.height(); T1 = Z.TURN
    # the quote that was agreed, turned over: and it is the invoice
    x, y, s = Way([(49.6, (1390, 900, 0.44)), (50.4, (1390, 600, 0.50)), (T1 + 0.4, (1390, 560, 0.52)), (51.8, (1430, 430, 0.70)), (53.2, (1430, 415, 0.72))])(t); b = Way([(T1 - 0.22, -12), (T1 + 0.5, 171), (53.2, 175)])(t); side = b < 90
    img = q_ if side else i_; b = b if side else b - 180
    def over(c):
        u = ramp(t, T1 + 0.45, T1 + 1.0)
        if not side and 0 < u < 1: Y = h * u; c.drawRect(skia.Rect.MakeLTRB(0, Y - 200, w, Y), skia.Paint(Shader=skia.GradientShader.MakeLinear([skia.Point(0, Y - 200), skia.Point(0, Y)], [rgb(AMBER, 0).toColor(), rgb(AMBER, 0.4).toColor()]))); c.drawRect(skia.Rect.MakeLTRB(0, Y - 3, w, Y + 3), skia.Paint(Color4f=rgb((255, 205, 110))))
    card(c, img, (0, 0, w, h), x, y, s, (4, b, 1.0), smooth(ramp(t, 49.6, 49.95)), 8, over, line=0)
    for q in W11: q.draw(c, t)
    return p.done()


# ───────── 12. all six, from the one drawing ─────────
def thumb(i):
    """(picture, the part of it to show, what it is called)"""
    if i == 0: im = shot('trade-draw', 176); return im, (260 * 2.2, 95 * 2.2, 720 * 2.2, 560 * 2.2), 'Drawing'
    if i == 1: im = shot('trade-calc', 150); return im, (590 * 2.3, 268 * 2.3, 480 * 2.3, 373 * 2.3), 'Calcs'
    if i == 2: im = page('cert-4'); return im, (1410, 360, 1080, 840), 'Test sheet'
    if i == 3: im = page('cert-1'); return im, (0, 0, im.width(), im.width() * 0.778), 'Certificate'
    if i == 4: im = page('quote-1'); return im, (0, 0, im.width(), im.width() * 0.778), 'Quote'
    im = page('inv-1'); return im, (0, 0, im.width(), im.width() * 0.778), 'Invoice'
def six(t, n, blur=0.0):
    p = lay(t, n, 960, 420, 1.2); c = p.c; w = 500; h = w * 0.778; k_ = smooth(ramp(t, 52.7, 55.4)); zoom = 1.08 - 0.08 * k_; c.save(); c.translate(W / 2, H / 2); c.scale(zoom, zoom); c.translate(-W / 2, -H / 2)
    X = [380, 960, 1540, 1540, 960, 380]; Y = [300, 300, 300, 770, 770, 770]; pts = [(X[i], Y[i]) for i in range(6)]
    # the current runs from the drawing to each in turn
    seg = [0, 580, 1160, 1630, 2210, 2790]; T = Z.SIX; far = np.interp(t, [T[0] - 0.05, *T[1:]], seg) if t > T[0] - 0.05 else 0; lines_on(c, pts, 0.95, 6, AMBER, False, True, max(0.0005, far / 2790))
    for i in range(6):
        u = ramp(t, T[i] - 0.10, T[i] + 0.34); q = 1 - smooth(u * 3)
        if q > 0: c.drawRRect(rr(X[i] - w / 2, Y[i] - h / 2, w, h, 14), skia.Paint(AntiAlias=True, Color4f=rgb((16, 26, 48), 0.75 * q))); c.drawRRect(rr(X[i] - w / 2, Y[i] - h / 2, w, h, 14), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=1.6, Color4f=rgb(ELEC, 0.38 * q))); text(c, thumb(i)[2], X[i], Y[i] + 12, 36, 'Medium', (120, 146, 196), 0.75 * q, 'c', -0.01)
        if u <= 0: continue
        e = spring(u, 1.5); im, src, name = thumb(i); s = w / src[2] * (0.72 + 0.28 * e); f = max(math.exp(-max(0, t - T[i]) * 5) * smooth(ramp(t, T[i] - 0.05, T[i] + 0.03)), 0.9 * math.exp(-max(0, t - 55.0) * 4.5) * smooth(ramp(t, 54.95, 55.03)))
        card(c, im, src, X[i], Y[i], s, (0, 0, 0), smooth(u * 2), 14 * src[2] / w, lambda c, q=src, f=f: c.drawRect(skia.Rect.MakeWH(q[2], q[3]), skia.Paint(Color4f=rgb((255, 225, 170), 0.55 * f))), edge=AMBER, line=0.55 + 0.45 * f)
        ww = width(name, 34, 'SemiBold') + 44; c.drawRRect(rr(X[i] - ww / 2, Y[i] + h / 2 - 34, ww, 58, 29), skia.Paint(AntiAlias=True, Color4f=rgb(AMBER, smooth(u * 2)))); text(c, name, X[i], Y[i] + h / 2 + 7, 34, 'SemiBold', (26, 18, 3), smooth(u * 2), 'c', -0.01)
    c.restore(); return p.done()
def closing(t, n):
    if t < Z.END_ - 0.35: return six(t, n)
    k = smooth(ramp(t, Z.END_ - 0.35, Z.END_ + 0.6)); a = six(min(t, 56.6), n).astype(np.float32) / 255; a = bokeh(a, 30 * k, 1 - 0.86 * k); p = Page(finish(a, n, 1.2, 0.3 * k, 1 - smooth(ramp(t, LONG - 0.7, LONG - 0.05))))
    end_card(p.c, t, Z.END_, 'Draw it *once.* The rest follows.', name_at=at['e12'][0] - 0.05, line_at=at['e12'][2:], y0=440, foot='The people, homes and prices shown are examples.'); return p.done()


# from when, what, and how it takes over from what was there: (how long, which way)
CUTS = [(0.0, opening, None), (9.62, rush, (0.7, 1)), (11.0, drawn_, (0.7, -1)), (16.05, wired, (0.7, 1)), (22.85, onfoot, (0.7, -1)), (26.45, sums, (0.7, 1)), (32.5, photo, (0.7, -1)), (38.42, shots, (0.7, 1)), (43.0, price, (0.7, -1)), (45.85, tests, (0.7, 1)), (49.85, invoice, (0.7, -1)), (52.85, closing, (0.7, 1))]
def frame(n):
    t = C.now(n); i = max(k for k in range(len(CUTS)) if CUTS[k][0] - (CUTS[k][2][0] / 2 if CUTS[k][2] else 0) <= t); t0, f, how = CUTS[i]
    if how and t < t0 + how[0] / 2:
        u = ramp(t, t0 - how[0] / 2, t0 + how[0] / 2); a = CUTS[i - 1][1](t, n).astype(np.float32) / 255; b = f(t, n).astype(np.float32) / 255; return np.clip(wipe(a, b, u, how[1]) * 255 + 0.5, 0, 255).astype(np.uint8)
    return f(t, n)


if __name__ == '__main__' and sys.argv[1:] == ['swings']: os.makedirs(SWING, exist_ok=True); json.dump(swings(), open(f'{SWING}/jobs.json', 'w')); print(len(LEVERS()), 'pictures of a lever part of the way over'); sys.exit()
if __name__ == '__main__': run('trade', frame, LONG)

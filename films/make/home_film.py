# The homeowners' film: "Your home, made clear". 96 beats a minute in the scenes' own seconds, a bar being two and a half of them.
from engine import *
import home_said as Z; from home_said import VOICE, YES, LONG, flicker
F = 'home'; C = Clock(F)
_phone = phone
def phone(*a, **k): return _phone(*a, clock='16:42', **k)   # the light outside is a December dusk
at = {k: said(F, k, v) for k, v in VOICE.items()}
SOLID, GLASS, WALK = Plate('home-solid'), Plate('home-glass'), Plate('walk'); SOLID.lit = True
@lru_cache(None)
def P(n): return Plate(n)
K = Current('house', 'Consumer unit'); BOARD = np.array(K.board, np.float32)
PW, PP = json.load(open(f'{S}/paths/walk.json'))['frames'], json.load(open(f'{S}/paths/propose.json'))['frames']
SOCK = [s for s in K.spots if s['kind'].startswith('socket')]; SWT = [s for s in K.spots if s['kind'] in ('switch1', 'switch2', 'switch-2way', 'dimmer', 'pull-cord', 'cooker-switch', 'fan-isolator', 'isolator', 'fcu')]; LAMP = [s for s in K.spots if 'light' in s['kind'] or 'lantern' in s['kind'] or 'batten' in s['kind']]
def part(J, i):
    """Where a path is at a frame of it, part-frames too."""
    i = clamp(i, 0, len(J) - 1); k = int(i); a, b = J[k], J[min(k + 1, len(J) - 1)]; return tuple(mix(a[q], b[q], i - k) for q in ('cx', 'cy', 'wide'))
INROOM = [(x, y, h) for x, y, h in ((3.6, -0.11, 0.45), (0.11, -0.6, 0.45), (0.11, -3.4, 0.45))]   # the living room's own sockets, on the face of the wall


# ───────── the street, and the house turning to glass ─────────
def fittings(img, cam, t, every, socket, switch, low=0.25):
    """Each kind of fitting answers as it is named, in a ripple out from the board."""
    def env(t0, d): u = t - t0 - d * 0.010; return 0 if u < 0 else low + 2.6 * math.exp(-u * 4.2) * min(1, u * 16)
    K.flash(img, cam, [(s['w'], env(socket, s['d'])) for s in SOCK], (1.0, 0.50, 0.10), 0.040); K.flash(img, cam, [(s['w'], env(switch, s['d'])) for s in SWT], (0.50, 0.78, 1.0), 0.034)


def street(t):
    f = min(t * 30, 350)
    if f < 150: a, z, cam = SOLID.frame(f); a = a.copy()
    else:
        a, z, cam = GLASS.frame(f); a = a.copy()
        if f < 212:
            u = ramp(t, 5.0, 6.75); R = 3.2 + 22 * u ** 1.7; b, zs, _ = SOLID.frame(f); w = where(zs, cam); d = np.sqrt(((w - BOARD) ** 2).sum(-1)); far = smooth(ramp(t, 5.9, 6.9)); m = np.clip((R - d) / 0.45, 0, 1); m = np.maximum(m, (d > 22) * far)[..., None]
            a = b * (1 - m) + a * m; e = np.exp(-((d - R) / (0.07 + 0.004 * d)) ** 2) * 2.4 + np.exp(-((d - R + 0.5) / 0.55) ** 2) * 0.30 * (d < R + 0.5); e = e * np.clip((13.5 - d) / 4.0, 0, 1) * clamp((13.0 - R) / 3.5) * clamp(u * 12); a += e[..., None] * np.array(AMB, np.float32)
    if t > 6.55:
        r = (t - 6.6) * 30; K.light(a, cam, r, t, 0.95); fittings(a, cam, t, 0, Z.SOCKET + 0.05, Z.SWITCH + 0.05)
    return tone(a) * smooth(ramp(t, -0.4, 0.5) * 0.7 + 0.3), cam


HOME3D = Take('home-3d', [(9.8, 0), (14.1, 129)]); WALKT = Take('home-walk', [(13.4833, 0), (13.55, 0.125), (13.65, 0.78), (13.75, 2), (13.85, 3.78), (13.95, 6.125), (13.75 + 8 / 30, 8), (13.75 + 156 / 30, 156)])
def steps(t): x = (t - 13.75) * 30; return 0.0 if x < -8 else (x + 8) ** 2 / 32 if x < 8 else min(x, 156.0)      # it sets off gently, and the way itself comes gently to its end
def walkroom(t): a, _, cam = WALK.frame(steps(t)); return tone(a), cam


# ───────── a fuse, and what it looks after ─────────
FUSE = Take('home-fuse', Z.FUSE)


# ───────── something not working ─────────
def landing(t):
    f = clamp((t - 22.3) * 30, 0, 270); a, _, _ = P('land-on').frame(f); b, _, _ = P('land-off').frame(f); return a * flicker(t) + b * (1 - flicker(t))
WRONG = Take('home-wrong', Z.WRONG)


# ───────── a socket here, a light there ─────────
PROP = Take('home-propose', Z.PROP)
def propidx(t): return clamp((t - 31.25) * 30, 0, 564)
def wall(t):
    f = propidx(t)
    if t < YES: a, _, cam = P('wall-off').frame(min(f, 350)); return a, cam
    b, _, cam = P('wall-on').frame(max(f, 300)); k = smooth(ramp(t, YES, YES + 0.36)) ** 2          # a lamp is far brighter than a picture can show, so it has to start from very little
    if k < 0.98 and f <= 350: a, _, _ = P('wall-off').frame(f); return a * (1 - k) + b * k, cam
    return b, cam
FACE = -3.95 + 0.0
def onwall(x, h, w, tall): return [(x - w / 2, FACE, h - tall / 2), (x + w / 2, FACE, h - tall / 2), (x + w / 2, FACE, h + tall / 2), (x - w / 2, FACE, h + tall / 2)]
SPOT1, SPOT2 = onwall(3.30, 0.45, 0.160, 0.100), onwall(1.30, 1.80, 0.17, 0.34)
def outlines(c, cam, t, on1, on2, off=1e9):
    for box, t0 in ((SPOT1, on1), (SPOT2, on2)):
        if t < t0: continue
        q, z = seen(box, cam, W, H); a = 1 - smooth(ramp(t, off, off + 0.35)); beat = 0.5 + 0.5 * math.cos((t - t0) * 2 * math.pi / 1.25); lines_on(c, [tuple(v) for v in q], a * (0.72 + 0.28 * beat), 3.6, u=ramp(t, t0, t0 + 0.4))
        x, y = q.mean(0); r = ramp(t, t0, t0 + 0.7)
        if 0 < r < 1: c.drawCircle(x, y, 40 + 90 * out(r, 3), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=4 * (1 - r) + 0.3, Color4f=rgb(AMBER, 0.9 * (1 - r))))
QUOTE = Take('home-quote', Z.QUOTE); YEST = Take('home-yes', Z.SAYYES); CERTS = Take('home-certs', Z.CERTS)


# ───────── where the phone is held ─────────
# One and the same phone from ten seconds in until the end: (its middle, how wide its screen is, how it leans), never put down and
# never jumping. Twice it is a window on the room behind it, and then goes along the path that the room was drawn for.
def walking(t): return *part(PW, (t - 13.75) * 30), 0, 0
def showing(t): return *part(PP, propidx(t)), 0, 0
HELD = [
    # from filling the frame to being held in it, to where the walk begins
    Way([(10.25, (960, 540, 1920, 0, 0)), (12.15, (1335, 545, 452, -13, 2.2)), (12.95, (1335, 540, 452, -10, 1.6)), (13.85, walking(13.85))], stop=speed(walking, 13.86)), walking,
    # a fuse; and then what is wrong, said, shown and sent
    Way([(18.7, walking(18.7)), (19.35, (*aim(150, 330, 1300, 470, 640), -7, 1.2)), (19.85, (*aim(170, 360, 1300, 480, 640), -7, 1.2)), (20.5, (*aim(195, 560, 1300, 560, 640), -6, 1.0)), (20.95, (*aim(195, 580, 1300, 560, 640), -6, 1.0)), (21.5, (*aim(195, 392, 1300, 540, 720), -4, 0.6)), (22.25, (*aim(195, 392, 1290, 540, 745), -3, 0.4)),
         (23.0, (*aim(230, 90, 590, 330, 640), 8, -1.2)), (23.5, (*aim(195, 330, 560, 520, 640), 7, -1.0)), (24.0, (*aim(195, 380, 560, 500, 660), 6, -0.8)), (24.4, (*aim(195, 365, 560, 440, 740), 5, -0.7)), (25.15, (*aim(195, 380, 560, 470, 740), 5, -0.7)), (25.8, (*aim(195, 300, 560, 520, 730), 5, -0.7)), (26.5, (*aim(195, 330, 560, 520, 730), 5, -0.7)), (27.05, (*aim(195, 480, 560, 500, 700), 5, -0.6)), (27.9, (*aim(195, 480, 560, 510, 700), 5, -0.6)), (28.7, (*aim(195, 590, 560, 560, 740), 5, -0.6)), (29.7, (*aim(195, 600, 560, 560, 740), 5, -0.6)), (30.3, (*aim(195, 660, 560, 640, 690), 4, -0.5)), (31.25, showing(31.25))], start=speed(walking, 18.69), stop=speed(showing, 31.27)), showing,
    # the quote, a yes, and the certificates
    Way([(37.35, showing(37.35)), (38.0, (*aim(195, 200, 905, 470, 560), 3, -0.3)), (38.6, (*aim(195, 215, 905, 480, 560), 3, -0.3)), (39.1, (*aim(195, 300, 905, 520, 580), 3, -0.3)), (41.0, (*aim(195, 320, 905, 530, 590), 2, -0.2)), (41.45, (*aim(170, 215, 905, 470, 640), 2, -0.2)), (42.5, (*aim(170, 225, 905, 480, 640), 2, -0.2)), (43.2, (*aim(195, 300, 905, 560, 430), 1, 0)), (43.7, (905, 560, 430, 0, 0)),
         (44.35, (*aim(120, 420, 1330, 520, 620), -7, 1.0)), (45.2, (*aim(195, 200, 1330, 420, 640), -7, 1.0)), (46.1, (*aim(195, 300, 1330, 480, 700), -6, 0.8)), (47.3, (*aim(195, 320, 1330, 520, 720), -5, 0.7)), (48.4, (*aim(195, 330, 1330, 540, 740), -5, 0.6)), (50.4, (*aim(195, 340, 1330, 540, 755), -4, 0.4))], start=speed(showing, 37.34))]
def held(t): return HELD[sum(t >= k for k in (13.85, 18.7, 31.25, 37.35))](t)


# ───────── the words ─────────
def w_(i, *n): a = at[i]; return [a[k] for k in n]
WORDS = [
    Words('This is your *home.*', 112, 208, at['c1'][0], 3.95, 112, at=at['c1']),
    Words('And this is everything|*behind the walls.*', 112, 176, at['c2'][0], 6.56, 92, at=[at['c2'][0], at['c2'][1], at['c2'][2], at['c2'][3], *at['c2'][4:]]),
    Words('Every *cable.*', 112, 176, at['c3'][0], 10.46, 92, at=w_('c3', 0, 1)), Words('Every *socket.*', 112, 278, at['c3'][2], 10.46, 92, at=w_('c3', 2, 3)), Words('Every *switch.*', 112, 380, at['c3'][4], 10.46, 92, at=w_('c3', 4, 5)),
    Words('Drawn by|your electrician,', 128, 430, at['c3b'][0], 13.55, 88, at=w_('c3b', 0, 1, 2, 3)), Words('*and shared|with you.*', 128, 646, at['c3b'][4], 13.55, 88, at=w_('c3b', 4, 5, 6, 7)),
    Words('Open it on|your phone,', 84, 470, at['c4'][0], 15.45, 76, at=w_('c4', 0, 1, 2, 3, 4)), Words('*and walk|from room|to room.*', 84, 440, at['c4'][5], 18.65, 76, at=w_('c4', 5, 6, 7, 8, 9, 10)),
    Words('Press a *fuse,*', 118, 400, at['c5'][0], 22.35, 100, at=w_('c5', 0, 1, 2)), Words('and see exactly|what it *looks after.*', 118, 540, at['c5'][3], 22.35, 72, 'Medium', at=w_('c5', 3, 4, 5, 6, 7, 8, 9)),
    Words('Something|*not working?*', 1050, 430, at['c6'][0], 23.92, 104, at=w_('c6', 0, 1, 2)), Words("Say what's wrong,", 1050, 420, at['c6'][3], 28.25, 76, at=w_('c6', 3, 4, 5)), Words('add a photo,', 1050, 518, at['c6'][6], 28.25, 76, at=w_('c6', 6, 7, 8)), Words('*and pick the days|that suit you.*', 1050, 616, at['c6'][9], 28.25, 76, at=w_('c6', 9, 10, 11, 12, 13, 14, 15)),
    Words("And if it can't wait,", 1050, 470, at['c7'][0], 30.95, 76, at=w_('c7', 0, 1, 2, 3, 4)), Words('*say so.*', 1050, 600, at['c7'][5], 30.95, 124, at=w_('c7', 5, 6)),
    Words("Don't describe it.", 110, 380, at['c8'][8], 37.25, 92, at=w_('c8', 8, 9, 10)), Words('*Show it.*', 110, 500, at['c8'][11], 37.25, 124, at=w_('c8', 11, 12)),
    Words('Your quote|comes back', 84, 200, at['c9'][0], 40.5, 80, at=w_('c9', 0, 1, 2, 3)), Words('*with everything|in its place.*', 84, 376, at['c9'][4], 40.5, 70, at=w_('c9', 4, 5, 6, 7, 8)),
    Words('Happy?', 84, 220, at['c9b'][0], 43.45, 100, at=w_('c9b', 0)), Words('Say *yes,*', 84, 340, at['c9b'][1], 43.45, 100, at=w_('c9b', 1, 2)), Words('with one tap.', 84, 440, at['c9b'][3], 43.45, 70, 'Medium', at=w_('c9b', 3, 4, 5)),
    Words('When the work is done,', 112, 380, at['c10'][1], 46.75, 66, 'Medium', at=w_('c10', 1, 2, 3, 4, 5)), Words('your certificates|are *all here.*', 112, 486, at['c10'][6], 46.75, 92, at=w_('c10', 6, 7, 8, 9, 10)), Words('Safe,|*and easy to find.*', 112, 440, at['c10'][11], 49.75, 96, at=w_('c10', 11, 12, 13, 14, 15)),
    Words("Your home's electrics,", 112, 190, at['c11'][0], 55.0, 92, at=w_('c11', 0, 1, 2)), Words('*made clear.*', 112, 316, at['c11'][3], 55.0, 124, at=w_('c11', 3, 4)),
]


def frame(n):
    t = C.now(n)
    # the picture behind
    if t < 13.95:
        a, cam = street(t)
        if t > 10.0: k = smooth(ramp(t, 10.1, 11.6)); a = bokeh(a, 30 * k, 1 - 0.55 * k)
        if t > 13.35: b, _ = walkroom(t); a = over_(a, b, smooth(ramp(t, 13.4, 13.9)))
    elif t < 22.9:
        a, cam = walkroom(t); k = smooth(ramp(t, 18.6, 19.5))
        if k > 0:
            v = 0 if t < 21.0 else 0.35 + 1.7 * math.exp(-(t - 21.0) * 2.6); r, _, cam = WALK.frame(steps(t)); r = r.copy(); q = [(p, v) for p in INROOM]
            if v: K.flash(r, cam, q, (1.0, 0.50, 0.08), 0.075)
            a = bokeh(tone(r), 24 * k, 1 - 0.44 * k)
        if t > 22.3: a = wipe(a, bokeh(tone(landing(t)), 9, 0.82), ramp(t, 22.3, 23.0), -1)
    elif t < 31.55:
        k = smooth(ramp(t, 23.2, 24.4)); a = bokeh(tone(landing(t)), 9 + 9 * k, 0.82 - 0.2 * k)
        if t > 31.0: b, _ = wall(t); a = wipe(a, tone(b), ramp(t, 31.0, 31.55), 1)
    elif t < 50.35:
        b, cam = wall(t); a = tone(b)
        if t > 43.6: k = smooth(ramp(t, 43.7, 44.6)); a = bokeh(a, 24 * k, 1 - 0.42 * k)
        if t > 49.75: b, _, _ = P('home-hero').frame(0); b = b.copy(); K.light(b, P('home-hero').pose(0), 99, t, 0.95); a = wipe(a, tone(b), ramp(t, 49.75, 50.35), -1)
    else:
        f = clamp((t - 50.3) * 30, 0, 210); b, _, cam = P('home-hero').frame(f); b = b.copy(); K.light(b, cam, 99, t, 0.95); K.flash(b, cam, [(s['w'], 0.28) for s in SOCK], (1.0, 0.50, 0.10), 0.04); k = smooth(ramp(t, 54.9, 56.0)); a = bokeh(tone(b), 34 * k, 1 - 0.78 * k)
    p = Page(finish(a, n, dim=1 - smooth(ramp(t, LONG - 0.7, LONG - 0.05)))); c = p.c
    # what is held in front of it
    if 10.0 <= t < 50.35:
        x, y, w, ry, rz = held(t); x += 1250 * inout(ramp(t, 49.7, 50.34)); lean = (0, ry, rz); on = []
        # which take is on it, and how far it has taken over from the one before
        for take, a, b in ((HOME3D, 10.02, 10.3), (WALKT, 13.45, 13.85), (FUSE, 18.72, 19.0), (WRONG, 22.65, 22.9), (PROP, 31.28, 31.45), (QUOTE, 37.4, 37.65), (YEST, 40.98, 41.16), (CERTS, 43.72, 43.95), (None, 60, 61)):
            u = smooth(ramp(t, a, b))
            if u > 0: on.append((take, u))
        k = max((i for i, (_, u) in enumerate(on) if u >= 1), default=0)
        for i, (take, u) in enumerate(on[k:]): phone(c, take, t, x, y, w, lean, u, 1 if i == 0 else 0, glare=mix(0.05, 0.03, bump(t, 13.45, 13.85, 18.7, 19.0) + bump(t, 31.25, 31.45, 37.35, 37.65)), hand=1 if u >= 1 or i == 0 else 0)
    if 31.6 < t < 44.3:
        cam = P('wall-off').pose(min(propidx(t), 350)) if t < YES else P('wall-on').pose(max(300, propidx(t))); T0 = 31.25; outlines(c, cam, t, T0 + 34 / 30, T0 + 74 / 30, YES)
    # what is said
    if 31.4 < t < 35.0:
        # each on whichever side of the phone the wall is clear: the phone goes across from the one to the other in between
        c8 = at['c8']; Words('Want a|socket *here,*', 1325, 330, c8[0], c8[4] - 0.23, 92, at=[c8[0], c8[1], c8[2], c8[3]]).draw(c, t); Words('and a|light *there?*', 108, 612, c8[4], c8[8] - 0.42, 92, at=[c8[4], c8[5], c8[6], c8[7]]).draw(c, t)
    for q in WORDS: q.draw(c, t)
    end_card(c, t, 55.35, 'Ask your *electrician.*', name_at=at['c12'][0] - 0.05, line_at=at['c12'][2:], y0=440)
    return p.done()


if __name__ == '__main__': run('home', frame, LONG)

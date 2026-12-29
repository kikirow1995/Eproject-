# Everything a frame of a film is put together from: the pictures, the light laid over them, the devices with the app on
# them, and the words. Sizes are in the film's own dots, 1920 by 1080.
import bisect, json, math, os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2, skia
from functools import lru_cache
from clock import FPS, SLOW, Clock
S = os.environ['FILMS']
W, H = 1920, 1080
NAVY, INK, WHITE, SOFT, AMBER, BLUE, GREEN = (13, 18, 28), (9, 12, 19), (246, 243, 236), (190, 197, 210), (255, 176, 32), (96, 165, 250), (52, 211, 153)


# ───────── time ─────────
def clamp(x, a=0.0, b=1.0): return a if x < a else b if x > b else x
def ramp(t, a, b): return clamp((t - a) / (b - a)) if b != a else float(t >= a)
def smooth(u): u = clamp(u); return u * u * (3 - 2 * u)
def inout(u): u = clamp(u); return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2
def out(u, p=4): return 1 - (1 - clamp(u)) ** p
def spring(u, over=1.35): u = clamp(u); return 1 + (over + 1) * (u - 1) ** 3 + over * (u - 1) ** 2
def bump(t, a, b, c, d): """Comes on between a and b and goes again between c and d."""; return smooth(ramp(t, a, b)) * (1 - smooth(ramp(t, c, d)))
def mix(a, b, k): return a + (b - a) * k
def rgb(c, a=1.0): return skia.Color4f(c[0] / 255, c[1] / 255, c[2] / 255, clamp(a))


def slopes(T, Y, first=None, last=None):
    """How fast to be going at each key, so that nothing ever goes past a key and has to come back."""
    h, d = [b - a for a, b in zip(T, T[1:])], [(b - a) / (t2 - t1) for a, b, t1, t2 in zip(Y, Y[1:], T, T[1:])]; m = [d[0] if first is None else first]
    for a, b, p, q in zip(d, d[1:], h, h[1:]): w1, w2 = 2 * q + p, q + 2 * p; m.append((w1 + w2) / (w1 / a + w2 / b) if a * b > 0 else 0.0)
    return m + [d[-1] if last is None else last]
def between(T, Y, M, t):
    """Where that has got to at t."""
    if t <= T[0]: return Y[0]
    if t >= T[-1]: return Y[-1]
    i = bisect.bisect_right(T, t) - 1; s = T[i + 1] - T[i]; u = (t - T[i]) / s; v = 1 - u
    return (1 + 2 * u) * v * v * Y[i] + u * v * v * s * M[i] + u * u * (3 - 2 * u) * Y[i + 1] - u * u * v * s * M[i + 1]
def speed(f, t, e=0.01): """How fast a way is going at t."""; return tuple((b - a) / (2 * e) for a, b in zip(f(t - e), f(t + e)))


NEAR = [(math.sin(math.pi * q / 8), 0.5 * (1 + math.cos(math.pi * q / 4))) for q in range(-3, 4)]; NEAR = [(q / 4, w / sum(w for _, w in NEAR)) for q, (_, w) in zip(range(-3, 4), NEAR)]
class Way:
    """Numbers that change with time: Way([(t, (x, y, …)), …]). It goes through each of them without stopping there, unless the next is the
    same, and is evened out over `soft` seconds, so that nothing sets off or pulls up sharply. start, stop: how fast it is going already at
    its first, and still at its last. loose: swinging a little wide of them, as somebody walking does. plain: straight from one to the next."""
    def __init__(self, keys, soft=0.3, start=None, stop=None, loose=False, plain=False):
        self.one = not isinstance(keys[0][1], (tuple, list)); P = [(v,) if self.one else tuple(v) for _, v in keys]; self.T = [t for t, _ in keys]; self.soft = 0 if plain else soft; self.Y = list(zip(*P)); self.M = []; T = self.T
        for i, y in enumerate(self.Y):
            if plain: self.M.append(None)
            elif loose: self.M.append([start[i] if start else (y[1] - y[0]) / (T[1] - T[0]) * 0.6] + [(y[k + 1] - y[k - 1]) / (T[k + 1] - T[k - 1]) for k in range(1, len(T) - 1)] + [stop[i] if stop else 0.0])
            else: self.M.append(slopes(T, y, start[i] if start else 0.0, stop[i] if stop else 0.0))
    def at(self, t): return [float(np.interp(t, self.T, y)) if m is None else between(self.T, y, m, t) for y, m in zip(self.Y, self.M)]
    def __call__(self, t):
        h = min(self.soft / 2, t - self.T[0], self.T[-1] - t)      # less and less of it toward either end, so that it starts and ends just where it says
        if h <= 1e-6: r = self.at(t)
        else: q = [(w, self.at(t + h * s)) for s, w in NEAR]; r = [sum(w * v[i] for w, v in q) for i in range(len(self.Y))]
        return r[0] if self.one else tuple(r)


# ───────── words ─────────
@lru_cache(None)
def face(weight='SemiBold'): return skia.Typeface.MakeFromFile(f'{S}/fonts/inter/InterDisplay-{weight}.ttf')
@lru_cache(None)
def font(size, weight='SemiBold'): f = skia.Font(face(weight), size); f.setEdging(skia.Font.Edging.kAntiAlias); f.setSubpixel(True); f.setHinting(skia.FontHinting.kNone); return f


@lru_cache(None)
def pairs(weight='SemiBold'):
    """How much closer some pairs of letters sit, out of the lettering itself (Skia leaves it out)."""
    from fontTools.ttLib import TTFont
    t = TTFont(f'{S}/fonts/inter/InterDisplay-{weight}.ttf'); cm = t.getBestCmap(); u = t['head'].unitsPerEm; k = {}
    for lk in t['GPOS'].table.LookupList.Lookup:
        for st in lk.SubTable:
            if st.LookupType == 9: st = st.ExtSubTable
            if st.LookupType != 2: continue
            cov = {g: i for i, g in enumerate(st.Coverage.glyphs)}
            if st.Format == 1: k.setdefault('one', []).append((cov, [{r.SecondGlyph: (r.Value1.XAdvance if r.Value1 and hasattr(r.Value1, 'XAdvance') else 0) for r in p.PairValueRecord} for p in st.PairSet]))
            else: k.setdefault('many', []).append((cov, st.ClassDef1.classDefs, st.ClassDef2.classDefs, [[(c.Value1.XAdvance if c.Value1 and hasattr(c.Value1, 'XAdvance') else 0) for c in r.Class2Record] for r in st.Class1Record]))
    return cm, u, k


@lru_cache(None)
def closer(a, b, weight):
    cm, u, k = pairs(weight); a, b = cm.get(ord(a)), cm.get(ord(b))
    for cov, sets in k.get('one', []):
        if a in cov and b in sets[cov[a]]: return sets[cov[a]][b] / u
    for cov, c1, c2, m in k.get('many', []):
        if a in cov:
            v = m[c1.get(a, 0)][c2.get(b, 0)]
            if v: return v / u
    return 0.0


@lru_cache(None)
def set_line(text, size, weight, track):
    """Where each letter of a line goes: [(x, letters)…] and how wide it is."""
    f = font(size, weight); xs = []; x = 0.0
    for i, ch in enumerate(text): xs.append(x); x += f.measureText(ch) + track * size; x += closer(ch, text[i + 1], weight) * size if i + 1 < len(text) else 0
    return xs, x - track * size


def text(c, s, x, y, size=80, weight='SemiBold', colour=WHITE, a=1.0, align='l', track=-0.018, blur=0, shadow=0.0):
    xs, w = set_line(s, size, weight, track); x0 = x - (w / 2 if align == 'c' else w if align == 'r' else 0); f = font(size, weight); b = skia.TextBlobBuilder(); g = f.textToGlyphs(s); b.allocRunPos(f, g, [skia.Point(x0 + q, y) for q in xs]); blob = b.make()
    if shadow and a > 0.01: p = skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0.01, 0.015, 0.03, clamp(shadow * a)), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, size * 0.22)); c.drawTextBlob(blob, 0, size * 0.03, p);
    p = skia.Paint(AntiAlias=True, Color4f=rgb(colour, a))
    if blur > 0.3: p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur))
    c.drawTextBlob(blob, 0, 0, p); return w


def width(s, size, weight='SemiBold', track=-0.018): return set_line(s, size, weight, track)[1]


class Words:
    """A line said on the screen, word by word. *Starred* words are in the film's colour. A | starts a new line."""
    def __init__(self, s, x, y, t0, t1, size=92, weight='SemiBold', align='l', step=0.085, lead=1.06, hot=AMBER, colour=WHITE, shadow=0.55, at=None, go=0.28, rise=0.42, track=-0.022):
        self.t0, self.t1, self.go, self.size, self.weight, self.colour, self.hot, self.shadow, self.rise, self.track = t0, t1, go, size, weight, colour, hot, shadow, rise, track; self.w = []; n = 0
        for i, ln in enumerate(s.split('|')):
            star = False; ws = []
            for q in ln.strip().split(' '):
                s0 = q.startswith('*'); star = star or s0; e0 = bool(re.search(r'\*[.,?!…]*$', q)); ws.append((q.replace('*', ''), star)); star = star and not e0
            sp = width(' ', size, weight, track) if False else size * 0.235; wid = [width(q, size, weight, track) for q, _ in ws]; tot = sum(wid) + sp * (len(ws) - 1); xx = x - (tot / 2 if align == 'c' else tot if align == 'r' else 0)
            for (q, st), wd in zip(ws, wid): self.w.append((q, st, xx, y + i * size * lead, (at[n] if at and n < len(at) else t0 + n * step))); xx += wd + sp; n += 1
        self.box = None
    def draw(self, c, t):
        if t < self.t0 - 0.02 or t > self.t1 + self.go or LAYER == 'under': return
        c = getattr(c, 'real', c)
        off = ramp(t, self.t1, self.t1 + self.go); oa = 1 - smooth(off)
        for q, st, x, y, t0 in self.w:
            u = ramp(t, t0, t0 + 0.5)
            if u <= 0: continue
            e = out(u, 4); a = smooth(ramp(t, t0, t0 + 0.26)) * oa; dy = (1 - e) * self.size * self.rise - off * off * self.size * 0.12
            text(c, q, x, y + dy, self.size, self.weight, self.hot if st else self.colour, a, 'l', self.track, blur=(1 - e) * self.size * 0.07, shadow=self.shadow)


# ───────── what was filmed of the app ─────────
# A take is counted in thirtieths of a second. It is filmed at just the moments that the film shows (through.py works them out), so
# every picture of the film has one of its own, however fast or slowly the take is run.
@lru_cache(None)
def clip(name):
    j = json.load(open(f'{S}/clips/{name}/clip.json')); j['name'] = name; j.setdefault('at', list(range(j['n']))); j.setdefault('file', list(range(j['n']))); return j
@lru_cache(12)
def picture(name, i): d = f'{S}/clips/{name}/'; return skia.Image.MakeFromEncoded(skia.Data.MakeFromFileName(d + (f'{i:05d}.jpg' if os.path.exists(d + f'{i:05d}.jpg') else f'{i:04d}.jpg'))).makeRasterImage()
def nearest(name, m):
    """Which of a take's pictures was filmed closest to that moment of it."""
    a = clip(name)['at']; i = bisect.bisect_left(a, m); return 0 if i == 0 else len(a) - 1 if i == len(a) else i if a[i] - m < m - a[i - 1] else i - 1
def shot(name, m): return picture(name, clip(name)['file'][nearest(name, m)])


class Take:
    """A piece of filmed app, and which moment of it is up when. at: [(film's time, the take's), …]. It may run quicker here and slower
    there, but goes smoothly from one pace to the next. A None among them leaves out what comes between: the one is let go of for the other."""
    def __init__(self, name, at):
        self.name = name; self.parts = []; k = 0
        for q in [i for i, v in enumerate(at) if v is None] + [len(at)]: T, Y = [float(a) for a, _ in at[k:q]], [float(b) for _, b in at[k:q]]; self.parts.append((T, Y, slopes(T, Y) if q - k > 1 else [0.0])); k = q + 1
    def _on(self, t): return max((i for i, p in enumerate(self.parts) if p[0][0] <= t), default=0)
    @property
    def c(self): return clip(self.name)
    def n(self, t): return between(*self.parts[self._on(t)], t)
    def when(self, m):
        """When in the film a moment of the take comes; None if it is left out."""
        if m <= self.parts[0][1][0]: return self.parts[0][0][0] - (self.parts[0][1][0] - m) / 30
        if m >= self.parts[-1][1][-1]: return self.parts[-1][0][-1] + (m - self.parts[-1][1][-1]) / 30
        for p in self.parts:
            if p[1][0] <= m <= p[1][-1]:
                a, b = p[0][0], p[0][-1]
                for _ in range(40): c = (a + b) / 2; a, b = (c, b) if between(*p, c) < m else (a, c)
                return b
    def image(self, t):
        """What it shows. Where the app puts up a new page all at once, the one before is let go of gently."""
        im = shot(self.name, self.n(t)); a = self.c['at']; k = self._on(t); T, Y, _ = self.parts[k]; go = []; now = nearest(self.name, self.n(t))
        if k and t - T[0] < 0.13: go.append(((t - T[0]) / 0.13, shot(self.name, self.parts[k - 1][1][-1])))
        for i in self.c.get('swaps', ()):
            if i <= now and a[i] > Y[0] + 0.5 and (w := self.when(max(Y[0], (a[i - 1] + a[i]) / 2))) is not None and t - w < 0.13: go = [(max(0, t - w) / 0.13, picture(self.name, self.c['file'][i - 1]))]      # from the very first picture that would show it
        if not go: return im
        s = skia.Surface(im.width(), im.height()); c = s.getCanvas(); c.drawImage(im, 0, 0); c.drawImage(go[0][1], 0, 0, skia.SamplingOptions(), skia.Paint(Alphaf=1 - smooth(go[0][0]))); return s.makeImageSnapshot().makeRasterImage()
    def finger(self, t):
        """Where the finger is, how hard it presses and how much of it there is. It comes and goes softly, always in the place where it is used."""
        p = self.c['points']; at = lambda q: p[nearest(self.name, self.n(q))]; near = [at(t + q * 0.012) for q in (0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5)]; x, y = next((q for q in near if q[3]), near[0])[:2]
        return x, y, sum(q[2] for q in near[:5]) / 5, smooth(sum(q[3] for q in near) / 11) * smooth(min([abs(t - p[0][0]) / 0.1 for p in self.parts[1:]], default=1))      # gone, too, for a moment where something is left out
    def taps(self, t):
        """Presses going on now: (x, y, how far through)."""
        return [(x, y, (t - w) / 0.52) for f, x, y in self.c['taps'] for w in [self.when(f)] if w is not None and 0 <= t - w < 0.52]


# ───────── devices ─────────
def rr(x, y, w, h, r): return skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x, y, w, h), r, r)


@lru_cache(None)
def glyphs():
    """The clock's neighbours at the top of a phone: signal, wireless and battery, drawn plainly."""
    p = skia.Path()
    for i in range(4): h = 4 + i * 2.3; p.addRRect(rr(i * 4.7, 11 - h, 3.1, h, 0.9))
    q = skia.Path(); cx, cy = 29.5, 10.6
    for r in (9.4, 6.0): q.addArc(skia.Rect.MakeLTRB(cx - r, cy - r, cx + r, cy + r), 226, 88)
    return p, q


def topbar(c, colour, clock='10:24', light=True):
    """The strip at the top of a phone, 390 by 47."""
    c.drawRect(skia.Rect.MakeWH(390, 47.5), skia.Paint(Color=colour)); w = WHITE if light else (20, 24, 32); text(c, clock, 34, 31, 16.5, 'SemiBold', w, 1, track=-0.01)
    c.save(); c.translate(296, 19); p, q = glyphs(); pt = skia.Paint(AntiAlias=True, Color4f=rgb(w)); c.drawPath(p, pt); s = skia.Paint(AntiAlias=True, Color4f=rgb(w), Style=skia.Paint.kStroke_Style, StrokeWidth=2.0, StrokeCap=skia.Paint.kRound_Cap); c.drawPath(q, s); c.drawCircle(29.5, 9.7, 1.6, pt)
    c.drawRRect(rr(42.6, 0.6, 21, 10.6, 3.2), skia.Paint(AntiAlias=True, Color4f=rgb(w, 0.5), Style=skia.Paint.kStroke_Style, StrokeWidth=1.1)); c.drawRRect(rr(44.4, 2.4, 14.6, 7, 1.8), pt); c.drawRRect(rr(64.9, 4.1, 1.7, 3.8, 0.9), skia.Paint(AntiAlias=True, Color4f=rgb(w, 0.5))); c.restore()
    c.drawCircle(195, 23, 7.2, skia.Paint(AntiAlias=True, Color=skia.ColorSetRGB(0, 0, 0))); c.drawCircle(195, 23, 2.6, skia.Paint(AntiAlias=True, Color=skia.ColorSetRGB(16, 22, 36)))


def matrix(cx, cy, s, tilt=(0, 0, 0), far=2600.0):
    """A flat thing turned in space, its middle at cx, cy: tilt is how far it leans (about across, about upright, about towards us), in degrees."""
    a, b, g = [math.radians(v) for v in tilt]; ca, sa, cb, sb, cg, sg = math.cos(a), math.sin(a), math.cos(b), math.sin(b), math.cos(g), math.sin(g)
    R = np.array([[cb, 0, sb], [0, 1, 0], [-sb, 0, cb]]) @ np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]]) @ np.array([[cg, -sg, 0], [sg, cg, 0], [0, 0, 1]])
    def at(z=0.0): M = np.array([[R[0, 0] * s, R[0, 1] * s, R[0, 2] * z * s], [R[1, 0] * s, R[1, 1] * s, R[1, 2] * z * s], [-R[2, 0] * s / far, -R[2, 1] * s / far, 1 - R[2, 2] * z * s / far]]); T = np.array([[1, 0, cx], [0, 1, cy], [0, 0, 1.0]]) @ M; return skia.Matrix(list(T.flatten()))
    return at


def finger(c, take, t, scale=1.0, show=1.0):
    """Where the finger is, and the ring that goes out from a press."""
    x, y, down, on = take.finger(t); y += 47 if take.c['h'] == 797 else 0
    for tx, ty, u in take.taps(t):
        ty += 47 if take.c['h'] == 797 else 0
        if u >= 0: e = out(u, 3); c.drawCircle(tx, ty, (9 + 26 * e) * scale, skia.Paint(AntiAlias=True, Color4f=rgb(AMBER, 0.85 * (1 - u) ** 1.4 * show), Style=skia.Paint.kStroke_Style, StrokeWidth=3.2 * scale * (1 - 0.6 * u)))
    show *= smooth(on)
    if show > 0.01:
        r = (15.5 - 3 * down) * scale; c.drawCircle(x, y + 2 * scale, r + 1, skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0, 0, 0, 0.35 * show), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 5 * scale))); c.drawCircle(x, y, r, skia.Paint(AntiAlias=True, Color4f=skia.Color4f(1, 1, 1, (0.46 + 0.16 * down) * show))); c.drawCircle(x, y, r, skia.Paint(AntiAlias=True, Color4f=skia.Color4f(1, 1, 1, 0.8 * show), Style=skia.Paint.kStroke_Style, StrokeWidth=1.3 * scale))


def phone(c, take, t, cx, cy, wide, tilt=(0, 0, 0), a=1.0, shade=1.0, over=None, glare=0.05, hand=1.0, clock='10:24', cut=None, rim=(150, 160, 178)):
    """A phone, its screen `wide` dots across, with the app on it. over(c): anything more to draw on the screen, in the app's own dots (390 by 844)."""
    if a <= 0.002: return
    s = wide / 390; at = matrix(cx, cy, s, tilt); lay = a < 0.995
    if lay: c.saveLayer(None, skia.Paint(Alphaf=a))
    B, E, R = 9.5, 3.4, 55.0   # black edge, metal edge, how round
    if shade > 0:
        c.save(); c.concat(at(-40)); c.translate(-195, -422); c.drawRRect(rr(-B - E + 6, -B - E + 34, 390 + 2 * (B + E) - 12, 844 + 2 * (B + E) - 10, R + 14), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0, 0, 0.01, 0.62 * shade), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 30))); c.restore()
    turned = abs(tilt[0]) + abs(tilt[1]) > 0.5
    if turned:
        for z in np.linspace(-26, -1, 14):
            k = 0.30 + 0.42 * ((z + 26) / 25) ** 2; c.save(); c.concat(at(float(z))); c.translate(-195, -422); c.drawRRect(rr(-B - E, -B - E, 390 + 2 * (B + E), 844 + 2 * (B + E), R + B + E - 4), skia.Paint(AntiAlias=True, Color4f=rgb([v * k for v in rim]))); c.restore()
    c.save(); c.concat(at(0)); c.translate(-195, -422)
    g = skia.GradientShader.MakeLinear([skia.Point(-10, 0), skia.Point(400, 860)], [skia.ColorSetRGB(*[int(v) for v in rim]), skia.ColorSetRGB(*[int(v * 0.42) for v in rim]), skia.ColorSetRGB(*[int(min(255, v * 1.12)) for v in rim]), skia.ColorSetRGB(*[int(v * 0.36) for v in rim])], [0, 0.35, 0.62, 1])
    if not turned:
        for bx, by, bh in ((-B - E - 2.2, 188, 58), (-B - E - 2.2, 258, 58), (390 + B + E - 1.2, 214, 92)): c.drawRRect(rr(bx, by, 3.4, bh, 1.6), skia.Paint(AntiAlias=True, Color4f=rgb([v * 0.55 for v in rim])))
    c.drawRRect(rr(-B - E, -B - E, 390 + 2 * (B + E), 844 + 2 * (B + E), R + B + E - 4), skia.Paint(AntiAlias=True, Shader=g)); c.drawRRect(rr(-B, -B, 390 + 2 * B, 844 + 2 * B, R + B - 5), skia.Paint(AntiAlias=True, Color=skia.ColorSetRGB(5, 6, 9)))
    c.clipRRect(rr(0, 0, 390, 844, R - 7), True); im = take.image(t); top = im.makeSubset(skia.IRect.MakeXYWH(4, 2, 1, 1)).makeRasterImage() if False else None
    q = im.width() / 390; px = np.zeros((1, 1, 4), np.uint8); im.readPixels(skia.ImageInfo.Make(1, 1, skia.kRGBA_8888_ColorType, skia.kUnpremul_AlphaType), px, 4, int(195 * q), 2); topbar(c, skia.ColorSetRGB(*[int(v) for v in px[0, 0, :3]]), clock, int(px[0, 0, :3].sum()) < 400)
    c.drawImageRect(im, skia.Rect.MakeWH(im.width(), im.height()), skia.Rect.MakeXYWH(0, 47, 390, 797), skia.SamplingOptions(skia.CubicResampler.CatmullRom()) if wide > im.width() else skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear))
    if over: over(c)
    finger(c, take, t, 1.0, hand); c.drawRRect(rr(130, 832, 130, 4.6, 2.3), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(1, 1, 1, 0.55)))
    if glare: g = skia.GradientShader.MakeLinear([skia.Point(-60, 0), skia.Point(330, 560)], [skia.Color4f(1, 1, 1, glare * 1.6).toColor(), skia.Color4f(1, 1, 1, glare * 0.5).toColor(), skia.Color4f(1, 1, 1, 0).toColor()], [0, 0.42, 0.425]); c.drawRect(skia.Rect.MakeWH(390, 844), skia.Paint(Shader=g))
    c.restore()
    if lay: c.restore()


def on_phone(cx, cy, wide, x, y): s = wide / 390; return cx + (x - 195) * s, cy + (y + 47 - 422) * s


def laptop(c, take, t, cx, cy, wide, tilt=(0, 0, 0), a=1.0, shade=1.0, over=None, glare=0.035, hand=1.0, base=True):
    """A laptop's screen, `wide` dots across, with the app on it."""
    if a <= 0.002: return
    w, h = take.c['w'], take.c['h']; s = wide / w; at = matrix(cx, cy, s, tilt); lay = a < 0.995
    if lay: c.saveLayer(None, skia.Paint(Alphaf=a))
    k = w / 1440; B, E, R = 17 * k, 3 * k, 22 * k; X, Y = -w / 2, -h / 2
    if shade > 0: c.save(); c.concat(at(-60)); c.translate(X, Y); c.drawRRect(rr(-B, -B + 60 * k, w + 2 * B, h + 2 * B, R), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0, 0, 0.01, 0.6 * shade), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 60 * k))); c.restore()
    if base:
        c.save(); c.concat(at(0)); c.translate(X, Y); y0 = h + B + E; g = skia.GradientShader.MakeLinear([skia.Point(0, y0), skia.Point(0, y0 + 44 * k)], [skia.ColorSetRGB(176, 183, 196), skia.ColorSetRGB(112, 119, 133), skia.ColorSetRGB(46, 50, 60)], [0, 0.25, 1]); p = skia.Path(); e = 118 * k; p.moveTo(-e, y0); p.lineTo(w + e, y0); p.lineTo(w + e, y0 + 16 * k); p.quadTo(w + e - 6 * k, y0 + 40 * k, w + e - 70 * k, y0 + 42 * k); p.lineTo(-e + 70 * k, y0 + 42 * k); p.quadTo(-e + 6 * k, y0 + 40 * k, -e, y0 + 16 * k); p.close(); c.drawPath(p, skia.Paint(AntiAlias=True, Shader=g)); c.drawRRect(rr(w / 2 - 110 * k, y0, 220 * k, 13 * k, 6 * k), skia.Paint(AntiAlias=True, Color=skia.ColorSetRGB(88, 94, 107))); c.restore()
    turned = abs(tilt[0]) + abs(tilt[1]) > 0.5
    if turned:
        for z in np.linspace(-20 * k, -1, 9): v = 0.25 + 0.35 * ((z + 20 * k) / (20 * k)); c.save(); c.concat(at(float(z))); c.translate(X, Y); c.drawRRect(rr(-B - E, -B - E, w + 2 * (B + E), h + 2 * (B + E), R + B), skia.Paint(AntiAlias=True, Color4f=rgb([170 * v, 178 * v, 192 * v]))); c.restore()
    c.save(); c.concat(at(0)); c.translate(X, Y); c.drawRRect(rr(-B - E, -B - E, w + 2 * (B + E), h + 2 * (B + E), R + B), skia.Paint(AntiAlias=True, Color=skia.ColorSetRGB(150, 158, 173))); c.drawRRect(rr(-B, -B, w + 2 * B, h + 2 * B, R + B - 3 * k), skia.Paint(AntiAlias=True, Color=skia.ColorSetRGB(6, 7, 10))); c.drawCircle(w / 2, -B / 2, 2.6 * k, skia.Paint(AntiAlias=True, Color=skia.ColorSetRGB(26, 32, 46)))
    c.clipRRect(rr(0, 0, w, h, R * 0.45), True); im = take.image(t); c.drawImageRect(im, skia.Rect.MakeWH(im.width(), im.height()), skia.Rect.MakeWH(w, h), skia.SamplingOptions(skia.CubicResampler.CatmullRom()) if wide > im.width() else skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear))
    if over: over(c)
    if take.c.get('mouse'): pointer(c, take, t, hand)
    else: finger(c, take, t, 1.15, hand)
    if glare: g = skia.GradientShader.MakeLinear([skia.Point(0, 0), skia.Point(w * 0.62, h * 0.9)], [skia.Color4f(1, 1, 1, glare * 1.5).toColor(), skia.Color4f(1, 1, 1, glare * 0.4).toColor(), skia.Color4f(1, 1, 1, 0).toColor()], [0, 0.55, 0.553]); c.drawRect(skia.Rect.MakeWH(w, h), skia.Paint(Shader=g))
    c.restore()
    if lay: c.restore()


@lru_cache(None)
def arrow():
    p = skia.Path(); p.moveTo(0, 0); p.lineTo(0, 17.2); p.lineTo(3.9, 13.5); p.lineTo(6.5, 19.6); p.lineTo(9.3, 18.4); p.lineTo(6.8, 12.4); p.lineTo(12.2, 12.2); p.close(); return p


def pointer(c, take, t, show=1.0, size=1.5):
    x, y, down, on = take.finger(t)
    for tx, ty, u in take.taps(t):
        if u >= 0: e = out(u, 3); c.drawCircle(tx, ty, 8 + 30 * e, skia.Paint(AntiAlias=True, Color4f=rgb(AMBER, 0.9 * (1 - u) ** 1.4 * show), Style=skia.Paint.kStroke_Style, StrokeWidth=3.4 * (1 - 0.6 * u)))
    show *= smooth(on)
    if show > 0.01: c.save(); c.translate(x, y); k = size * (1.0 - 0.12 * down); c.scale(k, k); c.drawPath(arrow(), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0, 0, 0, 0.45 * show), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 2.4))); c.drawPath(arrow(), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(1, 1, 1, show))); c.drawPath(arrow(), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0.03, 0.04, 0.07, show), Style=skia.Paint.kStroke_Style, StrokeWidth=1.1, StrokeJoin=skia.Paint.kRound_Join)); c.restore()


def tablet(c, take, t, cx, cy, wide, tilt=(0, 0, 0), a=1.0, shade=1.0, over=None, glare=0.04, hand=1.0):
    """A tablet lying on its side, its screen `wide` dots across."""
    if a <= 0.002: return
    w, h = take.c['w'], take.c['h']; s = wide / w; at = matrix(cx, cy, s, tilt); k = w / 1180; B, E, R = 24 * k, 3.4 * k, 26 * k; X, Y = -w / 2, -h / 2; lay = a < 0.995
    if lay: c.saveLayer(None, skia.Paint(Alphaf=a))
    if shade > 0: c.save(); c.concat(at(-40)); c.translate(X, Y); c.drawRRect(rr(-B + 8, -B + 46 * k, w + 2 * B - 16, h + 2 * B, R + B), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0, 0, 0.01, 0.6 * shade), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 46 * k))); c.restore()
    if abs(tilt[0]) + abs(tilt[1]) > 0.5:
        for z in np.linspace(-20 * k, -1, 10): v = 0.25 + 0.4 * ((z + 20 * k) / (20 * k)) ** 2; c.save(); c.concat(at(float(z))); c.translate(X, Y); c.drawRRect(rr(-B - E, -B - E, w + 2 * (B + E), h + 2 * (B + E), R + B), skia.Paint(AntiAlias=True, Color4f=rgb([160 * v, 168 * v, 184 * v]))); c.restore()
    c.save(); c.concat(at(0)); c.translate(X, Y); c.drawRRect(rr(-B - E, -B - E, w + 2 * (B + E), h + 2 * (B + E), R + B), skia.Paint(AntiAlias=True, Color=skia.ColorSetRGB(148, 156, 172))); c.drawRRect(rr(-B, -B, w + 2 * B, h + 2 * B, R + B - 3), skia.Paint(AntiAlias=True, Color=skia.ColorSetRGB(5, 6, 9)))
    c.clipRRect(rr(0, 0, w, h, R * 0.6), True); im = take.image(t); c.drawImageRect(im, skia.Rect.MakeWH(im.width(), im.height()), skia.Rect.MakeWH(w, h), skia.SamplingOptions(skia.CubicResampler.CatmullRom()) if wide > im.width() else skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear))
    if over: over(c)
    finger(c, take, t, 1.15, hand)
    if glare: g = skia.GradientShader.MakeLinear([skia.Point(0, 0), skia.Point(w * 0.6, h * 0.95)], [skia.Color4f(1, 1, 1, glare * 1.5).toColor(), skia.Color4f(1, 1, 1, glare * 0.4).toColor(), skia.Color4f(1, 1, 1, 0).toColor()], [0, 0.5, 0.503]); c.drawRect(skia.Rect.MakeWH(w, h), skia.Paint(Shader=g))
    c.restore()
    if lay: c.restore()


# ───────── the app's own mark, and the end of a film ─────────
@lru_cache(None)
def bolt():
    """The bolt in the app's mark, just as it is there, in a square of 64."""
    p = skia.Path(); p.moveTo(35, 9); p.lineTo(17, 36); p.lineTo(30, 36); p.lineTo(27, 55); p.lineTo(47, 27); p.lineTo(33, 27); p.close(); return p


def drawn(c, path, u, paint):
    """The first part of a line, as if being drawn; gives where it has got to."""
    m = skia.PathMeasure(path, False); L = m.getLength(); q = skia.Path(); m.getSegment(0, L * clamp(u), q, True); c.drawPath(q, paint); r = m.getPosTan(L * clamp(u)); return r[0] if r else None


# ───────── the picture under it all ─────────
@lru_cache(None)
def edges(k=0.34, w=W, h=H):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); d = np.sqrt(((x - w / 2) / (w / 2)) ** 2 * 0.62 + ((y - h / 2) / (h / 2)) ** 2 * 0.5); return (1 - k * np.clip(d - 0.35, 0, 1) ** 1.7)[..., None].astype(np.float32)


@lru_cache(None)
def grains(): r = np.random.default_rng(7); g = r.normal(0, 1, (4, H + 64, W + 64)).astype(np.float32); return np.stack([cv2.GaussianBlur(q, (0, 0), 0.65) for q in g]) * 1.7


def finish(a, n, grain=1.5, vignette=0.34, dim=1.0):
    """From nought-to-one to the film's dots, darker toward the corners, with a little grain so that nothing bands."""
    n = n * 30 // FPS; g = grains()[n % 4]; i, j = (n * 37) % 64, (n * 53) % 64; b = a * edges(vignette) if vignette else a
    if dim != 1.0: b = b * dim
    b = b * 255 + g[i:i + H, j:j + W, None] * grain * (0.55 + 0.45 * (1 - b[..., 1:2])); return np.clip(b + 0.5, 0, 255).astype(np.uint8)


# A film is drawn in two goes, so that when what is said changes only the second has to be done again. 'under' is everything but the
# words; 'over' is the words alone, on nothing; 'all' is both at once.
LAYER = 'all'
def layer(k): global LAYER; LAYER = k
class Deaf:
    """What the rest is drawn on while only the words are wanted: it takes no notice."""
    def __init__(self, real): self.real = real
    def __getattr__(self, _): return lambda *a, **k: None


class Page:
    """A frame being drawn on: starts as a picture (or one colour) and ends as the film's dots."""
    def __init__(self, a=None, colour=NAVY):
        self.a = np.zeros((H, W, 4), np.uint8)
        if LAYER == 'over':
            if a is not None and a.shape == self.a.shape: self.a[:] = a
        else: self.a[..., 3] = 255; self.a[..., :3] = colour if a is None else a
        self.s = skia.Surface(self.a, skia.kRGBA_8888_ColorType, skia.kPremul_AlphaType); self.c = self.s.getCanvas()      # the words' colours are kept thinned by how much of each dot they cover, so that they can be added on, and mixed
        if LAYER == 'over': self.c = Deaf(self.c)
    def done(self): self.s.flushAndSubmit(); return self.a if LAYER == 'over' else self.a[..., :3]


def back(top=(20, 28, 44), low=(7, 10, 16), glow=None):
    """A plain dark ground, lighter toward the middle; glow: (x, y, how wide, colour, how much)."""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); d = np.clip(np.sqrt(((x - W / 2) / W) ** 2 + ((y - H * 0.42) / H) ** 2) / 0.75, 0, 1)[..., None]; a = (np.array(top, np.float32) * (1 - d) + np.array(low, np.float32) * d) / 255
    for g in ([glow] if glow and not isinstance(glow, list) else glow or []): gx, gy, r, col, k = g; e = np.exp(-(((x - gx) ** 2 + (y - gy) ** 2) / (2 * r * r)))[..., None]; a = a + e * np.array(col, np.float32) / 255 * k
    return a.astype(np.float32)


def soft(a, r):
    """Out of focus: what is bright spreads into discs, as through a lens."""
    if r < 0.6: return a
    k = max(1, int(r // 6)); s = cv2.resize(a, (a.shape[1] // k, a.shape[0] // k), interpolation=cv2.INTER_AREA) if k > 1 else a; q = r / k; n = int(q) * 2 + 3; y, x = np.mgrid[0:n, 0:n].astype(np.float32) - n // 2; m = np.clip(q + 0.5 - np.sqrt(x * x + y * y), 0, 1); m /= m.sum(); s = cv2.filter2D(s, -1, m, borderType=cv2.BORDER_REPLICATE); return cv2.resize(s, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR) if k > 1 else s

# What the app is shown on and with in the films that follow it closely: the drawing board that goes on for ever, a page as a
# sheet in space, where a place in the building is on the app's own page, and the corners of a camera's view.
from engine import *
ELEC = (96, 165, 255)


# ───────── the stage the app is shown on: a drawing board that goes on for ever ─────────
@lru_cache(8)
def ground(gx, gy, k): return back((17, 27, 50), (5, 8, 15), [(gx, gy, 520, (52, 104, 210), 0.20 * k), (gx, 1180, 700, (255, 170, 40), 0.05 * k)])
def stage(c, t, drift=0.10, a=1.0, y0=655):
    """Lines of a blueprint running away to the skyline, moving slowly under whatever stands on it."""
    p = skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=1.3)
    g = skia.GradientShader.MakeLinear([skia.Point(0, y0), skia.Point(0, H)], [rgb(ELEC, 0).toColor(), rgb(ELEC, 0.10 * a).toColor(), rgb(ELEC, 0.30 * a).toColor()], [0, 0.35, 1]); p.setShader(g); vx = W / 2 - 60 * math.sin(t * 0.13)
    q = skia.Path()
    for i in range(-26, 27): q.moveTo(vx + i * 26, y0); q.lineTo(vx + i * 330, H + 40)
    u = (t * drift) % 1.0
    for i in range(1, 26):
        z = i - u
        if z > 0.35: y = y0 + (H + 40 - y0) * 0.9 / z; q.moveTo(0, y); q.lineTo(W, y)
    c.drawPath(q, p)


def lay(t, n, gx=1200, gy=430, k=1.0, vig=0.30): p = Page(finish(ground(gx, gy, k), n, vignette=vig)); stage(p.c, t); return p


# ───────── anything flat, turned in space ─────────
def card(c, img, src, cx, cy, s, tilt=(0, 0, 0), a=1.0, r=16.0, over=None, shade=1.0, line=0.16, edge=(150, 190, 255), glare=0.0):
    """A piece of a picture as a sheet with round corners. src: x, y, w, h in the picture's own dots; s: how large. over(c) draws on it, from its top left corner."""
    if a <= 0.003: return
    x, y, w, h = src; m = matrix(cx, cy, s, tilt)
    if a < 0.997: c.saveLayer(None, skia.Paint(Alphaf=a))
    if shade: c.save(); c.concat(m(-30)); c.translate(-w / 2, -h / 2); c.drawRRect(rr(6 / s, 34 / s, w - 12 / s, h, r), skia.Paint(AntiAlias=True, Color4f=skia.Color4f(0, 0, 0.012, 0.62 * shade), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 34 / s))); c.restore()
    c.save(); c.concat(m(0)); c.translate(-w / 2, -h / 2); c.save(); c.clipRRect(rr(0, 0, w, h, r), True); c.drawImageRect(img, skia.Rect.MakeXYWH(x, y, w, h), skia.Rect.MakeWH(w, h), skia.SamplingOptions(skia.CubicResampler.CatmullRom()) if s > 1.05 else skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear), None)
    if over: over(c)
    if glare: c.drawRect(skia.Rect.MakeWH(w, h), skia.Paint(Shader=skia.GradientShader.MakeLinear([skia.Point(0, 0), skia.Point(w * 0.6, h)], [skia.Color4f(1, 1, 1, glare).toColor(), skia.Color4f(1, 1, 1, 0).toColor()], [0, 0.5])))
    c.restore()
    if line: c.drawRRect(rr(0, 0, w, h, r), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=1.6 / s, Color4f=rgb(edge, line)))
    c.restore()
    if a < 0.997: c.restore()


@lru_cache(None)
def pic(path): return skia.Image.MakeFromEncoded(skia.Data.MakeFromFileName(path)).makeRasterImage()
def page(n): return pic(f'{S}/pdf/pg-{n}.png')


def aimed(take, px, py, fx, fy, wide):
    """Where a screen's middle has to be for one spot of the app to sit at one spot of the frame."""
    w, h = take.c['w'], take.c['h']; s = wide / w; return fx - (px - w / 2) * s, fy - (py - h / 2) * s, wide


def eyes(take, t, pts):
    """Where places of the building are on the app's own page, by the app's own camera."""
    k = take.c['cams'][nearest(take.name, take.n(t))]; m = np.array(k['m'], np.float64).reshape(4, 4).T; x, y, w, h = k['r']; p = np.c_[np.asarray(pts, np.float64), np.ones(len(pts))] @ m.T; z = p[:, 3]; zz = np.maximum(z, 1e-3)
    return np.c_[x + (p[:, 0] / zz + 1) / 2 * w, y + (1 - p[:, 1] / zz) / 2 * h], z


# ───────── a take that fills the frame ─────────
_flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
LIN = ((np.arange(256) / 255) ** 2.2).astype(np.float32)
@lru_cache(6)
def seen_(name, f, crop=None):
    a = cv2.imread(f'{S}/clips/{name}/{f:05d}.jpg')
    if crop: h, w = a.shape[:2]; x0, y0, x1, y1 = [round(v) for v in (crop[0] * w, crop[1] * h, crop[2] * w, crop[3] * h)]; a = a[y0:y1, x0:x1]
    return cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
@lru_cache(4)
def gone(name, f, g, crop=None):
    """How far every part of the picture goes from one picture to the next."""
    a, b = [cv2.cvtColor(cv2.resize(seen_(name, k, crop), (W // 2, H // 2), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY) for k in (f, g)]; return cv2.resize(_flow.calc(a, b, None), (W, H), interpolation=cv2.INTER_LINEAR) * 2
@lru_cache(2)
def fixed(own):
    """Where the app's own menus and buttons are, which stand still while the building goes by: 1 there, 0 elsewhere. own: x, y, w, h of each, and how round its corners are."""
    m = np.zeros((H, W), np.float32)
    for x, y, w, h, r in own: cv2.rectangle(m, (x + r, y), (x + w - r, y + h), 1, -1); cv2.rectangle(m, (x, y + r), (x + w, y + h - r), 1, -1); [cv2.circle(m, (a, b), r, 1, -1, cv2.LINE_AA) for a in (x + r, x + w - r) for b in (y + r, y + h - r) if r]
    return m
def still(take, t, moving=True, crop=None, own=()):
    """What a take shows at a moment, or a part of it (from where to where, across and down, the whole being one). Where it moves quickly it is smeared by as much as a camera would smear it, whose shutter is open for half the time; what is the app's own (own: where) stands still and is not, and nothing of it is smeared over what is beside it."""
    name = take.name; m = take.n(t)
    i = nearest(name, m); fs = take.c['file']; q = seen_(name, fs[i], crop)
    if not moving or i + 1 >= len(fs) or fs[i + 1] == fs[i] or take.c['at'][i + 1] - take.c['at'][i] > 1.5: return q[..., ::-1].astype(np.float32) / 255
    fl = gone(name, fs[i], fs[i + 1], crop) * 0.5; far = float(np.percentile(np.abs(fl).max(-1), 98))
    if far < 1.2: return q[..., ::-1].astype(np.float32) / 255
    a = cv2.LUT(q, LIN); k = int(clamp(math.ceil(far / 2.5), 2, 24)); X, Y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    m = fixed(own); free = (1 - m)[..., None]; b = np.dstack([a * free, free]); s = np.zeros_like(b)
    for j in range(k): u = (j + 0.5) / k - 0.5; s += cv2.remap(b, X - fl[..., 0] * u, Y - fl[..., 1] * u, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    r = np.where(s[..., 3:] > 0.02, s[..., :3] / np.maximum(s[..., 3:], 0.02), a); return (r * free + a * (1 - free))[..., ::-1] ** (1 / 2.2)


def brackets(c, x, y, w, h, a, l=90, th=7):
    q = skia.Path()
    for sx, sy, dx, dy in ((x, y, 1, 1), (x + w, y, -1, 1), (x + w, y + h, -1, -1), (x, y + h, 1, -1)): q.moveTo(sx + dx * l, sy); q.lineTo(sx, sy); q.lineTo(sx, sy + dy * l)
    c.drawPath(q, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=th, StrokeCap=skia.Paint.kRound_Cap, StrokeJoin=skia.Paint.kRound_Join, Color4f=rgb(WHITE, a)))

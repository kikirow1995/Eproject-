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
    q = take.c['cams']; k = q[int(clamp(round(take.n(t)), 0, len(q) - 1))]; m = np.array(k['m'], np.float64).reshape(4, 4).T; x, y, w, h = k['r']; p = np.c_[np.asarray(pts, np.float64), np.ones(len(pts))] @ m.T; z = p[:, 3]; zz = np.maximum(z, 1e-3)
    return np.c_[x + (p[:, 0] / zz + 1) / 2 * w, y + (1 - p[:, 1] / zz) / 2 * h], z


def brackets(c, x, y, w, h, a, l=90, th=7):
    q = skia.Path()
    for sx, sy, dx, dy in ((x, y, 1, 1), (x + w, y, -1, 1), (x + w, y + h, -1, -1), (x, y + h, 1, -1)): q.moveTo(sx + dx * l, sy); q.lineTo(sx, sy); q.lineTo(sx, sy + dy * l)
    c.drawPath(q, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=th, StrokeCap=skia.Paint.kRound_Cap, StrokeJoin=skia.Paint.kRound_Join, Color4f=rgb(WHITE, a)))

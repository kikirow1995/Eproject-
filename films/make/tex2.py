# More surfaces drawn by code: oak planks, a rug, prints for the walls. python tex2.py
import os, sys; from tex import *; import math
try: import skia
except ImportError: skia = None   # Blender's own Python only wants the rug's pattern
T = os.environ['FILMS'] + '/tex'


def oak():
    """Wide oak planks, laid along: each its own board out of a tree, so its rings run through it their own way."""
    ppm, W, H = 640, 4.4, 1.8; w, h = int(W * ppm), int(H * ppm); x, y = grid(h, w, ppm); bh = 0.2; n = 9; row = np.floor(y / bh).astype(int) % n; q = np.random.default_rng(5); off = q.uniform(0, 2.2, n)[row]; xs = (x + off) % W; c = np.floor(xs / 2.2).astype(int); u = xs % 2.2; v = y % bh - bh / 2
    def per(a, b): return q.uniform(a, b, (n, 2)).astype(np.float32)[row, c]
    warp = noise(h, w, 380, 11, 4, 0.5) - 0.5; fine = noise(h, w, 60, 12, 3, 0.6) - 0.5
    cy, tilt, depth, bow = per(-0.16, 0.16), per(-0.02, 0.02), per(0.01, 0.06), per(-0.10, 0.10); d = np.sqrt((v - cy + bow * (u - 1.1) ** 2 * 0.12) ** 2 + (depth + tilt * u) ** 2) + warp * 0.018 + fine * 0.0022
    ring = (d / 0.0085) % 1.0; ring = np.where(ring < 0.75, ring / 0.75, (1 - ring) / 0.25) ** 2.2
    g = np.zeros((h, w), np.float32)
    for k, (sx, sy, a) in enumerate([(150, 0.9, 1.0), (60, 0.6, 0.7), (300, 3, 0.7)]): z = np.random.default_rng(80 + k).standard_normal((h, w)).astype(np.float32); z = gaussian_filter(z, (sy, sx), mode='wrap'); g += a * z / z.std()
    pores = np.clip((g - 1.3) * 0.7, 0, 1); base = pick([(0.60, 0.455, 0.315), (0.64, 0.49, 0.345), (0.565, 0.425, 0.29), (0.62, 0.465, 0.32), (0.585, 0.44, 0.30)], q.integers(0, 5, (n, 2)))[row, c] * per(0.93, 1.06)[..., None]
    col = mixc(base, (0.40, 0.275, 0.165), np.clip(ring * 0.42 + 0.06 * g, 0, 0.7)); col = mixc(col, (0.24, 0.155, 0.09), pores * 0.55); gap = np.minimum(np.minimum(y % bh, bh - y % bh), np.minimum(u, 2.2 - u)); col = mixc(col, (0.10, 0.065, 0.04), np.clip(1 - gap / 0.0016, 0, 1))
    save('oak', np.clip(col, 0, 1), normal(np.clip(gap / 0.004, 0, 1) * 1.0 - 0.12 * pores - 0.05 * ring, ppm, 0.0016))


def rugness(x, y, W=2.7, H=1.85):
    """How dark the rug is at a place on it: thin lines crossing in lozenges, some broken, with a border left plain."""
    k = 0.46; a = (x / k + y / (k * 0.72)); b = (x / k - y / (k * 0.72)); wob = 0.02 * np.sin(x * 23 + y * 7) + 0.015 * np.sin(y * 31 - x * 11); A = np.abs((a + wob) % 1 - 0.5); B = np.abs((b - wob) % 1 - 0.5); line = np.maximum(np.clip((0.036 - np.abs(A - 0.0)) / 0.012, 0, 1), np.clip((0.036 - np.abs(B - 0.0)) / 0.012, 0, 1))
    e = np.minimum(np.minimum(x, W - x), np.minimum(y, H - y)); return line * np.clip((e - 0.05) / 0.01, 0, 1)


def prints():
    def canvas(w, h, bg): s = skia.Surface(w, h); c = s.getCanvas(); c.clear(skia.Color(*bg)); return s, c
    def P(rgb, a=255, st=None): p = skia.Paint(AntiAlias=True, Color=skia.Color(*rgb, a)); (p.setStyle(skia.Paint.kStroke_Style), p.setStrokeWidth(st), p.setStrokeCap(skia.Paint.kRound_Cap)) if st else None; return p
    # hills one behind another, and a low sun
    s, c = canvas(1500, 1000, (236, 225, 205)); c.drawCircle(1010, 400, 130, P((232, 150, 52))); r = np.random.default_rng(3)
    for i, (col, y0, a) in enumerate((((163, 178, 176), 520, 60), ((104, 134, 140), 600, 80), ((52, 86, 98), 690, 90), ((22, 48, 62), 790, 70), ((12, 26, 38), 890, 50))):
        p = skia.Path(); p.moveTo(0, 1000); f = r.uniform(0, 6.28, 4)
        for x in range(0, 1501, 6): p.lineTo(x, y0 + a * (0.6 * math.sin(x / 260 + f[0]) + 0.3 * math.sin(x / 120 + f[1]) + 0.12 * math.sin(x / 47 + f[2])))
        p.lineTo(1500, 1000); p.close(); c.drawPath(p, P(col))
    s.makeImageSnapshot().save(f'{T}/art-hills.png')
    # rounded shapes balanced on each other
    s, c = canvas(900, 1200, (240, 232, 216))
    for (x, y, w, h, col) in ((250, 760, 420, 230, (27, 54, 70)), (330, 560, 290, 200, (222, 144, 58)), (300, 380, 330, 180, (150, 168, 160)), (420, 235, 170, 145, (92, 60, 44))): c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x, y, w, h), h * 0.5, h * 0.5), P(col))
    c.drawLine(120, 995, 780, 995, P((27, 54, 70), 255, 7)); s.makeImageSnapshot().save(f'{T}/art-stones.png')
    # one leafy stem, in line
    s, c = canvas(900, 1200, (233, 226, 212)); c.save(); c.translate(450, 1080); stem = skia.Path(); stem.moveTo(0, 0); stem.cubicTo(30, -330, -60, -620, 20, -930); c.drawPath(stem, P((30, 58, 60), 255, 7)); m = skia.PathMeasure(stem, False)
    for i in range(15):
        pos, tan = m.getPosTan(m.getLength() * (0.16 + i * 0.058)); a = math.degrees(math.atan2(tan.y(), tan.x())); side = 1 if i % 2 else -1; L = 215 - i * 8; c.save(); c.translate(pos.x(), pos.y()); c.rotate(a + side * (52 - i * 1.2)); lf = skia.Path(); lf.moveTo(0, 0); lf.cubicTo(L * 0.3, -L * 0.27, L * 0.75, -L * 0.22, L, 0); lf.cubicTo(L * 0.75, L * 0.22, L * 0.3, L * 0.27, 0, 0); c.drawPath(lf, P((52, 92, 88) if i % 3 else (201, 132, 58))); c.drawLine(0, 0, L * 0.92, 0, P((233, 226, 212), 160, 3)); c.restore()
    c.restore(); s.makeImageSnapshot().save(f'{T}/art-leaf.png')


if __name__ == '__main__': oak(); prints(); print('drawn')

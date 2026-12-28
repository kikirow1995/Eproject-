# An architect's plan of the films' house, ground floor, drawn from the app's own building: what an electrician is given to trace over.
import os, json, math, sys, numpy as np, skia
S = os.environ['FILMS'] + '/'
j = json.load(open(S + 'geo/house.json')); K = 168; W, H = 2400, 1650; OX, OY = 330, 250   # dots to a metre; where the corner of the house is
surf = skia.Surface(W, H); c = surf.getCanvas(); c.clear(skia.Color(250, 248, 243))
face = {w: skia.Typeface.MakeFromFile(S + f'fonts/barlow/Barlow-{w}.ttf') for w in (400, 600)}
INK = skia.Color(38, 42, 52); THIN = skia.Color(112, 118, 130)
X = lambda x: OX + x * K; Y = lambda y: OY + y * K
def pen(w, col=INK, dash=None): p = skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=w, Color=col); (p.setPathEffect(skia.DashPathEffect.Make(dash, 0)) if dash else None); return p
fill = lambda col: skia.Paint(AntiAlias=True, Color=col)
def text(s, x, y, size=26, w=400, col=INK, align='c', turn=0, track=0):
    f = skia.Font(face[w], size); f.setSubpixel(True); wide = f.measureText(s) + track * len(s); c.save(); c.translate(x, y); c.rotate(turn); at = {'c': -wide / 2, 'l': 0, 'r': -wide}[align]
    for ch in s: c.drawString(ch, at, size * 0.35, f, fill(col)); at += f.measureText(ch) + track
    c.restore()
line = lambda x0, y0, x1, y1, p: c.drawLine(x0, y0, x1, y1, p)
rooms = [r for r in j['rooms'] if r['b'] == 'House' and r['storey'] == 0]
# the floor tiles of the wet rooms and the kitchen, faint
for r in rooms:
    if r['type'] in ('kitchen', 'utility', 'wc'):
        P = [(X(p['x']), Y(p['y'])) for p in r['poly']]; x0, y0, x1, y1 = min(p[0] for p in P), min(p[1] for p in P), max(p[0] for p in P), max(p[1] for p in P); q = pen(1, skia.Color(214, 216, 220)); s = K * 0.4
        for i in range(1, int((x1 - x0) / s) + 1): line(x0 + i * s, y0, x0 + i * s, y1, q)
        for i in range(1, int((y1 - y0) / s) + 1): line(x0, y0 + i * s, x1, y0 + i * s, q)
# walls: outer ones thick and solid, inner ones thin
walls = {}
for r in rooms:
    P = r['poly']
    for a, b in zip(P, P[1:] + P[:1]):
        if a['x'] == b['x']: walls.setdefault(('x', a['x']), []).append(sorted((a['y'], b['y'])))
        else: walls.setdefault(('y', a['y']), []).append(sorted((a['x'], b['x'])))
OUT = 0.27; IN = 0.1
def slab(axis, at, a, b):
    outer = (axis == 'x' and at in (0, 9)) or (axis == 'y' and at in (0, 7)); t = OUT if outer else IN; lo, hi = (-t + IN / 2, IN / 2) if at == 0 else (-IN / 2, t - IN / 2) if outer else (-IN / 2, IN / 2)
    e = OUT - IN / 2 if outer else 0
    r = skia.Rect.MakeLTRB(X(at + lo), Y(a - e), X(at + hi), Y(b + e)) if axis == 'x' else skia.Rect.MakeLTRB(X(a - e), Y(at + lo), X(b + e), Y(at + hi)); c.drawRect(r, fill(INK)); return lo, hi
done = {}
for (axis, at), runs in walls.items():
    runs.sort(); m = []
    for a, b in runs:
        if m and a <= m[-1][1] + 1e-6: m[-1][1] = max(m[-1][1], b)
        else: m.append([a, b])
    for a, b in m: done[(axis, at)] = slab(axis, at, a, b)
# doors, windows
PAPER = skia.Color(250, 248, 243)
for o in j['openings']:
    if o['b'] != 'House' or o['storey']: continue
    up = abs(o['angle']) > 1; axis, at = ('x', o['x']) if up else ('y', o['y']); lo, hi = done[(axis, at)]; m = o['y'] if up else o['x']; h = o['width'] / 2
    box = skia.Rect.MakeLTRB(X(at + lo) - 1, Y(m - h), X(at + hi) + 1, Y(m + h)) if up else skia.Rect.MakeLTRB(X(m - h), Y(at + lo) - 1, X(m + h), Y(at + hi) + 1); c.drawRect(box, fill(PAPER))
    if o['kind'] == 'window':
        c.drawRect(box, pen(3)); q = pen(2)
        for k in (0.35, 0.65):
            if up: line(box.left() + box.width() * k, box.top(), box.left() + box.width() * k, box.bottom(), q)
            else: line(box.left(), box.top() + box.height() * k, box.right(), box.top() + box.height() * k, q)
    elif o['kind'] == 'door':
        leaves = [(m - h, o['width'], 1)] if o['width'] < 1.2 else [(m - h, h, 1), (m + h, h, -1)]
        for s0, w, d in leaves:
            into = 1 if at in (0,) else -1 if at in (7, 9) else 1
            if at == 7: into = 1
            if not up:
                y0 = Y(at); line(X(s0), y0, X(s0), y0 + into * w * K, pen(5)); a = skia.Path(); a.moveTo(X(s0), y0 + into * w * K); a.arcTo(w * K, w * K, 0, skia.Path.kSmall_ArcSize, skia.PathDirection.kCCW if d * into > 0 else skia.PathDirection.kCW, X(s0 + d * w), y0); c.drawPath(a, pen(1.6, THIN))
            else:
                x0 = X(at); line(x0, Y(s0), x0 + w * K, Y(s0), pen(5)); a = skia.Path(); a.moveTo(x0 + w * K, Y(s0)); a.arcTo(w * K, w * K, 0, skia.Path.kSmall_ArcSize, skia.PathDirection.kCW, x0, Y(s0 + w)); c.drawPath(a, pen(1.6, THIN))
        for q0, q1 in (((m - h), (m - h)), ((m + h), (m + h))): pass
# stairs, going up from the hall
q = pen(1.8)
for i in range(13): line(X(4.55), Y(1.0 + i * 0.235), X(5.42), Y(1.0 + i * 0.235), q)
line(X(5.42), Y(1.0), X(5.42), Y(3.82), q); line(X(4.98), Y(3.7), X(4.98), Y(1.25), q); a = skia.Path(); a.moveTo(X(4.98), Y(1.12)); a.lineTo(X(4.93), Y(1.27)); a.lineTo(X(5.03), Y(1.27)); a.close(); c.drawPath(a, fill(INK)); text('UP', X(5.2), Y(0.86), 20)
# the kitchen, the bathroom fittings, a few chairs: thin
q = pen(2, THIN)
c.drawRect(skia.Rect.MakeLTRB(X(0.05), Y(4.05), X(3.9), Y(4.65)), q); c.drawRect(skia.Rect.MakeLTRB(X(2.7), Y(4.08), X(3.3), Y(4.62)), q)
for dx in (0.16, 0.44):
    for dy in (0.16, 0.4): c.drawCircle(X(2.7 + dx), Y(4.08 + dy), 0.09 * K, q)
c.drawRoundRect(skia.Rect.MakeLTRB(X(1.15), Y(4.14), X(1.7), Y(4.55)), 12, 12, q); c.drawCircle(X(1.42), Y(4.35), 6, q)
c.drawRect(skia.Rect.MakeLTRB(X(1.2), Y(5.55), X(2.9), Y(6.35)), q)
for x in (1.45, 2.05, 2.65):
    for y in (5.28, 6.62): c.drawRoundRect(skia.Rect.MakeLTRB(X(x - 0.2), Y(y - 0.2), X(x + 0.2), Y(y + 0.2)), 10, 10, q)
c.drawRoundRect(skia.Rect.MakeLTRB(X(0.25), Y(0.55), X(1.15), Y(2.75)), 18, 18, q); line(X(0.5), Y(0.55), X(0.5), Y(2.75), q); line(X(0.5), Y(1.65), X(1.15), Y(1.65), q)
c.drawRoundRect(skia.Rect.MakeLTRB(X(1.6), Y(2.95), X(3.6), Y(3.8)), 18, 18, q); line(X(1.6), Y(3.56), X(3.6), Y(3.56), q); c.drawOval(skia.Rect.MakeLTRB(X(1.75), Y(1.45), X(2.95), Y(2.2)), q)
c.drawRect(skia.Rect.MakeLTRB(X(8.35), Y(0.3), X(8.93), Y(1.7)), q); c.drawRoundRect(skia.Rect.MakeLTRB(X(7.85), Y(0.8), X(8.25), Y(1.2)), 14, 14, q)
c.drawOval(skia.Rect.MakeLTRB(X(8.3), Y(3.35), X(8.78), Y(3.72)), q); c.drawRect(skia.Rect.MakeLTRB(X(8.72), Y(3.28), X(8.93), Y(3.8)), q); c.drawRoundRect(skia.Rect.MakeLTRB(X(7.4), Y(3.6), X(7.85), Y(3.93)), 10, 10, q)
c.drawRect(skia.Rect.MakeLTRB(X(8.35), Y(4.4), X(8.94), Y(6.94)), q); c.drawCircle(X(8.65), Y(6.55), 0.2 * K, q)
# what the rooms are called, and how big
named = {'Living room': (2.6, 2.55 - 0.0), 'Hall': (5.86, 2.45), 'Study': (7.62, 1.75), 'Cloakroom': (7.72, 2.85), 'Kitchen / diner': (4.55, 5.15), 'Utility': (7.55, 4.85)}
for r in rooms:
    x, y = named[r['name']]; P = r['poly']; w = max(p['x'] for p in P) - min(p['x'] for p in P); d = max(p['y'] for p in P) - min(p['y'] for p in P)
    half = max(skia.Font(face[600], 28).measureText(r['name'].upper()) + 2 * len(r['name']), 112) / 2 + 6
    c.drawRect(skia.Rect.MakeXYWH(X(x) - half, Y(y) - 20, half * 2, 68), skia.Paint(Color=skia.Color(250, 248, 243, 235)))
    text(r['name'].upper(), X(x), Y(y), 28, 600, track=2); text(f'{w:.1f} x {d:.1f} m', X(x), Y(y) + 34, 23, 400, THIN)
# sizes along the outside
def dims(points, at, across):
    q = pen(1.8); Pt = [(X if across else Y)(p) for p in points]
    line(*( (Pt[0] - 18, at, Pt[-1] + 18, at) if across else (at, Pt[0] - 18, at, Pt[-1] + 18)), q)
    for p in Pt: line(*((p - 9, at + 9, p + 9, at - 9) if across else (at - 9, p + 9, at + 9, p - 9)), pen(3)); line(*((p, at - 22, p, at + 22) if across else (at - 22, p, at + 22, p)), pen(1.2, THIN))
    for a, b, pa, pb in zip(points, points[1:], Pt, Pt[1:]): m = (pa + pb) / 2; text(f'{round((b - a) * 1000)}', *( (m, at - 22) if across else (at - 22, m)), 24, 400, INK, 'c', 0 if across else -90)
dims([0, 4.5, 6.3, 9], Y(-0.62), True); dims([0, 9], Y(-0.95), True); dims([0, 4, 7], X(-0.72), False); dims([0, 7], X(-1.05), False)
dims([0, 2.4, 4, 7], X(9.62), False)
# the sheet: border, title
c.drawRect(skia.Rect.MakeLTRB(36, 36, W - 36, H - 36), pen(5)); bx = W - 36 - 330; c.drawRect(skia.Rect.MakeLTRB(bx, 36, W - 36, H - 36), pen(3))
text('8 ORCHARD ROAD', bx + 165, H - 470, 36, 600, track=1.5); text('Proposed ground floor plan', bx + 165, H - 425, 25)
y = H - 370
for a, b in (('SCALE', '1:50 @ A2'), ('DATE', 'March'), ('DRAWN', 'R.H.'), ('DRAWING', 'OR-101'), ('REVISION', 'B')): line(bx, y, W - 36, y, pen(1.6)); text(a, bx + 22, y + 30, 21, 400, THIN, 'l', track=1); text(b, W - 60, y + 30, 27, 600, INK, 'r'); y += 60
line(bx, y, W - 36, y, pen(1.6)); text('FOR CONSTRUCTION', bx + 165, y + 24, 22, 600, skia.Color(170, 62, 50), track=2)
cx, cy = bx + 165, 190; c.drawCircle(cx, cy, 62, pen(3)); a = skia.Path(); a.moveTo(cx, cy - 86); a.lineTo(cx + 24, cy + 32); a.lineTo(cx, cy + 14); a.lineTo(cx - 24, cy + 32); a.close(); c.drawPath(a, fill(INK)); text('N', cx, cy - 112, 34, 600)
for i, s in enumerate(('NOTES', '1. All sizes to be checked on site.', '2. Do not scale from this drawing.', '3. Services by others.')): text(s, bx + 24, 370 + i * 36, 21 if i else 23, 600 if not i else 400, INK, 'l')
a = np.asarray(surf.makeImageSnapshot().toarray(colorType=skia.ColorType.kRGBA_8888_ColorType))[..., :3].astype(np.float32)
# a sheet that has been folded and carried about: a crease or two and a little shade
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); sh = 1 - 0.035 * (np.sin(xx / 640 + 0.6) * np.sin(yy / 520 + 1.1))
for at, ax in ((W * 0.5, xx), (H * 0.5, yy)): d = ax - at; sh *= 1 - 0.05 * np.exp(-((d + 3) / 7) ** 2) + 0.035 * np.exp(-((d - 5) / 8) ** 2) - 0.02 * np.clip(1 - np.abs(d) / 130, 0, 1)
a = np.clip(a * sh[..., None] + np.random.default_rng(3).normal(0, 1.6, (H, W, 1)), 0, 255).astype(np.uint8)
from PIL import Image
Image.fromarray(a).save(S + 'world/plan-ground.png'); json.dump(dict(w=W, h=H, k=K, ox=OX, oy=OY), open(S + 'world/plan-ground.json', 'w')); print('drawn')

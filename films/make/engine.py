# What every film needs besides its own scenes: the words' times, the ways from one picture to the next, the lines of light,
# the closing card, and the running of it all: python <film>.py looks 1.2 5 7.5 …   or   python <film>.py part <n> <of>
import glob, os, subprocess, time
import comp
from comp import *
from plate import Plate, seen, where
from light import table, develop, bloom, glowlines, _add
from current import Current, hexed
from spoken import said

lut = table()
AMB = (1.0, 0.56, 0.12)


def tone(a, gain=1.6, sat=1.08, tint=(1., 1., 1.), glow=0.14): b = np.empty((a.shape[0], a.shape[1], 3), np.float32); return develop(bloom(a, glow), lut, gain, sat, tuple(float(v) for v in tint), b)
def small(a, k=2): return cv2.resize(a, (a.shape[1] // k, a.shape[0] // k), interpolation=cv2.INTER_AREA)
def over_(a, b, k): return a if k <= 0 else b if k >= 1 else a * (1 - k) + b * k


@lru_cache(None)
def grid(): y, x = np.mgrid[0:H, 0:W].astype(np.float32); return x, y


def streaks(a, col=AMBER, k=1.0):
    """Adds light onto a finished picture the way light adds: never past white."""
    return 1 - (1 - np.clip(a, 0, 1)) * (1 - np.clip(k, 0, 1) * np.array(col, np.float32) / 255)


def wipe(a, b, u, way=1, slant=0.24, col=AMBER, soft_=90.0, wave=0.0):
    """One picture taking over from another behind a line of light that crosses the frame."""
    if u <= 0: return a
    if u >= 1 or a.shape[0] == 1: return b
    x, y = grid(); s = (x if way > 0 else W - 1 - x) + (y - H / 2) * slant; reach = -260 + (W + 520) * inout(u) if True else 0; d = s - reach
    m = np.clip(0.5 - d / soft_, 0, 1)[..., None]; r = a * (1 - m) + b * m
    if r.shape[2] == 4: return r      # only the words
    e = np.exp(-(d / 5.0) ** 2) + 0.34 * np.exp(-(d / 38.0) ** 2) + 0.10 * np.exp(-(np.minimum(d, 0) / 260.0) ** 2) * (d < 60)
    k = math.sin(math.pi * clamp(u)) ** 0.5; return streaks(r, col, (e * k)[..., None])


def bokeh(a, r, dim=1.0, tint=None):
    b = soft(a, r) if r > 0.6 else a
    if tint is not None: b = b * (1 - tint[1]) + np.array(tint[0], np.float32) / 255 * tint[1]
    return b * dim


def lines_on(c, pts, a=1.0, w=4.0, col=AMBER, close=True, glow=True, u=1.0):
    """An outline drawn in light on the real picture. u: how much of it is drawn yet."""
    if a <= 0.01: return
    p = skia.Path(); p.moveTo(*pts[0]); [p.lineTo(*q) for q in pts[1:]]
    if close: p.close()
    if u < 1: m = skia.PathMeasure(p, False); q = skia.Path(); m.getSegment(0, m.getLength() * clamp(u), q, True); p = q
    if glow: c.drawPath(p, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=w * 4.5, Color4f=rgb(col, 0.34 * a), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, w * 2.6), StrokeJoin=skia.Paint.kRound_Join))
    c.drawPath(p, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=w, Color4f=rgb(col, a), StrokeJoin=skia.Paint.kRound_Join, StrokeCap=skia.Paint.kRound_Cap))


def dot(c, x, y, r, a=1.0, col=AMBER, ring=0.0):
    if a <= 0.01: return
    c.drawCircle(x, y, r * 3.2, skia.Paint(AntiAlias=True, Color4f=rgb(col, 0.30 * a), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, r * 1.6))); c.drawCircle(x, y, r, skia.Paint(AntiAlias=True, Color4f=rgb(col, a)))
    if ring > 0: c.drawCircle(x, y, r + 34 * out(ring, 3), skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=3 * (1 - ring) + 0.4, Color4f=rgb(col, a * (1 - ring))))


def shadow_left(c, x0=0, x1=980, a=0.5, y0=0, y1=H):
    """The picture darkened toward one side, so that words on it are easy to read. x1 < x0: toward the right."""
    g = skia.GradientShader.MakeLinear([skia.Point(x0, 0), skia.Point(x1, 0)], [skia.Color4f(0.015, 0.02, 0.035, a).toColor(), skia.Color4f(0.015, 0.02, 0.035, a * 0.6).toColor(), skia.Color4f(0.015, 0.02, 0.035, 0).toColor()], [0, 0.5, 1]); c.drawRect(skia.Rect.MakeLTRB(min(x0, x1), y0, max(x0, x1), y1), skia.Paint(Shader=g))


def aim(px, py, fx, fy, wide, h=797):
    """Where a phone's middle has to be for one spot of the page to sit at one spot of the frame."""
    s = wide / 390; return fx - (px - 195) * s, fy - (py + 47 - 422) * s, wide


def end_card(c, t, t0, line, small_=None, hot=AMBER, who=None, y0=430, name_at=None, line_at=None, foot='The people, homes and prices shown are examples.'):
    """The app's mark drawn by the current, its name, and what the film leaves people with."""
    u = t - t0; c = getattr(c, 'real', c)
    if u < 0 or comp.LAYER == 'under': return
    size = 196; k = size / 64; cx = W / 2; bx, by = cx - size / 2, y0 - size / 2 - 40; tile = rr(bx, by, size, size, 14 * k)
    path = skia.Path(); path.addRRect(tile, skia.PathDirection.kCW, 6); a = smooth(ramp(u, 0.5, 0.95)); gl = ramp(u, 0.0, 0.62); pop = 1 + 0.05 * math.sin(math.pi * ramp(u, 0.55, 1.05))
    c.save(); c.translate(cx, by + size / 2); c.scale(pop, pop); c.translate(-cx, -(by + size / 2))
    if a > 0: c.drawRRect(tile, skia.Paint(AntiAlias=True, Color4f=rgb(hot, 0.5 * a), MaskFilter=skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 46))); c.drawRRect(tile, skia.Paint(AntiAlias=True, Color4f=rgb((255, 178, 36), a)))
    if gl < 1 or a < 1:
        for w_, al, bl in ((20, 0.32, 13), (5, 1.0, 0)):
            q = skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=w_, Color4f=rgb(hot, al * (1 - a)), StrokeCap=skia.Paint.kRound_Cap)
            if bl: q.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, bl))
            at = drawn(c, path, inout(gl), q)
        if at and gl < 1: dot(c, at.x(), at.y(), 7, 1 - a, (255, 226, 170))
    c.save(); c.translate(bx, by); c.scale(k, k); v = ramp(u, 0.25, 0.8)
    if v < 1: drawn(c, bolt(), v, skia.Paint(AntiAlias=True, Style=skia.Paint.kStroke_Style, StrokeWidth=1.5, Color4f=rgb(hot, 1 - a)))
    if a > 0: c.drawPath(bolt(), skia.Paint(AntiAlias=True, Color4f=rgb((26, 18, 3), a)))
    c.restore(); c.restore()
    n = name_at if name_at is not None else t0 + 0.75; v = ramp(t, n, n + 0.55); e = out(v); text(c, 'EProject', cx, y0 + 172 + (1 - e) * 34, 118, 'Bold', WHITE, smooth(ramp(t, n, n + 0.3)), 'c', -0.03, blur=(1 - e) * 8)
    l = line_at or [n + 0.6]; ws = line.replace('*', '').split(' '); Words(line, cx, y0 + 268, l[0], 1e9, 58, 'Medium', 'c', at=l if len(l) == len(ws) else None, step=0.08, hot=hot, colour=SOFT, shadow=0.0).draw(c, t)
    v = smooth(ramp(t, n + 1.3, n + 1.9))
    if foot: text(c, foot, cx, H - 58, 23, 'Regular', SOFT, 0.62 * v, 'c', 0.0)


# ───────── running a film ─────────
def pipe(o, n=2, crf=10): return subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', str(crf), '-pix_fmt', 'yuv444p', '-threads', str(n), o], stdin=subprocess.PIPE)
def run(name, frame, length):
    """frame(n) gives a finished picture for a frame.
    looks 1.5 20 …   some moments of it, in the scenes' own seconds
    part 0 3         one of so many pieces of it, everything but the words (to be done side by side)
    again 9.3 11 …   what lies between two moments of it, or between each two of several, drawn afresh, to be used in place of what the pieces have there
    words 0 3        the words put on such a piece: said/part0.mkv from part0.mkv"""
    what = sys.argv[1] if len(sys.argv) > 1 else 'looks'; d = f'{S}/out/{name}'; os.makedirs(f'{d}/said', exist_ok=True); C = Clock(name); N = round(C.at(length) * FPS)
    if what == 'looks':
        ims = []; w = int(os.environ.get('WIDE', '940')); cols = int(os.environ.get('COLS', '2'))
        for a in sys.argv[2:]:
            q = time.time(); im = frame(C.pic(float(a))); s = cv2.resize(im, (w, round(H * w / W)), interpolation=cv2.INTER_AREA) if w != W else im.copy(); cv2.putText(s, a, (8, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 0, 255), 2); ims.append(s); print(a, round(time.time() - q, 2), end=' · ', flush=True)
        while len(ims) % cols: ims.append(np.zeros_like(ims[0]))
        o = f"{S}/looks/{os.environ.get('AS', name)}.jpg"; cv2.imwrite(o, np.vstack([np.hstack(ims[i:i + cols]) for i in range(0, len(ims), cols)])[..., ::-1], [1, 90]); print('\n', o)
    elif what in ('part', 'again'):
        v = sys.argv[2:]; layer('under'); q = time.time()
        do = [(a, b, f'{d}/again-{a}-{b}.mkv') for t, u in zip(v[::2], v[1::2]) for a, b in [(C.pic(float(t)), min(N, C.pic(float(u)) + 1))]] if what == 'again' else [(N * int(v[0]) // int(v[1]), N * (int(v[0]) + 1) // int(v[1]), f'{d}/part{v[0]}.mkv')]
        for a, b, o in do:
            p = pipe(o)
            for n in range(a, b):
                p.stdin.write(frame(n).tobytes())
                if (n - a) % 30 == 29: print(n + 1 - a, 'of', b - a, round(time.time() - q), 's', flush=True)
            p.stdin.close(); p.wait(); print('done', o, round(time.time() - q), 's', flush=True)
    elif what == 'words':
        import through
        k, of = int(sys.argv[2]), int(sys.argv[3]); a, b = N * k // of, N * (k + 1) // of; through.quiet(); o = f'{d}/said/part{k}.mkv'; q = time.time(); p = pipe(o)
        reads = lambda f: subprocess.Popen(['ffmpeg', '-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE, stdin=subprocess.DEVNULL); i = reads(f'{d}/part{k}.mkv')
        new = [(int(x), int(y), f, [None]) for f in sorted(glob.glob(f'{d}/again-*.mkv'), key=os.path.getmtime) for x, y in [os.path.basename(f)[6:-4].split('-')]]      # the later one goes over the earlier
        for n in range(a, b):
            im = i.stdout.read(W * H * 3)
            for x, y, f, r in new:
                if x <= n < y:
                    if r[0] is None: r[0] = reads(f).stdout; [r[0].read(W * H * 3) for _ in range(n - x)]
                    im = r[0].read(W * H * 3)
            im = np.frombuffer(im, np.uint8).reshape(H, W, 3); w = frame(n); ys = np.flatnonzero(w[..., 3].any(1))
            if len(ys): y0, y1 = ys[0], ys[-1] + 1; im = im.copy(); w = w[y0:y1].astype(np.uint16); im[y0:y1] = w[..., :3] + (im[y0:y1] * (255 - w[..., 3:]) + 127) // 255
            p.stdin.write(im.tobytes())
            if (n - a) % 300 == 299: print(n + 1 - a, 'of', b - a, round(time.time() - q), 's', flush=True)
        p.stdin.close(); p.wait(); i.stdout.close(); i.wait(); print('done', o, flush=True)

# Goes through a film without working out its pictures: quick, and enough to know what is held up where, and what it shows.
#   python through.py asks <film>     which moments of each take the film shows, for filming them: $FILMS/want/<take>.json
#   python through.py steady <film>   where anything held up moves by fits and starts, or a take is hurried
#   python through.py behind <film>   where the camera behind it all stops dead, sets off with a jerk, or jumps
#   python through.py covers <film>   which words land on top of something held up, where they are hard to read
import importlib, json, os, sys
import cv2, numpy as np
import comp, engine, plate, current
from comp import S, FPS, Clock, Take

NONE = np.zeros((1, 1, 3), np.float32)      # a picture of one dot, which goes with a picture of any size
LOG, ASK = [], {}                           # what is held up in this picture; which moments of each take are shown


# a function put in another's place wherever it has been taken to already
def _as(f, g): f.__code__, f.__defaults__, f.__kwdefaults__ = g.__code__, g.__defaults__, g.__kwdefaults__
def _same(a, *k, **q): return a
def _done(a, *k, **q): return np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8) if a.shape[2] == 4 and a.dtype != np.uint8 else a      # the words of one picture, on their way into another
def _frame(self, f): import through; f = min(max(f, self.keys[0]), self.keys[-1]); through.LOG.append(('plate', os.path.basename(self.dir), f, self)); return NONE.copy(), np.ones((1, 1), np.float32), self.pose(f)
def _phone(c, take, t, cx, cy, wide, tilt=(0, 0, 0), a=1.0, *k, **q): import through; through.held('phone', take, t, cx, cy, wide, tilt, a)
def _laptop(c, take, t, cx, cy, wide, tilt=(0, 0, 0), a=1.0, *k, **q): import through; through.held('laptop', take, t, cx, cy, wide, tilt, a)
def _tablet(c, take, t, cx, cy, wide, tilt=(0, 0, 0), a=1.0, *k, **q): import through; through.held('tablet', take, t, cx, cy, wide, tilt, a)
def _card(c, img, src, cx, cy, s, tilt=(0, 0, 0), a=1.0, *k, **q): import through; through.LOG.append(('card', f'{src[2]:.0f} x {src[3]:.0f}', None, cx, cy, s * src[2], *tilt, a))
def held(kind, take, t, cx, cy, wide, tilt, a):
    if a > 0.002: take.image(t); LOG.append((kind, take.name, take.n(t), cx, cy, wide, *tilt, a))
def _image(self, t): return _ask(self.name, self.n(t))
def _still(take, t, moving=True, crop=None, own=()): import through; through._ask(take.name, take.n(t)); return through.NONE
def _ask(name, m): ASK.setdefault(name, set()).add(round(float(m), 3))
class _Shot:
    """One picture of a take, for its size."""
    def __init__(self, name, m): _ask(name, m); c = comp.clip(name); self.size = (round(c['w'] * c['scale']), round(c['h'] * c['scale']))
    def width(self): return self.size[0]
    def height(self): return self.size[1]


def quiet():
    """From here on nothing of a film is worked out but where things are, and its words."""
    for f in (engine.tone, engine.small, engine.over_, engine.streaks, engine.bokeh, comp.soft): _as(f, _same)
    comp.finish.__globals__.setdefault('np', np); _as(comp.finish, _done)
    plate.Plate.frame = _frame; current.Current.light = current.Current.flash = lambda self, img, *a, **k: img; Take.image = _image; comp.layer('over')
    for f, g in ((comp.phone, _phone), (comp.laptop, _laptop), (comp.tablet, _tablet), (getattr(sys.modules.get('board'), 'card', None), _card), (getattr(sys.modules.get('board'), 'still', None), _still)):
        if f: _as(f, g)


def go(name):
    """[(moment, [what is held up])] for every picture of a film."""
    film = importlib.import_module(name + '_film'); quiet(); C = Clock(name); out = []
    if hasattr(film, 'shot'): film.shot = _Shot
    for n in range(round(C.at(film.LONG) * FPS)): LOG.clear(); film.frame(n); out.append((C.now(n), list(LOG)))
    return out


def asks(name):
    go(name); os.makedirs(f'{S}/want', exist_ok=True); tot = 0
    for k, v in sorted(ASK.items()):
        w = []
        for m in sorted(v):
            if not w or m - w[-1] > 0.02: w.append(m)
        json.dump(w, open(f'{S}/want/{k}.json', 'w')); tot += len(w); print(f'{k:16s} {len(w):5d} pictures, from {w[0]:.1f} to {w[-1]:.1f}')
    print(tot, 'in all')


def steady(name):
    print('moment   what                          how it moves, in dots a picture: before → after'); was, far = {}, 0
    for t, ds in go(name):
        now = {}
        for kind, take, m, x, y, w, *tilt, a in (d for d in ds if d[0] != 'plate'):
            # where its edges are, and how it leans, as one thing
            k, p = (kind, take, sum(q[:2] == (kind, take) for q in now)), np.array([x - w / 2, y - w / 2, x + w / 2, y + w / 2, *(v * 6 for v in tilt)]); o = was.get(k); v = p - o[0] if o else None; r = (m - o[3]) / 30 * FPS if o and m is not None else None; now[k] = (p, v, a, m, r)
            if a < 0.05 or not o: continue
            if o[1] is not None:
                d = float(np.abs(v - o[1]).max()); far = max(far, d)
                if d > 1.2: print(f'{t:7.2f}  {kind + " " + take:28s} {np.abs(o[1]).max():6.1f} → {np.abs(v).max():6.1f}')
            if r is not None and o[4] is not None and (abs(r - o[4]) > 0.25 or (r > 2.2 and o[4] <= 2.2)): print(f'{t:7.2f}  {take:28s} runs {o[4]:.1f} → {r:.1f} times as fast as it was filmed')
        # what takes over from something else held up there has to be in the very same place
        for k, (p, _, a, _, _) in now.items():
            if k not in was and was and a > 0.05:
                d = min(float(np.abs(p - q[0]).max()) for q in was.values())
                if 25 < d < 900: print(f'{t:7.2f}  {k[1]:28s} turns up {d:.0f} dots from where the one before was')
        was = now
    print('sharpest change', round(far, 2), 'dots')


def behind(name):
    """How the picture behind moves: nine places on it, as far away as most of what is there, from each picture to the next."""
    was, V, far = {}, {}, {}
    for t, ds in go(name):
        now = {}
        for k, (f, p) in {d[1]: d[2:] for d in ds if d[0] == 'plate'}.items():
            P, R, F = p.pose(f)
            if k not in far: far[k] = float(np.median(REAL(p, p.keys[len(p.keys) // 2])[1]))
            q = np.array([((u - 0.5) * p.w / F * far[k], (v - 0.5) * p.h / F * far[k], -far[k]) for u in (0.1, 0.5, 0.9) for v in (0.1, 0.5, 0.9)]); at = q @ R.T + P; now[k] = (t, at, f)
            if k in was: xy, _ = plate.seen(was[k][1], (P, R, F), p.w, p.h); o = np.array([((u) * p.w, (1 - v) * p.h) for u in (0.1, 0.5, 0.9) for v in (0.1, 0.5, 0.9)]); V.setdefault(k, []).append((t, (xy - o) * 1920 / p.w, f))
        was = now
    for k, v in V.items():
        print(f'{k}: from {v[0][0]:.2f} to {v[-1][0]:.2f}, most of it {far[k]:.1f} away; at its quickest {max(float(np.abs(q[1]).max()) for q in v):.1f} dots a picture')
        for i in range(1, len(v)):
            if v[i][0] - v[i - 1][0] > 0.05: continue
            d = float(np.abs(v[i][1] - v[i - 1][1]).max()); near = sorted(float(np.abs(v[j][1] - v[j - 1][1]).max()) for j in range(max(1, i - 8), min(len(v), i + 9)) if j != i)
            if d > 0.3 and d > 2.5 * near[len(near) * 3 // 4]: print(f'   {v[i][0]:7.2f}  goes from {np.abs(v[i - 1][1]).max():.2f} to {np.abs(v[i][1]).max():.2f} dots a picture at once (picture {v[i - 1][2]:.1f} of it, then {v[i][2]:.1f})')


def _said(self, c, t):
    import through
    if t < self.t0 - 0.02 or t > self.t1 + self.go: return
    gone = 1 - comp.smooth(comp.ramp(t, self.t1, self.t1 + self.go))
    for q, _, x, y, t0 in self.w:
        a = comp.smooth(comp.ramp(t, t0, t0 + 0.26)) * gone
        if a > 0.3: through.LOG.append(('said', q, None, x, y, comp.width(q, self.size, self.weight, self.track), self.size, 0, 0, a))


def covers(name):
    """Which words land on top of a phone, a tablet or a laptop, from when to when, and how much of each does."""
    film = importlib.import_module(name + '_film'); quiet(); comp.Words.draw = _said; C = Clock(name); seen = {}
    if hasattr(film, 'shot'): film.shot = _Shot
    for n in range(0, round(C.at(film.LONG) * FPS), 6):
        LOG.clear(); t = C.now(n); film.frame(n); on = []
        for kind, take, _, cx, cy, wide, *tilt, a in (d for d in LOG if d[0] in ('phone', 'laptop', 'tablet') and d[-1] > 0.3):
            w, h, edge = (390, 844, 13) if kind == 'phone' else (comp.clip(take)['w'], comp.clip(take)['h'], 20); M = comp.matrix(cx, cy, wide / w, tilt)(0); q = np.array([(x, y) for x, y in ((-w / 2 - edge, -h / 2 - edge), (w / 2 + edge, -h / 2 - edge), (w / 2 + edge, h / 2 + edge), (-w / 2 - edge, h / 2 + edge))]); on.append((kind, take, np.array([(M.mapXY(float(x), float(y)).x(), M.mapXY(float(x), float(y)).y()) for x, y in q], np.float32)))
        for _, q, _, x, y, w, size, *_, a in (d for d in LOG if d[0] == 'said'):
            box = np.array([(x, y - 0.72 * size), (x + w, y - 0.72 * size), (x + w, y + 0.2 * size), (x, y + 0.2 * size)], np.float32)
            for kind, take, p in on:
                part = cv2.intersectConvexConvex(p, box)[0] / (w * size * 0.92)
                if part > 0.02: s = seen.setdefault((round(x), round(y), q, kind, take), [n / FPS, n / FPS, 0]); s[1] = n / FPS; s[2] = max(s[2], part)
            if x < 60 or x + w > comp.W - 60: seen.setdefault((round(x), round(y), q, 'the edge', ''), [n / FPS, n / FPS, 1])[1] = n / FPS
    for (x, y, q, kind, take), (a, b, part) in sorted(seen.items(), key=lambda v: v[1][0]): print(f'{a:6.2f} to {b:6.2f} s  "{q}" at {x},{y}: {part * 100:.0f}% of it over {kind} {take}')
    print(name, 'looked at', '· nothing said lands on anything held up' if not seen else '')


REAL = plate.Plate.key
if __name__ == '__main__': sys.modules['through'] = sys.modules['__main__']; dict(asks=asks, steady=steady, behind=behind, covers=covers)[sys.argv[1]](sys.argv[2])

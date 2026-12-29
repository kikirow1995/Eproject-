# What goes on the web with a film. python web.py <film> [captions poster stills card] or python web.py <film> try <seconds> …
#   captions.vtt: what is said, and when       poster.jpg: how it opens
#   one/two/three.jpg: stills with no words over them        card.jpg: the picture that a message with a link to it shows
import importlib, itertools, os, sys
import cv2, numpy as np, skia
import comp, engine
from engine import *
from clock import Clock
from spoken import heard, starts
from words import FILMS
F_ = sys.argv[1]; C_ = Clock(F_); TO = os.environ.get('TO', f'{S}/web/{F_}'); os.makedirs(TO, exist_ok=True)

# the moment, in the scenes' own seconds, and how far across the picture to cut it from: 0 left, 1 right
STILLS = {'home': [(16.6, 0.55), (34.6, 0.55), (40.4, 0.3)], 'trade': [(15.9, 0.6), (30.6, 0.62), (55.05, 0.5)], 'site': [(16.4, 0.4), (32.4, 0.8), (42.9, 0.45)], 'work': [(20.5, 0.62), (27.6, 0.9), (34.8, 0.5)]}
CARDS = {'home': 9.4, 'trade': 7.4, 'site': 9.9, 'work': 14.3}
POSTERS = {'home': 9.4, 'trade': 7.4, 'site': 8.6, 'work': 0}

film = importlib.import_module(F_ + '_film')
def bare(t):
    """A moment of the film without its words, and without the dark that is put behind them."""
    was = {k: getattr(film, k) for k in ('foot', 'under') if hasattr(film, k)}; draw = Words.draw; Words.draw = lambda *a, **k: None
    if 'foot' in was: film.foot = lambda *a, **k: None
    if 'under' in was: film.under = lambda a, *x, **k: a
    im = film.frame(C_.pic(t)); Words.draw = draw
    for k, v in was.items(): setattr(film, k, v)
    return im
def keep(im, name, q=84): cv2.imwrite(f'{TO}/{name}', im[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, q, cv2.IMWRITE_JPEG_PROGRESSIVE, 1, cv2.IMWRITE_JPEG_OPTIMIZE, 1]); print(name, im.shape[1], 'x', im.shape[0], os.path.getsize(f'{TO}/{name}') // 1024, 'kB')
def fit(im, w, h, across=0.5):
    """As much of it as there is at that shape."""
    H0, W0 = im.shape[:2]; k = max(w / W0, h / H0); cw, ch = w / k, h / k; x, y = (W0 - cw) * across, (H0 - ch) * 0.5
    return cv2.resize(im[int(round(y)):int(round(y + ch)), int(round(x)):int(round(x + cw))], (w, h), interpolation=cv2.INTER_AREA)

def shares(bits):
    """How a line is cut into captions: whole if it is short; otherwise in even pieces, where a sentence ends if it can be."""
    n = -(-len(' '.join(bits)) // 60); ways = [(0, *q, len(bits)) for k in range(n, len(bits) + 1) for q in itertools.combinations(range(1, len(bits)), k - 1)]
    size = lambda a, b: len(' '.join(bits[a:b])); cost = lambda w: (max(size(a, b) for a, b in zip(w, w[1:])) > 60, len(w), max(size(a, b) for a, b in zip(w, w[1:])) + sum({'.': 0, '?': 0, '!': 0, ',': 14}.get(bits[i - 1][-1], 24) for i in w[1:-1]))
    w = min(ways, key=cost); return list(zip(w, w[1:]))
def captions():
    """What is said, and when."""
    V, cues = film.Z.VOICE, []
    for l in FILMS[F_]['lines']:
        if l[0] not in V: continue
        bits = [q.strip() for q in l[1].split('|')]; at = [(C_.at(t) + w[0][0], C_.at(t) + w[-1][1]) for t, w in zip(starts(F_, l[0], V[l[0]]), heard(F_)[l[0]], strict=True)]
        cues += [[at[a][0], at[b - 1][1], ' '.join(bits[a:b])] for a, b in shares(bits)]
    cues.sort(); tm = lambda s: f'{int(s // 3600):02d}:{int(s % 3600 // 60):02d}:{s % 60:06.3f}'
    out = ['WEBVTT', '']
    for i, (a, b, s) in enumerate(cues):
        end = min(b + 0.6, cues[i + 1][0] - 0.06 if i + 1 < len(cues) else 1e9); out += [f'{tm(max(0, a - 0.05))} --> {tm(end)}', s, '']
    open(f'{TO}/captions.vtt', 'w').write('\n'.join(out)); print(len(cues), 'captions'); [print(f'{a:6.2f} {b:6.2f} {s}') for a, b, s in cues]

def card(t):
    """1200 x 630, which is what every message app asks for: the film behind, its name, and that it can be played."""
    w, h = 1200, 630; im = cv2.GaussianBlur(fit(bare(t), w, h), (0, 0), 1.2).astype(np.float32); x = np.linspace(0, 1, w)[None, :, None]; y = np.linspace(0, 1, h)[:, None, None]
    im = im * (1 - 0.62 * np.clip(1.25 - x * 1.35, 0, 1)) * (1 - 0.30 * y ** 2) + np.array([5, 8, 16]) * 0.35; im = np.dstack([np.clip(im, 0, 255).astype(np.uint8), np.full((h, w), 255, np.uint8)])
    s = skia.Surface(w, h); c = s.getCanvas(); c.drawImage(skia.Image.fromarray(im, colorType=skia.kRGBA_8888_ColorType), 0, 0)
    k = 64 / 64; c.save(); c.translate(64, 58); c.drawRRect(rr(0, 0, 64, 64, 14), skia.Paint(AntiAlias=True, Color4f=rgb((255, 178, 36)))); c.drawPath(bolt(), skia.Paint(AntiAlias=True, Color4f=rgb((26, 18, 3)))); c.restore(); text(c, 'EProject', 146, 106, 44, 'Bold', WHITE, 1, 'l', -0.03)
    rows = {'home': ['Your home,', 'made *clear*'], 'trade': ['Draw it *once*'], 'site': ['Walk it *before*', 'you build it'], 'work': ['Know your', '*building*']}[F_]; size = 104; y0 = 420 if len(rows) == 2 else 440
    for i, r in enumerate(rows):
        x = 62
        for j, bit in enumerate(r.split('*')):
            if bit: text(c, bit, x, y0 + (i - (len(rows) - 1)) * size * 1.06 + 50, size, 'SemiBold', AMBER if j % 2 else WHITE, 1, 'l', -0.035); x += width(bit, size, 'SemiBold', -0.035)
    # what to press
    px, py = 1020, 474; c.drawCircle(px, py, 92, skia.Paint(AntiAlias=True, Color4f=rgb(AMBER, 0.20))); c.drawCircle(px, py, 74, skia.Paint(AntiAlias=True, Color4f=rgb((255, 178, 36)))); q = skia.Path(); q.moveTo(px - 20, py - 33); q.lineTo(px + 36, py); q.lineTo(px - 20, py + 33); q.close()
    c.drawPath(q, skia.Paint(AntiAlias=True, Color4f=rgb((26, 18, 3)), Style=skia.Paint.kStrokeAndFill_Style, StrokeWidth=9, StrokeJoin=skia.Paint.kRound_Join)); text(c, 'A short film', 64, 548, 32, 'Medium', SOFT, 1, 'l', -0.01)
    return s.toarray(colorType=skia.kRGBA_8888_ColorType)[..., :3]

if 'try' in sys.argv:
    ims = [cv2.resize(bare(float(a)), (640, 360), interpolation=cv2.INTER_AREA) for a in sys.argv[3:]]
    while len(ims) % 3: ims.append(np.zeros_like(ims[0]))
    cv2.imwrite(f'{S}/looks/try-{F_}.jpg', np.vstack([np.hstack(ims[i:i + 3]) for i in range(0, len(ims), 3)])[..., ::-1], [1, 88])
else:
    what = sys.argv[2:] or ['captions', 'poster', 'stills', 'card']
    if 'captions' in what: captions()
    if 'poster' in what: keep(cv2.resize(bare(POSTERS[F_]), (1600, 900), interpolation=cv2.INTER_AREA), 'poster.jpg', 84)
    if 'stills' in what:
        for n, (t, a) in zip(('one', 'two', 'three'), STILLS[F_]): keep(fit(bare(t), 960, 600, a), f'{n}.jpg', 82)
    if 'card' in what: keep(card(CARDS[F_]), 'card.jpg', 84)

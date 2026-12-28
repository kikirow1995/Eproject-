# Surfaces drawn by code: colour and bumps for each, made to repeat without a join. python tex.py [name …]
import sys, os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
OUT = os.environ.get('TEX', (os.environ['FILMS'] + '/tex'))
R = np.random.default_rng(7)
def noise(h, w, scale, seed=0, octaves=4, rough=0.55):
    """Soft noise that repeats, about 0 to 1. scale: size of the biggest lumps, in pixels."""
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp, tot = 1.0, 0.0
    for o in range(octaves):
        s = max(1.0, scale / 2 ** o)
        n = r.standard_normal((h, w)).astype(np.float32)
        n = gaussian_filter(n, s / 2.2, mode='wrap'); n /= n.std() + 1e-9; out += amp * n; tot += amp ** 2; amp *= rough
    out /= np.sqrt(tot); return np.clip(0.5 + out * 0.22, 0, 1)
def normal(height, px_per_m, depth):
    """Bumps as directions. height 0..1, depth: how many metres 1 is."""
    h = height * depth * px_per_m
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5
def save(name, col, nrm=None, rough=None):
    Image.fromarray((np.clip(col, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}.png')
    if nrm is not None: Image.fromarray((np.clip(nrm, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}-n.png')
    if rough is not None: Image.fromarray((np.clip(rough, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}-r.png')
    print(name, col.shape)
def mixc(a, b, k): return a + (np.asarray(b, np.float32) - a) * k[..., None]
def pick(pal, idx): return np.asarray(pal, np.float32)[idx]
def rounded(u, v, w, h, r):
    """How far inside a rounded block a place is, in metres (less than nothing outside)."""
    dx = np.abs(u - w / 2) - (w / 2 - r); dy = np.abs(v - h / 2) - (h / 2 - r)
    return r - (np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0))
def grid(h, w, ppm): y, x = np.mgrid[0:h, 0:w].astype(np.float32); return x / ppm, (h - 1 - y) / ppm

def brick(name='brick', pal=None, mortar=(0.60, 0.56, 0.49), seed=3):
    ppm, W, H = 1024, 3.6, 1.8; w, h = int(W * ppm), int(H * ppm); x, y = grid(h, w, ppm)
    bw, bh, m = 0.225, 0.075, 0.010
    wob = (noise(h, w, 40, seed + 9, 3) - 0.5) * 0.0045
    row = np.floor((y + wob) / bh).astype(int); xs = x + (row % 2) * bw / 2 + wob; colm = np.floor(xs / bw).astype(int) % int(round(W / bw)); row %= int(round(H / bh))
    u, v = xs % bw, (y + wob) % bh
    d = rounded(u - m / 2, v - m / 2, bw - m, bh - m, 0.006) + (noise(h, w, 9, seed + 1, 3) - 0.5) * 0.0022
    r = np.random.default_rng(seed); n = (int(round(H / bh)), int(round(W / bw)))
    pal = pal or [(0.50, 0.235, 0.165), (0.56, 0.28, 0.195), (0.44, 0.20, 0.145), (0.62, 0.335, 0.235), (0.40, 0.205, 0.165), (0.53, 0.26, 0.17), (0.33, 0.185, 0.165)]
    c = pick(pal, r.choice(len(pal), n, p=np.array([5, 5, 4, 3, 2, 4, 1.2][:len(pal)]) / sum([5, 5, 4, 3, 2, 4, 1.2][:len(pal)])))[row, colm]; tone = r.uniform(0.86, 1.13, n)[row, colm]
    c = c * tone[..., None] * (0.80 + 0.40 * noise(h, w, 60, seed + 2, 5, 0.7))[..., None]
    speck = noise(h, w, 5, seed + 3, 2); c = mixc(c, (0.22, 0.12, 0.10), np.clip((speck - 0.72) * 5, 0, 0.7)); c = mixc(c, (0.78, 0.60, 0.48), np.clip((0.24 - speck) * 4, 0, 0.5))
    inside = np.clip(d / 0.0022, 0, 1); mo = np.asarray(mortar, np.float32) * (0.82 + 0.36 * noise(h, w, 14, seed + 4, 4, 0.7))[..., None]
    c = mo * (1 - inside[..., None]) + c * inside[..., None] * (0.86 + 0.14 * np.clip(d / 0.008, 0, 1))[..., None]
    c *= (0.90 + 0.2 * noise(h, w, 500, seed + 5, 3))[..., None]
    height = np.clip(d / 0.007, 0, 1) * 0.8 + 0.2 * noise(h, w, 12, seed + 6, 4, 0.75) * inside + (r.uniform(-0.08, 0.08, n)[row, colm]) * inside
    save(name, c, normal(gaussian_filter(height, 0.8, mode='wrap'), ppm, 0.009))
def slate():
    ppm, W, H = 800, 3.6, 2.88; w, h = int(W * ppm), int(H * ppm); x, y = grid(h, w, ppm); sw, sh = 0.30, 0.24
    row = np.floor(y / sh).astype(int); xs = x + (row % 2) * sw / 2; c = np.floor(xs / sw).astype(int) % int(round(W / sw)); row %= int(round(H / sh)); u, v = xs % sw, y % sh
    r = np.random.default_rng(5); n = (int(round(H / sh)), int(round(W / sw))); pal = [(0.235, 0.255, 0.295), (0.265, 0.28, 0.315), (0.21, 0.225, 0.262), (0.285, 0.30, 0.325), (0.245, 0.25, 0.285)]
    col = pick(pal, r.integers(0, 5, n))[row, c] * r.uniform(0.86, 1.14, n)[row, c][..., None] * (0.78 + 0.44 * noise(h, w, 90, 11, 5, 0.7))[..., None]
    lic = noise(h, w, 160, 12, 5, 0.62); col = mixc(col, (0.36, 0.38, 0.31), np.clip((lic - 0.62) * 2.2, 0, 0.45))
    gap = np.minimum(u, sw - u); low = v + (noise(h, w, 24, 13, 3) - 0.5) * 0.006
    col *= np.clip(gap / 0.0035, 0.25, 1)[..., None] * np.clip(0.42 + (low / 0.02), 0.42, 1)[..., None]
    height = (1 - v / sh) * 0.75 + 0.18 * noise(h, w, 30, 14, 4, 0.7) * np.clip(gap / 0.004, 0, 1) + 0.1 * r.uniform(-1, 1, n)[row, c] - 0.4 * (gap < 0.003)
    save('slate', col, normal(gaussian_filter(height, 0.9, mode='wrap'), ppm, 0.018))
def blocks():
    ppm, W = 900, 2.4; w = h = int(W * ppm); x, y = grid(h, w, ppm); s = 0.1
    # herringbone, at right angles: two-by-one blocks
    i, j = np.floor(x / s).astype(int), np.floor(y / s).astype(int); k = (i - j) % 4
    flat = (k == 0) | (k == 1); ox = np.where(flat, i - k, i); oy = np.where(flat, j, j - (3 - k)); oy = np.where(flat, j, np.where(k == 2, j - 0, j - 1)); oy = np.where(~flat & (k == 2), j, oy); oy = np.where(~flat & (k == 3), j, oy)
    bw = np.where(flat, 2 * s, s); 
    # the upright ones run over two rows: which of them this row is
    up = ~flat; same = ((i - (j + 1)) % 4 >= 2) & up; low = np.where(up & (k == 3), 0, 1); oy = np.where(up, np.where(k == 3, j, j - 1), j); bh = np.where(flat, s, 2 * s)
    u = x - ox * s; v = y - oy * s; m = 0.004; d = rounded(u - m / 2, v - m / 2, bw - m, bh - m, 0.006)
    N = int(round(W / s)); r = np.random.default_rng(8); pal = [(0.52, 0.33, 0.27), (0.47, 0.30, 0.255), (0.56, 0.38, 0.31), (0.42, 0.30, 0.28), (0.50, 0.36, 0.31), (0.38, 0.31, 0.30)]
    idx = (ox % N) * 131 + (oy % N) * 17; look = r.integers(0, 6, 8192); tone = r.uniform(0.86, 1.12, 8192); q = idx % 8192
    col = pick(pal, look[q]) * tone[q][..., None] * (0.78 + 0.44 * noise(h, w, 26, 21, 5, 0.72))[..., None]; ins = np.clip(d / 0.0025, 0, 1); jo = np.float32([0.33, 0.29, 0.23]) * (0.7 + 0.6 * noise(h, w, 8, 22, 3))[..., None]
    col = jo * (1 - ins[..., None]) + col * ins[..., None]; col *= (0.86 + 0.28 * noise(h, w, 420, 23, 3))[..., None]
    save('blocks', col, normal(gaussian_filter(np.clip(d / 0.007, 0, 1) * 0.85 + 0.15 * noise(h, w, 10, 24, 3, 0.7), 0.8, mode='wrap'), ppm, 0.008))
def flags():
    ppm, W = 800, 3.0; w = h = int(W * ppm); x, y = grid(h, w, ppm); s = 0.6; row = np.floor(y / s).astype(int) % 5; xs = x + (row % 2) * 0.3; c = np.floor(xs / s).astype(int) % 5; m = 0.010
    d = rounded(xs % s - m / 2, y % s - m / 2, s - m, s - m, 0.008) + (noise(h, w, 30, 31, 3) - 0.5) * 0.003; r = np.random.default_rng(9); n = (5, 5)
    col = pick([(0.60, 0.56, 0.49), (0.66, 0.61, 0.53), (0.54, 0.52, 0.47), (0.62, 0.55, 0.46)], r.integers(0, 4, n))[row, c] * r.uniform(0.9, 1.08, n)[row, c][..., None] * (0.76 + 0.48 * noise(h, w, 130, 32, 6, 0.66))[..., None]
    ins = np.clip(d / 0.003, 0, 1); col = np.float32([0.40, 0.37, 0.32]) * (1 - ins[..., None]) + col * ins[..., None]
    save('flags', col, normal(gaussian_filter(np.clip(d / 0.008, 0, 1) * 0.6 + 0.4 * noise(h, w, 90, 33, 6, 0.6), 0.8, mode='wrap'), ppm, 0.010))
def tarmac():
    ppm, W = 900, 2.4; w = h = int(W * ppm); a = noise(h, w, 7, 41, 2, 0.6); b = noise(h, w, 14, 42, 3); big = noise(h, w, 500, 43, 5, 0.6); g = 0.165 + 0.11 * (a - 0.5) + 0.05 * (big - 0.5); col = np.stack([g * 0.99, g, g * 1.04], -1); col = mixc(col, (0.42, 0.42, 0.42), np.clip((a - 0.74) * 5, 0, 0.7)); save('tarmac', col, normal(gaussian_filter(a * 0.7 + b * 0.3, 0.7, mode='wrap'), ppm, 0.006))
def slabs():
    ppm, W = 700, 3.6; w = h = int(W * ppm); x, y = grid(h, w, ppm); s = 0.9; t = 0.6; row = np.floor(y / t).astype(int) % 6; xs = x + (row % 2) * 0.45; c = np.floor(xs / s).astype(int) % 4; d = rounded(xs % s - 0.003, y % t - 0.003, s - 0.006, t - 0.006, 0.006); r = np.random.default_rng(10); n = (6, 4); g = 0.50 * r.uniform(0.9, 1.08, n)[row, c] * (0.8 + 0.4 * noise(h, w, 180, 51, 6, 0.66)); ins = np.clip(d / 0.003, 0, 1); g = 0.26 * (1 - ins) + g * ins; col = np.stack([g * 1.01, g, g * 0.965], -1); save('slabs', col, normal(gaussian_filter(np.clip(d / 0.006, 0, 1) * 0.7 + 0.3 * noise(h, w, 9, 52, 3, 0.7), 0.7, mode='wrap'), ppm, 0.006))
def boards():
    ppm, W, H = 700, 4.2, 2.4; w, h = int(W * ppm), int(H * ppm); x, y = grid(h, w, ppm); bh = 0.15; row = np.floor(y / bh).astype(int) % 16; off = np.random.default_rng(12).uniform(0, 1.4, 16)[row]; xs = (x + off) % W; c = np.floor(xs / 1.4).astype(int); r = np.random.default_rng(13); n = (16, 3)
    grain = np.zeros((h, w), np.float32)
    for k, (sx, sy, a) in enumerate([(260, 5, 1.0), (120, 2.6, 0.6), (420, 14, 0.8)]):
        q = np.random.default_rng(60 + k).standard_normal((h, w)).astype(np.float32); q = gaussian_filter(q, (sy, sx), mode='wrap'); grain += a * q / q.std()
    grain = np.clip(0.5 + grain * 0.2, 0, 1); shift = r.integers(0, h, n)[row, c]; yy = ((np.mgrid[0:h, 0:w][0] + shift) % h); grain = grain[yy, np.mgrid[0:h, 0:w][1]]
    base = pick([(0.62, 0.44, 0.28), (0.67, 0.49, 0.32), (0.56, 0.39, 0.245), (0.64, 0.46, 0.30)], r.integers(0, 4, n))[row, c] * r.uniform(0.92, 1.07, n)[row, c][..., None]; col = mixc(base, (0.36, 0.225, 0.125), np.clip((grain - 0.42) * 1.5, 0, 0.75)); g = np.minimum(np.minimum(y % bh, bh - y % bh), np.minimum(xs % 1.4, 1.4 - xs % 1.4)); col *= np.clip(g / 0.0018, 0.35, 1)[..., None]
    save('boards', col, normal(np.clip(g / 0.003, 0, 1) * 0.8 + 0.2 * grain, ppm, 0.002))
def plain(name, base, var, lump, bump, W=2.4, ppm=600, seed=70, fine=8):
    w = h = int(W * ppm); a = noise(h, w, lump, seed, 5, 0.62); f = noise(h, w, fine, seed + 1, 3, 0.7); col = np.asarray(base, np.float32) * (1 + var * (a - 0.5) * 2 + var * 0.5 * (f - 0.5))[..., None]; save(name, col, normal(gaussian_filter(f, 0.8, mode='wrap'), ppm, bump))
def grass():
    ppm, W = 500, 4.0; w = h = int(W * ppm); a, b, f = noise(h, w, 300, 81, 5), noise(h, w, 40, 82, 4), noise(h, w, 4, 83, 2); col = np.float32([0.20, 0.31, 0.10]) * (0.55 + 0.9 * f)[..., None] * (0.8 + 0.4 * a)[..., None]; col = mixc(col, (0.36, 0.40, 0.16), np.clip((b - 0.55) * 1.6, 0, 0.45)); col = mixc(col, (0.10, 0.15, 0.055), np.clip((0.40 - f) * 3, 0, 0.7)); save('grass', col, normal(f, ppm, 0.02))
def cladding():
    ppm, W, H = 700, 3.6, 1.8; w, h = int(W * ppm), int(H * ppm); x, y = grid(h, w, ppm); bh = 0.15; row = np.floor(y / bh).astype(int) % 12; v = y % bh; q = gaussian_filter(np.random.default_rng(90).standard_normal((h, w)).astype(np.float32), (3, 200), mode='wrap'); q = np.clip(0.5 + 0.22 * q / q.std(), 0, 1); t = np.random.default_rng(91).uniform(0.85, 1.1, 12)[row]; col = np.float32([0.40, 0.30, 0.215]) * t[..., None] * (0.7 + 0.6 * q)[..., None]; col *= np.clip(0.3 + v / 0.012, 0.3, 1)[..., None]; save('cladding', col, normal((1 - v / bh) * 0.9 + 0.1 * q, ppm, 0.018))
ALL = dict(brick=brick, buff=lambda: brick('buff', [(0.70, 0.56, 0.38), (0.76, 0.62, 0.44), (0.66, 0.51, 0.35), (0.72, 0.60, 0.45), (0.60, 0.48, 0.35), (0.74, 0.57, 0.40), (0.56, 0.44, 0.33)], (0.66, 0.62, 0.55), 23), slate=slate, blocks=blocks, flags=flags, tarmac=tarmac, slabs=slabs, boards=boards, grass=grass, cladding=cladding,
  render=lambda: plain('render', (0.84, 0.81, 0.745), 0.06, 500, 0.0022, seed=71, fine=6), stone=lambda: brick('stone', [(0.66, 0.62, 0.52), (0.60, 0.56, 0.47), (0.71, 0.66, 0.55), (0.56, 0.52, 0.45), (0.64, 0.58, 0.46), (0.69, 0.63, 0.50), (0.52, 0.49, 0.44)], (0.68, 0.65, 0.58), 33),
  carpet=lambda: plain('carpet', (0.64, 0.61, 0.57), 0.12, 200, 0.004, seed=72, fine=5), plaster=lambda: plain('plaster', (0.90, 0.885, 0.85), 0.018, 400, 0.0006, seed=73, fine=10), concrete=lambda: plain('concrete', (0.52, 0.515, 0.50), 0.14, 300, 0.0014, seed=74, fine=12), soil=lambda: plain('soil', (0.17, 0.125, 0.09), 0.5, 60, 0.02, seed=75, fine=14), gravel=lambda: plain('gravel', (0.60, 0.56, 0.49), 0.6, 20, 0.012, seed=76, fine=16, ppm=700))
if __name__ == '__main__':
    for n in (sys.argv[1:] or ALL): ALL[n]()

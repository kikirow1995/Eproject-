# From the light in a scene to the picture on a screen, the way Blender's own film look does it, and glow about what is bright.
import glob, os, numpy as np, numba as nb, cv2
S = os.environ['FILMS']
LO, HI, N = -10.0, 6.5, 65


def table(look='AgX - Medium High Contrast', view='AgX'):
    p = f"{S}/cache/lut-{view}-{look}.npy".replace(' ', '')
    if os.path.exists(p): return np.load(p)
    import PyOpenColorIO as O
    c = O.Config.CreateFromFile(glob.glob(f'{S}/blender/lib/python3*/site-packages/bpy/*/datafiles/colormanagement/config.ocio')[0]); g = 2.0 ** np.linspace(LO, HI, N); g[0] = 0
    r, gg, b = np.meshgrid(g, g, g, indexing='ij'); a = np.stack([r, gg, b], -1).astype(np.float32).reshape(-1, 3); a = np.ascontiguousarray(a)
    t = O.DisplayViewTransform(src='Linear Rec.709', display='sRGB', view=view, looksBypass=False) ; G = O.GroupTransform([O.LookTransform(src='Linear Rec.709', dst='Linear Rec.709', looks=look), t]) if look else t
    c.getProcessor(G).getDefaultCPUProcessor().applyRGB(a); a = a.reshape(N, N, N, 3); np.save(p, a); return a


@nb.njit(parallel=True, fastmath=True, cache=True)
def develop(img, lut, gain, sat, tint, out):
    h, w = img.shape[:2]; k = (N - 1) / (HI - LO)
    for y in nb.prange(h):
        for x in range(w):
            c = img[y, x]; r, g, b = c[0] * gain * tint[0], c[1] * gain * tint[1], c[2] * gain * tint[2]
            if sat != 1.0: l = 0.2126 * r + 0.7152 * g + 0.0722 * b; r, g, b = l + (r - l) * sat, l + (g - l) * sat, l + (b - l) * sat
            v = ((np.log2(max(r, 1e-6)) - LO) * k, (np.log2(max(g, 1e-6)) - LO) * k, (np.log2(max(b, 1e-6)) - LO) * k)
            q0, q1, q2 = min(max(v[0], 0.0), N - 1.0001), min(max(v[1], 0.0), N - 1.0001), min(max(v[2], 0.0), N - 1.0001); i, j, m = int(q0), int(q1), int(q2); fr, fg, fb = q0 - i, q1 - j, q2 - m
            for s in range(3):
                a = (lut[i, j, m, s] * (1 - fr) + lut[i + 1, j, m, s] * fr) * (1 - fg) + (lut[i, j + 1, m, s] * (1 - fr) + lut[i + 1, j + 1, m, s] * fr) * fg
                d = (lut[i, j, m + 1, s] * (1 - fr) + lut[i + 1, j, m + 1, s] * fr) * (1 - fg) + (lut[i, j + 1, m + 1, s] * (1 - fr) + lut[i + 1, j + 1, m + 1, s] * fr) * fg
                out[y, x, s] = a * (1 - fb) + d * fb
    return out


def bloom(img, amount=0.12, wide=6, cap=30.0):
    """Light that spreads from what is bright, a little at every width."""
    a = np.minimum(img, cap); lv = [a]
    for i in range(wide): lv.append(cv2.pyrDown(lv[-1]))
    up = lv[-1]
    for i in range(wide - 1, 0, -1): up = cv2.pyrUp(up, dstsize=(lv[i].shape[1], lv[i].shape[0])) * 0.85 + lv[i]
    up = cv2.resize(up, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_LINEAR); return img * (1 - amount) + up * (amount / wide * 1.35)


@nb.njit(parallel=True, fastmath=True, cache=True)
def _add(img, seg, col, core, halo, strip=54):
    """Lines of light: each a bright middle and a soft fall-off, added to what is there. seg: x0 y0 x1 y1 w0 w1."""
    h, w = img.shape[:2]; n = (h + strip - 1) // strip
    for s in nb.prange(n):
        y0, y1 = s * strip, min(h, (s + 1) * strip)
        for i in range(len(seg)):
            ax, ay, bx, by, wa, wb = seg[i]; R = max(wa, wb) * halo + 1.5; lo, hi = max(int(min(ay, by) - R), y0), min(int(max(ay, by) + R) + 2, y1)
            if lo >= hi: continue
            xl, xr = max(int(min(ax, bx) - R), 0), min(int(max(ax, bx) + R) + 2, w); dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy + 1e-9
            for y in range(lo, hi):
                for x in range(xl, xr):
                    t = ((x - ax) * dx + (y - ay) * dy) / L; t = min(max(t, 0.0), 1.0); ex, ey = x - ax - t * dx, y - ay - t * dy; r = wa + (wb - wa) * t; d2 = (ex * ex + ey * ey) / (r * r)
                    v = np.exp(-d2 * 1.6) * core + (0.0 if d2 > halo * halo else (1 - d2 / (halo * halo)) ** 2 * 0.09 / (0.35 + d2 * 0.22))
                    if v > 1e-4: img[y, x, 0] += col[i, 0] * v; img[y, x, 1] += col[i, 1] * v; img[y, x, 2] += col[i, 2] * v


def glowlines(img, seg, col, core=1.0, halo=7.0):
    if len(seg): _add(img, np.ascontiguousarray(seg, np.float32), np.ascontiguousarray(col, np.float32), core, halo)
    return img

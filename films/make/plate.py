# The frames between the rendered pictures: each made from the picture before and the one after, by how far away things are.
import json, os, numpy as np, numba as nb, OpenEXR
from functools import lru_cache
OUT = os.environ.get('PLATES', (os.environ['FILMS'] + '/plates'))
FAR = 4000.0


@nb.njit(cache=True, fastmath=True)
def ahead(z, P, R, f, P2, R2, f2, out):
    """Where everything seen from one place is, seen from another: how far off, nearest first."""
    h, w = z.shape; cx, cy = w * 0.5, h * 0.5
    for y in range(h):
        for x in range(w):
            d = z[y, x]; a, b = (x + 0.5 - cx) / f * d, -(y + 0.5 - cy) / f * d
            wx = R[0, 0] * a + R[0, 1] * b - R[0, 2] * d + P[0] - P2[0]; wy = R[1, 0] * a + R[1, 1] * b - R[1, 2] * d + P[1] - P2[1]; wz = R[2, 0] * a + R[2, 1] * b - R[2, 2] * d + P[2] - P2[2]
            q = -(R2[0, 2] * wx + R2[1, 2] * wy + R2[2, 2] * wz)
            if q < 0.05: continue
            u = (R2[0, 0] * wx + R2[1, 0] * wy + R2[2, 0] * wz) / q * f2 + cx - 0.5; v = -(R2[0, 1] * wx + R2[1, 1] * wy + R2[2, 1] * wz) / q * f2 + cy - 0.5
            i, j = int(np.floor(u)), int(np.floor(v))
            for dj in range(2):
                for di in range(2):
                    X, Y = i + di, j + dj
                    if 0 <= X < w and 0 <= Y < h and q < out[Y, X]: out[Y, X] = q


@nb.njit(cache=True, parallel=True, fastmath=True)
def between(zt, P, R, f, A, zA, PA, RA, fA, B, zB, PB, RB, fB, k, out, zo):
    h, w = zt.shape; cx, cy = w * 0.5, h * 0.5
    for y in nb.prange(h):
        for x in range(w):
            d = zt[y, x]
            if d > 1e8:   # nothing came here: whatever is furthest beside it
                m = 0.0
                for r in range(1, 5):
                    for dj, di in ((-r, 0), (r, 0), (0, -r), (0, r)):
                        Y, X = y + dj, x + di
                        if 0 <= X < w and 0 <= Y < h and zt[Y, X] < 1e8 and zt[Y, X] > m: m = zt[Y, X]
                    if m > 0: break
                d = m if m > 0 else FAR
            zo[y, x] = d
            a, b = (x + 0.5 - cx) / f * d, -(y + 0.5 - cy) / f * d
            wx = R[0, 0] * a + R[0, 1] * b - R[0, 2] * d + P[0]; wy = R[1, 0] * a + R[1, 1] * b - R[1, 2] * d + P[1]; wz = R[2, 0] * a + R[2, 1] * b - R[2, 2] * d + P[2]
            tot = 0.0; r0 = g0 = b0 = 0.0
            for s in range(2):
                I, Z, Q, M, F, wt = (A, zA, PA, RA, fA, 1 - k) if s == 0 else (B, zB, PB, RB, fB, k)
                X, Y, Zz = wx - Q[0], wy - Q[1], wz - Q[2]; q = -(M[0, 2] * X + M[1, 2] * Y + M[2, 2] * Zz)
                if q < 0.05: continue
                u = (M[0, 0] * X + M[1, 0] * Y + M[2, 0] * Zz) / q * F + cx - 0.5; v = -(M[0, 1] * X + M[1, 1] * Y + M[2, 1] * Zz) / q * F + cy - 0.5
                if u < -0.5 or v < -0.5 or u > w - 0.5 or v > h - 0.5: wt *= 1e-4
                u = min(max(u, 0.0), w - 1.001); v = min(max(v, 0.0), h - 1.001); i, j = int(u), int(v); fu, fv = u - i, v - j
                near = Z[int(v + 0.5), int(u + 0.5)]; bad = abs(near - q) / (0.02 * q + 0.02)
                if bad > 1: wt *= 1e-3
                # a sharper way of reading between four dots than a plain average
                cr = cg = cb = 0.0; ws = 0.0
                for dj in range(-1, 3):
                    tv = fv - dj; av = abs(tv); kv = (1.5 * av - 2.5) * av * av + 1 if av < 1 else ((-0.5 * av + 2.5) * av - 4) * av + 2
                    J = min(max(j + dj, 0), h - 1)
                    for di in range(-1, 3):
                        tu = fu - di; au = abs(tu); ku = (1.5 * au - 2.5) * au * au + 1 if au < 1 else ((-0.5 * au + 2.5) * au - 4) * au + 2
                        K = kv * ku; XX = min(max(i + di, 0), w - 1); c = I[J, XX]; cr += c[0] * K; cg += c[1] * K; cb += c[2] * K; ws += K
                r0 += wt * cr / ws; g0 += wt * cg / ws; b0 += wt * cb / ws; tot += wt
            tot = tot if tot > 0 else 1.0
            out[y, x, 0] = max(r0 / tot, 0.0); out[y, x, 1] = max(g0 / tot, 0.0); out[y, x, 2] = max(b0 / tot, 0.0)


class Plate:
    def __init__(self, name):
        self.dir = f'{OUT}/{name}'; j = json.load(open(f'{self.dir}/cam.json')); self.j = j; self.w, self.h, self.a, self.b = j['w'], j['h'], j['a'], j['b']; self.keys = [k for k in j['keys'] if os.path.exists(f'{self.dir}/{k:04d}.exr')]; self.kept = {}; self.panes = None
    def pose(self, f):
        """Where the camera is at a frame, part-frames too."""
        f = min(max(f, self.a), self.b); i = int(np.floor(f)); u = f - i; p = self.j['poses'][str(i)]; P, R, L = np.array(p['at']), np.array(p['rot']), p['lens']
        if u > 1e-6: q = self.j['poses'][str(i + 1)]; P = P + (np.array(q['at']) - P) * u; R = R + (np.array(q['rot']) - R) * u; R, _ = np.linalg.qr(R); R = R * np.sign(np.diag(R.T @ np.array(p['rot']))); L = L + (q['lens'] - L) * u
        return P, R, L / p['sensor'] * self.w
    def onglass(self, z, k):
        """What is seen through a window is taken to be on its glass: some of its dots had met the glass and some what is outside, and the two would part."""
        P, R, L = self.pose(k); y, x = np.mgrid[0:self.h, 0:self.w].astype(np.float32); a, b = (x + 0.5 - self.w / 2) / L, -(y + 0.5 - self.h / 2) / L; best = np.full(z.shape, np.float32(FAR))
        way = [R[i, 0] * a + R[i, 1] * b - R[i, 2] for i in range(3)]
        for axis, at, (lo, hi), (lo_, hi_) in self.panes:
            d = way[axis]; q = (at - P[axis]) / np.where(np.abs(d) < 1e-6, 1e-6, d); along, tall = P[1 - axis] + way[1 - axis] * q, P[2] + way[2] * q; best = np.where((q > 0.05) & (q < best) & (along > lo) & (along < hi) & (tall > lo_) & (tall < hi_), q, best)
        return np.where(z > best * 1.004 + 0.02, best, z).astype(np.float32)
    def key(self, k):
        if k not in self.kept:
            if len(self.kept) > 2: self.kept.pop(min(self.kept, key=lambda q: abs(q - k) * -1))
            with OpenEXR.File(f'{self.dir}/{k:04d}.exr') as e:
                ch = {k: v.pixels for q in e.parts for k, v in q.channels.items()}; rgb = ch['ViewLayer.Combined'][..., :3]; z = ch['ViewLayer.Depth.Z']
            z = np.minimum(z.astype(np.float32).reshape(self.h, self.w), FAR)
            if self.panes: z = self.onglass(z, k)
            self.kept[k] = (np.ascontiguousarray(rgb.astype(np.float32)), np.ascontiguousarray(z))
        return self.kept[k]
    def frame(self, f):
        """The picture at a frame (part-frames too), how far away each dot is, and the camera."""
        f = min(max(f, self.keys[0]), self.keys[-1]); a = max(k for k in self.keys if k <= f); b = min(k for k in self.keys if k >= f); P, R, F = self.pose(f)
        if a == b: c, z = self.key(a); return c, z, (P, R, F)
        A, zA = self.key(a); B, zB = self.key(b); PA, RA, fA = self.pose(a); PB, RB, fB = self.pose(b); zt = np.full((self.h, self.w), 1e9, np.float32); ahead(zA, PA, RA, fA, P, R, F, zt); ahead(zB, PB, RB, fB, P, R, F, zt); out = np.empty((self.h, self.w, 3), np.float32); zo = np.empty((self.h, self.w), np.float32)
        between(zt, P, R, F, A, zA, PA, RA, fA, B, zB, PB, RB, fB, (f - a) / (b - a), out, zo); return out, zo, (P, R, F)


def seen(p, cam, w, h):
    """Places in the world as places on the picture, and how far off each is."""
    P, R, F = cam; q = (np.asarray(p, float) - P) @ R; d = -q[..., 2]; s = np.maximum(d, 1e-3); return np.stack([q[..., 0] / s * F + w / 2, -q[..., 1] / s * F + h / 2], -1), d


def where(z, cam):
    """Where in the world each dot of the picture is."""
    P, R, F = cam; h, w = z.shape; y, x = np.mgrid[0:h, 0:w].astype(np.float32); q = np.stack([(x + 0.5 - w / 2) / F * z, -(y + 0.5 - h / 2) / F * z, -z], -1); return q @ R.T.astype(np.float32) + P.astype(np.float32)

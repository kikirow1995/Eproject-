# The frames between the rendered pictures: each made from the picture before and the one after, by how far away things are.
import json, os, sys, cv2, numpy as np, numba as nb, OpenEXR
OUT = os.environ.get('PLATES', (os.environ['FILMS'] + '/plates'))
FAR = 4000.0


@nb.njit(cache=True, parallel=True, fastmath=True)
def ahead(z, Q, s, f, f2, W, H, out, room):
    """Where everything seen from one place is, seen from another (turned by Q, moved by s): how far off, nearest first. Both have four dots to each of the picture's."""
    h, w = z.shape; cx, cy = W * 0.5, H * 0.5; n = room.shape[0]; lo = np.full(n, h); hi = np.full(n, -1)
    for t in nb.prange(n):
        mine = room[t]
        for y in range(h * t // n, h * (t + 1) // n):
            b = -((y + 0.5) * 0.5 - cy) / f; ox, oy, oz = Q[0, 1] * b - Q[0, 2], Q[1, 1] * b - Q[1, 2], Q[2, 1] * b - Q[2, 2]
            for x in range(w):
                d = z[y, x]; a = ((x + 0.5) * 0.5 - cx) / f; q = -((Q[2, 0] * a + oz) * d + s[2])
                if q < 0.01: continue
                r = f2 / q; u = 2 * (((Q[0, 0] * a + ox) * d + s[0]) * r + cx) - 0.5; v = 2 * (cy - ((Q[1, 0] * a + oy) * d + s[1]) * r) - 0.5
                if u < -1 or v < -1 or u > w or v > h: continue
                i, j = int(np.floor(u)), int(np.floor(v))
                for dj in range(2):
                    Y = j + dj
                    if Y < 0 or Y >= h: continue
                    if Y < lo[t]: lo[t] = Y
                    if Y > hi[t]: hi[t] = Y
                    for di in range(2):
                        X = i + di
                        if 0 <= X < w and q < mine[Y, X]: mine[Y, X] = q
    for y in nb.prange(h):
        for t in range(n):
            if lo[t] <= y <= hi[t]:
                m = room[t, y]
                for x in range(w):
                    if m[x] < out[y, x]: out[y, x] = m[x]
                    m[x] = 1e9


@nb.njit(cache=True, parallel=True, fastmath=True)
def fill(z, out):
    """Where nothing came: whatever is furthest beside it."""
    h, w = z.shape
    for y in nb.prange(h):
        for x in range(w):
            d = z[y, x]
            if d > 1e8:
                m = 0.0
                for dj, di in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    for r in range(1, 160):
                        Y, X = y + dj * r, x + di * r
                        if not (0 <= X < w and 0 <= Y < h): break
                        if z[Y, X] < 1e8: m = max(m, z[Y, X]); break
                d = m if m > 0 else FAR
            out[y, x] = d


@nb.njit(cache=True, parallel=True, fastmath=True)
def shut(z):
    """A crack thinner than a dot, such as between a kerb and the paving, is part of what it is in: otherwise it comes and goes, a row of dashes, in the pictures made."""
    h, w = z.shape; out = z.copy()
    for y in nb.prange(h):
        for x in range(w):
            most = z[y, x] / 1.02; a = b = 0.0; ra = rb = 9
            for r in range(3, 0, -1):
                if y >= r and z[y - r, x] < most: a, ra = z[y - r, x], r
                if y + r < h and z[y + r, x] < most: b, rb = z[y + r, x], r
            if ra + rb > 4:
                ra = rb = 9
                for r in range(3, 0, -1):
                    if x >= r and z[y, x - r] < most: a, ra = z[y, x - r], r
                    if x + r < w and z[y, x + r] < most: b, rb = z[y, x + r], r
            if ra + rb <= 4 and abs(a - b) < 0.03 * a: out[y, x] = max(a, b)
    return out


@nb.njit(cache=True, fastmath=True)
def read(I, u, v, much, c):
    """Add so much of a picture as it is between its dots: sharper than a plain average, and never outside what is round it."""
    h, w = I.shape[0], I.shape[1]; u = min(max(u, 0.0), w - 1.001); v = min(max(v, 0.0), h - 1.001); i, j = int(u), int(v); fu, fv = u - i, v - j
    k0 = ((-0.5 * fu + 1.0) * fu - 0.5) * fu; k1 = (1.5 * fu - 2.5) * fu * fu + 1; k3 = (0.5 * fu - 0.5) * fu * fu; k2 = 1 - k0 - k1 - k3
    l0 = ((-0.5 * fv + 1.0) * fv - 0.5) * fv; l1 = (1.5 * fv - 2.5) * fv * fv + 1; l3 = (0.5 * fv - 0.5) * fv * fv; l2 = 1 - l0 - l1 - l3
    ia, ic, ie = max(i - 1, 0), min(i + 1, w - 1), min(i + 2, w - 1); ja, jc, je = max(j - 1, 0), min(j + 1, h - 1), min(j + 2, h - 1)
    for n in range(3):
        r0 = I[ja, ia, n] * k0 + I[ja, i, n] * k1 + I[ja, ic, n] * k2 + I[ja, ie, n] * k3; r1 = I[j, ia, n] * k0 + I[j, i, n] * k1 + I[j, ic, n] * k2 + I[j, ie, n] * k3
        r2 = I[jc, ia, n] * k0 + I[jc, i, n] * k1 + I[jc, ic, n] * k2 + I[jc, ie, n] * k3; r3 = I[je, ia, n] * k0 + I[je, i, n] * k1 + I[je, ic, n] * k2 + I[je, ie, n] * k3
        q = r0 * l0 + r1 * l1 + r2 * l2 + r3 * l3; p0, p1, p2, p3 = I[j, i, n], I[j, ic, n], I[jc, i, n], I[jc, ic, n]; c[n] += much * min(max(q, min(p0, p1, p2, p3)), max(p0, p1, p2, p3))


@nb.njit(cache=True, parallel=True, fastmath=True)
def spans(z):
    """How far and how near anything within each dot of the picture is, as one over it."""
    h, w = z.shape[0] // 2, z.shape[1] // 2; out = np.empty((h, w, 2), np.float32)
    for y in nb.prange(h):
        for x in range(w): a, b, c, d = z[2 * y, 2 * x], z[2 * y, 2 * x + 1], z[2 * y + 1, 2 * x], z[2 * y + 1, 2 * x + 1]; out[y, x, 0] = 1 / max(a, b, c, d); out[y, x, 1] = 1 / min(a, b, c, d)
    return out


@nb.njit(cache=True, fastmath=True)
def clean(I, e, u, v, q, loose, past, much, c):
    """The same beside an edge: only out of dots that are wholly this thing (or wholly past it), so that it takes on nothing of the colour across the edge. False: there are none near."""
    h, w = I.shape[0], I.shape[1]; i, j = int(np.floor(u + 0.5)), int(np.floor(v + 0.5)); r = 1 / q; s = a = b = g = 0.0; lo, hi = (0.0, r / 1.03) if past else (r - loose, r + loose)
    x0, y0 = max(i - 2, 0), max(j - 2, 0); d, m = x0 - u, y0 - v; gx, rx, gy, ry = np.exp(-5 * d * d), np.exp(-10 * d - 5), np.exp(-5 * m * m), np.exp(-10 * m - 5)      # the nearer a dot, the more it counts: each from the one before it
    for y in range(y0, min(j + 3, h)):
        k, n = gx * gy, rx
        for x in range(x0, min(i + 3, w)):
            if e[y, x, 0] >= lo and e[y, x, 1] <= hi: s += k; a += k * I[y, x, 0]; b += k * I[y, x, 1]; g += k * I[y, x, 2]
            k *= n; n *= 4.539992976248485e-05
        gy *= ry; ry *= 4.539992976248485e-05
    if s < 1e-13: return False
    s = much / s; c[0] += a * s; c[1] += b * s; c[2] += g * s; return True


@nb.njit(cache=True, fastmath=True)
def look(I, e, u, v, q, loose, edge, much, c):
    if not edge or not clean(I, e, u, v, q, loose, False, much, c): read(I, u, v, much, c)


@nb.njit(cache=True, fastmath=True)
def tell(z, u, v, q, loose):
    """How far what is seen there from the other place can be taken for this: 1 if it is this, less beside something nearer, next to nothing where something hides it."""
    h, w = z.shape; X, Y = min(max(int(2 * u + 1.0), 0), w - 1), min(max(int(2 * v + 1.0), 0), h - 1); r = 1 / q; off = abs(1 / z[Y, X] - r) / loose
    if off > 1: return 1e-3 / off
    x0, x1, x2, x3, y0, y1, y2, y3 = max(X - 2, 0), max(X - 1, 0), min(X + 1, w - 1), min(X + 2, w - 1), max(Y - 2, 0), max(Y - 1, 0), min(Y + 1, h - 1), min(Y + 2, h - 1); most = 1 / (r + loose)
    n = (z[y0, x0] < most) + (z[y0, X] < most) + (z[y0, x3] < most) + (z[Y, x0] < most) + (z[Y, x3] < most) + (z[y3, x0] < most) + (z[y3, X] < most) + (z[y3, x3] < most) + (z[y1, X] < most) + (z[Y, x1] < most) + (z[Y, x2] < most) + (z[y2, X] < most)
    return max(1 - n / 6, 0.2) ** 2


@nb.njit(cache=True, fastmath=True)
def light(u, v, q, W, H, A, zA, QA, sA, fA, lA, B, zB, QB, sB, fB, lB, tight, r):
    """How much brighter a thing is in the second picture than in the first, where the second can't see it: found at the nearest place on it that both can. Otherwise a lamp coming on would leave an outline of the dark round everything in front of it."""
    a, b = np.zeros(3), np.zeros(3); n = 0; r[:] = 1
    for far in (3, 4, 6, 8, 11, 15, 20):
        for dv in range(-1, 2):
            for du in range(-1, 2):
                X, Y = u + du * far, v + dv * far
                if (du == 0 and dv == 0) or X < 0 or Y < 0 or X > W - 1 or Y > H - 1: continue
                d = zB[int(2 * Y + 1), int(2 * X + 1)]
                if abs(d - q) > 0.04 * q or tell(zB, X, Y, d, max(tight / d, lB)) < 0.99: continue
                x, y, z = (X + 0.5 - 0.5 * W) / fB * d - sB[0], -(Y + 0.5 - 0.5 * H) / fB * d - sB[1], -d - sB[2]; x, y, z = QB[0, 0] * x + QB[1, 0] * y + QB[2, 0] * z, QB[0, 1] * x + QB[1, 1] * y + QB[2, 1] * z, QB[0, 2] * x + QB[1, 2] * y + QB[2, 2] * z
                p = max(-(QA[2, 0] * x + QA[2, 1] * y + QA[2, 2] * z + sA[2]), 1e-4); U = (QA[0, 0] * x + QA[0, 1] * y + QA[0, 2] * z + sA[0]) / p * fA + 0.5 * W - 0.5; V = 0.5 * H - 0.5 - (QA[1, 0] * x + QA[1, 1] * y + QA[1, 2] * z + sA[1]) / p * fA
                if U < 0 or V < 0 or U > W - 1 or V > H - 1 or tell(zA, U, V, p, max(tight / p, lA)) < 0.99: continue
                read(A, U, V, 1.0, a); read(B, X, Y, 1.0, b); n += 1
        if n > 2: break
    if n:
        for i in range(3): x, y = a[i] / n, b[i] / n; x, y = x / (1.0001 - x), y / (1.0001 - y); g = (y + 0.002) / (x + 0.002); r[i] = g if abs(g - 1) > 0.05 else 1.0


@nb.njit(cache=True, fastmath=True)
def dot(px, py, d, f, W, H, A, zA, eA, QA, sA, fA, lA, B, zB, eB, QB, sB, fB, lB, k, tight, lit, edge, much, c, one, r):
    """What is so far off at a place on the picture, out of the two either side; False when neither has it."""
    a, b = (px - 0.5 * W) / f * d, -(py - 0.5 * H) / f * d
    q1 = max(-(QA[2, 0] * a + QA[2, 1] * b - QA[2, 2] * d + sA[2]), 1e-4); u1 = (QA[0, 0] * a + QA[0, 1] * b - QA[0, 2] * d + sA[0]) / q1 * fA + 0.5 * W - 0.5; v1 = 0.5 * H - 0.5 - (QA[1, 0] * a + QA[1, 1] * b - QA[1, 2] * d + sA[1]) / q1 * fA
    q2 = max(-(QB[2, 0] * a + QB[2, 1] * b - QB[2, 2] * d + sB[2]), 1e-4); u2 = (QB[0, 0] * a + QB[0, 1] * b - QB[0, 2] * d + sB[0]) / q2 * fB + 0.5 * W - 0.5; v2 = 0.5 * H - 0.5 - (QB[1, 0] * a + QB[1, 1] * b - QB[1, 2] * d + sB[1]) / q2 * fB
    t1 = tell(zA, u1, v1, q1, max(tight / q1, lA)) if u1 > -0.75 and v1 > -0.75 and u1 < W - 0.25 and v1 < H - 0.25 else 1e-5; t2 = tell(zB, u2, v2, q2, max(tight / q2, lB)) if u2 > -0.75 and v2 > -0.75 and u2 < W - 0.25 and v2 < H - 0.25 else 1e-5
    if max(t1, t2) < 0.01: return False
    if t1 > 2 * t2 or t2 > 2 * t1:      # only one of them has it as it is
        one[:] = 0; s = k if t1 > t2 else 1 - k
        if t1 > t2: look(A, eA, u1, v1, q1, max(tight / q1, lA), edge or t1 < 1, 1.0, one)
        else: look(B, eB, u2, v2, q2, max(tight / q2, lB), edge or t2 < 1, 1.0, one)
        if lit and s > 0.02:
            if t1 > t2: light(u2, v2, q2, W, H, A, zA, QA, sA, fA, lA, B, zB, QB, sB, fB, lB, tight, r)
            else: light(u1, v1, q1, W, H, B, zB, QB, sB, fB, lB, A, zA, QA, sA, fA, lA, tight, r)
        else: r[:] = 1
        for i in range(3): x = one[i] / (1.0001 - one[i]) * r[i]; c[i] += much * (one[i] * (1 - s) + s * (one[i] if r[i] == 1 else x / (1 + x)))
        return True
    if k < 0.998: look(A, eA, u1, v1, q1, max(tight / q1, lA), edge or t1 < 1, much * (1 - k), c)
    if k > 0.002: look(B, eB, u2, v2, q2, max(tight / q2, lB), edge or t2 < 1, much * k, c)
    return True


@nb.njit(cache=True, fastmath=True)
def beside(px, py, d, z, f, W, H, A, zA, eA, QA, sA, fA, B, zB, eB, QB, sB, fB, k, much, c):
    """Seen past the edge of something nearer, and hidden in both pictures: what each of them has just past that edge, the one giving way to the other. So a slit always has something in it, and nothing jumps when a rendered picture comes round."""
    jj, ii = int(2 * py), int(2 * px); near = 0.0
    for r in range(1, 48):
        for dj, di in ((0, -r), (0, r), (-r, 0), (r, 0), (-r, -r), (-r, r), (r, -r), (r, r)):
            Y, X = jj + dj, ii + di
            if 0 <= X < 2 * W and 0 <= Y < 2 * H and z[Y, X] < 0.96 * d: near = z[Y, X]; break
        if near > 0: break
    if near == 0: return False
    a, b = (px - 0.5 * W) / f * near, -(py - 0.5 * H) / f * near; ok1 = ok2 = False
    q1 = max(-(QA[2, 0] * a + QA[2, 1] * b - QA[2, 2] * near + sA[2]), 1e-4); u1 = (QA[0, 0] * a + QA[0, 1] * b - QA[0, 2] * near + sA[0]) / q1 * fA + 0.5 * W - 0.5; v1 = 0.5 * H - 0.5 - (QA[1, 0] * a + QA[1, 1] * b - QA[1, 2] * near + sA[1]) / q1 * fA
    q2 = max(-(QB[2, 0] * a + QB[2, 1] * b - QB[2, 2] * near + sB[2]), 1e-4); u2 = (QB[0, 0] * a + QB[0, 1] * b - QB[0, 2] * near + sB[0]) / q2 * fB + 0.5 * W - 0.5; v2 = 0.5 * H - 0.5 - (QB[1, 0] * a + QB[1, 1] * b - QB[1, 2] * near + sB[1]) / q2 * fB
    if 0 <= u1 <= W - 1 and 0 <= v1 <= H - 1: ok1 = zA[int(2 * v1 + 1), int(2 * u1 + 1)] > 1.03 * q1
    if 0 <= u2 <= W - 1 and 0 <= v2 <= H - 1: ok2 = zB[int(2 * v2 + 1), int(2 * u2 + 1)] > 1.03 * q2
    if not ok1 and not ok2: return False
    w = k if ok1 and ok2 else 1.0 if ok2 else 0.0
    if w < 1 and not clean(A, eA, u1, v1, q1, 0.0, True, much * (1 - w), c): read(A, u1, v1, much * (1 - w), c)
    if w > 0 and not clean(B, eB, u2, v2, q2, 0.0, True, much * w, c): read(B, u2, v2, much * w, c)
    return True


@nb.njit(cache=True, parallel=True, fastmath=True)
def between(z, f, A, zA, eA, QA, sA, fA, lA, B, zB, eB, QB, sB, fB, lB, k, tight, lit, out, zo, gap):
    """Every dot from the two pictures either side. Where something ends its four quarters are found one by one, and so its edge is as smooth as in a picture that was rendered."""
    H, W = out.shape[0], out.shape[1]
    for y in nb.prange(H):
        c, one, r = np.empty(3), np.empty(3), np.empty(3)
        for x in range(W):
            lo, hi = 1e9, 0.0; c[:] = 0
            for j in range(max(2 * y - 1, 0), min(2 * y + 3, 2 * H)):
                for i in range(max(2 * x - 1, 0), min(2 * x + 3, 2 * W)):
                    if z[j, i] < lo: lo = z[j, i]
                    if z[j, i] > hi: hi = z[j, i]
            if hi - lo < tight * lo:
                d = 0.25 * (z[2 * y, 2 * x] + z[2 * y, 2 * x + 1] + z[2 * y + 1, 2 * x] + z[2 * y + 1, 2 * x + 1]); zo[y, x] = d; n = 4 if dot(x + 0.5, y + 0.5, d, f, W, H, A, zA, eA, QA, sA, fA, lA, B, zB, eB, QB, sB, fB, lB, k, tight, lit, False, 1.0, c, one, r) or beside(x + 0.5, y + 0.5, d, z, f, W, H, A, zA, eA, QA, sA, fA, B, zB, eB, QB, sB, fB, k, 1.0, c) else 0
            else:
                zo[y, x] = z[2 * y, 2 * x]; n = 0
                for s in range(4):
                    jj, ii = 2 * y + (s >> 1), 2 * x + (s & 1); d = z[jj, ii]
                    if dot(0.5 * ii + 0.25, 0.5 * jj + 0.25, d, f, W, H, A, zA, eA, QA, sA, fA, lA, B, zB, eB, QB, sB, fB, lB, k, tight, lit, True, 0.25, c, one, r): n += 1
                    else:
                        for j in range(max(jj - 2, 0), min(jj + 3, 2 * H)):      # neither has it just there: what shows is what is behind it
                            for i in range(max(ii - 2, 0), min(ii + 3, 2 * W)):
                                if z[j, i] > d: d = z[j, i]
                        if dot(0.5 * ii + 0.25, 0.5 * jj + 0.25, d, f, W, H, A, zA, eA, QA, sA, fA, lA, B, zB, eB, QB, sB, fB, lB, k, tight, lit, True, 0.25, c, one, r) or beside(0.5 * ii + 0.25, 0.5 * jj + 0.25, d, z, f, W, H, A, zA, eA, QA, sA, fA, B, zB, eB, QB, sB, fB, k, 0.25, c): n += 1
            gap[y, x] = n == 0
            for i in range(3): out[y, x, i] = c[i] * 4 / max(n, 1)


def mend(c, z, gap):
    """What neither picture had: run in from what is beside it, out of what is behind rather than what is in front."""
    if not gap.any(): return
    gap |= cv2.boxFilter(gap.astype(np.float32), -1, (5, 5)) > 0.5; y, x = np.nonzero(gap); s = np.s_[max(y.min() - 70, 0):y.max() + 71, max(x.min() - 70, 0):x.max() + 71]; g, q, d = gap[s], c[s], z[s]; box = np.ones((31, 31), np.uint8)
    low, high = cv2.erode(np.where(g, 1e9, d).astype(np.float32), box), cv2.dilate(np.where(g, 0, d).astype(np.float32), box); w = np.where(g, 0, np.where(d >= 0.95 * low * np.sqrt(np.clip(high / low, 1, 20)), 1.0, 0.002)).astype(np.float32); down = [(q * w[..., None], w)]
    while min(down[-1][1].shape) > 3: down.append(tuple(cv2.pyrDown(v) for v in down[-1]))
    v = down[-1][0] / np.maximum(down[-1][1], 1e-9)[..., None]
    for cw, w in down[-2::-1]: v = cv2.resize(v, w.shape[::-1], interpolation=cv2.INTER_LINEAR); much = np.minimum(w * 4, 1); v = v + (cw / np.maximum(w, 1e-9)[..., None] - v) * much[..., None]
    q[g] = v[g]


def crisp(c):
    """The finest of a picture, and how much of it there is."""
    h = np.clip(c - cv2.GaussianBlur(c, (0, 0), 1.0), -0.02, 0.02); return h, float(np.abs(h).mean())      # of what is on things; not where one ends, which would get a rim


ROOM = {}
class Plate:
    tight = 0.012      # how near two distances are for them to be the same thing's
    lit = False      # whether lights come on in it
    def __init__(self, name):
        self.dir = f'{OUT}/{name}'; j = json.load(open(f'{self.dir}/cam.json')); self.j = j; self.w, self.h, self.a, self.b = j['w'], j['h'], j['a'], j['b']; self.keys = [k for k in j['keys'] if os.path.exists(f'{self.dir}/{k:04d}.exr')]; self.kept = {}; self.ready = {}
    def pose(self, f):
        """Where the camera is at a frame, part-frames too."""
        f = min(max(f, self.a), self.b); i = int(np.floor(f)); u = f - i; p = self.j['poses'][str(i)]; P, R, L = np.array(p['at']), np.array(p['rot']), p['lens']
        if u > 1e-6: q = self.j['poses'][str(i + 1)]; P = P + (np.array(q['at']) - P) * u; R = R + (np.array(q['rot']) - R) * u; R, _ = np.linalg.qr(R); R = R * np.sign(np.diag(R.T @ np.array(p['rot']))); L = L + (q['lens'] - L) * u
        return P, R, L / p['sensor'] * self.w
    def key(self, k):
        """A picture as it was rendered, and how far away each dot was found to be."""
        if k not in self.kept:
            if len(self.kept) > 2: self.kept.pop(max(self.kept, key=lambda q: abs(q - k)))
            with OpenEXR.File(f'{self.dir}/{k:04d}.exr') as e: ch = {k: v.pixels for q in e.parts for k, v in q.channels.items()}; rgb = ch['ViewLayer.Combined'][..., :3]; z = ch['ViewLayer.Depth.Z']
            self.kept[k] = (np.ascontiguousarray(rgb.astype(np.float32)), np.ascontiguousarray(np.minimum(z.astype(np.float32).reshape(self.h, self.w), FAR)))
        return self.kept[k]
    def fine(self, k):
        """The same, ready to be read from: its light held within 0 and 1, so that a lamp doesn't drown the edge beside it, and the distances four to a dot and through any glass (see scenes/roll.py)."""
        if k not in self.ready:
            if len(self.ready) > 2: self.ready.pop(max(self.ready, key=lambda q: abs(q - k)))
            c, z = self.key(k); c = np.nan_to_num(np.maximum(c, 0)); p = f'{self.dir}/{k:04d}.deep.exr'
            if os.path.exists(p):
                with OpenEXR.File(p) as e: z = np.ascontiguousarray(e.parts[0].channels['Z'].pixels.astype(np.float32))
            else: z = np.ascontiguousarray(z.repeat(2, 0).repeat(2, 1))
            z = shut(z); c = np.ascontiguousarray(c / (1 + c)).astype(np.float32); self.ready[k] = (c, z, crisp(c)[1], spans(z))
        return self.ready[k]
    def frame(self, f):
        """The picture at a frame (part-frames too), how far away each dot is, and the camera."""
        f = min(max(f, self.keys[0]), self.keys[-1]); a = max(k for k in self.keys if k <= f); b = min((k for k in self.keys if k > a), default=a); P, R, F = self.pose(f); shape = (2 * self.h, 2 * self.w)
        if shape not in ROOM: ROOM[shape] = np.full((nb.get_num_threads(), *shape), 1e9, np.float32)
        z, full, two, k_ = np.full(shape, 1e9, np.float32), np.empty(shape, np.float32), [], (f - a) / max(b - a, 1)
        for k in (a, b): c, zk, _, ek = self.fine(k); Pk, Rk, Fk = self.pose(k); ahead(zk, R.T @ Rk, R.T @ (Pk - P), Fk, F, self.w, self.h, z, ROOM[shape]); s = Rk.T @ (P - Pk); two += [c, zk, ek, Rk.T @ R, s, Fk, 0.5 / (Fk * max(np.linalg.norm(s), 1e-9))]      # the last: things are told apart only when that moves them by half a dot
        fill(z, full); out, zo = np.empty((self.h, self.w, 3), np.float32), np.empty((self.h, self.w), np.float32); gap = np.zeros((self.h, self.w), np.bool_); between(full, F, *two, k_, self.tight, self.lit, out, zo, gap); self.gap = float(gap.mean()); mend(out, zo, gap)
        h, much = crisp(out); out += h * min(max(((1 - k_) * self.fine(a)[2] + k_ * self.fine(b)[2]) / max(much, 1e-9) - 1, 0), 0.3) * 1.3      # made ones come out a little softer than rendered ones, and grass would be seen to breathe
        out = np.clip(out, 0, 0.99995); return out / (1 - out), zo, (P, R, F)


def pack(a, b):
    """How far away everything is, as Blender wrote it down, kept small."""
    with OpenEXR.File(a) as e: z = next(v.pixels for q in e.parts for k, v in q.channels.items() if k.split('.')[-1] in ('Z', 'V', 'Depth') or 'Depth' in k)
    OpenEXR.File({'compression': OpenEXR.ZIP_COMPRESSION, 'type': OpenEXR.scanlineimage}, {'Z': np.ascontiguousarray(np.minimum(z.reshape(z.shape[:2]), FAR).astype(np.float16))}).write(b)


def seen(p, cam, w, h):
    """Places in the world as places on the picture, and how far off each is."""
    P, R, F = cam; q = (np.asarray(p, float) - P) @ R; d = -q[..., 2]; s = np.maximum(d, 1e-3); return np.stack([q[..., 0] / s * F + w / 2, -q[..., 1] / s * F + h / 2], -1), d


def where(z, cam):
    """Where in the world each dot of the picture is."""
    P, R, F = cam; h, w = z.shape; y, x = np.mgrid[0:h, 0:w].astype(np.float32); q = np.stack([(x + 0.5 - w / 2) / F * z, -(y + 0.5 - h / 2) / F * z, -z], -1); return q @ R.T.astype(np.float32) + P.astype(np.float32)


if __name__ == '__main__': pack(*sys.argv[1:])

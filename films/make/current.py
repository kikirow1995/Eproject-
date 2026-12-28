# The cables of a building as light: how far along the wiring everything is from its board, so that the current can be
# seen to run out from there, and every fitting to answer as it gets to it.
import json, heapq, numpy as np
from comp import S, clamp, smooth, ramp
from plate import seen
from light import glowlines


def hexed(h): h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Current:
    def __init__(self, geo='house', board=None, only=None, near=0.35, lift=(0, 0, 0)):
        j = json.load(open(f'{S}/geo/{geo}.json')); b = [s for s in j['spots'] if s['is'] == 'board']; B = next((s for s in b if board and board in s.get('name', '')), b[0])['at']; w = lambda p: (p[0] + lift[0], -p[2] + lift[1], p[1] + lift[2]); self.board = w(B)
        cs = [k for k in j['cables'] if not only or only(k)]; ends = []
        def node(p):
            for i, q in enumerate(ends):
                if abs(q[0] - p[0]) + abs(q[1] - p[1]) + abs(q[2] - p[2]) < near: return i
            ends.append(p); return len(ends) - 1
        root = node(self.board); E = {}; self.k = []
        for k in cs:
            P = np.array([w(p) for p in k['path']]); L = np.linalg.norm(np.diff(P, axis=0), axis=1); n = float(L.sum())
            if n < 0.05: continue
            a, c = node(tuple(P[0])), node(tuple(P[-1])); self.k.append([k, P, L, a, c]); E.setdefault(a, []).append((c, n)); E.setdefault(c, []).append((a, n))
        D = {root: 0.0}; q = [(0.0, root)]
        while q:
            d, i = heapq.heappop(q)
            if d > D.get(i, 1e9): continue
            for o, n in E.get(i, []):
                if d + n < D.get(o, 1e9): D[o] = d + n; heapq.heappush(q, (d + n, o))
        self.far = max(D.values()); self.ends = ends; self.D = D; A, Bb, d0, d1, col, cir = [], [], [], [], [], []
        for k, P, L, a, c in self.k:
            da, dc = D.get(a, self.far), D.get(c, self.far)
            if dc < da: P, L = P[::-1], L[::-1]; da, dc = dc, da
            s = da; cc = hexed(k['colour'])
            for p, r, l in zip(P[:-1], P[1:], L):
                n = max(1, int(np.ceil(l / 0.30)))
                for i in range(n): A.append(p + (r - p) * i / n); Bb.append(p + (r - p) * (i + 1) / n); d0.append(s + l * i / n); d1.append(s + l * (i + 1) / n); col.append(cc); cir.append(k['way'] if k.get('way') is not None else 0)
                s += l
        self.A, self.B, self.d0, self.d1, self.col, self.way = np.array(A), np.array(Bb), np.array(d0), np.array(d1), np.array(col), np.array(cir)
        self.spots = [dict(s, w=w(s['at']), d=min((D.get(i, self.far) for i, e in enumerate(ends) if sum(abs(e[m] - w(s['at'])[m]) for m in range(3)) < near), default=self.far)) for s in j['spots'] if s['is'] == 'point']
    def light(self, img, cam, reach, t=0.0, power=1.0, thick=0.011, least=1.0, head=7.0, tail=1.6, flow=0.5, dim=None, tint=None, keep=0.55, speed=6.0, every=7.0):
        """Adds the wiring as light. reach: how far out from the board it has got; flow: how much of it can be seen moving."""
        h, w = img.shape[:2]; m = self.d0 < reach
        if not m.any() or power <= 0: return img
        d0, d1 = self.d0[m], self.d1[m]; A, B = self.A[m], self.B[m]; u = np.clip((reach - d0) / np.maximum(d1 - d0, 1e-6), 0, 1)[:, None]; B = A + (B - A) * u; a, za = seen(A, cam, w, h); b, zb = seen(B, cam, w, h); F = cam[2]; ok = (za > 0.15) & (zb > 0.15); r0 = np.maximum(thick / np.maximum(za, 0.1) * F, least); r1 = np.maximum(thick / np.maximum(zb, 0.1) * F, least)
        back = reach - d0; e = keep + (head - keep) * np.exp(-back / tail * 2.2) * (back < tail * 3) ; ph = ((d0 - t * speed) / every) % 1.0; e = e * (1 - flow * 0.5) + flow * 2.4 * np.exp(-((ph - 0.5) / 0.055) ** 2) * (back > tail)
        fade = np.minimum(1.0, thick / np.maximum(za, 0.1) * F / least) ** 0.5; c = self.col[m]; c = c * 0.86 + 0.14; hot = np.exp(-back / tail * 3.0)[:, None]; c = c * (1 - hot * 0.6) + np.array([1.0, 0.72, 0.36]) * hot * 0.6
        if tint is not None: c = c * (1 - tint[1]) + np.array(tint[0]) * tint[1]
        if dim is not None: e = e * dim(self.way[m])
        col = c * (e * fade * power)[:, None]; s = np.concatenate([a, b, r0[:, None], r1[:, None]], 1)[ok]; return glowlines(img, s, col[ok], 1.0, 6.5)
    def flash(self, img, cam, items, colour=(1.0, 0.62, 0.22), big=0.05):
        """A burst of light at some places: items = [(place, how bright)]."""
        h, w = img.shape[:2]; it = [(p, v) for p, v in items if v > 0.01]
        if not it: return img
        a, z = seen(np.array([p for p, _ in it]), cam, w, h); r = np.maximum(big / np.maximum(z, 0.1) * cam[2], 1.5); v = np.array([v for _, v in it]); ok = z > 0.2
        s = np.concatenate([a, a + 0.01, r[:, None], r[:, None]], 1)[ok]; return glowlines(img, s, (np.array(colour)[None] * v[:, None])[ok], 1.0, 8.0)

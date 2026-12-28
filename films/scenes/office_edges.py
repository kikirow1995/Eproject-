# The lines of Harbour House, storey by storey, for drawing it with light.   python office_edges.py  (make/office_lines.py then picks the ones worth drawing)
import os, sys; from stage import *; from kit import paint_of
import numpy as np, json
G = os.environ['FILMS'] + '/geo/'; t = Taken(G + 'office'); out = {}
for st in (0, 1, 2, 99):
    for m in t.j['meshes']:
        if m['b'] != 'Harbour House' or m['storey'] != st: continue
        k = paint_of(m)
        if k in ('shade', 'joist', 'planks.x', 'things', 'glass') or m['part'] in ('close', 'under', 'ceiling'): continue
        P, I, C = world_of(t, m); e = edges_of(P, I, 30); L = np.linalg.norm(e[:, 1] - e[:, 0], axis=1); lo, hi = P.min(0), P.max(0); print(st, m['part'], m['paint'], k, len(I), len(e), np.round(np.sort(L)[-3:], 2), np.round(lo, 1), np.round(hi, 1)); out.setdefault((st, m['part'], k), []).append(e)
np.savez(G + 'office-raw.npz', **{'|'.join(map(str, k)): np.concatenate(v) for k, v in out.items()})

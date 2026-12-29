# Goes through a take and writes down beside it what would be seen as a jump, so that the film has none of it (Take.image in comp.py):
#   a new page put up all at once, or a page darkened all at once behind something that is opening: the film melts from the one to the other
#   something that lights up only because the finger goes over it on its way, which no phone does: it is left as it was
# python swaps.py <take> …   or   python swaps.py all
import json, os, sys, glob, cv2, numpy as np
S = os.environ['FILMS'] + '/clips/'
for name in (sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(S + '*/clip.json')) if sys.argv[1:] == ['all'] else sys.argv[1:]):
    c = json.load(open(f'{S}{name}/clip.json')); f, was, d, part = c.get('file'), None, [0.0], [0.0]; last = -9; small = {}
    if not f: continue
    def see(k):
        if k not in small: small[k] = cv2.resize(cv2.imread(f'{S}{name}/{k:05d}.jpg', cv2.IMREAD_REDUCED_GRAYSCALE_4), None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
        return small[k].astype(np.float32)
    far = lambda i, j: float(np.abs(see(f[i]) - see(f[j])).mean()) if f[i] != f[j] else 0.0
    # what came on by itself, stayed for a moment and went again, with nothing pressed
    calm = []; n = len(f); step = [0.0] + [far(i, i - 1) for i in range(1, n)]; i = 1
    while i < n:
        if step[i] > 0.25 and step[i - 1] < 0.12:
            j = next((j for j in range(i + 1, min(n, i + 26)) if far(j, i - 1) < 0.12), None)
            if j and not any(c['at'][i] - 4 < q[0] < c['at'][j] + 4 for q in c.get('taps', [])): calm.append((i, j - 1, round(max(step[i:j]), 1))); f[i:j] = [f[i - 1]] * (j - i); i = j
        i += 1
    for i in range(1, n):
        q = np.abs(see(f[i]) - see(f[i - 1])) if f[i] != f[i - 1] else None; d.append(0.0 if q is None else float(q.mean())); part.append(0.0 if q is None else float((q > 6).mean()))
    hits = [i for i in range(1, n) if (d[i] > 2.4 and d[i] > 2.6 * sorted([*d[max(1, i - 4):i], *d[i + 1:i + 5], 0.0, 0.0])[-2] + 0.6) or (n > 9 and d[i] > 2.4 and part[i] > 0.3 and d[i] > 3.5 * max(d[max(1, i - 5):i], default=0) + 0.5)]
    c['swaps'] = []
    for i in hits:          # a page that comes in two or three goes is one page: what was only on the way to it is left out
        if c['swaps'] and i - last <= 3: f[last:i] = [f[i]] * (i - last)
        else: c['swaps'].append(i)
        last = i
    json.dump(c, open(f'{S}{name}/clip.json', 'w')); print(f'{name:16s} {n:5d} pictures; new pages at', [(i, round(c['at'][i], 1), round(d[i], 1)) for i in c['swaps']], *(['; lit up in passing:', calm] if calm else []))

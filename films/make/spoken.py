# When each part of a line is said, and each word of it. A line is said in parts, a breath to each (the | in words.py), and every part
# has a recording of its own: say/<film>/<line>.<part>.wav. say/<film>/words.json has their words: [[[start, end, word], …], …].
import json, os
from functools import lru_cache
from clock import SLOW
S = os.environ['FILMS']


@lru_cache(None)
def heard(film): return json.load(open(f'{S}/say/{film}/words.json'))


def starts(film, i, v):
    """When each part's recording begins, in the scenes' own seconds. v: for each part, when its first word is to be said; or (when, which) for another of its words, counted from nought."""
    return [(x[0] if isinstance(x, tuple) else x) - p[x[1] if isinstance(x, tuple) else 0][0] / SLOW[film] for x, p in zip(v, heard(film)[i], strict=True)]


def said(film, i, v):
    """When each word of a line starts, in the scenes' own seconds."""
    return [round(t + w[0] / SLOW[film], 3) for t, p in zip(starts(film, i, v), heard(film)[i]) for w in p]


BREATH = {'.': 0.46, '?': 0.50, '!': 0.46, ',': 0.28}      # how long is left after a part of a line, by how it ends


def roomy(film, V):
    """The same times, with room for a breath after every part, however long it came out: each is said when it is asked for, or as soon after
    that as the one before it lets it. So nothing is ever hurried, or said over something else, whichever voice says it."""
    if not os.path.exists(f'{S}/say/{film}/words.json'): return V
    k = SLOW[film]; H = heard(film); at = {(i, n): [t * k + p[0][0], t * k + p[-1][1]] for i, v in V.items() for n, (t, p) in enumerate(zip(starts(film, i, v), H[i]))}; free = 0.0; out = {i: [0.0] * len(v) for i, v in V.items()}
    for (i, n), (a, b) in sorted(at.items(), key=lambda q: q[1][0]): late = max(0.0, free - a); out[i][n] = round((a + late) / k, 4); end = H[i][n][-1][2]; free = b + late + (0.40 if end.endswith('...') else BREATH.get(end[-1], 0.14)) + (0.14 if n == len(V[i]) - 1 else 0)
    return out


if __name__ == '__main__':
    # how much room there is: python spoken.py <film>
    import importlib, sys
    for f in sys.argv[1:]:
        M = importlib.import_module(f + '_said'); V = M.VOICE; W = getattr(M, 'WANTED', V); k = SLOW[f]; all_ = sorted((t * k + p[0][0], t * k + p[-1][1], i, n, len(p)) for i, v in V.items() for n, (t, p) in enumerate(zip(starts(f, i, v), heard(f)[i]))); last = 0
        late = {(i, n): (b - a) * k for i in V for n, (a, b) in enumerate(zip(starts(f, i, W[i]), starts(f, i, V[i])))}
        for a, b, i, n, w in all_: print(f'{i}.{n}'.ljust(6), f'{a:6.2f} to {b:6.2f}', f'{late[i, n]:4.2f} late' if late[i, n] > 0.005 else '         ', f'{a - last:5.2f} s after the one before', f'{w / (b - a) * 60:4.0f} words a minute', ' '.join(q[2] for q in heard(f)[i][n]), '' if a >= last else '  ← OVER THE ONE BEFORE'); last = b

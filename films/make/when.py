# When each part of a spoken line starts and ends: found by its silences.
import os, json, sys, numpy as np, soundfile as sf
S = os.environ['FILMS']
def parts(film, i, gap=0.085, quiet=-38):
    a, r = sf.read(f'{S}/say/{film}/{i}.wav'); a = a if a.ndim == 1 else a[:, 0]; n = int(r * 0.01); e = np.array([np.sqrt(np.mean(a[k:k + n] ** 2) + 1e-12) for k in range(0, len(a) - n, n)]); d = 20 * np.log10(e / e.max()); on = d > quiet; out = []; s = None; q = 0
    for k, v in enumerate(on):
        if v:
            if s is None: s = k
            q = 0
        elif s is not None:
            q += 1
            if q * 0.01 >= gap: out.append((round(s * 0.01, 2), round((k - q + 1) * 0.01, 2))); s = None; q = 0
    if s is not None: out.append((round(s * 0.01, 2), round(len(on) * 0.01, 2)))
    return out
if __name__ == '__main__':
    from words import FILMS
    for f in (sys.argv[1:] or FILMS):
        for l in FILMS[f]['lines'] if isinstance(FILMS[f], dict) else FILMS[f]: print(f, l[0], parts(f, l[0]), l[1])

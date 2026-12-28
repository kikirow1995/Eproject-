# When every word of every line is said, from the voice model's own lengths for its sounds: say/<film>/words.json.
import json, sys, re, numpy as np, onnxruntime as ort
import voice as V
from words import FILMS
S = V.S; o = ort.InferenceSession(f'{S}/voice/kokoro-timed.onnx', providers=['CPUExecutionProvider'])
def times(text, F):
    ph, toks = V.g2p(text); v = sum(w * V.k.get_voice_style(n) for n, w in F['voice'].items()); t = V.k._tokenize(ph); st = V.k._style_for(v, len(t)); ids = np.array([[0, *t, 0]], np.int64)
    a, d = o.run(None, {'tokens': ids, 'style': np.asarray(st, np.float32).reshape(1, 256), 'speed': np.array([F['speed']], np.float32)}); a = a.reshape(-1); d = np.asarray(d).reshape(-1); at = np.concatenate([[0], np.cumsum(d)]) * (len(a) / d.sum()) / 24000
    e = np.sqrt(np.convolve(a ** 2, np.ones(240) / 240, 'same')); on = np.where(e > 0.006)[0]; off = max(0, on[0] - int(0.03 * 24000)) / 24000
    # the sounds, split where the words are
    chars = [c for c in ph if V.k._tokenize(c)]; assert len(chars) == len(t), (len(chars), len(t)); out = []; i = 0; k = 0; n = len(chars)
    while i < n:
        if chars[i] == ' ': i += 1; continue
        j = i
        while j < n and chars[j] != ' ': j += 1
        letters = [q for q in range(i, j) if chars[q] not in ',.?!…;:—"“”()']
        if letters: out.append((round(float(at[letters[0] + 1] - off), 3), round(float(at[letters[-1] + 2] - off), 3)))
        i = j
    return out, ph
if __name__ == '__main__':
    for f in (sys.argv[1:] or FILMS):
        F = FILMS[f]; res = {}
        for l in F['lines']:
            say = l[2] if len(l) > 2 else l[1]; w, ph = times(say, F); ws = say.replace('—', ' ').split(); res[l[0]] = [[a, b, x] for (a, b), x in zip(w, ws)] if len(w) == len(ws) else [[a, b, ''] for a, b in w]
            print(f, l[0], len(w), len(ws), ' '.join(f'{x}@{a:.2f}' for a, b, x in res[l[0]]))
        json.dump(res, open(f'{S}/say/{f}/words.json', 'w'), indent=0)

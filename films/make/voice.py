# Says every line of a film: python voice.py <film|all> [line …]. A recording to each part of a line, and when each of its words is said (see spoken.py).
# The line is read as a whole, so that its tune is the tune of a sentence, with a proper pause where one part ends and the next begins.
# It is read twice: whatever was hurried through the first time is given longer the second, sound by sound.
import sys, json, os, re, numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from words import FILMS
S = os.environ['FILMS']
CALM = 4.0                              # syllables a second: what somebody unhurried says, telling you something
VOWELS = set('ɑɐɒæəɜɪiʊuʌɛeɔAIOQWYoaᵊ')
# for how long, in fortieths of a second, a phrase's last sound is at least held; and for how much of that there is still voice in it
HELD = {c: q for cs, q in {'sfθʃ': (6, 0.5), 'zvðʒ': (6, 2.5), 'ʧ': (5, 0.5), 'ʤ': (5, 2), 'mnŋlɹ': (5, 9), 'ptk': (4, 0.5), 'bdɡ': (3, 1.5), 'ɑɐɒæəɜɪiʊuʌɛeɔAIOQWYoaᵊː': (7, 9)}.items() for c in cs}


def kokoro():
    """British English by Kokoro (Apache 2.0): a way of reading a line, that gives the sound and [(start, end)] of its words."""
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    from misaki import en, espeak
    k = Kokoro(f'{S}/voice/kokoro-v1.0.onnx', f'{S}/voice/voices-v1.0.bin'); o = ort.InferenceSession(f'{S}/voice/kokoro-paced.onnx', providers=['CPUExecutionProvider']); g2p = en.G2P(trf=False, british=True, fallback=espeak.EspeakFallback(british=True), unk='')
    def read(parts, F):
        # a breath is read as a comma, where the line hasn't one: over a plain gap the model starts on the next word, stops, and starts it again ("comes back wi… with everything")
        ph, _ = g2p(' '.join(' '.join(p) + ('' if p is parts[-1] or p[-1][-1] in ',.?!…;:' else ',') for p in parts)); chars = [c for c in ph if k._tokenize(c)]; t = k._tokenize(ph); assert len(chars) == len(t); st = k._style_for(sum(w * k.get_voice_style(n) for n, w in F['voice'].items()), len(t)); spans, i = [], 0
        while i < len(chars):
            j = i
            while j < len(chars) and chars[j] != ' ': j += 1
            q = [n for n in range(i, j) if chars[n] not in ',.?!…;:—"“”()'];
            if q: spans.append((q[0], q[-1]))
            i = j + 1
        n = sum(len(p) for p in parts); assert len(spans) == n, (ph, len(spans), n)
        dwell = np.zeros((1, len(t) + 2), np.float32); base = dict(tokens=np.array([[0, *t, 0]], np.int64), style=np.asarray(st, np.float32).reshape(1, 256), speed=np.array([F['speed']], np.float32), quiet=np.array(-9.2, np.float32)); all_ = np.ones((1, 1), np.float32)
        def lengths(): return np.asarray(o.run(['paced'], {**base, 'dwell': dwell, 'keep': all_, 'tone': all_})[0]).reshape(-1).astype(float)
        d = lengths(); last = -1; ends = []
        for i, c in enumerate(chars): dwell[0, i + 1] += max(0, 2 - d[i + 1]) if c not in ' ˈˌː,.?!…;:—"“”()' else 0       # no sound so short that it is swallowed
        for p in parts:
            last += len(p); e = spans[last][1]; h, v = HELD.get(chars[e], (5, 9)); h += 3 if p is parts[-1] else 0; dwell[0, e + 1] += max(0, h - d[e + 1] - dwell[0, e + 1]); ends.append((e, h, v, dwell[0, e + 1]))
            if p is not parts[-1]: dwell[0, e + 2] += 14        # a pause, which is then cut in the middle
        def say():
            # Its phrases end as people end them: the last sound held a little, and then nothing. Left to itself the model hums through a pause, and "First fix." comes out as "First fixie."
            d = lengths(); at = np.concatenate([[0], np.cumsum(d)]).astype(int); keep, tone = np.ones((2, 2 * at[-1]), np.float32)
            for e, h, v, was in ends:
                a = 2 * at[e + 1]; b = a + 2 * int(min(d[e + 1], h + dwell[0, e + 1] - was)); z = next((2 * at[j + 1] for j in range(e + 1, len(chars)) if chars[j] == ' '), len(keep)); r = np.arange(a, z); fade = lambda x, n: 0.5 + 0.5 * np.cos(np.pi * np.clip((r - x) / n, 0, 1))
                keep[a:z] = fade(b - 3, 8); tone[a:z] = np.minimum(fade(a + 2 * v, 2), fade(b, 6))
                if z < len(keep): up = np.array([0.125, 0.375, 0.625, 0.875]); keep[z - 4:z] = np.maximum(keep[z - 4:z], up); tone[z - 4:z] = np.maximum(tone[z - 4:z], up)
            a, d = o.run(['audio', 'paced'], {**base, 'dwell': dwell, 'keep': keep[None], 'tone': tone[None]}); return a.reshape(-1), np.asarray(d).reshape(-1).astype(float)
        a, d = say(); n = 0; at = np.concatenate([[0], np.cumsum(d)]) * 600; e = np.sqrt(np.convolve(a ** 2, np.ones(240) / 240, 'same')); e[e < e.max() * 0.05] = 0
        for p in parts:
            # how long it is really heard for: a line's last sound is counted a good deal longer than that
            x, y = spans[n][0], spans[n + len(p) - 1][1]; n += len(p); long_ = np.minimum(d[x + 1:y + 2], [99] * (y - x) + [7]); on = np.flatnonzero(e[int(at[x + 1]) - 3600:int(at[y + 2]) + 3600]); secs = (on[-1] - on[0]) / 24000
            each = sum(c in VOWELS and (q == 0 or ph_[q - 1] not in VOWELS) for ph_ in [chars[x:y + 1]] for q, c in enumerate(ph_)); by = min(1.5, each / secs / F.get('calm', CALM)); k_ = long_ * [0.45 if c in 'ptkbdɡʔˈˌ' else 1.0 for c in chars[x:y + 1]]; owed = 0.0
            if by > 1.02:
                for q, f in enumerate(k_ / k_.sum() * secs * 40 * (by - 1)): owed += f; b = int(round(owed)); owed -= b; dwell[0, x + 1 + q] += b
        d, n = lengths(), 0
        for w in (w for p in parts for w in p):      # a word that is still not said as people say it is given the length of each of its sounds by hand: shape, in words.py
            (x, y), want = spans[n], F.get('shape', {}).get(w); n += 1
            for q in range(x, y + 1) if want else (): dwell[0, q + 1] += want.get(chars[q], d[q + 1]) - d[q + 1]
        a, d = say(); at = np.concatenate([[0], np.cumsum(d)]) * (len(a) / d.sum()) / 24000
        return a, 24000, [(float(at[x + 1]), float(at[y + 2])) for x, y in spans]
    return read


def true(s, r, q):
    """A part's sound, with only a little quiet before and after it, and its words' times as they are really heard: the model has every word
    start a touch later than it does, and lets the last one run on into the silence."""
    e = np.sqrt(np.convolve(s ** 2, np.ones(r // 100) / (r // 100), 'same')); on = np.flatnonzero(e > e.max() * 0.05) / r; end = np.flatnonzero(e > e.max() * 0.02)[-1] / r; x = max(0.0, on[0] - 0.07); s = s[int(x * r):int((end + 0.12) * r)].copy(); f = int(0.03 * r); s[:f] *= np.linspace(0, 1, f) ** 2; f = int(0.06 * r); s[-f:] *= np.linspace(1, 0, f) ** 1.5
    at = [on[0] if i == 0 else b - 0.06 for i, (b, _) in enumerate(q)]; to = [on[-1] if i == len(q) - 1 else c - 0.06 for i, (_, c) in enumerate(q)]
    return s, [(round(b - x, 3), round(max(b + 0.05, c) - x, 3)) for b, c in zip(at, to)]


def cut(a, r, w, parts):
    """Each part of a line by itself, a little quiet left at either end, and its words' times in it."""
    out, n, e = [], 0, np.sqrt(np.convolve(a ** 2, np.ones(r // 100) / (r // 100), 'same')); loud = e > max(0.004, e.max() * 0.012)
    for p in parts:
        q = w[n:n + len(p)]; lo = 0 if n == 0 else (w[n - 1][1] + q[0][0]) / 2; n += len(p); hi = len(a) / r if n >= len(w) else (q[-1][1] + w[n][0]) / 2; on = np.flatnonzero(loud[int(lo * r):int(hi * r)]) / r + lo
        x, y = max(lo, min(on[0], q[0][0]) - 0.04), min(hi, on[-1] + 0.14); s = a[int(x * r):int(y * r)].astype(np.float32).copy(); f = int(0.012 * r); s[:f] *= np.linspace(0, 1, f); f = int(0.06 * r); s[-f:] *= np.linspace(1, 0, f) ** 1.5
        out.append(true(s, r, [(max(0.0, b - x), c - x) for b, c in q]))
    return out


if __name__ == '__main__':
    which, only = (sys.argv + ['all'])[1], sys.argv[2:]; read = kokoro()
    for name in (FILMS if which == 'all' else [which]):
        F = FILMS[name]; d = f'{S}/say/{name}'; os.makedirs(d, exist_ok=True); f = f'{d}/words.json'; res = json.load(open(f)) if only and os.path.exists(f) else {}
        for l in F['lines']:
            if only and l[0] not in only: continue
            parts = [p.split() for p in (l[2] if len(l) > 2 else l[1]).split('|')]; q = F.get('pace', {}).get(l[0], 1.0); a, r, w = read(parts, {**F, 'speed': F['speed'] * q, 'calm': F.get('calm', CALM) * q, 'shape': F.get('shape', {}).get(l[0], {})}); res[l[0]] = []
            for n, ((s, q), p) in enumerate(zip(cut(a, r, w, parts), parts)): sf.write(f'{d}/{l[0]}.{n}.wav', s, r); res[l[0]].append([[x, y, z] for (x, y), z in zip(q, p)]); print(name, f'{l[0]}.{n}', f'{len(s) / r:5.2f} s', f'{sum(1 for g in re.findall("[aeiouy]+", " ".join(p).lower())) / (q[-1][1] - q[0][0]):3.1f} syllables a second or so', ' '.join(p), flush=True)
        json.dump(res, open(f, 'w'))

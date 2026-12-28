# Says every line of a film, a file to a line: python voice.py <film|all> [id …]. British English, by Kokoro (Apache-2.0).
import sys, json, os, re, numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(__file__))
from words import FILMS
from kokoro_onnx import Kokoro
from misaki import en, espeak
S = os.environ['FILMS']
k = Kokoro(f'{S}/voice/kokoro-v1.0.onnx', f'{S}/voice/voices-v1.0.bin')
g2p = en.G2P(trf=False, british=True, fallback=espeak.EspeakFallback(british=True), unk='')
which, only = (sys.argv + ["all"])[1], sys.argv[2:]
def sayit(text, voice, speed):
    ph, _ = g2p(text)
    v = sum(w * k.get_voice_style(n) for n, w in voice.items())
    s, r = k.create(ph, voice=v, speed=speed, lang='en-gb', is_phonemes=True, trim=False)
    # what is quiet at either end is taken off, leaving a breath of it
    e = np.sqrt(np.convolve(s ** 2, np.ones(240) / 240, 'same')); on = np.where(e > 0.006)[0]
    a, b = max(0, on[0] - int(0.03 * r)), min(len(s), on[-1] + int(0.12 * r))
    s = s[a:b].copy(); f = int(0.008 * r); s[:f] *= np.linspace(0, 1, f); f = int(0.05 * r); s[-f:] *= np.linspace(1, 0, f)
    return s, r, ph
if __name__ == '__main__':
    for name in (FILMS if which == 'all' else [which]):
        F = FILMS[name]; out = f'{S}/say/{name}'; os.makedirs(out, exist_ok=True); long = {}
        lf = f'{out}/lines.json'
        if os.path.exists(lf): long = json.load(open(lf))
        for l in F['lines']:
            if only and l[0] not in only: continue
            s, r, ph = sayit(l[2] if len(l) > 2 else l[1], F['voice'], F['speed'])
            sf.write(f'{out}/{l[0]}.wav', s, r); long[l[0]] = round(len(s) / r, 3)
            print(name, l[0], f'{len(s) / r:.2f}s', ph)
        json.dump(long, open(lf, 'w'), indent=1); print(name, 'in all', round(sum(long.values()), 1), 's')

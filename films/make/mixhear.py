# Listens to the finished mix, line by line, with speech recognition; and says how far each line stands above what is under it.
#   $FILMS/judge/jv/bin/python mixhear.py home trade site work
import sys, os, importlib, math, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from words import FILMS
from hear import S, listen, norm
from clock import Clock
from spoken import heard, starts
band = butter(2, [250, 5000], 'band', fs=48000, output='sos')
for name in sys.argv[1:]:
    V, C = importlib.import_module(f'{name}_said').VOICE, Clock(name); mix, vo, mu, fx_ = [sf.read(f'{S}/sound/{name}{k}.wav', dtype='float32')[0].mean(1) for k in ('', '-voice', '-music', '-fx')]; sr = 48000
    g = np.dot(mix, vo) / np.dot(vo, vo); bed = mix - g * vo; low = []; f = {k: sosfilt(band, y) for k, y in dict(vo=vo, bed=bed, mu=mu, fx=fx_).items()}
    for l in FILMS[name]['lines']:
        if l[0] not in V: continue
        said = [(C.at(t) + p[0][0], C.at(t) + p[-1][1]) for t, p in zip(starts(name, l[0], V[l[0]]), heard(name)[l[0]])]; t = listen(mix[int(max(0, said[0][0] - 0.25) * sr):int((said[-1][1] + 0.35) * sr)], sr)
        on = np.concatenate([np.arange(int(a * sr), int(b * sr)) for a, b in said]); lv = lambda y: 10 * math.log10(np.mean(f[y][on] ** 2) + 1e-12); up = lv('vo') + 20 * math.log10(g) - lv('bed'); same = norm(t) == norm(l[1]); low.append(up)
        print('  ' if same else '≠ ', name, l[0].ljust(4), f'{said[0][0]:5.1f}s {up:5.1f} dB  (before ducking: music {lv("vo") - lv("mu"):4.1f} under, effects {lv("vo") - lv("fx"):4.1f} under)', '' if same else f'| {l[1]} | heard: {t}', flush=True)
    print(name, 'least', round(min(low), 1), 'middle', round(float(np.median(low)), 1))

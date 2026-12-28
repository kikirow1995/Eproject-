# How the music of each film is spread from low to high, so that none is boomy or dull beside the others.
import os, sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
S = os.environ['FILMS'] + '/sound'; F = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
def lv(x, sr, a, b): y = x[int(a * sr):int(b * sr)]; t = 10 * np.log10(np.mean(y ** 2) + 1e-12); return [10 * np.log10(np.mean(sosfilt(butter(4, [f / 1.414, min(f * 1.414, sr * 0.49)], 'band', fs=sr, output='sos'), y) ** 2) + 1e-12) - t for f in F], t
print(' ' * 24 + ''.join(f'{f:>7}' for f in F))
for name, a, b in (('home', 41, 50), ('trade', 9, 13), ('trade', 45, 52), ('site', 20, 29), ('site', 51.5, 57), ('work', 10, 15.5), ('work', 18, 23), ('work', 24, 30), ('work', 38, 43), ('work', 44.4, 47.7), ('work', 48, 50), ('work', 50, 56)):
    x, sr = sf.read(f'{S}/{name}-music.wav'); l, t = lv(x.mean(1), sr, a, b); print(f'{name:6s}{a:5.1f}-{b:4.1f} {t:6.1f} ' + ''.join(f'{v:7.1f}' for v in l))

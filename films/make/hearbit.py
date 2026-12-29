# Hears a stretch of a finished mix, and of the voice alone, in seconds of the finished film: hearbit.py <film> 12.5-16 …
import os, sys, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hear import listen
S = os.environ['FILMS']; name = sys.argv[1]
for span in sys.argv[2:]:
    a, b = map(float, span.split('-'))
    for k in ('', '-voice'): x, sr = sf.read(f'{S}/sound/{name}{k}.wav', dtype='float32'); x = x.mean(1)[int(a * sr):int(b * sr)]; print(span, k or 'mix', listen(x / max(1e-6, abs(x).max()) * 0.9, sr))

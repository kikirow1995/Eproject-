# Listens to every line with speech recognition and says where it is not what was meant.
import sys, os, re, glob, numpy as np, soundfile as sf, sherpa_onnx
from scipy.signal import resample_poly
sys.path.insert(0, os.path.dirname(__file__))
from words import FILMS
S = os.environ['FILMS']; d = f'{S}/judge/asr/sherpa-onnx-whisper-small.en'
pick = lambda w: next(f for f in sorted(glob.glob(f'{d}/*{w}*.onnx')) if 'int8' in f)
r = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=pick('encoder'), decoder=pick('decoder'), tokens=glob.glob(f'{d}/*tokens.txt')[0], num_threads=4)
norm = lambda t: re.sub(r'[^a-z0-9 ]', '', t.lower().replace('-', ' ')).split()
bad = 0
for name, F in FILMS.items():
    if len(sys.argv) > 1 and name not in sys.argv[1:]: continue
    for l in F['lines']:
        x, sr = sf.read(f'{S}/say/{name}/{l[0]}.wav', dtype='float32'); x = resample_poly(x, 2, 3).astype(np.float32); x = np.concatenate([np.zeros(4800, np.float32), x, np.zeros(8000, np.float32)])
        s = r.create_stream(); s.accept_waveform(16000, x); r.decode_stream(s); t = s.result.text.strip()
        same = norm(t) == norm(l[1]); bad += not same
        print('  ' if same else '≠ ', name, l[0], '' if same else f'| {l[1]} | heard: {t}')
print('different', bad)

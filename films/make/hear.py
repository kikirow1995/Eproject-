# Listens to every line with speech recognition and says where it is not what was meant.
#   $FILMS/judge/jv/bin/python hear.py [film …]
import sys, os, re, glob, numpy as np, soundfile as sf, sherpa_onnx
from scipy.signal import resample_poly
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from words import FILMS
from spoken import heard
S = os.environ['FILMS']; d = f'{S}/judge/asr/sherpa-onnx-whisper-small.en'
pick = lambda w: next(f for f in sorted(glob.glob(f'{d}/*{w}*.onnx')) if 'int8' in f)
r = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=pick('encoder'), decoder=pick('decoder'), tokens=glob.glob(f'{d}/*tokens.txt')[0], num_threads=3)
ALIKE = [(r'\bcalks\b', 'calcs'), (r'\bz ?e?d? ?(ess|s)\b|\bzs\b', 'zs'), (r'\bb ?s 7671\b', 'bs7671'), (r'\bcalcs\b', 'calcs'), (r'\be ?project\b', 'eproject'), (r'\blamppost\b', 'lamp post'), (r'\b50\b', 'fifty'), (r'\b1\b', 'one')]      # one thing, written two ways
def norm(t):
    t = re.sub(r"[^a-z0-9 ]", '', re.sub(r"[-|]", ' ', t.lower())); t = ' '.join(t.split())
    for a, b in ALIKE: t = re.sub(a, b, t)
    return t.split()
def listen(x, sr):
    x = resample_poly(x, 16000 // np.gcd(16000, sr), sr // np.gcd(16000, sr)).astype(np.float32); s = r.create_stream(); s.accept_waveform(16000, np.concatenate([np.zeros(4800, np.float32), x, np.zeros(8000, np.float32)])); r.decode_stream(s); return s.result.text.strip()


if __name__ == '__main__':
    bad = 0
    for name, F in FILMS.items():
        if len(sys.argv) > 1 and name not in sys.argv[1:]: continue
        for l in F['lines']:
            q = [sf.read(f'{S}/say/{name}/{l[0]}.{n}.wav', dtype='float32') for n in range(len(heard(name)[l[0]]))]; sr = q[0][1]; x = np.concatenate([np.concatenate([a, np.zeros(int(0.3 * sr), np.float32)]) for a, _ in q])
            t = listen(x, sr); same = norm(t) == norm(l[1]); bad += not same; print('  ' if same else '≠ ', name, l[0], '' if same else f'| {l[1]} | heard: {t}', flush=True)
    print('different', bad)

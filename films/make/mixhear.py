# Listens to the finished mix, line by line, with speech recognition; and says how far each line stands above what is under it.
#   judge/jv/bin/python mixhear.py home trade site
import sys, os, re, glob, importlib, math, numpy as np, soundfile as sf, sherpa_onnx
from scipy.signal import resample_poly, butter, sosfilt
sys.path.insert(0, os.path.dirname(__file__))
from words import FILMS
S = os.environ['FILMS']; d = f'{S}/judge/asr/sherpa-onnx-whisper-small.en'
pick = lambda w: next(f for f in sorted(glob.glob(f'{d}/*{w}*.onnx')) if 'int8' in f)
r = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=pick('encoder'), decoder=pick('decoder'), tokens=glob.glob(f'{d}/*tokens.txt')[0], num_threads=3)
norm = lambda t: re.sub(r'[^a-z0-9 ]', '', t.lower().replace('-', ' ')).split()
band = butter(2, [250, 5000], 'band', fs=48000, output='sos')
for name in sys.argv[1:]:
    V = importlib.import_module(f'{name}_said').VOICE; mix, sr = sf.read(f'{S}/sound/{name}.wav', dtype='float32'); vo, _ = sf.read(f'{S}/sound/{name}-voice.wav', dtype='float32'); mix, vo = mix.mean(1), vo.mean(1)
    g = np.dot(mix, vo) / np.dot(vo, vo); bed = mix - g * vo; low = []
    mu, fx_ = [sf.read(f'{S}/sound/{name}-{k}.wav', dtype='float32')[0].mean(1) for k in ('music', 'fx')]
    for l in FILMS[name]['lines']:
        if l[0] not in V: continue
        t0 = V[l[0]]; x0, s0 = sf.read(f'{S}/say/{name}/{l[0]}.wav'); n = len(x0) / s0; a, b = int(max(0, t0 - 0.25) * sr), int((t0 + n + 0.35) * sr); x = resample_poly(mix[a:b], 1, 3).astype(np.float32); x = np.concatenate([np.zeros(3200, np.float32), x, np.zeros(8000, np.float32)])
        s = r.create_stream(); s.accept_waveform(16000, x); r.decode_stream(s); t = s.result.text.strip(); a, b = int(t0 * sr), int((t0 + n) * sr); lv = lambda y: 10 * math.log10(np.mean(sosfilt(band, y[a:b]) ** 2) + 1e-12); up = lv(g * vo) - lv(bed); same = norm(t) == norm(l[1]); low.append(up)
        print('  ' if same else '≠ ', name, l[0], f'{t0:5.1f}s {up:5.1f} dB  (before ducking: music {lv(vo) - lv(mu):4.1f} under, effects {lv(vo) - lv(fx_):4.1f} under)', '' if same else f'| {l[1]} | heard: {t}')
    print(name, 'least', round(min(low), 1), 'middle', round(float(np.median(low)), 1))

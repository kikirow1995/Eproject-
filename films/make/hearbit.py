# hears a stretch of a finished mix, or of the voice alone: hearbit.py <film> <from> <to>
import os, sys, glob, numpy as np, soundfile as sf, sherpa_onnx
from scipy.signal import resample_poly
S=os.environ['FILMS']; d=f'{S}/judge/asr/sherpa-onnx-whisper-small.en'
pick=lambda w: next(f for f in sorted(glob.glob(f'{d}/*{w}*.onnx')) if 'int8' in f)
r=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=pick('encoder'),decoder=pick('decoder'),tokens=glob.glob(f'{d}/*tokens.txt')[0],num_threads=3)
name=sys.argv[1]
for span in sys.argv[2:]:
    a,b=map(float,span.split('-'))
    for k in ('','-voice'):
        x,sr=sf.read(f'{S}/sound/{name}{k}.wav',dtype='float32'); x=x.mean(1)[int(a*sr):int(b*sr)]; x=resample_poly(x,1,3).astype(np.float32); x/=max(1e-6,abs(x).max())/0.9
        s=r.create_stream(); s.accept_waveform(16000,x); r.decode_stream(s); print(span,k or 'mix',s.result.text.strip())

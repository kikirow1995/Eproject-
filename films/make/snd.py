# Music and sound made by code: instruments, drums, effects, rooms, the voice made ready, and the mix.
import os, sys, json, math, subprocess, tempfile, zlib
import numpy as np, soundfile as sf, mido, soxr
from scipy import signal as sg
from pedalboard import Pedalboard, Compressor, Limiter, HighpassFilter, LowpassFilter, PeakFilter, HighShelfFilter, LowShelfFilter, Chorus, Delay, LadderFilter, Distortion, Gain
from clock import Clock
from spoken import heard, starts, said
S = os.environ['FILMS']; SR = 48000
FLUID, MUSE = '/usr/share/sounds/sf2/FluidR3_GM.sf2', '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def m(n):
    """'F#4' as a number."""
    if not isinstance(n, str): return n
    k = NOTE[n[0]] + n.count('#') - n[1:].count('b'); return k + 12 * (int(n.lstrip('ABCDEFG#b')) + 1)
def hz(n): return 440.0 * 2 ** ((m(n) - 69) / 12)
def db(v): return 10 ** (v / 20)
def rnd(name): return np.random.default_rng(zlib.crc32(str(name).encode()))
def st(x): return np.stack([x, x]) if x.ndim == 1 else x
def pan(x, p): a = (p + 1) * math.pi / 4; x = x if x.ndim == 1 else x.mean(0); return np.stack([x * math.cos(a), x * math.sin(a)]) * 1.4142


class Tape:
    """Something as long as the film, that sounds are laid on at their times."""
    def __init__(self, seconds): self.n = int(seconds * SR); self.a = np.zeros((2, self.n), np.float32)
    def put(self, x, t, gain=0.0, p=None):
        x = (pan(x, p) if p is not None else st(x)) * db(gain); i = int(round(t * SR)); j = max(0, -i); i = max(0, i); k = min(x.shape[1] - j, self.n - i)
        if k > 0: self.a[:, i:i + k] += x[:, j:j + k].astype(np.float32)
        return self
class Scenes(Tape):
    """The same, for times in the scenes' own seconds. A sound keeps the length it was made with, and its loudest moment falls where that
    moment of the scene does; or, with whole, it starts where the scene has it start, having been made as long as what it goes with."""
    def __init__(self, seconds, clock): super().__init__(clock.at(seconds)); self.clock = clock
    def put(self, x, t, gain=0.0, p=None, whole=False):
        e = np.abs(st(x)).max(0); w = int(0.012 * SR); top = 0 if whole or len(e) <= w else int(np.argmax(np.convolve(e, np.ones(w), 'same'))) / SR; return super().put(x, self.clock.at(t + top) - top, gain, p)


# ───────── rooms ─────────
_ir = {}
def room(seconds=2.4, bright=5200, early=0.012, name='hall', low=1.0):
    """The sound of a space, out of noise that dies away, the high part first."""
    key = (seconds, bright, early, name, low)
    if key in _ir: return _ir[key]
    n = int(seconds * 1.25 * SR); r = rnd(name); t = np.arange(n) / SR; out = np.zeros((2, n))
    for lo, hi, k in ((60, 300, 1.05 * low), (300, 1200, 1.0), (1200, 3500, 0.78), (3500, 9000, 0.5), (9000, 16000, 0.3)):
        if lo > bright: continue
        s = sg.butter(2, [lo, min(hi, bright * 1.2, 20000)], 'band', fs=SR, output='sos'); out += sg.sosfilt(s, r.normal(0, 1, (2, n)), axis=1) * np.exp(-t * 6.91 / (seconds * k)) * (1 if hi < 3500 else 0.7)
    out *= np.minimum(1, t / early) ** 1.5; out /= np.sqrt((out ** 2).sum(1, keepdims=True)).max(); _ir[key] = out.astype(np.float32); return _ir[key]
def wet(x, seconds=2.4, bright=5200, pre=0.018, name='hall', low=1.0):
    x = st(x); r = room(seconds, bright, 0.012, name, low); y = np.stack([sg.fftconvolve(x[i], r[i])[:x.shape[1]] for i in range(2)]); k = int(pre * SR); return np.concatenate([np.zeros((2, k)), y[:, :-k]], 1) if k else y
def inroom(x, amount=0.2, **k): return st(x) + wet(x, **k) * amount
def fx(x, *b): return Pedalboard(list(b))(st(x).astype(np.float32), SR, reset=True)
def filt(x, lo=None, hi=None, order=2):
    if lo: x = sg.sosfilt(sg.butter(order, lo, 'high', fs=SR, output='sos'), x, axis=-1)
    if hi: x = sg.sosfilt(sg.butter(order, min(hi, SR * 0.49), 'low', fs=SR, output='sos'), x, axis=-1)
    return x


# ───────── played instruments ─────────
def played(notes, program=0, seconds=60.0, bpm=120, font=FLUID, bank=0, gain=0.6, loose=0.007, vel_loose=5, name='x', cc=None):
    """notes: (time in beats, note, beats long, how hard 0–127). Drums when bank is 128."""
    ch = 9 if bank == 128 else 0; f = mido.MidiFile(ticks_per_beat=960); tr = mido.MidiTrack(); f.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(bpm))); ev = []; r = rnd(name); spb = 60 / bpm
    for t, n, l, v in notes:
        for q in (n if isinstance(n, (list, tuple)) else [n]):
            d = r.normal(0, loose) / spb; a = max(0, t + d); ev.append((a, 1, m(q), int(np.clip(v + r.normal(0, vel_loose), 1, 127)))); ev.append((a + l, 0, m(q), 0))
    for t, c, v in cc or []: ev.append((t, 2, c, v))
    if bank not in (0, 128): tr.append(mido.Message('control_change', channel=ch, control=0, value=bank, time=0))
    tr.append(mido.Message('program_change', channel=ch, program=program, time=0)); last = 0
    for a, on, q, v in sorted(ev, key=lambda e: (e[0], e[1])):
        tk = int(round(a * 960)); tr.append(mido.Message('control_change', channel=ch, control=q, value=v, time=tk - last) if on == 2 else mido.Message('note_on' if on else 'note_off', channel=ch, note=q, velocity=v, time=tk - last)); last = tk
    tr.append(mido.MetaMessage('end_of_track', time=960 * 4))
    with tempfile.TemporaryDirectory() as d:
        f.save(f'{d}/a.mid'); subprocess.run(['fluidsynth', '-ni', '-g', str(gain), '-r', str(SR), '-R', '0', '-C', '0', '-o', 'synth.polyphony=512', '-F', f'{d}/a.wav', '-O', 'float', '-T', 'wav', font, f'{d}/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL); a, _ = sf.read(f'{d}/a.wav', dtype='float32')
    a = a.T; n = int(seconds * SR); return a[:, :n] if a.shape[1] >= n else np.pad(a, ((0, 0), (0, n - a.shape[1])))


# ───────── made instruments ─────────
def saw(f, n, ph=0.0):
    """A bright wave without the harshness of a plain one."""
    f = np.broadcast_to(np.asarray(f, float), (n,)); dt = f / SR; p = (ph + np.cumsum(dt)) % 1.0; y = 2 * p - 1; q = p / dt; k = p < dt; y[k] -= (2 * q - q * q - 1)[k]; q = (p - 1) / dt; k = p > 1 - dt; y[k] -= (q * q + 2 * q + 1)[k]; return y
def curve(n, *pts):
    """A line through (seconds, value) points."""
    return np.interp(np.arange(n) / SR, [p[0] for p in pts], [p[1] for p in pts])
def sweep(x, cut, res=0.12, drive=1.0):
    """A low-pass whose edge moves: cut is as long as x. Done in short runs."""
    x = np.asarray(x, float); cut = np.clip(np.asarray(cut, float), 25, 18000); y = np.zeros_like(x); step = 64; g = np.tan(np.pi * cut[::step] / SR); k = 2 - 2 * res; s1 = s2 = 0.0
    import numba as nb
    return _svf(x, g.astype(np.float64), float(k), step)
import numba as nb
@nb.njit(cache=True, fastmath=True)
def _svf(x, g, k, step):
    y = np.zeros_like(x); s1 = s2 = 0.0
    for i in range(len(x)):
        G = g[min(i // step, len(g) - 1)]; a1 = 1 / (1 + G * (G + k)); a2 = G * a1; a3 = G * a2; v3 = x[i] - s2; v1 = a1 * s1 + a2 * v3; v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; y[i] = v2
    return y


def pad(notes, seconds, attack=0.9, release=1.4, cut=1500, open_=0.0, voices=5, spread=0.0065, name='pad'):
    """A warm bed: several slightly different waves a note, closed down and spread wide."""
    n = int((seconds + release) * SR); r = rnd(name); out = np.zeros((2, n)); e = curve(n, (0, 0), (attack, 1), (seconds, 0.92), (seconds + release, 0)) ** 1.6
    for q in notes:
        for v in range(voices):
            f = hz(q) * (1 + spread * (v - (voices - 1) / 2) / (voices / 2)) * (1 + 0.0009 * np.sin(2 * np.pi * (0.13 + 0.05 * v) * np.arange(n) / SR + r.uniform(0, 6))); x = saw(f, n, r.uniform()); a = (v / max(1, voices - 1)) * 1.5 - 0.75; out += np.stack([x * math.cos((a + 1) * math.pi / 4), x * math.sin((a + 1) * math.pi / 4)])
    c = curve(n, (0, cut * 0.6), (attack * 1.4, cut), (seconds, cut * (1 + open_)), (seconds + release, cut * 0.7)); return np.stack([sweep(out[i], c, 0.08) for i in range(2)]) * e / (len(notes) * voices) ** 0.6 * 0.5
def pluck(q, seconds=0.5, cut=3800, bright=1.0, decay=0.22, res=0.25, name=0):
    n = int(seconds * SR); t = np.arange(n) / SR; f = hz(q); x = saw(f * 1.002, n, 0.1) * 0.6 + saw(f * 0.998, n, 0.6) * 0.6 + 0.5 * np.sin(2 * np.pi * f * t); e = np.exp(-t / decay) * np.minimum(1, t / 0.002); return sweep(x, 180 + cut * bright * np.exp(-t / (decay * 0.42)), res) * e * np.minimum(1, (seconds - t) / 0.02) * 0.4
def bell(q, seconds=2.2, bright=0.5, name=0):
    """A small clear bell, for sparkles."""
    n = int(seconds * SR); t = np.arange(n) / SR; f = hz(q); return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for r, a, d in ((1, 0.6, 0.7), (2.0, 0.22 * bright * 2, 0.42), (3.01, 0.16 * bright * 2, 0.22), (5.4, 0.10 * bright * 2, 0.10), (8.9, 0.05 * bright * 2, 0.05))) * np.minimum(1, t / 0.0015) * np.minimum(1, (seconds - t) / 0.05) * 0.5
def sub(q, seconds, attack=0.01, release=0.06, grit=0.25, glide=None):
    n = int(seconds * SR); t = np.arange(n) / SR; f = np.full(n, hz(q)) if glide is None else hz(q) * 2 ** (np.interp(t, [0, glide[1]], [glide[0] / 12, 0])); p = 2 * np.pi * np.cumsum(f) / SR; x = np.sin(p) + grit * np.sin(2 * p) * 0.5 + grit * np.sin(3 * p) * 0.22; return np.tanh(x * 1.1) * np.minimum(1, t / attack) * np.minimum(1, (seconds - t) / release) * 0.6
def kick(deep=46, punch=150, seconds=0.42, click=0.4, name='k'):
    n = int(seconds * SR); t = np.arange(n) / SR; f = deep + punch * np.exp(-t / 0.022) + 30 * np.exp(-t / 0.09); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (seconds * 0.34)); c = filt(rnd(name).normal(0, 1, n), 1800, 9000) * np.exp(-t / 0.0035) * click; return np.tanh((x * 1.5 + c * 0.35)) * np.minimum(1, t / 0.0008) * np.minimum(1, (seconds - t) / 0.03) * 0.8
def clap(name='c', bright=6000, seconds=0.32, tight=1.0):
    n = int(seconds * SR); t = np.arange(n) / SR; r = rnd(name); e = sum(np.exp(-np.maximum(t - d, 0) / 0.007) * (t >= d) for d in (0, 0.009 * tight, 0.019 * tight)) * 0.6 + np.exp(-np.maximum(t - 0.026, 0) / 0.075) * (t >= 0.026); x = np.stack([filt(r.normal(0, 1, n), 750, bright) for _ in range(2)]); return x * e * np.minimum(1, (seconds - t) / 0.03) * 0.42
def snap(name='s', seconds=0.22):
    """A finger snap."""
    n = int(seconds * SR); t = np.arange(n) / SR; r = rnd(name); x = filt(r.normal(0, 1, n), 1500, 5200) * np.exp(-t / 0.011) + 0.9 * np.sin(2 * np.pi * 2150 * t * (1 - 0.6 * t)) * np.exp(-t / 0.009) + 0.35 * filt(r.normal(0, 1, n), 2500, 9000) * np.exp(-np.maximum(t - 0.012, 0) / 0.03) * (t > 0.012); return x * 0.5
def hat(name='h', seconds=0.07, open_=False, lo=7000):
    seconds = 0.32 if open_ else seconds; n = int(seconds * SR); t = np.arange(n) / SR; r = rnd(name); x = filt(r.normal(0, 1, n), lo, 15500, 3) + 0.25 * filt(np.sign(np.sin(2 * np.pi * 5130 * t)) + np.sign(np.sin(2 * np.pi * 7411 * t)), lo); return x * np.exp(-t / (seconds * 0.28)) * np.minimum(1, (seconds - t) / 0.01) * 0.28
def shaker(name='sh', seconds=0.11, hard=1.0):
    n = int(seconds * SR); t = np.arange(n) / SR; x = filt(rnd(name).normal(0, 1, n), 5200, 13500); return x * np.minimum(1, t / (0.026 / hard)) ** 1.5 * np.exp(-np.maximum(t - 0.026 / hard, 0) / 0.022) * 0.3
def boom(seconds=3.2, deep=38, name='b', hit=1.0):
    """A big low hit with a long tail."""
    n = int(seconds * SR); t = np.arange(n) / SR; r = rnd(name); f = deep + 65 * np.exp(-t / 0.05); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (seconds * 0.22)); y = np.stack([filt(r.normal(0, 1, n), 60, 900) for _ in range(2)]) * np.exp(-t / 0.13) * 0.8 * hit + np.stack([filt(r.normal(0, 1, n), 900, 6000) for _ in range(2)]) * np.exp(-t / 0.04) * 0.25 * hit; return np.tanh(st(x) * 1.6 + y) * np.minimum(1, (seconds - t) / 0.2) * 0.8


# ───────── effects ─────────
def whoosh(seconds=0.8, peak=0.55, lo=300, hi=5200, name='w', across=1, air=0.6):
    """Something going by: the air opens, passes and closes, from one side to the other."""
    n = int(seconds * SR); t = np.arange(n) / SR / seconds; r = rnd(name); e = np.where(t < peak, (t / peak) ** 2.4, np.clip((1 - t) / (1 - peak), 0, 1) ** 1.7); c = lo + (hi - lo) * np.where(t < peak, (t / peak) ** 1.8, np.clip((1 - t) / (1 - peak), 0, 1) ** 1.2); x = r.normal(0, 1, n); y = sweep(x, c, 0.35) - sweep(x, c * 0.22, 0.05); y = y + air * 0.35 * filt(x, 6000, 14000) * e; p = np.clip((t - peak) * 1.7 * across, -0.85, 0.85); y = y * e * 0.55; return np.stack([y * np.cos((p + 1) * np.pi / 4), y * np.sin((p + 1) * np.pi / 4)]) * 1.4
def riser(seconds=2.0, a=200, b=6500, name='r', tone_=None):
    n = int(seconds * SR); u = np.arange(n) / n; r = rnd(name); x = np.stack([r.normal(0, 1, n) for _ in range(2)]); c = a * (b / a) ** u; y = np.stack([sweep(x[i], c, 0.45) - sweep(x[i], c * 0.35, 0.0) for i in range(2)]) * u ** 2.2 * 0.5
    if tone_: f = hz(tone_) * 2 ** (u * 1.0); y = y + st(sweep(saw(f, n) + saw(f * 1.006, n, 0.4), 300 + 4200 * u ** 2, 0.2)) * u ** 2 * 0.16
    return y * np.minimum(1, (1 - u) * n / (0.012 * SR))
def click(kind='switch', name='x'):
    """A rocker switch, a breaker going up, a key, a fingertip on glass, a shutter."""
    n = int(0.35 * SR); t = np.arange(n) / SR; r = rnd(name); z = r.normal(0, 1, n)
    def tick(t0, f, d, a, lo=1200, hi=9000): u = t - t0; k = u >= 0; return k * a * (filt(z, lo, hi) * np.exp(-np.maximum(u, 0) / d) + 0.8 * np.sin(2 * np.pi * f * np.maximum(u, 0)) * np.exp(-np.maximum(u, 0) / (d * 1.8)))
    if kind == 'switch': x = tick(0.0, 1900, 0.0016, 0.5) + tick(0.021, 1150, 0.0034, 0.95, 700, 7000) + tick(0.022, 260, 0.013, 0.55, 150, 900)
    elif kind == 'breaker': x = tick(0.0, 900, 0.003, 0.45, 500, 6000) + tick(0.032, 420, 0.008, 1.0, 300, 5000) + tick(0.033, 125, 0.034, 1.25, 80, 500) + tick(0.036, 2300, 0.0022, 0.55, 1800, 9000)
    elif kind == 'main': x = tick(0.0, 500, 0.005, 0.5, 300, 4000) + tick(0.055, 240, 0.016, 1.2, 160, 3200) + tick(0.056, 78, 0.07, 1.7, 50, 300) + tick(0.060, 1600, 0.003, 0.6, 1500, 8000)
    elif kind == 'key': x = tick(0.0, 2400, 0.0014, 0.32, 1800, 9000) + tick(0.012, 900, 0.0026, 0.22, 700, 4500)
    elif kind == 'tap': x = tick(0.0, 1350, 0.0030, 0.30, 700, 5200) + tick(0.001, 310, 0.010, 0.42, 200, 900)
    elif kind == 'shutter': x = tick(0.0, 2100, 0.004, 0.6) + tick(0.045, 1300, 0.006, 0.75, 900, 8000) + tick(0.05, 420, 0.010, 0.4, 300, 1500) + filt(z, 3000, 9000) * 0.07 * ((t > 0.008) & (t < 0.045))
    return x * np.minimum(1, (0.35 - t) / 0.02) * 0.7
def tick_up(q='A5', seconds=0.5, second=None):
    """A small friendly two-note sound for something sent or done."""
    a = Tape(seconds + 0.6); a.put(bell(q, seconds, 0.35), 0, 0, -0.1)
    if second: a.put(bell(second, seconds + 0.4, 0.35), 0.085, 0.5, 0.12)
    return a.a
def hum(gate, f=100.0, name='hum'):
    """A failing lamp: mains buzz, as loud as `gate` says, sample by sample."""
    n = len(gate); t = np.arange(n) / SR; x = sum(a * np.sin(2 * np.pi * f * k * t + k) for k, a in ((1, 0.5), (2, 0.7), (3, 0.5), (4, 0.42), (6, 0.33), (9, 0.24), (14, 0.17), (21, 0.10), (33, 0.06))); x = np.tanh(x * 1.6) * 0.4 + filt(rnd(name).normal(0, 1, n), 3500, 9000) * 0.05; return x * gate
def current(seconds, a=0.0, name='cur', f=55.0):
    """The sound of current: a soft electric shimmer that runs out."""
    n = int(seconds * SR); u = np.arange(n) / n; t = np.arange(n) / SR; r = rnd(name); e = np.minimum(1, u / 0.12) * (1 - u) ** 1.3; x = sum(np.sin(2 * np.pi * f * k * t * (1 + 0.004 * k) + r.uniform(0, 6)) * (0.8 / k ** 0.7) * (0.6 + 0.4 * np.sin(2 * np.pi * (3 + k * 1.7) * t + k)) for k in range(2, 26)); y = sweep(x, 900 + 5200 * np.sin(np.pi * u) ** 1.2, 0.3) * 0.10; z = filt(r.normal(0, 1, n), 4500, 12000) * (r.random(n) > 0.9985).astype(float); z = sg.lfilter([1], [1, -0.9], z) * 2.2; return np.stack([y * e + z * e * 0.8, np.roll(y, 400) * e + np.roll(z, 900) * e * 0.8])
def air(seconds, name='air', lo=180, hi=1500, sway=0.12):
    n = int(seconds * SR); r = rnd(name); t = np.arange(n) / SR; g = 0.7 + 0.3 * np.sin(2 * np.pi * sway * t + 1) * np.sin(2 * np.pi * sway * 0.37 * t); return np.stack([filt(r.normal(0, 1, n), lo, hi) for _ in range(2)]) * g * 0.12
def step(name, hard=0.7):
    """A shoe on a wooden floor."""
    n = int(0.22 * SR); t = np.arange(n) / SR; r = rnd(name); x = filt(r.normal(0, 1, n), 70, 420) * np.exp(-t / 0.028) * 1.7 + filt(r.normal(0, 1, n), 900, 4200) * np.exp(-t / 0.009) * 0.28 * hard; y = np.roll(filt(r.normal(0, 1, n), 100, 700) * np.exp(-t / 0.02), int(0.055 * SR)) * 0.5; return (x + y) * 0.5


# ───────── the voice ─────────
def voice(film, i, warm=1.0):
    """A line as spoken, part by part, made ready to sit in front of music: cleared low down, evened out, a little air and a little room."""
    q = [sf.read(f'{S}/say/{film}/{i}.{n}.wav') for n in range(len(heard(film)[i]))]; q = [np.concatenate([soxr.resample(a if a.ndim == 1 else a[:, 0], r, SR, 'VHQ'), np.zeros(int(0.5 * SR))]) for a, r in q]; ends = np.cumsum([len(a) for a in q])[:-1]; a = np.concatenate(q); full = sf.info(f'{S}/say/{film}/{i}.0.wav').samplerate > 40000
    hi = filt(a, 5200, 10500); ex = filt(np.tanh(hi * 9) * 0.10, 9000, 17000)   # a touch of breath above what the voice was made with; one that was made with all of it needs none
    b = fx(a, HighpassFilter(78), LowShelfFilter(180, 1.2 * warm, 0.7), PeakFilter(420, -1.8, 1.0), PeakFilter(3100, 1.6, 0.9), Compressor(-24, 2.6, 4, 90), HighShelfFilter(8500, 0.8 if full else 2.2, 0.7), Compressor(-15, 2.0, 1.5, 60)); b = b + st(ex) * (0.0 if full else 0.6)
    s = filt(b, 5500, 9500); e = np.sqrt(sg.fftconvolve((s ** 2).mean(0), np.ones(480) / 480, 'same') + 1e-9); g = np.minimum(1, (0.030 / np.maximum(e, 1e-6)) ** 0.55); b = b - s * (1 - g)   # softens the esses
    k = np.sqrt((b ** 2).sum() / 2 / (b.shape[1] - len(q) * int(0.5 * SR))); b = b * (db(-20.5) / k); return np.split(b + wet(b, 0.55, 5200, 0.008, 'booth') * 0.085, ends, 1)
def speak(film, V, times, clock, **k):
    """Everything that is said, laid on the tape V. times: the film's VOICE."""
    for i, v in times.items(): [V.put(x, clock.at(t)) for x, t in zip(voice(film, i, **k), starts(film, i, v))]
    return V


# ───────── the mix ─────────
def duck(music, talk, depth=-7.5, attack=0.10, release=0.42, look=0.14):
    """The music steps back a little while somebody is speaking."""
    e = np.sqrt(sg.fftconvolve((talk ** 2).mean(0), np.ones(2400) / 2400, 'same').clip(0)); on = np.clip((20 * np.log10(e + 1e-7) + 44) / 14, 0, 1); on = np.roll(on, -int(look * SR)); s = 48; q = on[::s]; o = np.zeros_like(q); v = 0.0; ka, kr = math.exp(-1 / (attack * SR / s)), math.exp(-1 / (release * SR / s))
    for i, x in enumerate(q): k = ka if x > v else kr; v = v * k + x * (1 - k); o[i] = v
    g = np.interp(np.arange(len(on)), np.arange(len(o)) * s, o); return music * 10 ** (depth * g / 20)
def clear(bed, talk, want=7.5, most=13.0):
    """Room for the voice: where somebody is speaking, the part of everything else that speech lives in is let down until the voice stands
    `want` decibels above it. The deep notes stay as they are, and the very high ones move half as far, so nothing seems to stop."""
    band = sg.butter(2, [260, 4800], 'band', fs=SR, output='sos'); mid = sg.sosfiltfilt(band, bed, axis=1); high = sg.sosfiltfilt(sg.butter(2, 4800, 'high', fs=SR, output='sos'), bed, axis=1); rest = bed - mid - high; w = 240
    def level(x, seconds): p = (sg.sosfilt(band, x, axis=1) ** 2).mean(0); n = len(p) // w * w; p = p[:n].reshape(-1, w).mean(1); k = max(1, int(seconds * SR / w)); return 10 * np.log10(np.convolve(p, np.ones(k) / k, 'same') + 1e-10)
    v, b = level(talk, 0.45), level(bed, 0.12); need = np.clip(want - (v - b), 0, most) * np.clip((v + 48) / 8, 0, 1); look = int(0.10 * SR / w)
    from scipy.ndimage import maximum_filter1d
    need = maximum_filter1d(need, look * 2 + 1); ka, kr = math.exp(-w / SR / 0.045), math.exp(-w / SR / 0.26); g = np.zeros_like(need); s = 0.0
    for i, x in enumerate(need): k = ka if x > s else kr; s = s * k + x * (1 - k); g[i] = s
    g = np.interp(np.arange(bed.shape[1]), np.arange(len(g)) * w + w / 2, g); return rest + mid * 10 ** (-g / 20) + high * 10 ** (-g / 40)
def pump(x, times, depth=0.5, back=0.22):
    """Makes room for each beat of the drum."""
    n = x.shape[1]; g = np.ones(n); t = np.arange(int(back * SR)) / (back * SR); c = 1 - depth * (1 - t) ** 1.6
    for q in times:
        i = int(q * SR); k = min(len(c), n - i)
        if k > 0 and i >= 0: g[i:i + k] = np.minimum(g[i:i + k], c[:k])
    return x * g
def loud(x):
    import pyloudnorm as ln
    return ln.Meter(SR).integrated_loudness(st(x).T.astype(np.float64))
def limit(x, peak=-1.2, look=0.0045, hold=0.03):
    """Nothing goes over the top, not even between the samples; the level leans down just before it would."""
    from scipy.ndimage import minimum_filter1d
    x = st(x); up = np.abs(sg.resample_poly(x, 4, 1, axis=1)).max(0); up = up[:x.shape[1] * 4].reshape(-1, 4).max(1); need = np.minimum(1.0, db(peak) / np.maximum(up, 1e-9)); w = int(look * SR) * 2 + 1; g = minimum_filter1d(need, w + int(hold * SR)); k = np.hanning(w + 2)[1:-1]; g = np.convolve(np.pad(g, (w // 2, w // 2), 'edge'), k / k.sum(), 'valid'); return x * np.minimum(g, need)
def master(x, lufs=-15.0, peak=-1.2, width=1.0):
    x = fx(x, HighpassFilter(26), Compressor(-18, 1.6, 22, 180)); x = x * db(lufs - loud(x))
    for _ in range(12):
        y = limit(x, peak); d = lufs - loud(y)
        if abs(d) < 0.1: break
        x = x * db(d)
    return y
def save(path, x): sf.write(path, st(x).T.astype(np.float32), SR, subtype='PCM_24')


# ───────── out of doors, and on site ─────────
def bird(name='robin', seconds=1.6):
    """A small bird, some way off, at first light."""
    n = int(seconds * SR); y = np.zeros(n); r = rnd(name); t0 = 0.02
    while t0 < seconds - 0.25:
        d = r.uniform(0.045, 0.16); k = int(d * SR); u = np.arange(k) / k; f0 = r.uniform(3100, 5200); f = f0 + r.choice([-1, 1]) * r.uniform(300, 1300) * u + r.uniform(60, 260) * np.sin(2 * np.pi * r.uniform(18, 42) * u * d); i = int(t0 * SR); y[i:i + k] += (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * u) ** 1.3 * r.uniform(0.35, 1))[:max(0, n - i)]; t0 += d + r.choice([0.03, 0.05, 0.09, 0.22])
    return y * 0.4
def chisel(name='c', hard=1.0):
    """A hammer on a cold chisel, into plaster: the ring of the steel, the crunch, and what falls."""
    n = int(1.5 * SR); t = np.arange(n) / SR; r = rnd(name); steel = sum(a * np.sin(2 * np.pi * f * (1 + r.normal(0, 0.004)) * t) * np.exp(-t / d) for f, a, d in ((1870, 0.5, 0.10), (3140, 0.45, 0.07), (4710, 0.35, 0.05), (6620, 0.25, 0.035), (8230, 0.18, 0.02))); crunch = filt(r.normal(0, 1, n), 180, 3800) * (np.exp(-t / 0.020) * 1.7 + 0.5 * np.exp(-np.maximum(t - 0.03, 0) / 0.06) * (t > 0.03)); thud = np.sin(2 * np.pi * (72 + 60 * np.exp(-t / 0.015)) * t) * np.exp(-t / 0.075) * 1.5; y = np.tanh((steel * 0.55 + crunch + thud) * 1.3 * hard) * np.minimum(1, t / 0.0006)
    for k in range(26):
        q = 0.10 + r.exponential(0.22); i = int(q * SR); d = r.uniform(0.002, 0.009)
        if i < n - 3000: u = np.arange(3000) / SR; y[i:i + 3000] += filt(r.normal(0, 1, 3000), r.uniform(500, 1500), r.uniform(3000, 9000)) * np.exp(-u / d) * r.uniform(0.08, 0.42) * math.exp(-q * 1.6)
    return y * np.minimum(1, (1.5 - t) / 0.1) * 0.75
def dust(seconds, name='dust'):
    """Grit coming down a wall."""
    n = int(seconds * SR); r = rnd(name); u = np.arange(n) / n; x = filt(r.normal(0, 1, n), 2600, 11000) * (0.12 + 0.88 * (filt(r.normal(0, 1, n), None, 14) * 14).clip(0, 1)); return x * (1 - u) ** 1.4 * np.minimum(1, u / 0.02) * 0.16
def laying(seconds, name='lay', n_=150):
    """A whole street put up in a moment: brick on brick, faster and faster, going by from one side to the other."""
    a = Tape(seconds + 0.5); r = rnd(name)
    for k in range(n_):
        u = (k / n_) ** 0.72; f = r.uniform(240, 640) * (1 + 0.5 * u); m_ = 2600; t = np.arange(m_) / SR; x = (np.sin(2 * np.pi * f * t) * np.exp(-t / r.uniform(0.006, 0.014)) * 0.9 + filt(r.normal(0, 1, m_), 900, 6500) * np.exp(-t / 0.003) * 0.6) * np.minimum(1, (m_ / SR - t) / 0.01); a.put(x, u * seconds + r.normal(0, 0.008), -13 + 7 * math.sin(math.pi * min(1, u * 1.05)) + r.normal(0, 2), float(np.clip(-0.7 + 1.4 * u + r.normal(0, 0.25), -0.95, 0.95)))
    return a.a
def stamp(name='st'):
    """A rubber stamp on paper."""
    n = int(0.25 * SR); t = np.arange(n) / SR; r = rnd(name); return (np.sin(2 * np.pi * (95 + 60 * np.exp(-t / 0.01)) * t) * np.exp(-t / 0.035) * 1.2 + filt(r.normal(0, 1, n), 300, 3200) * np.exp(-t / 0.008) * 0.7) * np.minimum(1, (0.25 - t) / 0.02) * 0.6


# ───────── when things happen in a take ─────────
def clipj(c): return json.load(open(f'{S}/clips/{c}/clip.json'))
def film_time(keys, frames):
    from comp import Take
    k = Take('', keys); return [w for f in frames if keys[0][1] <= f <= keys[-1][1] for w in [k.when(f)] if w is not None]
def taps(clip, keys): return film_time(keys, [q[0] for q in clipj(clip)['taps']])
def mark(clip, keys, *names): j = clipj(clip)['marks']; return [film_time(keys, [j[q]])[0] for q in names]
def fxkit(E):
    """The small bright sounds the films share, laid on the tape E."""
    def sparkle(t_, qs, g, w=0.5): [E.put(inroom(bell(q, 1.4, 0.8), 0.45, seconds=1.6, bright=9000, name='sp'), t_ + i * 0.05, g - i * 0.4, w * (-1) ** i * (0.3 + 0.12 * i)) for i, q in enumerate(qs)]
    def plink(t_, q, g=-14, w=0.0): E.put(inroom(pluck(q, 0.35, 5200, 1.0, 0.09, 0.3), 0.25, seconds=1.0, bright=8000, name='sp2'), t_, g, w)
    return sparkle, plink

# The effects of the first three films, with no hiss in them. Those in snd.py are made of noise, as most such sounds are, and what ran along
# with the light in the cables was heard as white noise. Here the same things are said with notes, in the film's own key: soft.key(...) first.
# (The fourth film is liked as it is, and keeps its own.)
from snd import *
KEY = ['D', 'E', 'F#', 'A', 'B']
def key(*notes):
    """The five notes that go with every chord of the film."""
    KEY[:] = notes
def ladder(a, b): return sorted(q for o in range(1, 9) for q in (m(f'{k}{o}') for k in KEY) if a <= q <= b)
def note(q, seconds=0.9, soft_=0.5):
    """One small round note, with nothing sharp at its start."""
    n = int(seconds * SR); t = np.arange(n) / SR; f = hz(q); return (np.sin(2 * np.pi * f * t) + 0.22 * soft_ * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / 0.16) + 0.08 * soft_ * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t / 0.07)) * np.minimum(1, t / 0.009) * np.exp(-t / (seconds * 0.26)) * np.minimum(1, (seconds - t) / 0.05) * 0.5
def swell(notes, e, wide=0.004, bright=0.25):
    """A chord of plain round notes that comes and goes as e says."""
    n = len(e); t = np.arange(n) / SR; out = np.zeros((2, n))
    for j, q in enumerate(notes):
        for side in (0, 1): f = hz(q) * (1 + wide * (side - 0.5) * (1 if j % 2 else -1)); out[side] += np.sin(2 * np.pi * f * t + j + side) + bright * np.sin(4 * np.pi * f * t + j) * 0.5
    return out * e / max(1, len(notes)) ** 0.7


def current(seconds, a=0.0, name='cur', f=55.0):
    """Light running along a cable: small notes going up, over a chord that glows and dies away."""
    n = int(seconds * SR); u = np.arange(n) / n; out = Tape(seconds + 0.9); up_ = ladder(74, 98); count = int(np.clip(round(seconds * 6), 5, len(up_) + 3)); r = rnd(name)
    for i in range(count): v = i / max(1, count - 1); q = up_[min(len(up_) - 1, int(round(v * (len(up_) - 1))))]; out.put(note(q, 0.95), 0.03 + v ** 0.92 * seconds * 0.82 + r.normal(0, 0.006), -19 - 5 * v + r.normal(0, 0.6), -0.65 + 1.3 * v)
    low = ladder(60, 74); out.put(swell([low[0], low[2], low[-1]], np.minimum(1, u / 0.25) ** 1.5 * (1 - u) ** 1.2 * (0.86 + 0.14 * np.sin(2 * np.pi * 5.2 * u * seconds)) * 0.05), 0)
    return inroom(out.a, 0.4, seconds=1.8, bright=4200, name='glow')
def riser(seconds=2.0, a=200, b=6500, name='r', tone_=None):
    """What leads up to something: a chord that comes up out of nothing, opening as it comes."""
    n = int(seconds * SR); u = np.arange(n) / n; base = m(tone_) if tone_ else ladder(45, 60)[0]; qs = [base + 12, base + 19, base + 24]; c = 220 + (min(b, 4200) - 220) * u ** 2.4; x = np.stack([sum(saw(hz(q) * d, n, p) for q in qs for d, p in ((1 - k, 0.1), (1 + k, 0.6))) for k in (0.003, 0.0042)]) / 6
    return np.stack([sweep(x[i], c, 0.12) for i in range(2)]) * u ** 2.3 * 0.42 * np.minimum(1, (1 - u) * n / (0.02 * SR))
def whoosh(seconds=0.8, peak=0.55, lo=300, hi=5200, name='w', across=1, air=0.6):
    """Something going by, a long way down: moving air with its hiss left out, so that a picture changes with a breath and not a rush."""
    n = int(seconds * SR); t = np.arange(n) / SR / seconds; x = rnd(name).normal(0, 1, n); e = np.where(t < peak, (t / peak) ** 2.4, np.clip((1 - t) / (1 - peak), 0, 1) ** 1.7); go = np.where(t < peak, (t / peak) ** 1.8, np.clip((1 - t) / (1 - peak), 0, 1) ** 1.2); top = min(hi * 0.16, 780); c = lo * 0.45 + (top - lo * 0.45) * go
    y = filt(sweep(sweep(x, c, 0.3), c * 1.15, 0.0), 70, 1100, 4) * e * 0.62; p = np.clip((t - peak) * 1.7 * across, -0.85, 0.85); return np.stack([y * np.cos((p + 1) * np.pi / 4), y * np.sin((p + 1) * np.pi / 4)]) * 1.4
def air(seconds, name='air', lo=180, hi=1500, sway=0.12): return np.zeros((2, int(seconds * SR)))      # quiet is quiet
def hum(gate, f=100.0, name='hum'):
    """A failing lamp: mains buzz and nothing else, as loud as `gate` says, sample by sample."""
    n = len(gate); t = np.arange(n) / SR; return np.tanh(sum(a * np.sin(2 * np.pi * f * k * t + k) for k, a in ((1, 0.5), (2, 0.7), (3, 0.5), (4, 0.42), (6, 0.30), (9, 0.18), (14, 0.10))) * 1.6) * 0.4 * gate
def laying(seconds, name='lay', n_=150):
    """A whole street put up in a moment: brick on brick, going by from one side to the other. Each knock is to be heard by itself."""
    a = Tape(seconds + 0.5); r = rnd(name); n_ = int(n_ * 0.42)
    for k in range(n_):
        u = (k / n_) ** 0.78; f = r.uniform(230, 520) * (1 + 0.35 * u); t = np.arange(4200) / SR; x = (np.sin(2 * np.pi * f * t) * np.exp(-t / r.uniform(0.010, 0.018)) + 0.35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.006)) * np.minimum(1, t / 0.0008) * np.minimum(1, (4200 / SR - t) / 0.01); a.put(x, u * seconds + r.normal(0, 0.008), -11 + 6 * math.sin(math.pi * min(1, u * 1.05)) + r.normal(0, 2), float(np.clip(-0.7 + 1.4 * u + r.normal(0, 0.25), -0.95, 0.95)))
    return a.a
def dust(seconds, name='dust'): return np.zeros(int(seconds * SR))      # what the chisel knocks off is heard in the chisel

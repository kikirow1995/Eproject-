# The homeowners' film, to listen to: a felt piano and a warm bed at 96 beats a minute, the house's own sounds, the voice.
from snd import *
LONG = 62.5; BPM = 96; B = 60 / BPM; BAR = 4 * B
from home_said import VOICE
CH = dict(D=('D2', ['D3', 'A3', 'E4', 'F#4']), Ac=('C#2', ['C#3', 'A3', 'B3', 'E4']), Bm=('B1', ['B2', 'A3', 'D4', 'F#4']), G=('G1', ['G2', 'B3', 'D4', 'A4']), Fm=('F#1', ['F#2', 'A3', 'C#4', 'E4']), As=('A1', ['A2', 'A3', 'D4', 'E4']), A=('A1', ['A2', 'A3', 'C#4', 'E4']), GD=('D2', ['D3', 'B3', 'D4', 'G4']))
SONG = ['D', 'Ac', 'Bm', 'G', 'D', 'Ac', 'Bm', 'G', 'D', 'Bm', 'Fm', 'G', 'As', 'D', 'Ac', 'Bm', 'G', 'D', 'Ac', 'Bm', 'G', 'As', 'D', 'GD', 'D']
up = lambda q, k=12: m(q) + k

# ── piano ──
P = []
def piano(bar, how):
    b = bar * 4; root, v = CH[SONG[bar]]; lo, a, c, d = v; oct_ = m(lo)
    if how == 'sparse': P.extend([(b, lo, 4, 50), (b + 0.06, a, 4, 40), (b + 0.5, c, 3.2, 44), (b + 1.0, d, 3, 46), (b + 2.0, a, 2, 34), (b + 2.5, c, 1.5, 38), (b + 3.0, d, 1, 40), (b + 3.5, up(a), 0.6, 34)])
    if how == 'flow': [P.append((b + i * 0.5, q, 1.4, 44 + (6 if i in (0, 3, 6) else 0))) for i, q in enumerate([lo, a, c, d, up(a), d, c, a])]
    if how == 'low': P.extend([(b, (lo, a), 3.6, 46), (b + 1.5, c, 2.2, 36), (b + 2.5, d, 1.4, 38)])
    if how == 'chords': P.extend([(b, (lo, a, c, d), 1.4, 58), (b + 1.5, (a, c, d), 0.9, 46), (b + 2.5, (a, c, d), 1.3, 52)])
    if how == 'big': P.extend([(b, (up(lo, -12), lo, a, c, d), 3.8, 66), (b + 1.5, (c, d, up(a)), 1.2, 50), (b + 2.5, (c, d), 1.2, 52), (b + 3.5, (a, d), 0.5, 44)])
for i in range(0, 4): piano(i, 'sparse')
for i in range(4, 9): piano(i, 'flow')
for i in range(9, 12): piano(i, 'low')
for i in range(12, 17): piano(i, 'flow')
for i in range(17, 20): piano(i, 'big')
for i in range(20, 22): piano(i, 'chords')
P += [(88, ('D2', 'D3', 'A3', 'E4', 'F#4', 'A4'), 7, 74), (90, 'D5', 3, 46), (91, 'F#5', 3, 44), (92, ('G2', 'D3', 'B3', 'D4', 'G4'), 4, 48), (94, 'E5', 2, 40), (96, ('D2', 'D3', 'A3', 'D4', 'F#4'), 4, 52), (97.5, 'A5', 2.5, 40), (98.2, 'D6', 2, 32)]
# the tune: heard at the start, again when the light comes on, and at the end
def tune(bar, v=52, o=0, two=True):
    b = bar * 4; T = [(1, 'F#5', 1.5), (2.5, 'E5', 0.5), (3, 'D5', 1), (5, 'E5', 2), (7, 'C#5', 1), (9, 'D5', 1.5), (10.5, 'C#5', 0.5), (11, 'B4', 1), (13, 'A4', 1.5), (14.5, 'B4', 0.5), (15, 'D5', 1)]
    return [(b + t, up(n, o), l, v) for t, n, l in (T if two else T[:5])]
P += tune(0, 50) + tune(13, 46) + tune(17, 64)
a = played(P, 0, LONG, BPM, MUSE, gain=0.55, name='piano', cc=[(i * 4 + d, 64, v) for i in range(25) for d, v in ((0.02, 100), (3.94, 0))])
felt = fx(a, HighpassFilter(55), LowpassFilter(5000), LowpassFilter(7500), PeakFilter(240, 1.5, 0.8), PeakFilter(2400, 2.5, 0.8), Compressor(-26, 2.2, 8, 160)); piano_ = inroom(felt, 0.24, seconds=2.2, bright=4200, name='studio')

# ── bed ──
bed = Tape(LONG); low = Tape(LONG)
for i, k in enumerate(SONG):
    root, v = CH[k]; T = i * BAR; g = -9 if i < 2 else -7 if i < 4 else -6 if i < 9 else -5 if i < 12 else -5 if i < 17 else -2.5 if i < 22 else -4
    bed.put(pad([v[1], v[2], v[3]] + ([up(v[1])] if i >= 17 else []), BAR * (1 if i < 22 else 1.05), 0.7 if i else 1.4, 1.1, 900 if i < 4 else 1250 if i < 9 else 700 if i < 12 else 1300 if i < 17 else 2100, 0.8 if i in (3, 12, 16, 21) else 0.15, name=f'bed{i}'), T - (0.12 if i else 0), g)
    if i >= 4 and i < 22 and i not in (20,):
        for t, l, n in ((0, 1.4, 0), (2.5, 0.45, 0), (3, 0.9, 0 if i % 2 else 7)) if not 9 <= i < 12 else ((0, 3.6, 0),): low.put(sub(up(root, n if m(root) + n < 47 else 0), l * B, 0.012, 0.09), T + t * B, -7.5 if not 9 <= i < 12 else -9)
    if i in (22, 24): low.put(sub(root, 2.3 * B * 2, 0.02, 1.2), T, -8)
bed_ = inroom(fx(bed.a, HighpassFilter(170), Chorus(0.35, 0.18, 9, 0.0, 0.3)), 0.35, seconds=3.2, bright=5000, name='bed')
strings = []
for i in range(13, 22): v = CH[SONG[i]][1]; strings += [(i * 4 - 0.1, [up(v[1]), up(v[2]), up(v[3])] if i >= 17 else [v[2], v[3]], 4.15, 46 if i < 17 else 66)]
strings += [(68 + t, n, l, 74) for t, n, l in ((0, 'A5', 2), (2, 'F#5', 2), (4, 'E5', 3), (7, 'C#5', 1), (8, 'D5', 2), (10, 'F#5', 2), (12, 'B5', 3), (15, 'A5', 1), (16, 'A5', 2), (18, 'E5', 2))] + [(88, ('D4', 'A4', 'F#5'), 7, 58)]
s = played(strings, 49, LONG, BPM, MUSE, gain=0.5, name='strings', loose=0.012); strings_ = inroom(fx(s, HighpassFilter(190), LowpassFilter(6500), Compressor(-24, 2, 20, 200)), 0.32, seconds=2.8, bright=6000, name='hall')

# ── plucked line ──
pl = Tape(LONG); r = rnd('pl')
for i in list(range(3, 9)) + list(range(12, 20)):
    v = [m(q) for q in CH[SONG[i]][1][1:]]; row = [v[0], v[2], v[1], v[2] + 0, v[0] + 12, v[2], v[1], v[1] + 12]
    for k in range(16):
        if i == 3 and k < 8: continue
        if k in (3, 11) and i % 2: continue
        soft_ = -4 if k % 4 else 0; pl.put(pluck(row[(k * 3) % 8] + 12, 0.34, 2600 if i < 12 else 3300, 0.9 + 0.2 * r.random(), 0.11, 0.3), i * BAR + k * B / 4 + r.normal(0, 0.004), -13 + soft_ + r.normal(0, 0.8), 0.55 if k % 2 else -0.55)
pl_ = fx(pl.a, HighpassFilter(420), Delay(B * 0.75, 0.28, 0.22)); pl_ = inroom(pl_, 0.22, seconds=1.8, bright=6500, name='plate')

# ── drums ──
kk, dr = Tape(LONG), Tape(LONG); beats = []
def hit(t, x, g, p=None): dr.put(x, t, g, p)
for i in range(4, 22):
    T = i * BAR; quiet = 9 <= i < 12; full = 17 <= i < 20
    if i in (20,): continue
    for t, g in (((0, 0), (2.5, -3)) if not quiet else ((0, -3),)) + (((1.75, -7),) if full else ()): kk.put(kick(47, 120, 0.40, 0.25), T + t * B, -5 + g); beats.append(T + t * B)
    if not quiet and i < 21:
        for t in (1, 3): hit(T + t * B + 0.004, snap(f's{i}{t}'), -6, 0.12); hit(T + t * B, clap(f'c{i}{t}', 5200), -13 if not full else -9)
    for k in range(8):
        if quiet and k % 2: continue
        hit(T + k * B / 2 + r.normal(0, 0.004), shaker(f'sh{i}{k}', hard=1.2 if k % 2 else 0.9), (-8 if k % 2 else -12) - (4 if quiet else 0) + r.normal(0, 0.7), 0.35)
    if i >= 6 and not quiet: [hit(T + (k + 0.5) * B, hat(f'h{i}{k}'), -14 + r.normal(0, 0.8), -0.3) for k in range(4)]
    if i in (8, 16): [hit(T + (3 + k / 4) * B, snap(f'f{i}{k}'), -15 + k * 1.6, 0.2 - 0.2 * k) for k in range(1, 4)]
drums = inroom(fx(dr.a, HighpassFilter(180)), 0.16, seconds=1.1, bright=7000, name='room') + fx(kk.a, LowpassFilter(5200))
music = piano_ * np.interp(np.arange(piano_.shape[1]) / SR, [0, 8.5, 10.2, 54, 55.2, 99], [db(8.5), db(8), db(5), db(5), db(8), db(8)]) + pump(bed_, beats, 0.22, 0.24) * db(1) + strings_ * db(-1.5) + pl_ * db(2.0) + pump(low.a, beats, 0.4, 0.16) * db(-3) + drums * db(-1.0)
t = np.arange(music.shape[1]) / SR; dull = np.interp(t, [0, 22.2, 22.7, 30.8, 31.4, 99], [0, 0, 1, 1, 0, 0]); music = music * (1 - 0.72 * dull) + filt(music, None, 1100) * 0.72 * dull   # shut down a little while something is wrong
music *= np.interp(t, [0, 0.25, 60.6, 62.45], [0, 1, 1, 0]) ** 1.3

# ── the house and the app ──
E = Tape(LONG)
E.put(air(12.5, 'evening', 160, 1200) * curve(int(12.5 * SR), (0, 0), (0.6, 1), (9, 0.8), (12.5, 0)), 0, -6)
for q, t_ in enumerate((0.8, 1.6, 2.3, 3.1, 3.5, 3.9)): E.put(inroom(filt(click('switch', f'w{q}'), 200, 4200), 0.25, seconds=0.7, name='far'), t_ - 0.02, -17 + q * 0.4, -0.3 + 0.13 * q)
E.put(riser(1.75, 260, 5200, 'open', 'D4'), 3.85, -13); E.put(whoosh(1.9, 0.42, 220, 4800, 'glass'), 4.75, -9); E.put(wet(np.stack([sum(np.pad(bell(q, 2.4, 0.7), (int(d * SR), 0))[:int(3 * SR)] if len(np.pad(bell(q, 2.4, 0.7), (int(d * SR), 0))) >= int(3 * SR) else np.pad(np.pad(bell(q, 2.4, 0.7), (int(d * SR), 0)), (0, int(3 * SR) - len(np.pad(bell(q, 2.4, 0.7), (int(d * SR), 0))))) for q, d in (('B5', 0), ('D6', 0.09), ('F#6', 0.18), ('A6', 0.27), ('D7', 0.36), ('F#7', 0.45)))] * 2), 2.6, 9000, name='glitter'), 5.35, -10); E.put(boom(2.6, 40, 'glass', 0.4), 5.35, -12)
E.put(current(2.4, name='run'), 6.55, -3); E.put(whoosh(1.2, 0.3, 500, 7000, 'run', 1), 6.55, -14)
def sparkle(t_, qs, g, w=0.5): [E.put(inroom(bell(q, 1.6, 0.8), 0.5, seconds=1.8, bright=9000, name='sp'), t_ + i * 0.055, g - i * 0.4, w * (-1) ** i * (0.3 + 0.12 * i)) for i, q in enumerate(qs)]
S_ = json.load(open(f'{S}/say/home/words.json')); at = lambda i, n: VOICE[i] + S_[i][n][0]
sparkle(at('c3', 3) + 0.05, ('A5', 'D6', 'F#6', 'A6', 'E6'), -13); sparkle(at('c3', 5) + 0.05, ('B5', 'E6', 'G6', 'B6', 'D6'), -13)
E.put(whoosh(1.7, 0.45, 240, 3600, 'pull', -1), 10.2, -8); E.put(whoosh(0.9, 0.55, 260, 4200, 'in', 1), 13.15, -11)
for i, t_ in enumerate((14.0, 14.62, 15.2, 15.8, 16.45, 17.15, 17.8)): E.put(inroom(step(f'st{i}'), 0.18, seconds=0.6, bright=3000, name='far'), t_, -15 + (i % 2), -0.12 if i % 2 else 0.12)
def taps(clip, keys, skip=()):
    J = json.load(open(f'{S}/clips/{clip}/clip.json')); return [np.interp(f, [k[1] for k in keys], [k[0] for k in keys]) for i, (f, *_) in enumerate(J['taps']) if i not in skip and keys[0][1] <= f <= keys[-1][1]]
from home_said import MAP
T_ = {k: taps(*v) for k, v in MAP.items()}
for k, v in T_.items(): [E.put(click('tap', f'{k}{i}'), t_, -7, 0.25 if k != 'wrong' else -0.35) for i, t_ in enumerate(v)]
E.put(whoosh(0.5, 0.5, 700, 6000, 'sheet', 1), 19.55, -18); sparkle(21.0, ('F#5', 'A5', 'D6'), -14); E.put(current(1.2, name='lit'), 21.0, -9)
E.put(whoosh(0.95, 0.52, 240, 5200, 'wipe1', -1), 22.15, -6)
from home_said import flicker
n = int(9.0 * SR); g = np.array([flicker(22.6 + i / 200) for i in range(1800)]); j = np.abs(np.diff(g, prepend=1)); buzz = np.interp(np.arange(n) / SR, np.arange(1800) / 200, np.clip(np.convolve(j, np.exp(-np.arange(30) / 7), 'full')[:1800] * 1.6 + (g < 0.9) * 0.35, 0, 1.3)); E.put(inroom(hum(buzz), 0.2, seconds=0.8, name='far') * np.interp(np.arange(n) / SR, [0, 2.0, 2.6, 9], [1, 1, 0.45, 0.3]), 22.6, -11, 0.3)
for a_, b_ in ((22.98, 0.15), (23.30, 0.06), (24.05, 0.2), (24.75, 0.1), (26.1, 0.1), (27.46, 0.1), (28.52, 0.05), (29.9, 0.1)): E.put(filt(click('switch', f'z{a_}'), 1500, 8000), a_, -15, 0.3)
from home_said import TYPED
for i, t_ in enumerate(TYPED): E.put(click('key', f'k{i}'), t_, -13 + rnd(i).normal(0, 1.2), -0.3)
E.put(click('shutter'), 25.62, -8, -0.2); E.put(whoosh(0.55, 0.4, 900, 7500, 'sent', 1), 30.45, -12); E.put(inroom(tick_up('D5', 0.7, 'A5'), 0.3, seconds=1.4, name='sp'), 30.72, -12)
E.put(whoosh(0.9, 0.52, 260, 5400, 'wipe2', 1), 30.9, -7)
sparkle(32.45, ('A5', 'D6'), -12); sparkle(33.75, ('A5', 'F#6'), -12); E.put(whoosh(0.55, 0.4, 900, 7500, 'sent2', 1), 36.42, -12); E.put(inroom(tick_up('D5', 0.7, 'A5'), 0.3, seconds=1.4, name='sp'), 36.7, -12)
from home_said import YES
E.put(riser(1.2, 300, 5000, 'yes', 'A4'), YES - 1.2, -17); E.put(click('switch', 'yes'), YES - 0.02, -3, 0.15); E.put(boom(2.6, 44, 'yes', 0.35), YES, -8); sparkle(YES + 0.02, ('D6', 'F#6', 'A6', 'D7', 'F#7'), -13); E.put(inroom(tick_up('D5', 0.7, 'A5'), 0.3, seconds=1.4, name='sp'), YES + 0.1, -14)
E.put(whoosh(0.6, 0.5, 500, 5200, 'cert', 1), 43.6, -13); E.put(whoosh(0.35, 0.5, 900, 5200, 'page', 1), 46.7, -20); E.put(whoosh(0.95, 0.52, 240, 5200, 'wipe3', -1), 49.6, -7)
E.put(current(4.6, name='round'), 50.2, -8); E.put(riser(2.4, 220, 6200, 'end', 'A3'), 52.6, -13); E.put(whoosh(1.0, 0.8, 300, 6500, 'mark', 1), 55.0, -12); E.put(current(0.9, name='mark'), 55.35, -6)
E.put(boom(3.6, 38, 'end', 0.6), 55.92, -5); sparkle(55.95, ('D6', 'A6', 'D7', 'F#7'), -12)
fxs = E.a

# ── together ──
V = Tape(LONG)
for k, t_ in VOICE.items(): V.put(voice('home', k), t_)
mix = clear(duck(music * db(-4.6), V.a, -8.0) + duck(fxs * db(-2.0), V.a, -2.0), V.a) + V.a
if __name__ == '__main__':
    os.makedirs(f'{S}/sound', exist_ok=True); out = master(mix, -15.0); save(f'{S}/sound/home.wav', out); save(f'{S}/sound/home-music.wav', music * db(-4.6)); save(f'{S}/sound/home-fx.wav', fxs * db(-2)); save(f'{S}/sound/home-voice.wav', V.a)
    print('loud', round(loud(out), 2), 'peak', round(20 * math.log10(np.abs(out).max()), 2), 'voice', round(loud(V.a), 1), 'music', round(loud(music * db(-4.6)), 1), 'fx', round(loud(fxs * db(-2)), 1))

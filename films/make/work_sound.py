# The businesses' film, to listen to: questions in the dark, one row of lights after another, and then a steady stride. In G.
# The music keeps its own time, in beats and bars; everything else is said in the scenes' seconds, and goes through the clock.
from snd import *
import work_said as Z
C = Clock('work'); at = C.at; LONG = at(Z.LONG); B = at(Z.BEAT); BPM = 60 / B; BAR = 4 * B; VOICE = Z.VOICE
up = lambda q, k=12: m(q) + k
r = rnd('work')
CH = dict(E=('E1', ['B3', 'D4', 'G4', 'A4']), CE=('E1', ['C4', 'E4', 'G4', 'B4']), AE=('E1', ['C4', 'E4', 'A4', 'B4']), Bs=('B1', ['A3', 'E4', 'F#4', 'B4']), G=('G1', ['B3', 'D4', 'G4', 'A4']), DF=('F#1', ['A3', 'D4', 'F#4', 'A4']), C=('C2', ['B3', 'D4', 'E4', 'G4']), Am=('A1', ['C4', 'D4', 'E4', 'G4']), GB=('B1', ['B3', 'D4', 'G4', 'A4']), D=('D2', ['A3', 'D4', 'E4', 'F#4']), Ds=('D2', ['A3', 'D4', 'E4', 'G4']))
# from which beat, for how many beats, which chord, and how much is going on: 0 almost nothing, 1 held back, 2 in its stride, 3 everything
SONG = [(0, 4, 'E', 0), (4, 4, 'CE', 0), (8, 4, 'AE', 0), (12, 4, 'Bs', 0), (16, 2, 'G', 0), (18, 2, 'G', 3), (20, 4, 'DF', 3), (24, 4, 'E', 3), (28, 4, 'C', 1), (32, 2, 'Am', 2), (34, 2, 'GB', 2), (36, 2, 'C', 2), (38, 2, 'Ds', 2),
        (40, 2, 'G', 2), (42, 2, 'DF', 2), (44, 4, 'E', 2), (48, 4, 'C', 2), (52, 2, 'Am', 2), (54, 2, 'D', 2), (56, 4, 'E', 1), (60, 4, 'C', 1), (64, 2, 'Am', 1), (66, 2, 'Ds', 1), (68, 4, 'G', 2), (72, 2, 'E', 2), (74, 2, 'C', 2), (76, 2, 'Am', 2), (78, 2, 'D', 2),
        (80, 4, 'G', 3), (84, 2, 'DF', 3), (86, 2, 'E', 0), (88, 2, 'C', 0), (90, 4, 'G', 0), (94, 4, 'C', 0), (98, 6, 'G', 0)]
def now(b): return next(q for q in reversed(SONG) if q[0] <= b + 1e-6)
def orch(notes, prog, name, bank=0, gain=0.5, loose=0.008, cc=None): return played(notes, prog, LONG, BPM, MUSE, bank, gain, loose, 5, name, cc)
swing = lambda b: b + (0.045 if abs((b * 4) % 2 - 1) < 0.01 else 0)   # every other sixteenth a touch late

# ───────── electric piano: hanging notes in the dark, and then the stride ─────────
KEYS = []
for b0, row in ((0.1, ('E3', 'B3', 'G4', 'D5')), (4.4, ('E3', 'C4', 'G4', 'B4')), (8.4, ('E3', 'C4', 'A4', 'E5')), (12.2, ('B2', 'A3', 'E4', 'F#4'))): KEYS += [(b0 + 0.10 * j, q, 3.6, 50 + 3 * j) for j, q in enumerate(row)]
KEYS += [(3.9 - 0.4, 'A4', 1.2, 44), (7.6, 'E5', 1.2, 42), (11.6, 'D5', 1.0, 42)]
STAB = {3: ((0, 0.62, 86), (0.75, 0.34, 66), (1.5, 0.62, 80), (2.5, 0.60, 78), (3.25, 0.30, 62), (3.5, 0.34, 68)), 2: ((0, 0.70, 74), (1.5, 0.60, 66), (2.5, 0.80, 70), (3.75, 0.22, 52)), 1: ((0, 3.6, 58),)}
for bar_ in range(4, 22):
    for q, l, v in STAB[max(1, max(now(bar_ * 4 + k)[3] for k in range(4)))]:
        b = bar_ * 4 + q; s = now(b)
        if b < 18 or b >= 86 or s[3] == 0: continue
        if s[3] == 1 and q > 0: continue
        KEYS.append((swing(b), CH[s[2]][1], l if s[3] > 1 else min(l, s[1] - 0.2), v if s[3] > 1 else 56))
KEYS += [(64, CH['Am'][1], 1.9, 56), (66, CH['Ds'][1], 1.9, 60)] + [(56 + k, q, 1.2, 46) for k, q in ((1.5, 'E5'), (2.5, 'D5'), (3.25, 'B4'), (5.5, 'G5'), (6.5, 'E5'), (7.25, 'D5'))]
KEYS += [(86, CH['E'][1], 2, 60), (88, CH['C'][1], 2, 62), (90, ['G3', 'B3', 'D4', 'G4', 'A4'], 4, 74), (94, ['G3', 'B3', 'D4', 'E4', 'G4'], 3.9, 56), (98, ['G3', 'B3', 'D4', 'G4', 'A4'], 5.5, 52)]
keys = orch(KEYS, 4, 'keys', gain=0.6, loose=0.006); n = keys.shape[1]; w = 1 + 0.16 * np.sin(2 * np.pi * 4.6 * np.arange(n) / SR) * np.array([[1], [-1]]); keys = fx(keys * w, HighpassFilter(150), PeakFilter(1700, 2, 0.8), HighShelfFilter(5200, 2.5), Chorus(0.7, 0.14, 7, 0.0, 0.22), Compressor(-22, 2.4, 6, 130)); keys_ = inroom(keys, 0.24, seconds=2.2, bright=5600, name='hall')

# ───────── a muted line in sixteenths, three and three and two ─────────
ar = Tape(LONG); PAT = [0, 2, 3, 1, 2, 4, 3, 5, 2, 3, 4, 2, 1, 3, 5, 4]
for k16 in range(16 * 26):
    b = k16 / 4; s = now(b); lv = s[3]; v = [m(q) for q in CH[s[2]][1]]; row = v + [v[0] + 12, v[1] + 12]; k = k16 % 16
    if b < 28 and b < 18: continue
    if b >= 90 and (k16 % 2 or b > 99): continue
    if lv == 0 and b < 86: continue
    if lv == 1 and k % 2: continue
    acc = k % 8 in (0, 3, 6); cut = {0: 2700, 1: 1300 + 60 * max(0, b - 56) if b >= 56 else 1500, 2: 2300, 3: 3900}[lv] * (0.85 + 0.3 * math.sin(2 * math.pi * b / 24)); g = -12.5 + (2.2 if acc else -1.6 if k % 2 else 0) - {0: 2.0, 1: 1.0, 2: 0, 3: -1.0}[lv] - (0.45 * max(0, b - 90) if b >= 90 else 0)
    ar.put(pluck(row[PAT[k]] + 12, 0.26, cut, 1.0, 0.075, 0.38, name=0), swing(b) * B + r.normal(0, 0.0015), g + r.normal(0, 0.5), 0.55 * math.sin(k * 2.4 + 0.7 * (k16 // 16)))
line = inroom(fx(ar.a, HighpassFilter(330), Delay(B * 0.75, 0.30, 0.24)), 0.16, seconds=1.7, bright=7200, name='plate')

# ───────── strings: long and low in the dark; short bows when it is all going; a long line at first light ─────────
slow, short, pizz = [], [], []
slow += [(-0.1, ['E2', 'B2', 'E3'], 8.3, 46), (8, ['E2', 'C3', 'A3'], 4.1, 50), (12, ['B1', 'F#3', 'A3', 'E4'], 3.7, 62)]
for b, l, c, lv in SONG:
    if b < 16: continue
    v = CH[c][1]
    if lv >= 2 or lv == 1: slow.append((b - 0.06, [v[0], v[2]] + ([v[3], up(v[1])] if lv == 3 else [v[1]] if lv == 2 else []), l + 0.12, {1: 44, 2: 50, 3: 70}[lv]))
    if lv == 3:
        for k in range(l * 4):
            q = k % 8; short.append((b + k / 4, [v[1], v[2]] if q in (0, 3, 6) else v[2], 0.19, 96 if q in (0, 3, 6) else 62)); q in (0, 3, 6) and short.append((b + k / 4, [m(CH[c][0]) + 24], 0.22, 92))
        pizz += [(b + k / 2, up(v[(0, 2, 1, 3)[k % 4]]), 0.4, 84 if k % 2 == 0 else 68) for k in range(l * 2)]
    if lv == 2: pizz += [(b + k, up(v[(1, 3)[int(b + k) % 2]]), 0.4, 58) for k in (0.75, 1.5) if k < l] + ([(b + k, up(v[(3, 2)[int(b + k) % 2]]), 0.4, 54) for k in (2.75, 3.5)] if l > 2 else [])
slow += [(16, ['G2', 'D3', 'B3'], 2.1, 66), (85.9, ['E3', 'B3', 'G4', 'B4'], 2.2, 62), (87.9, ['C3', 'G3', 'E4', 'G4', 'D5'], 2.2, 78), (89.95, ['G2', 'D3', 'B3', 'G4', 'D5'], 4.2, 76), (94, ['C3', 'G3', 'B3', 'E4', 'G4'], 4.1, 56), (98, ['G2', 'D3', 'B3', 'G4'], 5.8, 50)]
trem = [(14, ['B3', 'E4', 'F#4'], 1.7, 66), (66.5, ['A3', 'D4', 'G4'], 1.45, 58), (78, ['A3', 'D4', 'F#4', 'A4'], 1.95, 76)]
swell = lambda *q: [(t, 11, int(v)) for a, b, x, y in q for t, v in [(a + (b - a) * k / 24, x + (y - x) * (k / 24) ** 1.5) for k in range(25)]]
slow_ = orch(slow, 49, 'slow', gain=0.55, loose=0.014, cc=swell((0, 1.4, 40, 118), (12, 15.6, 86, 127), (16, 17.9, 70, 127), (86, 86.4, 70, 96), (87, 89.9, 90, 127), (90, 90.2, 127, 122))); short_ = orch(short, 48, 'short', gain=0.6, loose=0.005); pizz_ = orch(pizz, 45, 'pizz', gain=0.6, loose=0.005); trem_ = orch(trem, 44, 'trem', gain=0.55, cc=swell((14, 15.7, 34, 127), (66.5, 67.9, 40, 118), (78, 79.9, 40, 127)))
strings = inroom(fx(slow_, HighpassFilter(110), LowpassFilter(7600)) + fx(trem_, HighpassFilter(170)) * db(-1), 0.34, seconds=2.6, bright=6000, name='hall') + inroom(fx(short_, HighpassFilter(120), PeakFilter(3000, 2, 0.8), Compressor(-22, 2.6, 5, 90)), 0.18, seconds=1.5, bright=7000, name='stage') * db(-0.5) + inroom(fx(pizz_, HighpassFilter(200), PeakFilter(2400, 2, 0.8)), 0.22, seconds=1.6, bright=7000, name='stage')

# ───────── the tune: each time it goes a step higher ─────────
TUNE = [(0, 'D4', 0.45), (0.5, 'G4', 0.45), (1, 'A4', 0.45), (1.5, 'B4', 1.4), (3, 'A4', 0.45), (3.5, 'B4', 0.45), (4, 'D5', 1.4), (5.5, 'B4', 0.45), (6, 'A4', 1.9), (8, 'B4', 0.45), (8.5, 'D5', 0.45), (9, 'E5', 1.4), (10.5, 'D5', 0.45), (11, 'B4', 0.95), (12, 'G5', 1.4), (13.5, 'E5', 0.45), (14, 'D5', 1.9)]
def tune(b, a, z, v, o=0): return [(b + t - a, up(q, o), l, v) for t, q, l in TUNE if a <= t < z]
T_ = tune(20, 4, 14, 82) + [(28, 'D5', 2, 58)] + tune(80, 0, 6, 96) + [(86, 'E5', 1.9, 74), (88, 'G5', 1.0, 78), (89, 'A5', 0.95, 82), (90, 'D5', 3.8, 84)]
P = [(b, (n, up(n)), l, v) for b, n, l, v in T_]
P += [(18, ('G1', 'G2', 'D3', 'G3', 'B3'), 2, 88), (80, ('G1', 'G2', 'D3', 'B3'), 3, 96), (68, ('G1', 'G2', 'D4', 'G4', 'A4'), 3.6, 66), (68.75, 'B4', 0.6, 56), (69.5, 'D5', 0.6, 58), (70.5, 'G5', 1.2, 60), (72, ('E2', 'B4'), 1.8, 54), (90, ('G1', 'G2', 'D3', 'B3', 'G4'), 4, 92)]
P += [(90.95, 'G5', 1.0, 48), (91.5, 'A5', 1.0, 46), (92, 'D6', 2.2, 50), (94, ('C2', 'C3', 'G3'), 3.9, 54), (95, 'G5', 1, 42), (95.5, 'A5', 1, 40), (96, 'B5', 2, 42), (98, ('G1', 'G2', 'D3', 'B3'), 5.5, 52), (99, 'D5', 4, 40), (99.5, 'G5', 4, 38), (100, 'D6', 3.6, 36)]
piano = inroom(fx(orch(P, 0, 'piano', gain=0.6, cc=[(b + d, 64, v) for b, l, _, _ in SONG for d, v in ((0.02, 100), (l - 0.06, 0))]), HighpassFilter(55), PeakFilter(2800, 2.5, 0.8), HighShelfFilter(6000, 2), Compressor(-22, 2.4, 8, 150)), 0.26, seconds=2.3, bright=5800, name='hall')
bells = inroom(orch([(b, up(n, 12), 1.2, 58) for b, n, l, v in tune(80, 0, 6, 60)] + [(16 + i / 4, q, 1.4, 60 + i) for i, q in enumerate(('D5', 'G5', 'A5', 'B5', 'D6', 'G6', 'A6', 'B6'))] + [(90 + 0.12 * i, q, 2, 56) for i, q in enumerate(('G5', 'D6', 'G6', 'B6'))], 11, 'vibes', gain=0.6), 0.36, seconds=2.4, bright=7600, name='hall')
horns = inroom(fx(orch([(18, ['G2', 'D3'], 2, 74), (20, ['F#2', 'D3'], 4, 72), (24, ['E2', 'B2'], 4, 72), (80, ['G2', 'D3', 'G3'], 4, 88), (84, ['F#2', 'D3', 'A3'], 2, 88), (86, ['E3', 'B3'], 2, 54), (88, ['C3', 'G3', 'D4'], 2, 72), (90, ['G2', 'D3', 'B3'], 4, 74)], 60, 'horns', gain=0.6, loose=0.012), HighpassFilter(80), PeakFilter(700, 1.5, 0.8)), 0.34, seconds=2.5, bright=4600, name='hall')

# ───────── drums ─────────
kk, dr, tops = Tape(LONG), Tape(LONG), Tape(LONG); beats = []
def K(b, g=0): kk.put(kick(47, 150, 0.40, 0.5), b * B, -3.5 + g); beats.append(b * B)
for bar_ in range(4, 22):
    b = bar_ * 4
    for q in range(16):
        x = b + q / 4; s = now(x); lv = s[3]; t_ = swing(x) * B
        if x < 18 or x >= 86 or 55.4 <= x < 56: continue
        last = x >= 80
        if lv >= 2 and (q in (0, 10) or (lv == 3 and q in (3,)) or (last and q % 4 == 0) or (lv == 2 and bar_ % 2 and q == 7)): K(x, 0 if q in (0, 10) else -1.5 if last else -4)
        if lv >= 2 and q in (4, 12): (dr.put(clap(f'c{x}', 6600, 0.32), t_, -5.5 if lv == 3 else -9.5), dr.put(snap(f's{x}'), t_ + 0.003, -9 if lv == 3 else -7, 0.12))
        if lv >= 2: tops.put(hat(f'h{x}', 0.055), t_ + r.normal(0, 0.002), (-14.5, -21, -16, -20)[q % 4] + (1.5 if lv == 3 else -1.5) + r.normal(0, 0.8), -0.3)
        if lv == 3 and q % 4 == 2: tops.put(hat(f'o{x}', open_=True, lo=6500), t_, -14.5, 0.28)
        if lv >= 1 and (lv > 1 or q % 2 == 0): tops.put(shaker(f'sh{x}', 0.10, 1.3 if q % 4 == 2 else 0.95), t_ + r.normal(0, 0.003), (-15.5 if q % 4 == 2 else -18.5) + (1.5 if lv == 3 else 0) + r.normal(0, 0.7), 0.42)
        if lv == 1 and q in (0, 10): K(x, -5 if q == 0 else -8)
        if lv == 1 and q == 12: dr.put(snap(f's{x}'), t_, -12, 0.1)
def toms(b, n, g=-9): [dr.put(filt(kick(86 - 7 * k, 60, 0.26, 0.2, f'tom{b}{k}'), 60, 4200), (b + k / 4) * B, g + k * 0.8, -0.5 + k / max(1, n - 1)) for k in range(n)]
def roll(a, z, g0=-26, g1=-10):
    k_ = int(round((z - a) * 8))
    for k in range(k_): u = k / k_; dr.put(filt(clap(f'r{a}{k}', 8000, 0.12), 900), (a + (z - a) * u) * B, g0 + (g1 - g0) * u, 0.3 * math.sin(k))
toms(27, 4, -9); toms(39, 4, -13); toms(51, 4, -14); toms(54.5, 4, -9); toms(67, 4, -11); toms(79, 4, -7); roll(66, 68, -30, -14); roll(78, 80, -26, -10)
# the lights are a drum of their own: one row, one beat of it, each a little fuller
for i in range(8): kk.put(kick(52 - i * 0.6, 120, 0.34, 0.5, f'row{i}'), at(Z.ROWS[i]), -9 + i * 0.45); dr.put(filt(clap(f'rw{i}', 5000, 0.2), 500), at(Z.ROWS[i]) + 0.004, -19 + i * 0.9)
drums = inroom(fx(dr.a, HighpassFilter(140)), 0.15, seconds=0.95, bright=7200, name='room') + fx(kk.a, LowpassFilter(9000)) * db(0.5); tops_ = inroom(fx(tops.a, HighpassFilter(4000)), 0.08, seconds=0.7, bright=9000, name='room2')

# ───────── the low end ─────────
low, mid = Tape(LONG), Tape(LONG)
def reese(q, seconds, cut=520):
    n = int(seconds * SR); f = hz(q); x = sum(saw(f * d, n, p) for d, p in ((0.994, 0.1), (1.0, 0.5), (1.0065, 0.83))) / 3; e = curve(n, (0, 0), (0.004, 1), (seconds - 0.03, 0.8), (seconds, 0)); c = cut * (0.55 + 1.5 * np.exp(-np.arange(n) / SR / 0.09)); return np.tanh(sweep(x, c, 0.3) * 1.7) * e * 0.5
BASS = {3: ((0, 0.68, 0), (0.75, 0.6, 0), (1.5, 0.45, 12), (2.0, 0.42, 0), (2.5, 0.68, 0), (3.25, 0.22, 7), (3.5, 0.45, 12)), 2: ((0, 1.40, 0), (1.5, 0.4, 0), (2.5, 0.95, 0), (3.5, 0.45, 7)), 1: ((0, 3.8, 0),)}
for bar_ in range(4, 22):
    lv_ = max(1, max(now(bar_ * 4 + k)[3] for k in range(4)))
    for q, l, o in BASS[lv_]:
        b = bar_ * 4 + q; s = now(b); root = m(CH[s[2]][0]); root = root + 12 if root < 28 else root
        if b < 18 or b >= 86 or s[3] == 0 or 55.4 <= b < 56: continue
        if o == 7 and s[2] in ('DF', 'GB'): o = 0
        end_ = min(b + l, s[0] + s[1] if lv_ == 1 else 999); low.put(sub(root + (o if root + o < 48 else 0), (end_ - b) * B, 0.006 if lv_ > 1 else 0.03, 0.03 if lv_ > 1 else 0.4, 0.3), swing(b) * B, {3: -6.5, 2: -7, 1: -9}[lv_]); mid.put(reese(root + 12 + (o if o != 7 else 7), (end_ - b) * B * 0.96, {3: 900, 2: 560, 1: 300}[lv_]), swing(b) * B, {3: -13, 2: -15, 1: -19}[lv_])
for b, l, q, g in ((64, 2, 'A1', -9), (66, 2, 'D2', -9)): low.put(sub(q, (l - 0.1) * B, 0.03, 0.3), b * B, g)
low.put(sub('G1', 2.4, 0.01, 1.7), 90 * B, -5); low.put(sub('C2', 2.0, 0.05, 1.0, 0.1), 94 * B, -11); low.put(sub('G1', 2.8, 0.05, 1.6, 0.1), 98 * B, -11)
bass = pump(low.a, beats, 0.6, 0.15) + fx(pump(mid.a, beats, 0.55, 0.16), HighpassFilter(90), LowpassFilter(4200))

# ───────── a warm bed, wide, that breathes with the drum ─────────
bed = Tape(LONG)
for b, l, c, lv in SONG:
    v = CH[c][1]; T = b * B
    if b < 16: bed.put(pad([up(v[0], -12), v[0], v[2]], l * B, 1.3 if b == 0 else 0.6, 1.0, 420 + 34 * b, 0.35, name=f'bed{b}'), T, -8.5); continue
    bed.put(pad([v[0], v[1], v[2]] + ([v[3], up(v[1])] if lv == 3 or b in (16, 90) else [v[3]] if lv == 2 else []), l * B, 0.03 if b in (18, 80, 90) else 0.16 if lv > 1 else 0.6, 0.35 if lv > 1 else 1.2, {0: 1300, 1: 850, 2: 1350, 3: 2700}[lv] * (1.9 if b == 90 else 1), 0.8 if b in (16, 26, 66, 78, 88) else -0.35 if b == 90 else 0.12, voices=7, spread=0.008, name=f'bed{b}'), T, {0: -7.5, 1: -8.5, 2: -7.5, 3: -5.5}[lv])
bed_ = inroom(fx(pump(bed.a, beats, 0.5, 0.28), HighpassFilter(200), Chorus(0.45, 0.2, 8, 0.0, 0.28)), 0.30, seconds=2.6, bright=5600, name='bed')

# ───────── the dark: a low note that opens, a pulse, and something ticking ─────────
dk = Tape(LONG); n = int(at(8.80) * SR); t = np.arange(n) / SR / C.slow; cut = 95 + 150 * (t / 8.8) ** 1.4 + 1300 * np.clip((t - 6.9) / 1.9, 0, 1) ** 3; g = sum(saw(hz('E1') * d, n, p) for d, p in ((0.997, 0), (1.0035, 0.4), (2.004, 0.2))) / 3; dk.put(np.stack([sweep(g, cut, 0.3), sweep(np.roll(g, 640), cut, 0.3)]) * curve(n, *((at(a), v) for a, v in ((0, 0.25), (0.8, 0.8), (6.6, 0.85), (8.70, 1.3), (8.76, 0), (8.8, 0)))), 0, -8)
for k in range(8): b = 2 * k; dk.put(sub('E1', 0.42, 0.006, 0.3, 0.45), b * B, -9 + k * 0.35); dk.put(sub('E1', 0.30, 0.006, 0.22, 0.45), (b + 0.5) * B, -13 + k * 0.35)
for k in range(31): dk.put(filt(click('key', f'tk{k}'), 2400), (0.25 + k * 0.5) * B, -18 + 5 * k / 31 - (3 if k % 2 else 0), 0.4 if k % 2 else -0.4)
roll(13.5, 15.6, -34, -13)

music = keys_ * db(2.0) + line * db(3.0) + strings * db(0.0) + piano * db(1.0) + bells * db(1.0) + horns * db(-6) + drums * db(-2.0) + tops_ * db(-0.5) + bass * db(-3.5) + bed_ * db(0.0) + dk.a * db(0.0)
t = np.arange(music.shape[1]) / SR / C.slow; shut = np.interp(t, [0, 15.7, 15.98, 17.8, 18.4, 23.1, 23.3, 24.0, 24.45, 30.85, 30.95, 32.0, 33.3, 37.0, 37.7, 39.5, 39.75, 40.0, 99], [0, 0, 0.75, 0.6, 0, 0, 0.55, 0.45, 0, 0, 0.9, 0.85, 0.55, 0.45, 0, 0, 0.5, 0, 0]); music = music * (1 - 0.8 * shut) + filt(music, None, 950) * 0.8 * shut
music *= np.interp(t, [0, 0.06, 8.70, 8.76, 8.875, 8.889, 30.86, 30.94, 32.0, 32.25, 56.0, 57.7], [0, 1, 1, 0.03, 0.03, 1, 1, 0.30, 0.30, 1, 1, 0]) ** 1.2

# ───────── the street, the office, the lights ─────────
E = Scenes(Z.LONG, C); sparkle, plink = fxkit(E); far = lambda x, cut=900: filt(x, None, cut); bend = lambda n, *q: curve(n, *((at(a), v) for a, v in q))
E.put(air(at(3.1), 'night', 70, 620) * bend(int(at(3.1) * SR), (0, 0.7), (0.4, 1), (2.75, 1), (2.82, 0), (3.1, 0)), 0, -3, whole=True); E.put(far(whoosh(at(3.4), 0.45, 90, 900, 'car', -1, 0.1), 700), 0, -10, whole=True)
E.put(far(click('switch', 'torch'), 1800), 0.22, -9, 0.4); [E.put(inroom(far(step(f'up{i}'), 500), 0.5, seconds=1.2, bright=900, name='behind'), 0.62 + i * 0.54, -8, 0.4 - 0.2 * i) for i in range(4)]
nn = int(at(6.3) * SR); E.put(air(at(6.3), 'office', 90, 480) * bend(nn, (0, 0), (0.05, 1), (6.05, 1), (6.12, 0), (6.3, 0)), Z.IN - 0.03, -9, whole=True); E.put(hum(bend(nn, (0, 0), (0.05, 0.12), (5.9, 0.2), (6.02, 0), (6.3, 0)), 50), Z.IN - 0.03, -24, whole=True)
for i, t_ in enumerate(Z.walk()): E.put(inroom(step(f'in{i}', 1.0), 0.26, seconds=1.0, bright=2800, name='corridor'), t_, -8.5 + (i % 2), -0.14 if i % 2 else 0.14)
E.put(whoosh(0.5, 0.5, 200, 1700, 'turn', -1), 5.0, -19); E.put(whoosh(0.5, 0.5, 200, 1700, 'turn2', 1), 6.3, -19)
E.put(riser(at(1.5), 130, 5200, 'dark', 'E2'), Z.LIGHTS - 1.58, -12, whole=True)
for i, t_ in enumerate(Z.ROWS):
    E.put(inroom(click('main' if i == 0 else 'breaker', f'row{i}'), 0.34, seconds=1.4, bright=4200, name='corridor'), t_ - (0.055 if i == 0 else 0.034), (3.5 if i == 0 else -1.5) + i * 0.12, -0.25 + 0.07 * i); plink(t_, up('D4', (0, 5, 7, 9, 12, 17, 19, 21)[i]), -9 + i * 0.3, (-1) ** i * 0.35)
E.put(current(at(1.5), name='rows'), Z.LIGHTS, -4, whole=True); E.put(riser(at(1.05), 300, 7600, 'rows', 'G3'), Z.OUTSIDE - 1.06, -12, whole=True); E.put(boom(3.4, 42, 'street', 0.9), Z.OUTSIDE, -3); E.put(whoosh(1.3, 0.25, 420, 8200, 'street', 1), Z.OUTSIDE - 0.05, -10); sparkle(Z.OUTSIDE + 0.03, ('G5', 'D6', 'G6', 'A6', 'B6'), -13)
# see-through, apart, named, wired, lit; and together again
E.put(current(at(1.4), name='trace'), Z.TRACE[0], -1, whole=True); E.put(whoosh(at(1.1), 0.7, 240, 6400, 'trace', 1), Z.TRACE[0] - 0.05, -11, whole=True); E.put(whoosh(at(0.95), 0.55, 140, 3200, 'part', -1), Z.PART[0] - 0.05, -6, whole=True)
for i in range(3): E.put(inroom(click('breaker', f'fl{i}'), 0.28, seconds=1.0, name='box'), Z.PART[0] + 0.42 + i * 0.12, -9 + i, (-0.3, 0.3, 0)[i])
for i in range(4): E.put(click('tap', f'bd{i}'), Z.BOARDS + i * 0.10, -7, -0.3 + 0.2 * i); plink(Z.BOARDS + i * 0.10, ('B4', 'D5', 'G5', 'B5')[i], -11, -0.3 + 0.2 * i)
E.put(current(at(1.2), name='wired'), Z.CIRCUITS, 0.0, whole=True); E.put(riser(at(0.75), 380, 6200, 'wired', 'D3'), Z.CIRCUITS, -16, whole=True)
for i in range(9): plink(Z.LAMPS + i * 0.045, up('G5', (0, 2, 4, 7, 9, 12, 14, 16, 19)[i]), -13, -0.6 + 0.15 * i)
E.put(click('switch', 'lamps'), Z.LAMPS - 0.02, -7); sparkle(Z.LAMPS + 0.02, ('G6', 'B6', 'D7'), -14); E.put(whoosh(at(0.65), 0.8, 180, 3600, 'join', 1), Z.JOIN[0] - 0.02, -8, whole=True); E.put(boom(1.4, 48, 'join', 0.5), Z.JOIN[1] - 0.02, -10)
E.put(riser(at(0.80), 260, 8200, 'gather', 'G3'), Z.GATHER[0] - 0.03, -9, whole=True); E.put(whoosh(at(0.86), 0.85, 300, 7600, 'gather', 1), Z.GATHER[0] - 0.05, -8, whole=True); plink(Z.GATHER[1] + 0.02, 'G5', -8, 0.2); plink(Z.GATHER[1] + 0.08, 'D6', -9, 0.2)
for i in range(4): E.put(click('key', f'db{i}'), Z.TYPE + 0.05 + i * 0.205, -4 + rnd(i).normal(0, 0.7), 0.25); E.put(click('tap', f'dc{i}'), Z.TYPE + 0.05 + i * 0.205, -12, 0.25)
E.put(click('tap', 'pick'), Z.TAP, -3, 0.2); plink(Z.TAP, 'B5', -12, 0.2); E.put(riser(at(0.5), 400, 7000, 'there'), Z.THERE - 0.49, -13, whole=True); E.put(whoosh(1.15, 0.3, 240, 7400, 'there', -1), Z.THERE - 0.06, -5); E.put(boom(2.0, 44, 'there', 0.6), Z.THERE, -7); sparkle(Z.THERE + 0.08, ('G5', 'B5', 'D6', 'G6'), -12)
nn = int(at(4.6) * SR); E.put(hum(bend(nn, (0, 0), (0.5, 0.22), (4.2, 0.22), (4.6, 0)), 50), Z.THERE, -23, whole=True); E.put(air(at(4.6), 'riser', 90, 700) * bend(nn, (0, 0), (0.5, 1), (4.2, 1), (4.6, 0)), Z.THERE, -14, whole=True)
E.put(whoosh(at(0.9), 0.45, 180, 2600, 'down', -1), Z.DOWN[0], -14, whole=True)
# every asset, and its record
E.put(whoosh(0.9, 0.52, 240, 6000, 'cutA', 1), Z.ASSETS - 0.45, -8); E.put(whoosh(at(1.7), 0.62, 120, 3400, 'dive', -1), 23.55, -7, whole=True)
for i in range(12): plink(23.74 + i * 0.045, up('D5', (0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24, 26)[i]), -18, (-1) ** i * 0.5)
nn = int(at(4.9) * SR); E.put((air(at(4.9), 'plant', 120, 900) * 1.4 + st(np.sin(2 * np.pi * 98 * np.arange(nn) / SR) * 0.018 + np.sin(2 * np.pi * 147 * np.arange(nn) / SR) * 0.010)) * bend(nn, (0, 0), (1.1, 1), (4.1, 1), (4.9, 0)), 24.1, -7, whole=True)
E.put(current(at(0.7), name='lead'), Z.CARD - 0.12, -7, whole=True); E.put(whoosh(0.5, 0.45, 420, 5600, 'card', 1), Z.CARD - 0.12, -11); E.put(click('tap', 'card'), Z.CARD + 0.18, -5, 0.3)
for i, t_ in enumerate((Z.WHAT, Z.WHEN, Z.DUE)): E.put(click('switch', f'row_{i}'), t_ - 0.02, -7, 0.25); plink(t_, ('G5', 'A5', 'D6')[i], -9, 0.25); sparkle(t_ + 0.03, (('G6', 'A6', 'D7')[i],), -17)
E.put(whoosh(at(1.5), 0.45, 160, 4400, 'out', 1), 28.62, -8, whole=True)
for i in range(16): plink(29.16 + i * 0.05, up('D5', (0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36)[i] if i < 14 else 33), -18.5, (-1) ** i * 0.6)
for t_, q in ((29.66, 'E5'), (29.96, 'B4')): E.put(click('tap', f'due{q}'), t_, -5, 0.35); E.put(inroom(bell(q, 1.2, 0.5), 0.3, seconds=1.4, name='sp'), t_, -9, 0.35); E.put(inroom(bell(up(q, 3), 1.0, 0.4), 0.3, seconds=1.4, name='sp'), t_ + 0.09, -12, 0.35)
# one light: it buzzes, and it is out
HUM0, OUT = 30.92, Z.GOES[-1][0]; nn = int(at(OUT + 0.10 - HUM0) * SR); tt = HUM0 + np.arange(nn) / SR / C.slow; g = np.interp(np.arange(nn), np.arange(0, nn, 48), [Z.lit(q) for q in tt[::48]])
E.put(hum((0.18 + 0.95 * g * np.interp(tt, [HUM0, Z.GOES[0][0]], [0.35, 1])) * np.interp(tt, [HUM0, HUM0 + 0.16, tt[-1] - 0.02, tt[-1]], [0, 1, 1, 0])), HUM0, -9, 0.15, whole=True)
for i in (1, 3): E.put(inroom(click('key', f'fk{i}'), 0.4, seconds=1.0, name='corridor'), Z.GOES[i][0] + 0.03, -5, 0.15)      # it catches, twice
E.put(inroom(bell('E7', 0.35, 0.9), 0.45, seconds=1.6, name='corridor'), OUT - 0.02, -13, 0.15); E.put(inroom(click('switch', 'gone'), 0.4, seconds=1.2, name='corridor'), OUT - 0.03, -6, 0.15); nn = int(at(2.6) * SR); E.put(air(at(2.6), 'office2', 90, 600) * bend(nn, (0, 0), (0.2, 1), (2.0, 1), (2.6, 0)), 31.2, -12, whole=True)
E.put(current(at(0.5), name='found'), 32.0, -10, whole=True); plink(32.24, 'E5', -10, 0.1); plink(32.32, 'B5', -13, 0.1); E.put(whoosh(at(0.85), 0.55, 200, 3200, 'tablet', 1), Z.RISE - 0.05, -13, whole=True)
for i, t_ in enumerate(taps('work-fault', Z.SAYS)): E.put(click('tap', f'fa{i}'), t_, -3.5, 0.15)
plink(Z.POINT, 'B5', -10, 0.15); q0, q1 = film_time(Z.SAYS, [84, 112]); k_ = int((q1 - q0) / 0.05); [E.put(click('key', f'ty{k}'), q0 + (q1 - q0) * k / k_, -10 + rnd(k).normal(0, 1), 0.3) for k in range(k_)]
E.put(whoosh(0.5, 0.5, 700, 5600, 'sheet', 1), mark('work-fault', Z.SAYS, 'sheet')[0] - 0.12, -15); plink(Z.DAY, 'D6', -9, -0.1); sparkle(Z.DAY + 0.03, ('G6',), -16)
E.put(whoosh(0.55, 0.35, 900, 8000, 'sent', 1), Z.SENT - 0.06, -8); E.put(inroom(tick_up('G5', 0.7, 'D6'), 0.3, seconds=1.4, name='sp'), Z.SENT + 0.16, -7); sparkle(Z.SENT + 0.24, ('G6', 'B6', 'D7'), -15)
# a change: where, how much, yes
E.put(whoosh(0.9, 0.52, 240, 6000, 'cutQ', -1), Z.QUOTE - 0.45, -8)
E.put(click('tap', 'see'), 39.32, -4, 0.1); plink(39.32, 'B5', -13, 0.1); E.put(whoosh(at(0.85), 0.5, 180, 4600, 'inplace', 1), 39.34, -7, whole=True); E.put(current(at(0.9), name='inplace'), 39.62, -5, whole=True); sparkle(39.90, ('G5', 'B5', 'D6', 'G6'), -14)
E.put(whoosh(0.7, 0.45, 380, 5200, 'quote', -1), 40.30, -9); E.put(click('tap', 'quote'), 40.74, -7); E.put(current(at(0.6), name='price'), Z.PRICE + 0.2, -8, whole=True); plink(Z.PRICE + 0.24, 'D6', -9, 0.35); sparkle(Z.PRICE + 0.3, ('A6',), -16)
E.put(click('switch', 'yes'), Z.YES - 0.02, -2, 0.1); E.put(inroom(tick_up('G5', 0.8, 'D6'), 0.3, seconds=1.6, name='sp'), Z.YES + 0.10, -6); sparkle(Z.YES + 0.22, ('G6', 'B6', 'D7', 'G7'), -12); E.put(current(at(0.8), name='yes'), Z.YES + 0.06, -7, whole=True); E.put(whoosh(0.4, 0.5, 700, 5200, 'toast', 1), Z.YES + 0.42, -17)
# one, and then all of them; and the papers
E.put(whoosh(0.8, 0.5, 220, 4600, 'one', 1), Z.SITES - 0.36, -8); E.put(boom(1.6, 50, 'one', 0.6), Z.ONE - 0.02, -10); plink(Z.ONE, 'G5', -9); E.put(whoosh(0.95, 0.5, 200, 6200, 'fifty', -1), Z.FIFTY - 0.10, -7)
for i in range(11): t_ = Z.FIFTY + 0.06 + i * 0.048; E.put(click('switch', f'pl{i}'), t_, -9, -0.6 + 0.12 * i); plink(t_, up('G4', (0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24)[i]), -11, -0.6 + 0.12 * i)
for i, (t_, w) in enumerate(((Z.READY + 0.05, -1), (Z.INSURER, 1))): E.put(whoosh(0.6, 0.45, 340, 5000, f'pg{i}', w), t_ - 0.06, -8); E.put(filt(whoosh(0.35, 0.4, 1500, 9000, f'leaf{i}', w), 1500), t_ + 0.2, -11); E.put(stamp(f'st{i}'), t_ + 0.42, -5, 0.3 * w); plink(t_ + 0.42, ('B5', 'D6')[i], -12, 0.3 * w)
# first light, and the name
E.put(whoosh(1.3, 0.5, 200, 4200, 'dawn', 1), Z.MORNING - 0.55, -10); nn = int(at(5.2) * SR); E.put(air(at(5.2), 'dawn', 160, 1500) * bend(nn, (0, 0), (0.6, 1), (2.4, 0.8), (5.2, 0)), Z.MORNING - 0.1, -10, whole=True)
for t_, q, w in ((48.1, 'wren', -0.55), (49.3, 'robin', 0.5), (50.6, 'dunnock', -0.3), (53.5, 'finch', 0.45)): E.put(inroom(bird(q), 0.7, seconds=1.8, bright=8000, name='open'), t_, -21, w)
E.put(riser(at(1.4), 180, 7000, 'mark', 'G3'), Z.END_ - 1.42, -13, whole=True); E.put(boom(3.8, 41, 'mark', 0.9), Z.END_, -3); E.put(whoosh(1.0, 0.35, 300, 6500, 'mark', 1), Z.END_ - 0.3, -10); E.put(current(at(1.2), name='mark'), Z.END_ + 0.05, -4, whole=True); sparkle(Z.END_ + 0.5, ('G6', 'D7', 'G7', 'B7'), -14)
fxs = E.a

# ───────── together ─────────
V = speak('work', Tape(LONG), VOICE, C)
MG, FG = -5.0, -3.0
# the music comes up where nobody is speaking
LIFT = [(at(a), v) for a, v in ((0, 0), (8.5, 0), (8.88, 2.5), (11.0, 2.5), (11.28, 0), (20.5, 0), (21.0, 2), (23.1, 2), (23.4, 0), (36.8, 0), (37.2, 2), (38.1, 2), (38.35, 0), (42.1, 0), (42.5, 2.5), (43.5, 2.5), (43.75, 0), (49.2, 0), (49.7, 2.5), (50.7, 2.5), (51.0, 0), (53.0, 0), (53.5, 2.5), (Z.LONG, 2.5))]
music = music * 10 ** (curve(music.shape[1], *LIFT) / 20)
mix = clear(duck(music * db(MG), V.a, -7.5, release=0.36) + duck(fxs * db(FG), V.a, -2.0), V.a) + V.a
if __name__ == '__main__':
    os.makedirs(f'{S}/sound', exist_ok=True); out = master(mix, -14.8); save(f'{S}/sound/work.wav', out); save(f'{S}/sound/work-music.wav', music * db(MG)); save(f'{S}/sound/work-fx.wav', fxs * db(FG)); save(f'{S}/sound/work-voice.wav', V.a)
    print('loud', round(loud(out), 2), 'peak', round(20 * math.log10(np.abs(out).max()), 2), 'voice', round(loud(V.a), 1), 'music', round(loud(music * db(MG)), 1), 'fx', round(loud(fxs * db(FG)), 1))
    for n_, x in (('keys', keys_), ('line', line), ('strings', strings), ('piano', piano), ('bells', bells), ('horns', horns), ('drums', drums), ('tops', tops_), ('bass', bass), ('bed', bed_), ('dark', dk.a)): print(n_, round(loud(x), 1), end=' · ')
    print()

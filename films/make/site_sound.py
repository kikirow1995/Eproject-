# The site developers' film, to listen to: first light, and then an orchestra that puts a street up. In F.
# The music keeps its own time, in beats and bars; everything else is said in the scenes' seconds, and goes through the clock.
from snd import *
from soft import *
import site_said as Z
key('F', 'G', 'A', 'C', 'D'); C = Clock('site'); at = C.at; LONG = at(Z.LONG); B = at(Z.BEAT); BPM = 60 / B; BAR = 4 * B; VOICE = Z.VOICE
bar = lambda i: i * BAR; when = lambda i: i * 4 * Z.BEAT      # a bar of the music, on the finished film and in the scenes' own seconds
CH = dict(F=('F1', ['C4', 'F4', 'G4', 'A4']), BF=('F1', ['D4', 'F4', 'Bb4', 'C5']), FA=('A1', ['C4', 'F4', 'G4', 'C5']), Bb=('Bb1', ['D4', 'F4', 'Bb4', 'C5']), CE=('E1', ['C4', 'E4', 'G4', 'C5']), C=('C2', ['C4', 'E4', 'G4', 'D5']), Cs=('C2', ['C4', 'F4', 'G4', 'D5']), Dm=('D2', ['A3', 'D4', 'F4', 'C5']), Gm=('G1', ['Bb3', 'D4', 'F4', 'A4']))
SONG = ['F', 'BF', 'F', 'CE', 'Dm', 'Bb', 'FA', 'Dm', 'Cs', 'F', 'CE', 'Dm', 'Bb', 'FA', 'Gm', 'Cs', 'Dm', 'Cs', 'F', 'BF', 'F']
# how much is going on: 0 almost nothing, 1 held back, 2 going, 3 everything
FULL = [0, 0, 2, 2, 1, 1, 1, -1, 0, 3, 3, 3, 2, 2, 1, 1, 2, 0, 3, 0, 0]
up = lambda q, k=12: m(q) + k
r = rnd('site')
def orch(notes, prog, name, bank=0, gain=0.5, loose=0.010, cc=None): return played(notes, prog, LONG, BPM, MUSE, bank, gain, loose, 5, name, cc)

# ───────── strings: a slow bed, and short bows that keep it moving ─────────
slow, quick, lows, trem = [], [], [], []
for i, k in enumerate(SONG):
    root, v = CH[k]; b = i * 4; f = FULL[i]
    if f >= 0 and i != 0: slow.append((b - 0.08, [v[0], v[1], v[2]] + ([v[3]] if f != 1 else []), 4.12 if i < 20 else 5, {0: 50, 1: 46, 2: 62, 3: 78}[f])); slow.append((b - 0.08, [m(root) + 12, m(root) + 24] if m(root) < 34 else [m(root), m(root) + 12], 4.12, {0: 44, 1: 44, 2: 62, 3: 76}[f]))
    if i == 0: slow.append((0, ['F2', 'C3', 'F3'], 4.2, 40))
    if f >= 2 or i in (5, 6, 15): 
        row = [m(v[0]), m(v[2]), m(v[1]), m(v[2]), m(v[3]), m(v[2]), m(v[1]), m(v[2])]
        for j in range(16):
            if f < 2 and j % 2: continue
            quick.append((b + j / 4, row[j % 8] + (12 if f == 3 and j % 8 == 4 else 0), 0.20, (92 if j % 4 == 0 else 74 if j % 2 == 0 else 64) - (0 if f >= 2 else 22)))
        for j in range(8): lows.append((b + j / 2, m(root) + (12 if m(root) < 34 else 0), 0.30, (88 if j % 2 == 0 else 72) - (0 if f >= 2 else 20)))
for t, n, l, v in ((4, ['Bb3', 'D4', 'F4'], 2, 44), (6, ['C4', 'E4', 'G4', 'Bb4'], 1.9, 66), (28, ['D3', 'F3', 'A3'], 4, 58), (32, ['Bb3', 'D4', 'F4'], 2, 60), (34, ['C4', 'E4', 'G4', 'Bb4', 'C5'], 1.9, 84), (68, ['Bb3', 'D4', 'F4', 'A4'], 2, 58), (70, ['C4', 'E4', 'G4', 'Bb4', 'C5'], 1.9, 86)): trem.append((t, n, l, v))
swell = lambda *q: [(t, 11, int(v)) for a, b, x, y in q for t, v in [(a + (b - a) * k / 24, x + (y - x) * (k / 24) ** 1.5) for k in range(25)]]
slow_ = orch(slow, 49, 'slow', gain=0.55, loose=0.014); quick_ = orch(quick, 48, 'quick', gain=0.55, loose=0.006); lows_ = orch(lows, 48, 'lows', gain=0.6, loose=0.006); trem_ = orch(trem, 44, 'trem', gain=0.55, cc=swell((4, 7.9, 34, 127), (28, 31.9, 90, 60), (32, 35.9, 40, 127), (68, 71.9, 40, 127)))
strings = inroom(fx(slow_, HighpassFilter(120), LowpassFilter(8000)) * db(-2) + fx(trem_, HighpassFilter(160)) * db(-1), 0.34, seconds=2.8, bright=6200, name='hall') + inroom(fx(quick_ * db(-1) + lows_ * db(-1), HighpassFilter(90), PeakFilter(3200, 2, 0.8), Compressor(-22, 2.4, 6, 90)), 0.20, seconds=1.7, bright=7200, name='stage')

# ───────── the tune: horns, and violins above them when it is all there ─────────
TUNE = [(0, 'C4', 1.45), (1.5, 'F4', 0.45), (2, 'G4', 0.95), (3, 'A4', 0.95), (4, 'G4', 1.9), (6, 'E4', 0.95), (7, 'C4', 0.95), (8, 'F4', 1.45), (9.5, 'G4', 0.45), (10, 'A4', 0.95), (11, 'C5', 0.95), (12, 'Bb4', 1.9), (14, 'A4', 0.95), (15, 'G4', 0.95)]
def tune(i, v, a=0, z=99, o=0): return [(i * 4 + t - a, up(q, o), l, v) for t, q, l in TUNE if a <= t < z]
hn = tune(2, 92, 0, 8) + tune(9, 104) + [(52, 'A4', 1.9, 84), (54, 'F4', 1.9, 78)] + [(72, 'F4', 1.45, 110), (73.5, 'G4', 0.45, 100), (74, 'A4', 0.95, 108), (75, 'C5', 0.95, 112), (76, 'D5', 2.0, 96), (78, 'C5', 1.9, 84), (80, 'A4', 4.5, 70)]
vl = tune(9, 92, 0, 16, 12) + [(52, 'C6', 1.9, 72), (54, 'A5', 1.9, 66)] + [(72, 'F5', 1.45, 96), (73.5, 'G5', 0.45, 88), (74, 'A5', 0.95, 94), (75, 'C6', 0.95, 98), (76, 'D6', 2.0, 80), (78, 'C6', 1.9, 70), (80, 'A5', 4.5, 58)] + [(16, 'F5', 3.8, 50), (20, 'D5', 1.9, 48), (22, 'F5', 1.9, 50), (24, 'G5', 1.9, 52), (26, 'A5', 1.9, 50)] + [(56, 'D5', 3.8, 46), (60, 'F5', 1.9, 48), (62, 'G5', 1.9, 52)]
horns = inroom(fx(orch(hn, 60, 'horns', gain=0.6, loose=0.012), HighpassFilter(110), PeakFilter(900, 1.5, 0.8)), 0.40, seconds=2.9, bright=5200, name='hall'); violins = inroom(fx(orch(vl, 48, 'violins', 20, 0.5, 0.012), HighpassFilter(220), LowpassFilter(9000)), 0.36, seconds=2.6, bright=6800, name='hall')

# ───────── piano and harp ─────────
P = [(0, ('F1', 'F2', 'C3'), 4, 52), (0.5, 'G4', 3, 42), (1.0, 'A4', 3, 46), (1.5, 'C5', 2.4, 48), (2.5, 'F5', 1.4, 46), (3.0, 'G5', 1.0, 44), (4, ('F1', 'F2', 'D3'), 4, 54), (4.5, 'Bb4', 2, 46), (5.0, 'D5', 2, 50), (5.5, 'F5', 2, 52), (6, 'C6', 1.8, 54), (6.5, 'Bb5', 1.2, 54), (7, 'G5', 0.9, 56)]
for i in (4, 5, 6, 14, 15):
    root, v = CH[SONG[i]]; b = i * 4; P.append((b, (m(root) + 12, m(root) + 24), 3.8, 50)); [P.append((b + 0.5 + j * 0.5, q, 1.2, 44 + (5 if j in (0, 3) else 0))) for j, q in enumerate([v[1], v[2], v[3], up(v[1]), v[3], v[2], v[1]])]
P += [(28, ('D1', 'D2'), 4, 62), (36, ('F1', 'F2', 'C3', 'F3', 'A3'), 3, 84), (72, ('F1', 'F2', 'C3', 'F3', 'A3', 'C4'), 6, 100), (76, ('F1', 'F2', 'D4', 'F4', 'Bb4'), 4, 58), (77, 'C5', 2, 46), (78, 'F5', 2, 48), (79, 'A5', 1.5, 46), (80, ('F1', 'F2', 'C3', 'A3', 'F4'), 4, 56), (81, 'C6', 3, 40), (81.6, 'F6', 2.4, 34)]
piano = inroom(fx(orch(P, 0, 'piano', gain=0.6, cc=[(i * 4 + d, 64, v) for i in range(21) for d, v in ((0.02, 100), (3.94, 0))]), HighpassFilter(60), PeakFilter(2600, 2, 0.8), Compressor(-24, 2.2, 8, 160)), 0.28, seconds=2.4, bright=5200, name='hall')
gl = lambda b, notes, v=66: [(b + j * 0.055, q, 1.6, v + j) for j, q in enumerate(notes)]
UPF = ['C4', 'F4', 'G4', 'A4', 'C5', 'F5', 'G5', 'A5', 'C6', 'F6', 'G6', 'A6']
harp = inroom(orch(gl(7.3, UPF, 58) + gl(35.3, UPF, 60) + gl(71.3, UPF, 66) + gl(65.0, ['D5', 'F5', 'A5', 'C6', 'D6', 'F6', 'A6', 'C7'], 50), 46, 'harp', gain=0.6), 0.4, seconds=2.6, bright=7000, name='hall')
choir = inroom(fx(orch([(8, ['F4', 'A4', 'C5'], 4, 58), (12, ['E4', 'G4', 'C5'], 4, 54), (36, ['F4', 'A4', 'C5'], 4, 66), (40, ['E4', 'G4', 'C5'], 4, 66), (44, ['D4', 'F4', 'A4'], 4, 66), (48, ['D4', 'F4', 'Bb4'], 4, 60), (72, ['F4', 'A4', 'C5', 'F5'], 4, 74), (76, ['F4', 'Bb4', 'D5'], 4, 58), (80, ['F4', 'A4', 'C5'], 4, 48)], 52, 'choir', gain=0.5, loose=0.02), HighpassFilter(200), LowpassFilter(6000)), 0.6, seconds=3.2, bright=5200, name='choir')

# ───────── drums ─────────
D, dr, kk = [], Tape(LONG), Tape(LONG); beats = []
def K(t, g=0): kk.put(kick(44, 120, 0.50, 0.35), t, -4 + g); beats.append(t)
for i, f in enumerate(FULL):
    b = i * 4; T = bar(i)
    if f >= 2:
        for q, v in ((0, 118), (1.5, 88), (2.75, 74), (3.5, 82)): D.append((b + q, 'C3', 0.6, v if f == 3 else v - 14))
        for q in ((0, 1.5, 2.75) if f == 3 else (0, 1.5)): K(T + q * B, 0 if q == 0 else -2.5)
        dr.put(clap(f'c{i}', 5600, 0.36), T + 2 * B, -5.5 if f == 3 else -9); dr.put(snap(f's{i}'), T + 2 * B + 0.003, -9)
        for j in range(16): dr.put(shaker(f'sh{i}{j}', hard=1.3 if j % 4 == 2 else 0.9), T + j * B / 4 + r.normal(0, 0.003), (-10 if j % 4 == 2 else -13 if j % 2 == 0 else -17) + (1.5 if f == 3 else 0) + r.normal(0, 0.7), 0.4)
        if f == 3: [dr.put(hat(f'h{i}{j}', open_=j % 2 == 1), T + (j / 2 + 0.25) * B, -17 + r.normal(0, 0.8), -0.35) for j in range(8)]
    elif f == 1:
        K(T, -5); K(T + 2.5 * B, -8)
        for j in range(8): dr.put(shaker(f'sh{i}{j}', hard=1.2 if j % 2 else 0.9), T + j * B / 2 + r.normal(0, 0.004), (-12 if j % 2 else -16) + r.normal(0, 0.7), 0.35)
        for q in (1, 3): dr.put(snap(f's{i}{q}'), T + q * B + 0.004, -12, 0.12)
fill = lambda b, n, a, z, q='C3': [D.append((b + j / 4, q if j % 3 else 'G2', 0.3, a + (z - a) * j / max(1, n - 1))) for j in range(n)]
fill(6, 8, 50, 110); fill(15, 4, 70, 96); fill(34, 8, 48, 116); fill(47, 4, 80, 108); fill(55, 4, 60, 84); fill(66, 8, 60, 100, 'D3'); fill(69, 12, 44, 118); D += [(28, 'C3', 1, 104), (72, 'C3', 1, 124), (72.02, 'G2', 1, 120), (76, 'C3', 1, 86), (80, 'C3', 1, 66)]
taiko = inroom(fx(orch(D, 116, 'taiko', gain=0.75, loose=0.005), LowpassFilter(6500), Compressor(-16, 2.2, 5, 90)), 0.28, seconds=1.8, bright=4200, name='stage'); timp = inroom(orch([(8, 'F2', 2, 104), (36, 'F2', 2, 110), (40, 'E2', 1, 82), (44, 'D2', 1, 86), (48, 'Bb2', 1, 84), (72, 'F2', 3, 120), (76, 'F2', 2, 72)] + [(6 + j / 8, 'C3', 0.2, 40 + j * 4) for j in range(16)] + [(34 + j / 8, 'C3', 0.2, 42 + j * 4.4) for j in range(16)] + [(70 + j / 8, 'C3', 0.2, 42 + j * 4.6) for j in range(16)], 47, 'timp', gain=0.75, loose=0.004), 0.3, seconds=2.0, bright=3600, name='stage')
drums = inroom(fx(dr.a, HighpassFilter(170)), 0.16, seconds=1.1, bright=7000, name='room') + fx(kk.a, LowpassFilter(6000))

# ───────── the low end, and a warm bed under it all ─────────
low, bed = Tape(LONG), Tape(LONG)
for i, k in enumerate(SONG):
    root, v = CH[k]; T = bar(i); f = FULL[i]; q = m(root); q = q + 12 if q < 29 else q
    if f >= 2: [low.put(sub(q, l * B, 0.008, 0.06), T + t_ * B, -7) for t_, l in ((0, 1.35), (1.5, 1.1), (2.75, 0.6), (3.5, 0.45))]
    elif f in (0, 1) and i > 0: low.put(sub(q, 3.7 * B, 0.03, 0.5, 0.15), T, -10)
    if f >= 0: bed.put(pad([v[0], v[1], v[2]] + ([up(v[1])] if f == 3 else []), BAR, 0.5 if i else 1.2, 1.2, {0: 800, 1: 900, 2: 1500, 3: 2300}[f], 0.5 if i in (1, 8, 17) else 0.1, name=f'bed{i}'), T - (0.1 if i else 0), {0: -9, 1: -9, 2: -7, 3: -5}[f])
bed_ = inroom(fx(bed.a, HighpassFilter(170), Chorus(0.35, 0.18, 9, 0.0, 0.3)), 0.35, seconds=3.2, bright=5000, name='bed')
# after the plasterer: a low note and nothing else
dk = Tape(LONG); n = int(at(3.4) * SR); u = np.arange(n) / n; g = sum(saw(hz('D1') * d, n, p) for d, p in ((0.996, 0), (1.004, 0.4), (2.005, 0.2))) / 3; g = sweep(g, 120 + 260 * u ** 2, 0.25) * curve(n, (0, 0), (0.02, 1), (at(2.6), 0.8), (at(3.4), 0)); dk.put(np.stack([g, np.roll(g, 600)]), at(Z.CHASE), -5); [dk.put(sub('D1', 0.9, 0.006, 0.5, 0.5), at(Z.CHASE + 0.02) + j * B * 1.0, -6 - j) for j in range(4)]

music = strings * db(0.5) + horns * db(-1.0) + violins * db(-3.0) + piano * db(1.0) + harp * db(-3) + choir * db(-5) + taiko * db(-1.0) + timp * db(-3) + pump(bed_, beats, 0.3, 0.24) * db(-1) + pump(low.a, beats, 0.4, 0.16) * db(-3) + drums * db(-2.0) + dk.a
t = np.arange(music.shape[1]) / SR / C.slow; music *= np.interp(t, [0, 0.15, Z.CHASE - 0.10, Z.CHASE - 0.02, Z.CHASE + 0.02, 58.2, 59.95], [0, 1, 1, 0.05, 1, 1, 0]) ** 1.2

# ───────── the ground, the street, the houses, the screen ─────────
E = Scenes(Z.LONG, C); sparkle, plink = fxkit(E)
E.put(air(at(7.5), 'field', 160, 1300) * curve(int(at(7.5) * SR), (0, 0.4), (0.5, 1), (at(5), 0.8), (at(7.5), 0)), 0, -7, whole=True)
for i, (t_, q, w) in enumerate(((0.15, 'wren', -0.6), (1.35, 'robin', 0.5), (2.6, 'dunnock', -0.3), (6.4, 'finch', 0.55), (8.3, 'wren2', -0.5))): E.put(inroom(bird(q), 0.16, seconds=1.2, bright=3400, name='open'), t_, -22 - (2 if i > 2 else 0), w)
E.put(current(at(3.2), name='plan'), 0.0, -7, whole=True); [plink(0.12 + i * 0.27, ('C5', 'F5', 'G5', 'A5', 'C6', 'F6', 'G6', 'A6')[i], -21, (-1) ** i * 0.5) for i in range(8)]
E.put(riser(at(2.7), 130, 6800, 'rise', 'F2'), 3.0, -7, whole=True); E.put(laying(at(2.7), 'street', 210), 3.12, -9, whole=True); E.put(whoosh(at(3.2), 0.5, 160, 4600, 'rise', 1), 3.0, -6, whole=True); E.put(boom(3.6, 40, 'up', 0.9), when(2), -3); E.put(current(at(1.8), name='rise'), when(2) - 0.1, -3, whole=True); sparkle(when(2) + 0.02, ('C6', 'F6', 'A6', 'C7', 'F7'), -15)
for i, t_ in enumerate(Z.PLOTS_): E.put(click('tap', f'pl{i}'), t_, -9, -0.5 + i / 7); plink(t_, up('F4', (0, 2, 4, 7, 9, 12, 14, 16)[i]), -13, -0.5 + i / 7)
E.put(current(at(1.0), name='road'), Z.ROADS, -4, whole=True); E.put(whoosh(at(0.95), 0.6, 300, 6200, 'road', 1), Z.ROADS - 0.05, -11, whole=True)
for i, t_ in enumerate(Z.LAMPS): E.put(inroom(click('switch', f'la{i}'), 0.3, seconds=0.8, name='far'), t_ - 0.02, -7, -0.4 + 0.16 * i); sparkle(t_, (up('C6', (0, 2, 5, 7, 9, 12)[i]),), -13, 0.2 * (-1) ** i)
for i, (t_, w, g) in enumerate(((Z.WALK, 1, -7), (Z.TOP, -1, -7), (Z.PROGRESS, 1, -8), (Z.EXPLAIN, -1, -8), (Z.HAND, 1, -9), (Z.CLOSE, -1, -8))): E.put(whoosh(0.9, 0.52, 240, 6000, f'cut{i}', w), t_ - 0.45, g - 0.5)
for i in range(8): E.put(inroom(step(f'st{i}', 1.0 if i < 2 else 0.7), 0.12 if i < 2 else 0.24, seconds=0.7, bright=3200, name='box'), 10.75 + i * 0.44, -12 + (i % 2), -0.12 if i % 2 else 0.12)
E.put(whoosh(0.8, 0.5, 200, 2600, 'door', 1), 11.35, -13)
for i in range(5): plink(Z.SOCKET + i * 0.05, up('A5', (0, 3, 5, 7, 10)[i]), -14, -0.3 + 0.12 * i)
E.put(click('switch', 'sw'), Z.SWITCH - 0.02, -8); plink(Z.SWITCH, 'C6', -13); plink(Z.SWITCH + 0.05, 'F6', -14)
for i in range(3): sparkle(Z.LIGHT + i * 0.05, (('F6', 'A6', 'C7')[i],), -13)
E.put(current(at(1.3), name='cables'), Z.CABLES[0], 0.0, whole=True); E.put(riser(at(0.8), 400, 6200, 'cables', 'F3'), Z.CABLES[0], -16, whole=True)
E.put(click('tap', 'take'), Z.TAP, -4); plink(Z.TAP, 'C6', -14); E.put(whoosh(at(0.9), 0.5, 300, 2600, 'slide', -1), Z.HOLD - 0.02, -13, whole=True); E.put(inroom(click('switch', 'put'), 0.15, seconds=0.5, name='box'), Z.DROP - 0.02, -3); sparkle(Z.FREE, ('F6', 'A6', 'C7', 'F7'), -11); E.put(inroom(tick_up('A5', 0.6, 'C6'), 0.3, seconds=1.4, name='sp'), Z.FREE, -10)
for i, (t_, g) in enumerate(zip([Z.CHASE + 0.02, Z.CHASE + 0.74, Z.CHASE + 1.45], (1.0, -1.0, 0.0))): E.put(inroom(chisel(f'hit{i}'), 0.34, seconds=1.3, bright=5200, name='bare', low=1.2), t_, g, 0.25)
E.put(dust(4.6, 'fall'), Z.CHASE + 0.1, -3, 0.3); E.put(boom(2.4, 36, 'wall', 0.7), Z.CHASE + 0.02, -5); E.put(riser(at(1.5), 160, 6000, 'back', 'C3'), Z.TOP - 1.42, -13, whole=True)
# from above: cables, lights, ticks, certificates
E.put(current(at(1.3), name='first'), Z.FIRST, 0.0, whole=True); [E.put(inroom(filt(click('breaker', f'ff{i}'), 70, 1500), 0.12, seconds=0.5, bright=1500, name='box'), Z.FIRST + i * 0.05, -13, -0.5 + i / 7) for i in range(8)]
for i in range(8): E.put(filt(click('switch', f'sf{i}'), 120, 2400), Z.SECOND + 0.10 + i * 0.05, -11, -0.5 + i / 7); plink(Z.SECOND + 0.12 + i * 0.05, up('C5', (0, 5, 7, 9, 12, 17, 19, 21)[i]), -14, -0.5 + i / 7)
for i in range(8): E.put(bell(up('A5', (0, 0, 3, 3, 5, 5, 8, 8)[i]), 0.4, 0.3), Z.TESTED + i * 0.045, -17, -0.5 + i / 7)
E.put(inroom(tick_up('C6', 0.6, 'F6'), 0.3, seconds=1.4, name='sp'), Z.TESTED + 0.05, -10)
for i in range(8): E.put(stamp(f'sg{i}'), Z.SIGNED + 0.05 + i * 0.04, -9 + (3 if i == 7 else 0), -0.5 + i / 7)
# how far every plot has got
for i in range(8): E.put(click('key', f'bar{i}'), 30.66 + i * 0.045, -8, -0.3 + i * 0.09); plink(30.70 + i * 0.045, up('F4', (0, 4, 7, 9, 12, 16, 19, 21)[i]), -16, -0.3 + i * 0.09)
[E.put(click('tap', f'pg{i}'), t_, -5, 0.2) for i, t_ in enumerate(taps('site-progress', Z.PAGE))]; plink(taps('site-progress', Z.PAGE)[0] + 0.05, 'C6', -14)
# point, say, send
SENT = said('site', 'd7', VOICE['d7'])[13]
for i, t_ in enumerate(taps('site-explain', Z.SAY)): E.put(click('tap', f'ex{i}'), t_, -4, 0.15)
q0, q1 = film_time(Z.SAY, [106, 160]); k_ = int((q1 - q0) / 0.052); [E.put(click('key', f'ty{k}'), q0 + (q1 - q0) * k / k_, -11 + rnd(k).normal(0, 1), 0.3) for k in range(k_)]
E.put(whoosh(0.5, 0.5, 700, 5600, 'sheet', 1), 36.45, -15); E.put(whoosh(0.55, 0.35, 900, 8000, 'sent', 1), 39.12, -8); E.put(inroom(tick_up('F5', 0.7, 'C6'), 0.3, seconds=1.4, name='sp'), SENT + 0.28, -8); sparkle(SENT + 0.36, ('F6', 'A6', 'C7'), -15)
# handed over
for i, t_ in enumerate(Z.SHEETS): E.put(whoosh(0.7, 0.45, 320, 4600, f'card{i}', -1), t_ - 0.12, -9); E.put(filt(whoosh(0.35, 0.4, 1500, 9000, f'leaf{i}', -1), 1500), t_ + 0.2, -13); plink(t_ + 0.45, ('F5', 'A5', 'C6')[i], -14)
E.put(whoosh(0.8, 0.6, 260, 4200, 'three', 1), Z.ABREAST[0] + 0.02, -12)
for i, t_ in enumerate(Z.EIGHT): E.put(click('switch', f'ei{i}'), t_ - 0.02, -7, -0.6 + 1.2 * i / 7); plink(t_, up('F5', (0, 2, 4, 7, 9, 12, 14, 16)[i]), -8, -0.6 + 1.2 * i / 7); sparkle(t_, (up('F6', (0, 2, 4, 7, 9, 12, 14, 16)[i]),), -18)
# once on the screen; and then for real
E.put(current(at(2.0), name='drawn'), Z.DRAWN[0], -2, whole=True); [plink(Z.DRAWN[0] + i * 0.21, up('F5', (0, 4, 7, 9, 12, 16, 19, 21)[i]), -17, (-1) ** i * 0.5) for i in range(8)]
E.put(riser(at(1.5), 150, 7200, 'again', 'C3'), Z.BUILT[0] - 0.02, -7, whole=True); E.put(laying(at(1.45), 'again', 150), Z.BUILT[0] + 0.03, -8, whole=True); E.put(whoosh(at(1.7), 0.6, 180, 5200, 'again', -1), Z.BUILT[0], -6, whole=True); E.put(boom(3.8, 40, 'end', 1.0), when(18), -2); E.put(current(at(1.6), name='end'), when(18), -3, whole=True); sparkle(when(18) + 0.02, ('C6', 'F6', 'A6', 'C7', 'F7'), -13)
E.put(whoosh(at(1.0), 0.8, 300, 6500, 'mark', 1), Z.END_ - 0.35, -12, whole=True); E.put(current(at(0.9), name='mark'), Z.END_ + 0.1, -8, whole=True); sparkle(Z.END_ + 0.55, ('F6', 'C7', 'F7', 'A7'), -14)
fxs = E.a

# ───────── together ─────────
V = speak('site', Tape(LONG), VOICE, C)
MG, FG = -5.0, -3.0
# the music comes up where nobody is speaking
LIFT = [(at(a), v) for a, v in ((0, 1), (0.4, 1), (0.65, 0), (4.8, 0), (5.3, 2.5), (6.1, 2.5), (6.4, 0), (9.9, 0), (10.25, 2.5), (11.2, 2.5), (11.5, 0), (24.5, 0), (24.95, 2.5), (25.3, 2.5), (25.55, 0), (51.05, 0), (51.4, 3), (52.4, 3), (52.68, 0), (55.7, 0), (56.3, 3), (Z.LONG, 3))]
music = music * 10 ** (curve(music.shape[1], *LIFT) / 20)
mix = clear(duck(music * db(MG), V.a, -7.5, release=0.36) + duck(fxs * db(FG), V.a, -2.0), V.a) + V.a
if __name__ == '__main__':
    os.makedirs(f'{S}/sound', exist_ok=True); out = master(mix, -14.8); save(f'{S}/sound/site.wav', out); save(f'{S}/sound/site-music.wav', music * db(MG)); save(f'{S}/sound/site-fx.wav', fxs * db(FG)); save(f'{S}/sound/site-voice.wav', V.a)
    print('loud', round(loud(out), 2), 'peak', round(20 * math.log10(np.abs(out).max()), 2), 'voice', round(loud(V.a), 1), 'music', round(loud(music * db(MG)), 1), 'fx', round(loud(fxs * db(FG)), 1))
    for n_, x in (('strings', strings), ('horns', horns), ('violins', violins), ('piano', piano), ('harp', harp), ('choir', choir), ('taiko', taiko), ('timp', timp), ('bed', bed_), ('low', low.a), ('drums', drums)): print(n_, round(loud(x), 1), end=' · ')
    print()

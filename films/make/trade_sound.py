# The electricians' film, to listen to: six switches, one at a time; then one, and everything runs. 120 beats a minute.
from snd import *
import trade_said as Z
LONG = Z.LONG; BPM = 120; B = 0.5; BAR = 2.0; T0 = 1.0
VOICE = Z.VOICE; S_ = json.load(open(f'{S}/say/trade/words.json')); at = lambda i, n: VOICE[i] + S_[i][n][0]
bar = lambda i: T0 + i * BAR
CH = dict(Am=('A1', ['A3', 'C4', 'E4', 'G4']), F=('F1', ['A3', 'C4', 'F4', 'G4']), C=('C2', ['G3', 'C4', 'D4', 'E4']), G=('G1', ['G3', 'B3', 'D4', 'E4']), Dm=('D2', ['A3', 'C4', 'D4', 'F4']), Em=('E1', ['G3', 'B3', 'D4', 'E4']), Fg=('F1', ['A3', 'C4', 'F4', 'G4']))
SONG = {**dict(zip(range(0, 4), ['Am'] * 4)), **dict(zip(range(4, 11), ['Am', 'F', 'C', 'G', 'Am', 'F', 'C'])), 11: 'F', 12: 'G', 13: 'Am', 14: 'F', 15: 'C', 16: 'Dm', 17: 'Em', 18: 'F', 19: 'Am', 20: 'F', 21: 'C', 22: 'G', 23: 'Am', 24: 'F', 25: 'Dm', 26: 'F', 27: 'C', 28: 'C', 29: 'C'}
up = lambda q, k=12: m(q) + k
# how much is going on, bar by bar: 0 waiting, 1 held back, 2 going, 3 everything
FULL = {**{i: 0 for i in range(4)}, 4: 3, 5: 2, 6: 2, 7: 2, 8: 2, 9: 2, 10: 3, 11: 1, 12: 1, 13: 2, 14: 2, 15: 2, 16: 1, 17: 1, 18: 2, 19: 2, 20: 3, 21: 2, 22: 2, 23: 3, 24: 3, 25: 1, 26: 2, 27: 1, 28: 0, 29: 0}
r = rnd('trade')

# ───────── drums ─────────
kk, dr, tops = Tape(LONG), Tape(LONG), Tape(LONG); beats = []
def K(t, g=0): kk.put(kick(48, 165, 0.36, 0.55), t, -3.5 + g); beats.append(t)
for i in range(4, 28):
    b, f = bar(i), FULL[i]
    if i == 27: K(b, 1); continue
    ks = [0, 1, 2, 3] if f >= 2 else [0]
    if i in (15, 24): ks = [0, 1, 2]
    if i == 18: ks = [0, 1, 2, 3]
    if i == 26: ks = [0, 1, 2, 2.5, 3, 3.25, 3.5, 3.75]
    for k in ks: K(b + k * B, -1.5 if i == 26 and k % 1 else 0)
    if f == 2 and i % 2: K(b + 3.75 * B, -6)
    if f >= 2:
        for k in (1, 3): dr.put(clap(f'c{i}{k}', 7200, 0.30), b + k * B, -7.5); dr.put(snap(f's{i}{k}'), b + k * B + 0.003, -10, 0.15)
    if f >= 2:
        for k in range(16):
            v = (-15, -20, -13, -19)[k % 4] + (2 if f == 3 else 0) + r.normal(0, 0.9); tops.put(hat(f'h{i}{k}', 0.055), b + k * B / 4 + r.normal(0, 0.0025), v, -0.28 + 0.1 * (k % 3))
        for k in range(4): tops.put(hat(f'o{i}{k}', open_=True, lo=6500), b + (k + 0.5) * B, -14.5 + (2 if f == 3 else 0), 0.25)
    elif f == 1 and i != 27:
        for k in range(8): tops.put(shaker(f'q{i}{k}', hard=1.3), b + k * B / 2 + r.normal(0, 0.003), -15 - (3 if k % 2 == 0 else 0), 0.3)
        dr.put(snap(f'sl{i}'), b + 2 * B, -11, 0.1)
    for k in range(16):
        if f >= 2 and k % 4 != 0: tops.put(shaker(f'sh{i}{k}', 0.09, 1.6), b + k * B / 4 + r.normal(0, 0.002), -19 + (2 if k % 2 == 0 else 0), 0.45 if k % 2 else -0.45)
def toms(t, n, g=-9): [dr.put(filt(kick(82 - 7 * k, 60, 0.26, 0.2, f'tom{t}{k}'), 60, 4000), t + k * B / 4, g + k * 0.8, -0.5 + k / max(1, n - 1)) for k in range(n)]
def roll(t0, t1, g0=-24, g1=-9):
    n = int(round((t1 - t0) / (B / 4)))
    for k in range(n * (2 if t1 - t0 > 0.9 else 1)):
        q = t0 + k * (t1 - t0) / (n * (2 if t1 - t0 > 0.9 else 1)); u = (q - t0) / (t1 - t0); dr.put(filt(clap(f'r{t0}{k}', 8000, 0.12), 900), q, g0 + (g1 - g0) * u, 0.3 * math.sin(k))
toms(bar(7) + 3 * B, 4, -12); toms(bar(15) + 3 * B, 4, -8); roll(31.9, 32.5, -22, -13); roll(36.0, 37.0, -26, -12); toms(bar(20) + 3 * B, 4, -11); roll(bar(26) + 1.0, 55.0, -24, -10)
drums = inroom(fx(dr.a, HighpassFilter(150)), 0.14, seconds=0.9, bright=7600, name='room'); tops_ = inroom(fx(tops.a, HighpassFilter(4200)), 0.08, seconds=0.7, bright=9000, name='room2')

# ───────── the low end ─────────
low, mid = Tape(LONG), Tape(LONG)
def reese(q, seconds, cut=520, name=0):
    n = int(seconds * SR); f = hz(q); x = sum(saw(f * d, n, p) for d, p in ((0.994, 0.1), (1.0, 0.5), (1.0065, 0.83))) / 3; e = curve(n, (0, 0), (0.004, 1), (seconds - 0.03, 0.8), (seconds, 0)); c = cut * (0.55 + 1.5 * np.exp(-np.arange(n) / SR / 0.075)); return np.tanh(sweep(x, c, 0.35) * 1.8) * e * 0.5
for i in range(4, 28):
    b, f = bar(i), FULL[i]; root = CH[SONG[i]][0]; q = m(root)
    if i == 27: low.put(sub(q, 3.2, 0.01, 1.6), b, -5); continue
    if f >= 2:
        for k in range(16):
            if k % 4 == 0: continue
            n = q + (12 if k in (3, 11) else 7 if k == 14 and i % 2 else 0); low.put(sub(n, B / 4 * 0.92, 0.004, 0.02, 0.35), b + k * B / 4, -6.5); mid.put(reese(n + 12, B / 4 * 0.9, 620 if f == 2 else 1000), b + k * B / 4, -12)
    else: low.put(sub(q, BAR * 0.94, 0.02, 0.2), b, -8); mid.put(reese(q + 12, BAR * 0.94, 300), b, -17)
bass = pump(low.a, beats, 0.75, 0.13) + fx(pump(mid.a, beats, 0.7, 0.15), HighpassFilter(95), LowpassFilter(5200))

# ───────── chords, wide, breathing with the drum ─────────
ch = Tape(LONG)
for i in range(4, 28):
    b, f = bar(i), FULL[i]; v = CH[SONG[i]][1]; cut = {1: 850, 2: 1500, 3: 3000}[max(1, f)]
    if i == 27: ch.put(pad([up('C3', 0), 'G3', 'D4', 'E4', 'G4', 'C5'], 4.6, 0.01, 1.4, 2600, -0.5, name='last'), b, -3.5); continue
    ch.put(pad([v[0], v[1], v[2], v[3], up(v[1])], BAR, 0.02 if f == 3 else 0.10, 0.25, cut, 0.5 if i in (12, 17, 25, 26) else 0.1, voices=7, spread=0.009, name=f'ch{i}'), b, -6.5 + (1.5 if f == 3 else 0))
chords = inroom(fx(pump(ch.a, beats, 0.72, 0.30), HighpassFilter(210), Chorus(0.6, 0.2, 7, 0.0, 0.25)), 0.22, seconds=2.0, bright=6500, name='plate')

# ───────── the line that runs, like the current ─────────
ar = Tape(LONG); PAT = [0, 2, 1, 3, 2, 4, 1, 3, 0, 2, 4, 3, 1, 5, 2, 4]
for i in range(4, 30):
    b, f = bar(i), FULL[i]; v = [m(q) for q in CH[SONG[i]][1]]; row = [v[0], v[1], v[2], v[3], v[0] + 12, v[1] + 12]
    if i == 29: continue
    for k in range(16):
        if f == 1 and k % 2 and i != 26: continue
        if i == 28 and k > 11: continue
        open_ = {0: 1500, 1: 1700, 2: 2700, 3: 4600}[f] * (0.8 + 0.4 * math.sin(2 * math.pi * ((i * 16 + k) / 96))); t_ = b + k * B / 4
        ar.put(pluck(row[PAT[k]] + 12, 0.30, open_, 1.0, 0.085, 0.42), t_ + r.normal(0, 0.0015), -11.5 + (1.5 if k % 4 == 0 else -1.5 if k % 2 else 0) - (0 if f >= 2 else 1.5) - (6 * k / 16 if i == 28 else 0) + r.normal(0, 0.5), 0.6 * math.sin(k * 1.9 + i))
arp = inroom(fx(pump(ar.a, beats, 0.35, 0.16), HighpassFilter(320), Delay(B * 0.75, 0.34, 0.26)), 0.16, seconds=1.7, bright=7600, name='plate')

# ───────── the tune: four bars, on the big moments ─────────
ld = Tape(LONG)
def lead(q, seconds, name=0):
    n = int(seconds * SR); t = np.arange(n) / SR; f = hz(q) * (1 + 0.004 * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - 0.18) / 0.3, 0, 1)); x = saw(f * 1.004, n, 0.2) + saw(f * 0.996, n, 0.7) + 0.6 * np.sign(np.sin(2 * np.pi * np.cumsum(f * 0.5) / SR)); e = curve(n, (0, 0), (0.006, 1), (0.09, 0.72), (max(0.1, seconds - 0.07), 0.62), (seconds, 0)); return sweep(x, 700 + 3400 * np.exp(-t / 0.22), 0.3) * e * 0.26
TUNE = [(0, 'E5', 0.7), (0.75, 'E5', 0.45), (1.5, 'D5', 0.45), (2, 'C5', 0.45), (2.5, 'D5', 0.45), (3, 'E5', 0.95), (4, 'A4', 1.4), (5.5, 'C5', 0.45), (6, 'D5', 0.95), (7, 'C5', 0.9), (8, 'G4', 1.4), (9.5, 'C5', 0.45), (10, 'E5', 0.95), (11, 'D5', 0.9), (12, 'B4', 1.9), (14, 'D5', 0.9), (15, 'G5', 0.9)]
def tune(i, g, first=0, last=99, o=0): [ld.put(lead(up(n, o), l * B), bar(i) + (t - first) * B, g, 0.0) for t, n, l in TUNE if first <= t < last]
tune(4, -8.5, 0, 4); tune(7, -14, 12, 16); tune(10, -10.5, 8, 12); tune(20, -11, 4, 8); tune(23, -10, 0, 8)
leads = inroom(fx(pump(ld.a, beats, 0.25, 0.14), HighpassFilter(260), Delay(B * 0.75, 0.3, 0.24), Delay(B * 1.5, 0.2, 0.12)), 0.22, seconds=2.0, bright=7000, name='plate')

# ───────── before the switch goes over: waiting ─────────
wt = Tape(LONG); n = int(9.0 * SR); t = np.arange(n) / SR
drone = sum(saw(hz('A1') * d, n, p) for d, p in ((0.997, 0), (1.003, 0.4), (2.003, 0.2))) / 3; wt.put(np.stack([sweep(drone, 130 + 330 * (t / 9) ** 1.6 + 1500 * np.clip((t - 6.2) / 2.6, 0, 1) ** 3, 0.3), sweep(np.roll(drone, 700), 130 + 330 * (t / 9) ** 1.6 + 1500 * np.clip((t - 6.2) / 2.6, 0, 1) ** 3, 0.3)]) * curve(n, (0, 0), (0.5, 0.75), (6, 0.85), (8.72, 1.25), (8.80, 0), (9, 0)), 0, -9)
for k in range(int((8.72 - 1.0) / (B / 2))): q = 1.0 + k * B / 2; wt.put(filt(click('key', f'tk{k}'), 2600), q, -17 + 5 * (q / 9) - (3 if k % 2 else 0), 0.35 if k % 2 else -0.35)
for k in range(4): b_ = 1.0 + 2 * k; wt.put(sub('A1', 0.5, 0.006, 0.3, 0.4), b_, -11 + k * 0.7); wt.put(sub('A1', 0.35, 0.006, 0.25, 0.4), b_ + 0.75, -15 + k * 0.7)
NOTES = ('A3', 'C4', 'E4', 'G4', 'B4', 'D5')
def chime(t_, q, g=0.0, w=0.0): x = Tape(1.4); x.put(pluck(q, 0.9, 4200, 1.0, 0.24, 0.35), 0, -4); x.put(bell(up(q), 1.2, 0.7), 0, -13); x.put(pluck(up(q, -12), 0.7, 1800, 1.0, 0.2, 0.2), 0, -7); return wt.put(inroom(fx(x.a, Delay(B * 0.75, 0.3, 0.25)), 0.4, seconds=2.4, bright=7000, name='hall'), t_, g, w)
for i, (t_, q) in enumerate(zip(Z.CLICKS, NOTES)): chime(t_, q, -3.5 + i * 0.35)
roll(7.9, 8.72, -30, -12)
for i, (t_, q) in enumerate(zip(Z.SIX, ('F4', 'A4', 'C5', 'E5', 'G5', 'B5'))): chime(t_, q, -5 + i * 0.5)
for q, d in (('C5', 0), ('E5', 0.05), ('G5', 0.10), ('C6', 0.15), ('D6', 0.2)): chime(55.0 + d, q, -7)
music = (fx(kk.a, LowpassFilter(9000)) * db(-0.5) + drums * db(-1.0) + tops_ * db(-1) + bass * db(-2.0) + chords * db(1.0) + arp * db(1.5) + leads * db(0.0) + wt.a * db(0.5))
t = np.arange(music.shape[1]) / SR; shut = np.interp(t, [0, 22.6, 23.0, 24.2, 25.1, 32.4, 32.6, 34.8, 37.0, 49.8, 50.1, 51.0, 51.6, 99], [0, 0, 0.9, 0.8, 0, 0, 1, 0.9, 0, 0, 0.9, 0.8, 0, 0]); music = music * (1 - 0.8 * shut) + filt(music, None, 900) * 0.8 * shut
music *= np.interp(t, [0, 0.02, 8.74, 8.80, 8.985, 9.0, 59.0, 60.9], [0, 1, 1, 0.12, 0.12, 1, 1, 0]) ** 1.2

# ───────── switches, screens and paper ─────────
E = Tape(LONG)
def film_time(clip, keys, frames): return [float(np.interp(f, [k[1] for k in keys], [k[0] for k in keys])) for f in frames if keys[0][1] <= f <= keys[-1][1]]
def clipj(c): return json.load(open(f'{S}/clips/{c}/clip.json'))
def taps(clip, keys): return film_time(clip, keys, [q[0] for q in clipj(clip)['taps']])
def mark(clip, keys, *names): j = clipj(clip)['marks']; return [film_time(clip, keys, [j[q]])[0] for q in names]
def sparkle(t_, qs, g, w=0.5): [E.put(inroom(bell(q, 1.4, 0.8), 0.45, seconds=1.6, bright=9000, name='sp'), t_ + i * 0.05, g - i * 0.4, w * (-1) ** i * (0.3 + 0.12 * i)) for i, q in enumerate(qs)]
def plink(t_, q, g=-14, w=0.0): E.put(inroom(pluck(q, 0.35, 5200, 1.0, 0.09, 0.3), 0.25, seconds=1.0, bright=8000, name='sp2'), t_, g, w)
E.put(air(9.2, 'cupboard', 90, 700) * curve(int(9.2 * SR), (0, 0.6), (8.8, 1), (9.0, 0)), 0, -9); nn = int(9 * SR); E.put(hum(np.interp(np.arange(nn) / SR, [0, 1, 8.7, 8.8], [0.10, 0.16, 0.34, 0]), 50), 0, -20)
for i, t_ in enumerate(Z.CLICKS): E.put(inroom(click('breaker', f'b{i}'), 0.16, seconds=0.6, bright=5200, name='box'), t_ - 0.034, -1.0, -0.2 + 0.07 * i)
E.put(riser(2.5, 180, 7800, 'up', 'A2'), 6.24, -9); E.put(inroom(click('main'), 0.25, seconds=1.0, bright=5200, name='box'), 9.0 - 0.056, 3.0); E.put(boom(3.4, 41, 'main', 1.0), 9.0, -2.5); E.put(current(2.0, name='surge'), 9.02, 0.5); sparkle(9.05, ('A5', 'E6', 'A6', 'C7', 'E7'), -15); E.put(whoosh(1.6, 0.25, 500, 9000, 'surge', 1), 9.0, -10)
for i, (t_, w) in enumerate(((9.62, 1), (11.0, -1), (16.05, 1), (22.85, -1), (26.45, 1), (32.55, -1), (38.1, 1), (43.0, -1), (45.85, 1), (49.85, -1), (52.85, 1))): E.put(whoosh(0.72, 0.52, 260, 6400, f'cut{i}', w), t_ - 0.375, -7.5)
# drawing
for i, t_ in enumerate(mark('trade-draw', Z.DRAW, 'rliving', 'rhall', 'rkitchen', 'roffice', 'rwc', 'rutility')): E.put(click('tap', f'd{i}'), t_, -8); plink(t_, ('E5', 'G5', 'A5', 'C6', 'D6', 'E6')[i], -16, -0.2 + 0.08 * i)
E.put(whoosh(0.5, 0.5, 900, 5600, 'paper', 1), 12.2, -15); sparkle(mark('trade-draw', Z.DRAW, 'wires')[0], ('C6', 'E6', 'G6', 'B6'), -17)
# the socket, and its cable
E.put(click('switch', 'sock'), Z.TAP - 0.02, -3); plink(Z.TAP, 'A5', -11); E.put(current(Z.RUN[1] - Z.RUN[0] + 0.25, name='cable'), Z.RUN[0], 0.0); E.put(riser(Z.RUN[1] - Z.RUN[0], 400, 5000, 'cable', 'A3'), Z.RUN[0], -19); E.put(inroom(click('breaker', 'home'), 0.2, seconds=0.6, name='box'), Z.RUN[1] - 0.034, -6); sparkle(Z.RUN[1], ('A5', 'C6', 'E6', 'A6'), -12)
for i in range(3): E.put(click('switch', f'rmc{i}'), at('e4b', i) - 0.02, -9); plink(at('e4b', i), ('G5', 'C6', 'E6')[i], -12)
# on foot
for i in range(7): E.put(inroom(step(f'st{i}'), 0.16, seconds=0.5, bright=3000, name='box'), 22.95 + i * 0.5, -10 + (i % 2), -0.12 if i % 2 else 0.12)
fl = at('e5', 5) - 0.05; E.put(riser(0.6, 300, 5200, 'floor'), fl - 0.55, -15); E.put(whoosh(1.2, 0.3, 200, 6800, 'floor', 1), fl, -7); E.put(current(1.6, name='floor'), fl + 0.05, -3); sparkle(fl + 0.2, ('F5', 'A5', 'C6', 'E6', 'G6'), -14)
# the sums
E.put(inroom(pluck('A3', 0.5, 900, 1, 0.16, 0.2) + np.pad(pluck('G#3', 0.38, 800, 1, 0.16, 0.2), (int(0.12 * SR), 0)), 0.3, seconds=1.0, name='sp2'), 26.97, -7)
for i, t_ in enumerate(taps('trade-calc', Z.CALC)): E.put(click('tap', f'ca{i}'), t_, -5)
plink(28.36, 'A5', -12); plink(28.44, 'E6', -12)
for i, q in enumerate(('E5', 'G5', 'C6')): t_ = 29.05 + i * 0.5; E.put(click('switch', f'ok{i}'), t_ - 0.02, -13); plink(t_, q, -10, 0.25); sparkle(t_, (up(q),), -18)
# the photograph
E.put(whoosh(0.6, 0.5, 200, 1600, 'lens', -1), 32.7, -16); [E.put(bell('E7', 0.12, 0.2), Z.SNAP - 0.27 + k * 0.09, -17) for k in range(2)]; E.put(inroom(click('shutter'), 0.12, seconds=0.5, name='box'), Z.SNAP - 0.01, 1.0); E.put(whoosh(0.6, 0.45, 260, 5200, 'desk', 1), Z.READ - 0.42, -11)
WAYSB = json.load(open(f'{S}/pdf/ways.json')); E.put(current(1.1, name='scan'), Z.READ, -4)
for i in range(10): t_ = Z.READ + 0.10 + 0.90 * (WAYSB[i][0] / 2576 - 0.05) / 0.90; plink(t_ + 0.05, up('A4', (0, 3, 5, 7, 10, 12, 15, 17, 19, 22)[i]), -13, -0.5 + i / 9)
E.put(whoosh(0.5, 0.5, 300, 5200, 'check', -1), Z.READY - 0.32, -12)
for i, t_ in enumerate(taps('trade-board', Z.BOARD)): E.put(click('tap', f'bo{i}'), t_, -5); plink(t_ + 0.04, ('E5', 'A5', 'C6', 'E6')[min(i, 3)], -15)
# shot by shot
j = clipj('trade-explain')['marks']; TX = taps('trade-explain', Z.EXPLAIN)
for i, t_ in enumerate(TX): E.put(click('tap', f'ex{i}'), t_, -5, 0.2)
for a_, n_ in ((j['type1'], 42), (j['type2'], 40)):
    q0, q1 = film_time('', Z.EXPLAIN, [a_, a_ + 52]); k_ = max(3, int((q1 - q0) / 0.055)); [E.put(click('key', f'ty{a_}{k}'), q0 + (q1 - q0) * k / k_, -12 + rnd(k).normal(0, 1), 0.3) for k in range(k_)]
s_ = mark('trade-explain', Z.EXPLAIN, 'sent')[0]; E.put(whoosh(0.55, 0.35, 900, 8000, 'sent', 1), s_ - 0.12, -9); E.put(inroom(tick_up('E5', 0.6, 'A5'), 0.3, seconds=1.4, name='sp'), s_ + 0.1, -9)
# the price, running up
for k in range(30): u = k / 30; E.put(filt(click('key', f'p{k}'), 1500), 43.45 + 1.5 * (1 - (1 - u) ** 0.8), -9 - 3 * (k % 2), 0.2 if k % 2 else -0.2)
E.put(riser(1.45, 400, 5200, 'price', 'C4'), 43.5, -19); [E.put(click('tap', f'pr{i}'), t_, -6) for i, t_ in enumerate(taps('trade-price', Z.PRICE))]; E.put(click('switch', 'total'), 44.93, -6); sparkle(44.95, ('C6', 'E6', 'G6', 'C7'), -10)
# readings
for i, t_ in enumerate(taps('trade-test', Z.TEST)): E.put(click('tap', f'te{i}'), t_, -5, -0.1)
for i, q in enumerate(('A5', 'C6', 'E6')): t_ = Z.LAND + 0.30 + i * 0.17; E.put(whoosh(0.66, 0.9, 500, 6500, f'fly{i}', 1), t_ - 0.62, -13); E.put(click('switch', f'land{i}'), t_ - 0.02, -7, 0.35); plink(t_, q, -8, 0.35); sparkle(t_, (up(q),), -14)
# the page turned over
T1 = at('e11', 3); E.put(whoosh(0.7, 0.45, 300, 4200, 'turn', 1), T1 - 0.2, -7); E.put(filt(whoosh(0.35, 0.4, 1500, 9000, 'leaf', 1), 1500), T1 + 0.08, -10); E.put(current(0.8, name='wr'), T1 + 0.42, -6); sparkle(T1 + 0.95, ('A5', 'D6', 'F6'), -13)
# the six, and the name
for i, t_ in enumerate(Z.SIX): E.put(inroom(click('breaker', f'six{i}'), 0.16, seconds=0.6, bright=5200, name='box'), t_ - 0.034, -2.5, -0.3 + 0.12 * i)
E.put(riser(2.0, 250, 7800, 'six', 'F3'), 53.0, -14); E.put(boom(3.4, 41, 'six', 0.8), 55.0, -4); E.put(current(1.5, name='six'), 55.0, -2); E.put(whoosh(1.1, 0.5, 260, 5200, 'end', 1), 55.0, -10); E.put(current(0.8, name='name'), 55.45, -7); sparkle(55.9, ('C6', 'G6', 'C7', 'E7'), -13); E.put(boom(2.6, 38, 'name', 0.3), 55.87, -9)
fxs = E.a

# ───────── together ─────────
V = Tape(LONG)
for k, t_ in VOICE.items(): V.put(voice('trade', k), t_)
MG, FG = -7.2, -3.2
# the music comes up where nobody is speaking
LIFT = [(0, 0), (8.9, 0), (9.0, 3), (11.0, 3), (11.4, 0), (14.6, 0), (14.8, 1.5), (16.0, 1.5), (16.3, 0), (52.5, 0), (52.9, 3), (55.4, 3), (55.7, 0), (58.0, 0), (58.6, 3), (LONG, 3)]
music = music * 10 ** (curve(music.shape[1], *LIFT) / 20)
mix = clear(duck(music * db(MG), V.a, -7.0, release=0.30) + duck(fxs * db(FG), V.a, -2.0), V.a) + V.a
if __name__ == '__main__':
    os.makedirs(f'{S}/sound', exist_ok=True); out = master(mix, -14.8); save(f'{S}/sound/trade.wav', out); save(f'{S}/sound/trade-music.wav', music * db(MG)); save(f'{S}/sound/trade-fx.wav', fxs * db(FG)); save(f'{S}/sound/trade-voice.wav', V.a)
    print('loud', round(loud(out), 2), 'peak', round(20 * math.log10(np.abs(out).max()), 2), 'voice', round(loud(V.a), 1), 'music', round(loud(music * db(MG)), 1), 'fx', round(loud(fxs * db(FG)), 1))

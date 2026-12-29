# What the homeowners' picture and its sound both go by: when each line is said, when each take is where, when the lights fail.
LONG = 62.5
YES = 42.50   # the light comes on, on the first beat of a bar
from spoken import roomy
# when each part of each line starts; or, in brackets, when one of its words does, counted from nought
VOICE = roomy('home', dict(c1=[1.55], c2=[4.15, 5.05], c3=[6.9, (8.43, 1), (9.88, 1)], c3b=[10.78, 12.5], c4=[14.05, 15.58], c5=[19.05, 20.1], c6=[22.78, 24.25, 25.34, 26.41], c7=[28.7, 30.05], c8=[31.55, 32.95, 34.6, 36.0],
                           c9=[37.85, 39.2], c9b=[40.84, 41.83, 42.64], c10=[44.0, 45.6, 47.7, 48.4], c11=[50.75, 52.55], c12=[56.25, 57.65]))
SOCKET, SWITCH = 8.43, 9.88   # every socket answers as it is named, and every switch
FUSE = [(18.75, 6), (19.4, 19), (19.95, 45), (20.75, 60), (20.95, 64), (21.35, 76), (22.7, 132)]
WRONG = [(22.4, 3), (23.0, 13), (23.35, 30), (23.75, 39), (24.05, 54), (24.35, 60), (25.15, 85), (25.45, 92), (25.65, 104), (25.95, 112), (26.3, 126), (26.5, 133), (26.75, 144), (26.95, 153), (27.2, 159), (27.5, 170), (27.8, 181), (28.3, 200), (29.0, 212), (29.55, 218), (30.0, 234), (30.45, 251), (30.75, 262), (31.4, 285)]
PROP = [(31.25, 0), (31.25 + 205 / 30, 205)]
QUOTE = [(37.4, 0), (38.1, 20), (38.55, 35), (38.75, 40), (39.75, 88), (39.95, 101), (40.4, 118), (41.2, 160)]
SAYYES = [(41.0, 4), (YES - 0.06, 33), (42.85, 44), (44.2, 80)]
CERTS = [(43.6, 0), (44.35, 23), (44.75, 40), (45.55, 62), (46.0, 80), (47.2, 108), (48.3, 150), (50.3, 190)]
MAP = dict(fuse=('home-fuse', FUSE), wrong=('home-wrong', WRONG), prop=('home-propose', PROP, ()), quote=('home-quote', QUOTE), yes=('home-yes', SAYYES), certs=('home-certs', CERTS))
TYPED = [24.35 + i * 0.80 / 34 + (0.012 if i % 3 == 0 else 0) for i in range(0, 34, 1)][::1]
DIPS = ((23.00, 0.10, 0.10, 0.18, 0.72), (23.44, 0.10, 0.24, 0.24, 0.92), (24.95, 0.12, 0.12, 0.26, 0.66), (26.70, 0.12, 0.10, 0.24, 0.60), (28.50, 0.12, 0.30, 0.30, 0.90), (29.92, 0.12, 0.12, 0.26, 0.66))
def flicker(t):
    """How much of the landing light there is: it sinks, comes back, and cannot make up its mind; never in a flash."""
    r = 1.0
    for a, down, low, up, deep in DIPS:
        u = min((t - a) / down, (a + down + low + up - t) / up)
        if u > 0: u = min(1.0, u); r *= 1 - deep * u * u * (3 - 2 * u)
    return r

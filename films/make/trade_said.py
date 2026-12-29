# What the electricians' picture and its sound both go by, in the scenes' own seconds. 120 beats a minute there: a beat is half a second, a bar two, and the bars begin on the odd seconds.
import math
from spoken import roomy
# when each part of each line starts; or, in brackets, when one of its words does, counted from nought
CLICKS = [0.487, 1.426, 2.392, 3.487, 4.612, 5.58]        # each of the six switches goes over, and it is named as it does (its picture part of the way over is made for these: trade_film.py swings)
VOICE = roomy('trade', dict(e1=[(c - 0.03, 1) for c in CLICKS], e2=[6.6], e3=[11.35, 13.0], e4=[16.43, 17.75], e4b=[19.95, 20.8, 21.8], e5=[23.15, 24.2], e6=[26.5, 27.3, 28.1, 29.25, 31.6],
                            e7=[33.0, 34.0, 35.4, 36.75], e8=[38.6, 39.6, 40.75], e9=[43.3], e10=[46.1, (47.65, 3)], e11=[50.1, 51.3], e12=[55.87, 56.85, 57.95]))
MAIN = 9.0            # the main switch goes over, and the music comes in
def swing(t, i):
    """How a lever stands, in degrees either side of level: pushed slowly to begin with, then snapping home, with one small bounce, just as its click is heard. The six are 0 to 5, the main switch 6."""
    home, sec = (MAIN - 0.012, 0.085) if i == 6 else (CLICKS[i] - 0.008, 0.056); u = (t - home + sec) / sec
    if u <= 0: return -40.0
    if u <= 1: return -40 + 80 * u ** 1.7
    v = (t - home) / 0.034; return 40 - 5 * math.sin(math.pi * v) if v < 1 else 40.0
def lit(t):
    """How far the house has lit up, once the main switch is over."""
    u = min(1.0, max(0.0, (t - MAIN + 0.012) / 0.13)); return u * u * (3 - 2 * u)
CU = [(0.0, 0.0), (CLICKS[0], 0.9), (CLICKS[5], 5.85), (6.6, 7.2), (MAIN, 9.8), (9.97, 10.53)]     # where the camera is along the board
DRAW = [(10.6, -4), (10.9, 0), (11.5, 7), (12.0, 22), (12.35, 31), (13.0, 49), (13.45, 63), (13.85, 74), (14.2, 85), (14.5, 93), (15.0, 117), (16.1, 170), (16.4, 178)]
TAP = 16.88
WIRE = [(15.9, 0), (TAP, 40), (17.75, 60), (18.15, 82), (19.45, 125), (20.3, 150), (21.0, 170), (22.9, 203)]
RUN = (TAP + 0.35, 19.5)      # the new cable, from the socket back to the board
LIFT = 24.6                   # the floor goes see-through, from where you stand
CALC = [(26.05, 30), (27.6, 88), (28.32, 105), (28.5, 111), (31.0, 165), (32.9, 182)]; PASS = [29.45, 29.95, 30.45]      # each of the three sums is met
SNAP = 34.42; READ = 35.5; READY = 36.72
BOARD = [(36.35, 0), (36.95, 20), (37.35, 38), (38.15, 54), (39.0, 72)]
EXPLAIN = [(38.0, 24), (38.95, 49), (39.3, 66), (39.5, 80), (40.1, 128), None, (40.1, 203), (40.58, 241), None, (40.58, 270), (40.82, 279), (41.2, 292), (41.42, 301), (41.72, 319), (41.96, 340), (42.2, 354), (42.4, 366), (43.4, 390)]
PRICE = [(42.6, 2), (43.2, 14), (44.35, 62), None, (44.35, 97), (44.6, 106), (46.3, 142)]
TEST = [(45.45, 0), (46.25, 17), (46.6, 30), None, (46.6, 78), (46.95, 91), None, (46.95, 115), (47.3, 126), (49.0, 134)]
LAND = 47.65; TURN = 51.02     # the readings land; the quote is turned over, and is the invoice
SIX = [53.0, 53.5, 54.0, 54.25, 54.5, 54.75]   # the six at the end, all from the one drawing
END_ = 55.35
LONG = 61.0

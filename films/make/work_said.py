# What the businesses' picture and its sound both go by, in the scenes' own seconds. 108 beats a minute there: a beat is 0.5556 of a second, a bar 2.2222.
from spoken import roomy
# when each part of each line starts; or, in brackets, when one of its words does, counted from nought
VOICE = roomy('work', dict(b1=[0.86], b2=[3.05], b3=[5.28], b4=[7.2], b5=[11.28, 12.5, 13.5, 14.66, 15.66], b6=[16.95, 18.75], b7=[23.4, 25.72, 26.68, 27.76], b8=[29.2], b9=[32.0, 33.2, 34.0, 34.95], b10=[38.35, 39.4, 40.45, 41.35],
                           b11=[43.75, 44.58, 45.7, 47.2, 48.2], b12=[50.99, 52.1]))
BEAT = 60 / 108; BAR = 4 * BEAT
IN = 5 * BEAT                                   # into the dark office
LIGHTS = 16 * BEAT; ROWS = [LIGHTS + i * BEAT / 4 for i in range(8)]   # the lights come on, row after row, toward whoever is there
OUTSIDE = 18 * BEAT                             # the same from the street
TRACE = (10.35, 11.25)                          # a line of light goes up the building and leaves it see-through
PART = (11.95, 12.75)                           # its floors come apart
BOARDS = 12.76; CIRCUITS = 13.7; LAMPS = 14.86
JOIN = (15.12, 15.75); GATHER = (15.78, 16.55)  # and it goes together again, and all of it into the box that is typed in
PHONE = 16.28; TYPE = 17.05; TAP = 18.3; THERE = 18.83; DOWN = (THERE + 2.35, THERE + 3.3)
ASSETS = 23.2; CARD = 24.98; WHAT, WHEN, DUE = 25.76, 26.72, 27.8; SOON = 28.95
FAULT = 14 * 4 * BEAT; RISE = 32.37; AWAY = 33.9; PACE = 57 / (AWAY - RISE); POINT = RISE + 52 / PACE      # the tablet comes up, is held to the light, which is pointed at, and is then looked at by itself
SAYS = [(RISE, 0), (AWAY, 57), (34.2, 80), (34.8, 114), (35.03, 126), (35.1, 127.4), None, (35.1, 146), (35.28, 153), (35.42, 160), (35.66, 183), (35.88, 194), (36.15, 205), (36.42, 222), (36.5, 227), (36.62, 236), (38.4, 268)]
DAY = 35.88; SENT = 36.62
QUOTE = 17 * 4 * BEAT; PLACE = 39.65; PRICE = 40.5; YES = 41.5
SITES = 43.4; ONE = 43.95; FIFTY = 44.6; READY = 45.72; INSURER = 47.15; MORNING = 48.1
END_ = 22.5 * 4 * BEAT
LONG = 26 * 4 * BEAT
# the light that goes: how bright it is; twice it nearly goes, and comes back, and then it is out
GOES = [(31.38, 1.0), (31.50, 0.30), (31.64, 0.92), (31.80, 0.22), (31.92, 0.48), (32.10, 0.0)]
def lit(t):
    if t <= GOES[0][0]: return 1.0
    for (a, x), (b, y) in zip(GOES, GOES[1:]):
        if t < b: u = (t - a) / (b - a); return x + (y - x) * u * u * (3 - 2 * u)
    return 0.0
def walk():   # when each foot comes down, going through the dark office
    return [3.02 + 0.52 * i for i in range(11)]

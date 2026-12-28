# What the businesses' picture and its sound both go by. 108 beats a minute: a beat is 0.5556 of a second, a bar 2.2222.
VOICE = dict(b1=0.75, b2=2.95, b3=5.15, b4=7.1, b5=11.2, b6=16.9, b7=23.55, b8=28.95, b9=31.9, b10=38.35, b11=44.0, b12=50.9)
BEAT = 60 / 108; BAR = 4 * BEAT
IN = 5 * BEAT                                   # into the dark office
LIGHTS = 16 * BEAT; ROWS = [LIGHTS + i * BEAT / 4 for i in range(8)]   # the lights come on, row after row, toward whoever is there
OUTSIDE = 18 * BEAT                             # the same from the street
TRACE = (10.35, 11.25)                          # a line of light goes up the building and leaves it see-through
PART = (12.2, 13.0)                             # its floors come apart
BOARDS = 13.0; CIRCUITS = 13.72; LAMPS = 14.5
JOIN = (14.95, 15.5); GATHER = (15.55, 16.4)    # and it goes together again, and all of it into the box that is typed in
PHONE = 16.15; TYPE = 17.05; TAP = 18.3; THERE = 18.83; DOWN = (THERE + 2.35, THERE + 3.3)
ASSETS = 23.2; CARD = 24.98; WHAT, WHEN, DUE = 25.94, 26.59, 27.51; SOON = 28.95
FAULT = 14 * 4 * BEAT; RISE = 32.37; POINT = 33.753
SAYS = [(RISE, 0), (POINT, 52), (33.9, 57), (34.0, 70), (34.08, 83), (34.62, 112), (34.8, 126), (34.95, 143), (35.1, 152), (35.25, 170), (35.35, 183), (35.62, 194), (35.9, 205), (36.3, 215), (36.62, 227), (36.8, 235), (38.2, 268)]
DAY = 35.62; SENT = 36.72
QUOTE = 17 * 4 * BEAT; PLACE = 39.58; PRICE = 40.3; YES = 41.33
SITES = 43.4; ONE = 44.05; FIFTY = 44.75; READY = 45.95; MORNING = 47.85
END_ = 22.5 * 4 * BEAT
LONG = 26 * 4 * BEAT
# the light that goes: how bright it is, picture by picture, from FLICK0 on; before that it is on and after that it is out
FLICK0 = 31.40; FLICK = [0.12, 0.06, 0.85, 1.0, 0.8, 0.10, 0.04, 0.6, 0.42, 0.05, 0.03, 0.22, 0.06, 0.0]
def lit(t):
    i = (t - FLICK0) * 30
    return 1.0 if i < 0 else FLICK[int(i)] if i < len(FLICK) else 0.0
def walk():   # when each foot comes down, going through the dark office
    return [3.02 + 0.52 * i for i in range(11)]

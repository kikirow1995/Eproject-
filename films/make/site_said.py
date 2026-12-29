# What the site developers' picture and its sound both go by, in the scenes' own seconds. 84 beats a minute there: a beat is 0.714 of a second, a bar 2.857.
from spoken import roomy
# when each part of each line starts; or, in brackets, when one of its words does, counted from nought
VOICE = roomy('site', dict(d1=[0.62], d2=[3.32], d3=[6.4, (8.0, 1), (9.08, 1)], d4=[11.85, (13.86, 4), 14.62, (15.42, 1)], d5=[17.3, (19.36, 4)], d5b=[20.7, 23.1], d6=[25.6, 26.68, 27.84, 28.84], d6b=[29.85, 32.25],
                           d7=[34.65, 35.95, 36.95, 38.3], d8=[40.7, 41.92, 43.25, 44.45, 46.3], d9=[48.1, 49.08, 50.15], d10=[52.68, 53.75, 54.6]))
BEAT = 60 / 84
RISE = (3.05, 6.25)        # the street comes up out of the ground
PLOTS_ = [6.68 + i * 0.075 for i in range(8)]
ROADS = 7.98; LAMPS = [9.06 + i * 0.085 for i in range(6)]
WALK = 10.2                # from the finished street to the app's own Walk, on the same spot
SOCKET, SWITCH, LIGHT = 13.86, 14.60, 15.42
CABLES = (15.9, 16.65)    # a line of light goes over the walls, and what is in them shows
TAP, HOLD, DROP = 17.86, 18.12, 19.0
FREE = 19.36
CHASE = 20.36              # the plasterer has been
TOP = 25.42
FIRST, SECOND, TESTED, SIGNED = 25.65, 26.68, 27.84, 28.7
PROGRESS = 29.62; PAGE = [(29.4, 4), (30.05, 30), (30.75, 53), (31.9, 66), (32.35, 82), (32.95, 92), (34.4, 134)]
EXPLAIN = 34.3; SAY = [(34.1, 2), (35.35, 30), (35.72, 41), (36.05, 60), (36.36, 73), (36.55, 84), (36.85, 103), (36.92, 106), (37.88, 163), None, (37.88, 190), (38.3, 202), (38.62, 222), (38.92, 244), (39.12, 258), (39.27, 266), (39.55, 280), (40.7, 332)]
HAND = 40.45; SHEETS = [41.8, 43.22, 44.5]; ABREAST = (45.75, 46.45); EIGHT = [46.38 + i * 0.085 for i in range(8)]
CLOSE = 47.55; DRAWN = (48.05, 49.85); BUILT = (49.95, 51.5)
END_ = 52.2
LONG = 60.0

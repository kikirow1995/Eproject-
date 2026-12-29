# Walking from the hall into the living room. python walk.py [look]
import os, sys; from living import *; from roll import roll
look = len(sys.argv) > 1; J = json.load(open((os.environ['FILMS'] + '/paths/walk.json')))['frames']
sc = light(960 if look else 1920, 540 if look else 1080, 16 if look else 26); M = stuff(mats()); t = Taken(G + 'house'); t.j['meshes'] = [m for m in t.j['meshes'] if not (m['part'] == 'things' and m['b'] == 'Garden')]
house_round(t, M); front(Pile()).down(M, 'x|'); room(M); lights(M); outside_(M); c = Cam(24)
def path(s): i = min(len(J) - 1, round(s * 30)); f = J[i]; return (f['x'], -f['z'], 1.6), (f['x'] + math.sin(f['yaw']) * 3, -f['z'] - math.cos(f['yaw']) * 3, 1.6 + math.tan(f['pitch']) * 3), 24
if look:
    for s in (0, 1.0, 1.9, 2.8): c.look(*path(s)); print(s, round(shoot((os.environ['FILMS'] + f'/b3d/out/walk-{int(s * 10)}.png')), 1), flush=True)
else: roll('walk', 0, 156, c, path, 6, more=(56, 58, 62, 64, 68, 70))      # round past the curtain, very close

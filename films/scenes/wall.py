# Stood in front of the sofa. python wall.py off|on  (on: the socket and the wall light are there, and the light is lit)
import os, sys; from living import *; from roll import roll
on = sys.argv[1] == 'on'; J = json.load(open((os.environ['FILMS'] + '/paths/propose.json')))['frames']
sc = light(1920, 1080, 40); M = stuff(mats()); t = Taken(G + 'house'); t.j['meshes'] = [m for m in t.j['meshes'] if not (m['part'] == 'things' and m['b'] == 'Garden')]
house_round(t, M); front(Pile()).down(M, 'x|'); room(M, new=on); lights(M); outside_(M); c = Cam(24)
if on: newlight(M, 1.0)
def path(s): i = min(len(J) - 1, round(s * 30)); f = J[i]; return (f['x'], -f['z'], 1.6), (f['x'] + math.sin(f['yaw']) * 3, -f['z'] - math.cos(f['yaw']) * 3, 1.6 + math.tan(f['pitch']) * 3), 24
a, b = (300, 564) if on else (0, 350); roll('wall-' + sys.argv[1], a, b, c, path, 44 if on else 50)

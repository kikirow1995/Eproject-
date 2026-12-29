# The opening of the homeowners' film. python home.py solid|glass [look]
import os, sys; from homeset import *; from roll import roll
which, look = sys.argv[1], sys.argv[-1] == 'look'
PATH = [(0.0, (0.9, 18.9, 1.75, 6.9, 0, 3.15, 29)), (3.6, (1.7, 17.2, 2.35, 6.6, 0, 3.0, 29)), (7.0, (2.7, 14.9, 3.9, 6.2, -0.8, 2.7, 29)), (11.2, (1.2, 14.2, 5.6, 5.7, -1.8, 2.55, 30)), (14.0, (0.2, 14.0, 6.3, 5.6, -2.0, 2.5, 30))]
def path(t): p = spline(PATH, t); return p[:3], p[3:6], p[6]
glassy = which == 'glass'; sc = light(960 if look else 1920, 540 if look else 1080, 14 if look else (16 if glassy else 24)); sc.cycles.transparent_max_bounces = 32 if glassy else 16; M = mats(); t = Taken(G + 'house')
t.j['meshes'] = [m for m in t.j['meshes'] if not (m['part'] == 'things' and m['b'] == 'Garden')]
gh = {k: ghost('g' + k, face=f, rim=r) for k, (f, r) in dict(brick=(0.014, 0.12), wall=(0.007, 0.06), roof=(0.012, 0.11), joinery=(0.05, 0.2), render=(0.014, 0.12), ceiling=(0.004, 0.03), joist=(0.022, 0.07), top=(0.0, 0.0), felt=(0.0, 0.02), lead=(0.02, 0.1), white=(0.03, 0.12)).items()} if glassy else {}
def g(key):
    b, storey, k = key.split('|')
    if k == 'things': return M['things']
    if k.startswith('floor') or k in ('slab', 'stair'): return M[k]
    return None if k == 'glass' else gh['joist'] if k.startswith('planks') else gh.get(k, gh['wall'])
if glassy: shell(t).down(g, ''); q = rooms_in(Pile()); [q.q.pop(k, None) for k in ('curtain',)]; q.down(M, 'in|')
else: sh = shell(t).down(lambda k: paint_for(M, k), ''); ex = front(Pile()).down(M, 'x|'); rooms_in(Pile()).down(M, 'in|'); neighbours(list(sh.values()) + list(ex.values()), None, M)
garden(M); trees(M, leave=(5, 10) if glassy else ()); lampposts(M, (-10.5, 18.6)); L = roomlights(M, 60 if glassy else 58)
dusk((1.0, 0.44, 0.17), (0.40, 0.34, 0.47), (0.05, 0.11, 0.29), 0.42 if glassy else 1.0, 0.9)
lamp('AREA', (-6, 26, 13), 500 if glassy else 1900, (0.66, 0.76, 1.0), 9, (5, 2, 2), 'fill')
lamp('POINT', (6.0, 0.35, 2.2), 26, WARM, 0.06, name='porch'); [lamp('POINT', (4.55, y, 0.54), 7, WARM, 0.05, name='path') for y in (1.6, 3.7, 5.8)]
ON = {'Living room': 0.8, 'Hall': 0.0, 'Landing': 1.6, 'Study': 2.3, 'Bedroom 1': 3.1, 'Kitchen': 3.5, 'Bedroom 3': 3.9}
def setup(t):
    for k in L: shine(L, k, 1.0 if glassy else (over(t, ON[k], ON[k] + 0.3) if k in ON else 0.0), 4 if glassy else 9)
    v = 1.0 if glassy else over(t, ON['Living room'], ON['Living room'] + 0.3); bpy.data.materials['lampshade'].node_tree.nodes['GLOW'].inputs[1].default_value = 3 * v
    bpy.data.materials['doorglass'].node_tree.nodes['GLOW'].inputs[1].default_value = 1.6
c = Cam(29)
HERO = [(0.0, (-1.6, 12.2, 2.4, 5.6, -2.6, 2.7, 27)), (3.0, (-4.6, 11.2, 5.4, 5.4, -3.0, 2.5, 27)), (7.0, (-7.4, 8.6, 9.2, 5.2, -3.2, 2.2, 27))]
def hero(t): p = spline(HERO, t); return p[:3], p[3:6], p[6]
if len(sys.argv) > 2 and sys.argv[2] == 'hero':
    setup(9)
    if look:
        for s in (0.0, 3.0, 6.5): c.look(*hero(s)); print(s, round(shoot((os.environ['FILMS'] + f'/b3d/out/hero-{s:.0f}.png')), 1), flush=True)
    else: roll('home-hero', 0, 210, c, hero, 4)
    sys.exit()
if look:
    for s in ((5.0, 8.0, 11.0) if glassy else (0.0, 3.0, 6.0)): c.look(*path(s)); setup(s); print(s, round(shoot((os.environ['FILMS'] + f'/b3d/out/home-{which}-{s:.0f}.png')), 1), flush=True)
elif glassy: roll('home-glass', 130, 350, c, path, 10, setup=setup, more=[f for f in range(150, 350) if f % 10 in (3, 7)])      # many more than of the solid house: between two pictures a see-through wall is seen double
else: roll('home-solid', 0, 220, c, path, 10, setup=setup)

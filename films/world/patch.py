# What the made-up world of the demos has that the films want otherwise. python patch.py <copy of the app>
import sys, re
d = sys.argv[1]
def sub(f, pairs):
    p = f'{d}/{f}'; t = open(p).read()
    for a, b in pairs:
        assert t.count(a) == 1, (f, a[:60], t.count(a)); t = t.replace(a, b)
    open(p, 'w').write(t)
NAME = 'Socket and wall light in the living room'
t = open(f'{d}/src/tour/firm.ts').read(); i = t.index('  orchard.wishes = ['); j = t.index('\n', i)
at = "buildingId: orchard.buildings[0].id, levelId: orchard.buildings[0].levels[0].id"
t = t[:i] + f"  orchard.wishes = [{{ id: 'made-socket', kind: 'socket2', {at}, x: 3.3, y: 4, h: 0.45, angle: -Math.PI / 2 }}, {{ id: 'made-light', kind: 'wall-light', {at}, x: 1.3, y: 4, h: 1.8, angle: -Math.PI / 2 }}]" + t[j:]
t = t.replace("title: 'Car charger on the drive', intro: 'Fit a car charger to the front wall, with a circuit of its own.'", f"title: '{NAME}', intro: 'Fit a double socket and a wall light on the back wall, where you showed us.'"); assert NAME in t
open(f'{d}/src/tour/firm.ts', 'w').write(t)
for f in ('src/tour/account.ts', 'src/tour/customer.ts'):
    t = open(f'{d}/{f}').read(); t = t.replace('Car charger on the drive', NAME); open(f'{d}/{f}', 'w').write(t)
t = open(f'{d}/src/tour/account.ts').read(); i = t.index("            ask(pat, workshop, { kind: 'work', title: 'Two more sockets"); j = t.index('\n', i) + 1; t = t[:i] + t[j:]; t = t.replace("status: 'accepted', day: day(4), answer: 'No problem.", "status: 'accepted', day: weekday(8), answer: 'No problem."); open(f'{d}/src/tour/account.ts', 'w').write(t)
# the plan's own view, so that the films can move it a frame at a time
sub('src/plan/PlanView.tsx', [("  sizeRef.current = size\n", "  sizeRef.current = size\n  ;(globalThis as unknown as { __plan?: unknown }).__plan = { get: () => viewRef.current, set: setView, size: () => sizeRef.current }\n")])
# one circuit left out of the 3D when the film draws it itself
sub('src/three/scenery.ts', [("    if (!a || !b || (!this.storeyShown(a.levelId)", "    if ((globalThis as unknown as { __hide?: string }).__hide === c.circuitId) return null\n    if (!a || !b || (!this.storeyShown(a.levelId)")])
# the business of the film for commercial customers takes the place of the demo's customer, when that film is being made
for what in ('function certify(', 'function price(', 'function job(', 'const party ='): sub('src/tour/firm.ts', [('\n' + what, '\nexport ' + what)])
sub('src/tour/account.ts', [("  return {\n    me: customer ? pat.id", "  let film = ''; try { film = globalThis.localStorage?.getItem('film') ?? '' } catch { film = '' }\n  if (customer && film === 'office') return business({ settings, made: { me: pat.id, files, tables: { firms: [firm(CARTER, company.name, alex.id, { company })], profiles: [alex, person(id(12), 'engineer', ROBIN, { firm_id: CARTER })], memberships: [], prices: [{ only_row: true, engineer_first: 1500, engineer_extra: 500, customer: 1000, request: 500, trial_days: 0 }], packages: [], jobs: [], copies: [], papers: [], requests: [], handed: [], shown: [], feedback: [], settings: [], board_reader: [{ one: true, who: 'company', most: 40 }], board_reads: [] } }, kept: (p, days) => kept(CARTER, p, days), copy, paper, ask, person, paying, id, ago, weekday })\n  return {\n    me: customer ? pat.id"), ("import type { As } from './step'\n", "import type { As } from './step'\nimport { business } from './business'\n")])
print('patched')

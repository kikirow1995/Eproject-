# The office as light: which of its lines are worth drawing, by storey, kept in geo/office-lines.npz.   python office_lines.py
import os, json, numpy as np
G = os.environ['FILMS'] + '/geo/'; r = np.load(G + 'office-raw.npz'); j = json.load(open(G + 'office.json')); out = {}
def L(e): return np.linalg.norm(e[:, 1] - e[:, 0], axis=1)
def once(e, near=0.03):
    """The same line said twice is said once."""
    q = np.round(np.sort(np.round(e / near).astype(np.int64).view([('', np.int64)] * 3).reshape(len(e), 2), axis=1).view(np.int64).reshape(len(e), 6)); _, i = np.unique(q, axis=0, return_index=True); return e[np.sort(i)]
for s in (0, 1, 2):
    up = s * 3.4
    skin = r[f'{s}|shell|render']; skin = once(skin[L(skin) > 0.6]); wall = r[f'{s}|shell|wall']; wall = once(wall[L(wall) > 1.2]); st = r[f'{s}|shell|stair'] if s < 2 else np.zeros((0, 2, 3)); st = once(st[L(st) > 0.9]) if len(st) else st
    rooms = [];
    for m in j['rooms']:
        if m['b'] == 'Harbour House' and m['storey'] == s: q = [(p['x'], -p['y'], up) for p in m['poly']]; rooms += [(q[i], q[(i + 1) % len(q)]) for i in range(len(q))]
    rooms = once(np.array(rooms, float)); top = rooms + [0, 0, 3.0]
    # every corner of a room, standing
    c = np.unique(np.round(rooms.reshape(-1, 3), 2), axis=0); post = np.stack([c, c + [0, 0, 3.0]], 1)
    out[f'skin{s}'], out[f'stair{s}'], out[f'floor{s}'], out[f'top{s}'], out[f'post{s}'] = skin, st, rooms, top, post
    print(s, {k: len(out[f'{k}{s}']) for k in ('skin', 'stair', 'floor', 'top', 'post')}, 'wall', len(wall))
roof = once(r['99|roof|flat']); out['roof'] = roof; print('roof', len(roof)); np.savez(G + 'office-lines.npz', **out)

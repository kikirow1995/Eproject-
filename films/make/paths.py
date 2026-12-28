# Where the camera is, and where the phone is held, at every frame of the shots in which the phone is a window on the room:
# the same numbers go to Blender, to the app and to the film. python paths.py
import os, json, math
P = os.environ['FILMS'] + '/paths'; FPS = 30; F = 1280.0   # a 24 mm lens on a frame 1920 wide


def way(keys, t):
    if t <= keys[0][0]: return list(keys[0][1])
    if t >= keys[-1][0]: return list(keys[-1][1])
    i = next(i for i in range(len(keys) - 1) if keys[i + 1][0] > t); t1, p1 = keys[i]; t2, p2 = keys[i + 1]; s = t2 - t1; u = (t - t1) / s; a = keys[i - 1] if i else None; b = keys[i + 2] if i + 2 < len(keys) else None; o = []
    for k in range(len(p1)):
        m1 = (p2[k] - a[1][k]) / (t2 - a[0]) * s if a else (p2[k] - p1[k]) * 0.6; m2 = (b[1][k] - p1[k]) / (b[0] - t1) * s if b else 0.0
        o.append((2 * u ** 3 - 3 * u ** 2 + 1) * p1[k] + (u ** 3 - 2 * u ** 2 + u) * m1 + (-2 * u ** 3 + 3 * u ** 2) * p2[k] + (u ** 3 - u ** 2) * m2)
    return o


def save(name, sec, eye, phone, lead=0):
    n = round(sec * FPS); fr = []
    for i in range(n + 1): t = i / FPS; x, z, yaw, pitch = way(eye, t); cx, cy, wide = way(phone, t); fr.append(dict(x=round(x, 5), z=round(z, 5), yaw=round(yaw, 6), pitch=round(pitch, 6), cx=round(cx, 3), cy=round(cy, 3), wide=round(wide, 3)))
    json.dump(dict(name=name, f=F, frames=fr), open(f'{P}/{name}.json', 'w')); print(name, n + 1, 'frames')


if __name__ == '__main__':
    # from the hall into the living room, and round to the sofa; the phone is passed over the walls like a lens
    save('walk', 5.2, [(0, (5.72, 0.52, -1.56, -0.06)), (1.3, (4.72, 0.50, -1.50, -0.07)), (2.5, (3.92, 0.66, -1.16, -0.085)), (3.8, (3.46, 0.92, -0.74, -0.09)), (5.2, (3.26, 1.06, -0.56, -0.09))], [(0, (1180, 640, 600)), (1.2, (1080, 590, 600)), (2.6, (830, 560, 600)), (3.9, (1080, 575, 600)), (5.2, (1330, 600, 600))])
    # stood in front of the sofa: the phone held to the left, over where the socket is to go, then to the right, where the light is
    save('propose', 18.8, [(0, (2.42, 0.98, -0.02, -0.105)), (6.3, (2.34, 1.16, 0.0, -0.115)), (12.6, (2.26, 1.32, 0.01, -0.12)), (18.8, (2.20, 1.46, 0.0, -0.12))], [(0, (575, 640, 600)), (1.25, (555, 600, 600)), (2.05, (1270, 445, 600)), (3.4, (1290, 440, 600)), (4.4, (1290, 500, 600)), (6.3, (1290, 540, 600)), (12.6, (1290, 545, 600))])

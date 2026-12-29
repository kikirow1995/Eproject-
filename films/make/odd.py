# Looks through a finished film for anything that would be seen as a jump: python odd.py <film.mp4 or piece.mkv> [how many to list]
#   a flash     one picture that is unlike both the one before it and the one after it
#   a cut       everything changing from one picture to the next
#   a stutter   a movement that stops for a picture, or goes twice as far in one
import subprocess, sys
import cv2, numpy as np
f = sys.argv[1]; many = int(sys.argv[2]) if len(sys.argv) > 2 else 12; w, h = 640, 360
fps = eval(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout.strip())
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', f, '-vf', f'scale={w}:{h}:flags=area', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE, stdin=subprocess.DEVNULL)
A, D, E = [], [], [0.0]                        # the last three pictures; how much each one changed; how far each is from the middle of its neighbours
top = lambda d: float(np.sort(cv2.resize(d, (32, 18), interpolation=cv2.INTER_AREA).ravel())[-40:].mean())      # where most is going on, not all over: a phone is a small part of a picture
while len(b := p.stdout.read(w * h)) == w * h:
    A.append(np.frombuffer(b, np.uint8).reshape(h, w).astype(np.float32)); A = A[-3:]
    D.append(top(np.abs(A[-1] - A[-2])) if len(A) > 1 else 0.0)
    if len(A) == 3: E.append(top(np.abs(A[1] - (A[0] + A[2]) / 2)))
D, E = np.array(D), np.array(E + [0.0]); n = len(D); near = lambda x, i, r: np.concatenate([x[max(0, i - r):i], x[i + 1:i + 1 + r]])
flash = np.array([E[i] - np.sort(near(E, i, 4))[-3] if 0 < i < n - 1 else 0 for i in range(n)]); cut = np.array([D[i] - np.sort(near(D, i, 4))[-2] if i else 0 for i in range(n)])
still = np.array([np.median(near(D, i, 3)) - D[i] if 2 < i < n - 3 and np.median(near(D, i, 3)) > 1.2 and D[i] < 0.35 * np.median(near(D, i, 3)) else 0 for i in range(n)])
def tell(what, x, least):
    got = []
    for i in np.argsort(-x):
        if x[i] < least or len(got) >= many: break
        if all(abs(i - j) > fps * 0.12 for j in got): got.append(i)
    print(f'{what}: ' + (', '.join(f'{i / fps:.2f} s ({x[i]:.1f})' for i in sorted(got)) or 'none'))
print(f, n, 'pictures,', round(fps, 2), 'a second'); tell('flashes', flash, 1.5); tell('cuts', cut, 9); tell('stutters', still, 0.6)

# Rolls the camera: a picture every few frames in full light range with how far away everything is, and where the camera
# is at every frame, so that the frames between can be made from the pictures either side.
import json, os, time, bpy
from mathutils import Vector
OUT = os.environ.get('PLATES', (os.environ['FILMS'] + '/plates'))


def pose(cam):
    m = cam.o.matrix_world if False else None
    q = cam.o.rotation_euler.to_matrix(); p = cam.o.location; return dict(at=list(p), rot=[list(r) for r in q], lens=cam.o.data.lens, sensor=cam.o.data.sensor_width)


def roll(name, a, b, cam, path, step=10, fps=30, setup=None, keys=None):
    """From frame a to frame b. path(t) gives (at, to, lens) at so many seconds; setup(t) sets anything else."""
    d = f'{OUT}/{name}'; os.makedirs(d, exist_ok=True); sc = bpy.context.scene; v = sc.view_layers[0]; v.use_pass_z = True
    im = sc.render.image_settings
    if hasattr(im, 'media_type'): im.media_type = 'MULTI_LAYER_IMAGE'
    im.file_format = 'OPEN_EXR_MULTILAYER'; im.color_depth = '16'; im.exr_codec = 'DWAA' if False else 'ZIP'
    poses = {}
    for f in range(a, b + 1): cam.look(*path(f / fps)); poses[f] = pose(cam)
    ks = keys or sorted(set(list(range(a, b + 1, step)) + [b])); json.dump(dict(name=name, w=sc.render.resolution_x, h=sc.render.resolution_y, fps=fps, a=a, b=b, keys=ks, poses=poses), open(f'{d}/cam.json', 'w'))
    t0 = time.time()
    for i, f in enumerate(ks):
        p = f'{d}/{f:04d}.exr'
        if os.path.exists(p): continue
        cam.look(*path(f / fps))
        if setup: setup(f / fps)
        sc.render.filepath = p + '.part'; sc.render.use_file_extension = False; t = time.time(); bpy.ops.render.render(write_still=True); os.replace(p + '.part', p); print(f'{name} {f} {i + 1}/{len(ks)} {time.time() - t:.0f}s, {time.time() - t0:.0f}s so far', flush=True)

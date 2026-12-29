# Rolls the camera: a picture every few frames in full light range with how far away everything is, and where the camera
# is at every frame, so that the frames between can be made from the pictures either side.
# Then it goes round the same places again for how far away everything is and nothing else (which takes a few seconds each): straight
# through any glass, and with four dots to each of the picture's. What comes with the picture itself is off by up to a dot, and through a
# window it is now and then that of the glass, which used to show as speckles in every frame that was made.
import json, os, subprocess, sys, time, bpy
from mathutils import Vector
OUT = os.environ.get('PLATES', (os.environ['FILMS'] + '/plates'))


def pose(cam):
    m = cam.o.matrix_world if False else None
    q = cam.o.rotation_euler.to_matrix(); p = cam.o.location; return dict(at=list(p), rot=[list(r) for r in q], lens=cam.o.data.lens, sensor=cam.o.data.sensor_width)


def deep(name, d, cam, path, ks, fps):
    """How far away everything is, seen from the same places. It changes the scene for good, so it comes last."""
    sc = bpy.context.scene; v = sc.view_layers[0]; c = sc.cycles; im = sc.render.image_settings; im.color_depth = '32'; v.use_pass_combined = False; v.pass_alpha_threshold = 0.5; cam.o.data.dof.use_dof = False
    c.samples = 1; c.use_adaptive_sampling = c.use_denoising = False; c.pixel_filter_type = 'BOX'; c.filter_width = 0.01; c.max_bounces = 0; c.transparent_max_bounces = 128; sc.render.resolution_percentage = 200
    for m in bpy.data.materials:      # glass, and walls turned to glass, are perfectly clear: with any tint at all some of the light stops there
        q = m.node_tree.nodes if m.node_tree else []; kinds = {n.bl_idname for n in q}
        if 'ShaderNodeBsdfTransparent' in kinds and (kinds & {'ShaderNodeBsdfGlossy', 'ShaderNodeBsdfAnisotropic'} or 'GHOST' in q): n = q.new('ShaderNodeBsdfTransparent'); n.inputs[0].default_value = (1, 1, 1, 1); m.node_tree.links.new(n.outputs[0], next(o for o in q if o.bl_idname == 'ShaderNodeOutputMaterial').inputs[0])
    for i, f in enumerate(ks):
        p = f'{d}/{f:04d}.deep.exr'
        if os.path.exists(p): continue
        cam.look(*path(f / fps)); sc.render.filepath = p + '.part'; sc.render.use_file_extension = False; t = time.time(); bpy.ops.render.render(write_still=True)
        subprocess.run([os.environ['FILMS'] + '/py/bin/python', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../make/plate.py'), p + '.part', p], check=True); os.remove(p + '.part'); print(f'{name} {f} {i + 1}/{len(ks)} how far: {time.time() - t:.0f}s', flush=True)


def roll(name, a, b, cam, path, step=10, fps=30, setup=None, more=()):
    """From frame a to frame b, a picture every so many and at any `more`: where something close goes by quickly, a lot is seen between two pictures that neither of them has. path(t) gives (at, to, lens) at so many seconds; setup(t) sets anything else."""
    d = f'{OUT}/{name}'; os.makedirs(d, exist_ok=True); sc = bpy.context.scene; v = sc.view_layers[0]; v.use_pass_z = True
    im = sc.render.image_settings
    if hasattr(im, 'media_type'): im.media_type = 'MULTI_LAYER_IMAGE'
    im.file_format = 'OPEN_EXR_MULTILAYER'; im.color_depth = '16'; im.exr_codec = 'DWAA' if False else 'ZIP'
    poses = {}
    for f in range(a, b + 1): cam.look(*path(f / fps)); poses[f] = pose(cam)
    ks = sorted({*range(a, b + 1, step), b, *more}); json.dump(dict(name=name, w=sc.render.resolution_x, h=sc.render.resolution_y, fps=fps, a=a, b=b, keys=ks, poses=poses), open(f'{d}/cam.json', 'w'))
    t0 = time.time()
    for i, f in enumerate(ks):
        p = f'{d}/{f:04d}.exr'
        if os.path.exists(p): continue
        cam.look(*path(f / fps))
        if setup: setup(f / fps)
        sc.render.filepath = p + '.part'; sc.render.use_file_extension = False; t = time.time(); bpy.ops.render.render(write_still=True); os.replace(p + '.part', p); print(f'{name} {f} {i + 1}/{len(ks)} {time.time() - t:.0f}s, {time.time() - t0:.0f}s so far', flush=True)
    deep(name, d, cam, path, ks, fps)

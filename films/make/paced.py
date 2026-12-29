# Makes $FILMS/voice/kokoro-paced.onnx: the voice model as it is, with a say over how it breathes. It also gives out how long each of its sounds is (paced), and
# it can be told to dwell on one (dwell). Twice to every fortieth of a second it can be told how much voice there is to be in the sound (tone), and how much
# sound at all (keep); quiet is how loud its own silences are, inside.
import os, onnx
from onnx import helper as h, TensorProto as T
V = os.environ['FILMS'] + '/voice'; m = onnx.load(f'{V}/kokoro-v1.0.onnx'); g = m.graph; LONG, PITCH, LOUD = '/encoder/Clip_output_0', '/encoder/Squeeze_output_0', '/encoder/Squeeze_1_output_0'
for n in g.node: n.input[:] = [{LONG: 'paced', PITCH: 'pitch', LOUD: 'force'}.get(x, x) for x in n.input]
def after(out, new):
    k = 1 + max(i for i, n in enumerate(g.node) if set(out) & set(n.output))
    for i, q in enumerate(new): g.node.insert(k + i, q)
after([PITCH, LOUD], [h.make_node('Constant', [], ['one_'], value=h.make_tensor('one_', T.FLOAT, [], [1.0])), h.make_node('Sub', ['one_', 'keep'], ['gone_']), h.make_node('Mul', [PITCH, 'tone'], ['pitch']),
                      h.make_node('Mul', [LOUD, 'keep'], ['kept_']), h.make_node('Mul', ['quiet', 'gone_'], ['still_']), h.make_node('Add', ['kept_', 'still_'], ['force'])])
after([LONG], [h.make_node('Add', [LONG, 'dwell'], ['paced'])])
for i in ('dwell', 'keep', 'tone'): g.input.append(h.make_tensor_value_info(i, T.FLOAT, [1, None]))
g.input.append(h.make_tensor_value_info('quiet', T.FLOAT, [])); g.output.append(h.make_tensor_value_info('paced', T.FLOAT, [1, None])); onnx.save(m, f'{V}/kokoro-paced.onnx')

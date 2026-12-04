# Makes the two stand-in models of server/images/ocr-test.ts (det.onnx, rec.onnx, dict.txt) with the `onnx` package. They are
# not trained: a few operators that behave like the PP-OCR pair on pictures drawn for the test, so the worker's own code
# (sizing, the map's contours, boxes, crops, batches, the CTC decoding, the dictionary) runs for real on a few kilobytes.
#   python3 make.py        (needs `pip install onnx`; the models are committed, nothing runs this in the tests)
#
# det.onnx: x [1,3,H,W] (normalised as the worker does) -> [1,1,H,W]: sigmoid(-3 * the mean of the channels). Dark is text.
# rec.onnx: x [N,3,48,W] -> [N,W/8,5]: softmax over the classes of -40 * (v - t_c)^2, with v the mean of an 8-pixel-wide column
#   of the picture (white +1, black -1) and t = [blank: 1 (white), A: -1, B: -0.65, C: -0.3, space: 9 (never)]. A line of a black,
#   a dark grey and a light grey block between white gaps reads "ABC" and white alone reads nothing.
import numpy as np
import onnx
from onnx import TensorProto as T, helper as h, numpy_helper as nh

def save(nodes, inputs, outputs, inits, path):
    g = h.make_graph(nodes, 'tiny', inputs, outputs, inits)
    m = h.make_model(g, opset_imports=[h.make_opsetid('', 13)])
    m.ir_version = 8
    onnx.checker.check_model(m)
    onnx.save(m, path)

c = lambda name, v: nh.from_array(np.asarray(v, dtype=np.float32), name)
save(
    [h.make_node('ReduceMean', ['x'], ['m'], axes=[1], keepdims=1), h.make_node('Mul', ['m', 'k'], ['s']), h.make_node('Sigmoid', ['s'], ['y'])],
    [h.make_tensor_value_info('x', T.FLOAT, [1, 3, 'H', 'W'])],
    [h.make_tensor_value_info('y', T.FLOAT, [1, 1, 'H', 'W'])],
    [c('k', -3.0)],
    'det.onnx',
)
save(
    [
        h.make_node('ReduceMean', ['x'], ['m'], axes=[1], keepdims=1),
        h.make_node('AveragePool', ['m'], ['p'], kernel_shape=[48, 8], strides=[48, 8]),
        h.make_node('Transpose', ['p'], ['q'], perm=[0, 3, 1, 2]),
        h.make_node('Reshape', ['q', 'shape_raw'], ['v']),
        h.make_node('Sub', ['v', 't'], ['d']),
        h.make_node('Mul', ['d', 'd'], ['d2']),
        h.make_node('Mul', ['d2', 'k'], ['z']),
        h.make_node('Softmax', ['z'], ['y'], axis=-1),
    ],
    [h.make_tensor_value_info('x', T.FLOAT, ['N', 3, 48, 'W'])],
    [h.make_tensor_value_info('y', T.FLOAT, ['N', 'T', 5])],
    [nh.from_array(np.array([0, 0, 1], dtype=np.int64), 'shape_raw'), c('t', [[[1.0, -1.0, -0.65, -0.3, 9.0]]]), c('k', -40.0)],
    'rec.onnx',
)

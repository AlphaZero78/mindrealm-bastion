"""Bake Poly Haven's CC0 Boulder 01 into a small instanced, vertex-coloured GLB."""
import argparse
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image


def bake(source, diffuse, output):
    model = json.loads(source.read_text())
    binary = (source.parent / model['buffers'][0]['uri']).read_bytes()
    primitive = model['meshes'][0]['primitives'][0]

    def attribute(index, channels):
        spec = model['accessors'][index]
        view = model['bufferViews'][spec['bufferView']]
        dtype = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[spec['componentType']]
        return np.frombuffer(binary, dtype, spec['count'] * channels,
                             view.get('byteOffset', 0) + spec.get('byteOffset', 0)).reshape(-1, channels)

    attrs = primitive['attributes']
    pos, normal, uv = [attribute(attrs[name], width) for name, width in
                       [('POSITION', 3), ('NORMAL', 3), ('TEXCOORD_0', 2)]]
    triangles = attribute(primitive['indices'], 1).reshape(-1, 3)
    texture = np.asarray(Image.open(diffuse).convert('RGB'), dtype=float) / 255
    uv = (uv % 1) * np.array([texture.shape[1], texture.shape[0]])
    rgb = texture[uv[:, 1].astype(int), uv[:, 0].astype(int)]
    lo, hi = pos.min(axis=0), pos.max(axis=0)
    grid = np.floor((pos - lo) / max(hi - lo) * 11).astype(int)
    _, remap = np.unique(grid, axis=0, return_inverse=True)
    remap = remap.ravel()
    weights = np.bincount(remap)

    def average(values):
        return np.column_stack([np.bincount(remap, weights=v) / weights for v in values.T])

    vertices = average(pos) - [(hi[0] + lo[0]) / 2, lo[1], (hi[2] + lo[2]) / 2]
    vertices *= 2 / max(hi - lo)
    normals = average(normal)
    normals /= np.maximum(.0001, np.linalg.norm(normals, axis=1, keepdims=True))
    faces = remap[triangles]
    faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]
    _, keep = np.unique(np.sort(faces, axis=1), axis=0, return_index=True)
    faces = faces[np.sort(keep)]
    colors = average(np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4))
    values = [vertices.astype('<f4'), normals.astype('<f4'), colors.astype('<f4'), faces.ravel().astype('<u2')]
    views, accessors, chunks = [], [], bytearray()
    for i, value in enumerate(values):
        views.append(dict(buffer=0, byteOffset=len(chunks), byteLength=value.nbytes, target=34963 if i == 3 else 34962))
        chunks += value.tobytes()
        chunks += bytes(-len(chunks) % 4)
        accessors.append(dict(bufferView=i, componentType=5123 if i == 3 else 5126, count=len(value),
                              type='SCALAR' if i == 3 else 'VEC3'))
    accessors[0].update(min=vertices.min(axis=0).tolist(), max=vertices.max(axis=0).tolist())
    data = dict(asset=dict(version='2.0', copyright='Rico Cilliers / Poly Haven, CC0'),
                scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)],
                meshes=[dict(primitives=[dict(attributes=dict(POSITION=0, NORMAL=1, COLOR_0=2), indices=3)])],
                buffers=[dict(byteLength=len(chunks))], bufferViews=views, accessors=accessors)
    header = json.dumps(data, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(header) + len(chunks)) +
                       struct.pack('<I4s', len(header), b'JSON') + header +
                       struct.pack('<I4s', len(chunks), b'BIN\0') + chunks)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ['source', 'diffuse', 'output']:
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    bake(args.source, args.diffuse, args.output)

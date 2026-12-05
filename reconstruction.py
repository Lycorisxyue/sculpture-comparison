import base64
import io
from itertools import product

import numpy as np
from PIL import Image

RESOLUTION = 52
CORNERS = np.array(list(product((0, 1), repeat=3)))
TETRAHEDRA = ((0, 1, 3, 7), (0, 1, 5, 7), (0, 2, 3, 7),
              (0, 2, 6, 7), (0, 4, 5, 7), (0, 4, 6, 7))


def mask(data):
    header, encoded = data.split(",", 1)
    if header != "data:image/png;base64":
        raise ValueError("Use transparent PNGs for all three views.")
    with Image.open(io.BytesIO(base64.b64decode(encoded, validate=True))) as image:
        if image.format != "PNG" or max(image.size) > 2048:
            raise ValueError("Use PNGs up to 2048 × 2048 pixels.")
        if image.width != image.height:
            raise ValueError("Use equally scaled square canvases for the three views.")
        alpha = image.convert("RGBA").getchannel("A")
        silhouette = np.asarray(alpha.resize((RESOLUTION, RESOLUTION), Image.Resampling.BOX)) >= 128
    if not silhouette.any() or silhouette.all():
        raise ValueError("Each view needs a visible silhouette and a transparent background.")
    return silhouette


def reconstruct(views):
    front, right, top = (mask(views[name]) for name in ("front", "right", "top"))
    # World x points right, y up, z toward the front. On the right view
    # the front is at image left. On the top view the front is at the bottom.
    solid = front[::-1].T[:, :, None] & right[::-1, ::-1][None, :, :] & top.T[:, None, :]
    if not solid.any():
        raise ValueError("The three silhouettes do not overlap. Check alignment and orientation.")
    support = [solid.any(axis=2).T[::-1], solid.any(axis=0)[::-1, ::-1], solid.any(axis=1).T]
    coverage = [float((projected & source).sum() / source.sum())
                for projected, source in zip(support, (front, right, top))]
    return {**surface(solid), "coverage": coverage}


def surface(solid):
    padded = np.pad(solid, 1)
    n = solid.shape[0] + 1
    cells = np.stack([padded[x:x+n, y:y+n, z:z+n] for x, y, z in CORNERS], axis=-1)
    vertices, faces, vertex_ids = [], [], {}

    def midpoint(a, b):
        key = tuple(a + b)
        if key not in vertex_ids:
            vertex_ids[key] = len(vertices)
            vertices.append([(float(value) / 2 - n / 2) * 4 / RESOLUTION for value in key])
        return vertex_ids[key], (a + b) / 2

    for cell in np.argwhere(cells.any(axis=-1) & ~cells.all(axis=-1)):
        corners = cell + CORNERS
        values = cells[tuple(cell)]
        for tet in TETRAHEDRA:
            inside = [corners[i] for i in tet if values[i]]
            outside = [corners[i] for i in tet if not values[i]]
            if not inside or not outside:
                continue
            if len(inside) == 2:
                a, b = [midpoint(inside[0], point) for point in outside]
                c, d = [midpoint(inside[1], point) for point in outside]
                triangles = ((a, b, d), (a, d, c))
            else:
                triangles = (tuple(midpoint(a, b) for a in inside for b in outside),)
            outward = np.mean(outside, axis=0) - np.mean(inside, axis=0)
            for (a, p), (b, q), (c, r) in triangles:
                if np.dot(np.cross(q - p, r - p), outward) < 0:
                    b, c = c, b
                faces.append((a, b, c))
    return {"vertices": smooth(vertices, faces), "faces": faces}


def smooth(vertices, faces):
    """Reduce sampling steps with alternating Laplacian passes."""
    points = np.asarray(vertices)
    triangles = np.asarray(faces)
    edges = np.concatenate([triangles[:, [0, 1]], triangles[:, [1, 2]], triangles[:, [2, 0]]])
    edges = np.unique(np.concatenate([edges, edges[:, ::-1]]), axis=0)
    start, end = edges.T
    degree = np.bincount(start, minlength=len(points))
    for _ in range(5):
        for weight in (.5, -.53):
            means = np.stack(
                [np.bincount(start, axis[end], minlength=len(points)) / degree for axis in points.T],
                axis=1,
            )
            points += weight * (means - points)
    return points.tolist()

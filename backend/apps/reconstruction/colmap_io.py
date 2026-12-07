"""Read COLMAP TXT models (cameras/images/points3D) — independent implementation of the documented text format."""
import numpy as np


def qvec2rotmat(q):
    w, x, y, z = q
    return np.array([
        [1 - 2 * y * y - 2 * z * z, 2 * x * y - 2 * w * z, 2 * z * x + 2 * w * y],
        [2 * x * y + 2 * w * z, 1 - 2 * x * x - 2 * z * z, 2 * y * z - 2 * w * x],
        [2 * z * x - 2 * w * y, 2 * y * z + 2 * w * x, 1 - 2 * x * x - 2 * y * y],
    ])


def read_images_txt(path):
    """Return list of {name, center(3), direction(3)} in world coordinates."""
    out = []
    with open(path, encoding="utf-8") as f:
        # Keep blank lines: an image with no 2D points has an empty second line.
        rows = [ln.rstrip("\n") for ln in f if not ln.startswith("#")]
        while rows and not rows[-1].strip():
            rows.pop()
    for i in range(0, len(rows), 2):  # every image uses two lines (pose, 2D points)
        parts = rows[i].split()
        if len(parts) < 10:
            continue
        q = np.array([float(v) for v in parts[1:5]])
        t = np.array([float(v) for v in parts[5:8]])
        R = qvec2rotmat(q)
        center = -R.T @ t
        direction = R.T @ np.array([0.0, 0.0, 1.0])
        out.append({"name": parts[9], "center": center.tolist(), "direction": direction.tolist()})
    return out


def read_points3d_txt(path, max_points=None):
    pts = []
    with open(path, encoding="utf-8") as f:
        for ln in f:
            if ln.startswith("#") or not ln.strip():
                continue
            p = ln.split()
            pts.append([float(p[1]), float(p[2]), float(p[3]), int(p[4]), int(p[5]), int(p[6])])
            if max_points and len(pts) >= max_points:
                break
    return np.array(pts) if pts else np.zeros((0, 6))

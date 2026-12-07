"""OpenCV/Pillow image analysis. Pure functions — no database access.

All thresholds are heuristics from settings.IMAGE_THRESHOLDS and are reported
with every result. They are not scientific truth about reconstruction success;
COLMAP registration is the real test.
"""
from fractions import Fraction

import cv2
import imagehash
import numpy as np
from PIL import ExifTags, Image, ImageOps

ANALYSIS_MAX_SIDE = 1600  # downscale for speed; blur is measured at this normalised size


def load_rgb(path):
    with Image.open(path) as im:
        im = ImageOps.exif_transpose(im)
        return im.convert("RGB")


def _to_float(v):
    try:
        if isinstance(v, tuple) and len(v) == 2:
            return float(Fraction(v[0], v[1])) if v[1] else None
        return float(v)
    except (TypeError, ValueError, ZeroDivisionError):
        return None


def _dms_to_deg(dms, ref):
    try:
        d, m, s = (_to_float(x) for x in dms)
        deg = d + m / 60 + s / 3600
        return -deg if ref in ("S", "W") else deg
    except (TypeError, ValueError):
        return None


def read_exif(path):
    out = {}
    gps = {}
    try:
        with Image.open(path) as im:
            exif = im.getexif()
            for tag_id, value in exif.items():
                tag = ExifTags.TAGS.get(tag_id, str(tag_id))
                if isinstance(value, bytes):
                    continue
                out[tag] = value if isinstance(value, (int, float, str)) else str(value)
            try:
                ifd = exif.get_ifd(0x8769)  # Exif IFD
                for tag_id, value in ifd.items():
                    tag = ExifTags.TAGS.get(tag_id, str(tag_id))
                    if not isinstance(value, bytes):
                        out[tag] = value if isinstance(value, (int, float, str)) else str(value)
            except Exception:  # noqa: BLE001
                pass
            try:
                g = exif.get_ifd(0x8825)
                gps = {ExifTags.GPSTAGS.get(k, k): v for k, v in g.items()}
            except Exception:  # noqa: BLE001
                gps = {}
    except Exception:  # noqa: BLE001
        return {}, None, None
    lat = lon = None
    if gps.get("GPSLatitude") and gps.get("GPSLongitude"):
        lat = _dms_to_deg(gps["GPSLatitude"], gps.get("GPSLatitudeRef", "N"))
        lon = _dms_to_deg(gps["GPSLongitude"], gps.get("GPSLongitudeRef", "E"))
    keep = {k: out[k] for k in ("Make", "Model", "DateTimeOriginal", "FocalLength", "ExposureTime", "FNumber",
                                 "ISOSpeedRatings", "Orientation", "LensModel") if k in out}
    return keep, lat, lon


def measure(path):
    rgb = load_rgb(path)
    w, h = rgb.size
    phash = str(imagehash.phash(rgb))
    scale = min(1.0, ANALYSIS_MAX_SIDE / max(w, h))
    small = rgb.resize((max(1, int(w * scale)), max(1, int(h * scale)))) if scale < 1 else rgb
    grey = cv2.cvtColor(np.asarray(small), cv2.COLOR_RGB2GRAY)
    blur = float(cv2.Laplacian(grey, cv2.CV_64F).var())
    hist = cv2.calcHist([grey], [0], None, [32], [0, 256]).flatten()
    hist = (hist / max(hist.sum(), 1)).round(5).tolist()
    total = grey.size
    over = float((grey >= 250).sum()) / total * 100
    under = float((grey <= 5).sum()) / total * 100
    exif, lat, lon = read_exif(path)
    camera = " ".join(str(exif.get(k, "")) for k in ("Make", "Model")).strip()
    return {
        "width": w, "height": h, "megapixels": round(w * h / 1e6, 2),
        "blur_variance": round(blur, 2), "brightness": round(float(grey.mean()), 2),
        "contrast": round(float(grey.std()), 2), "overexposed_pct": round(over, 2), "underexposed_pct": round(under, 2),
        "histogram": hist, "phash": phash, "exif": exif, "has_exif": bool(exif), "gps_lat": lat, "gps_lon": lon,
        "camera": camera[:200], "focal_length_mm": _to_float(exif.get("FocalLength")) if exif.get("FocalLength") else None,
    }


def classify(m, t, duplicate_of_name=None):
    """Return (label, reasons). Reasons are plain language and cite the threshold used."""
    poor, warn = [], []
    short = min(m["width"], m["height"])
    if short < t["min_side_px"]:
        poor.append(f"Low resolution: shortest side {short}px is below {t['min_side_px']}px.")
    elif short < t["warn_side_px"]:
        warn.append(f"Modest resolution: shortest side {short}px is below the suggested {t['warn_side_px']}px.")
    if m["blur_variance"] < t["blur_poor"]:
        poor.append(f"Likely blurry: sharpness score {m['blur_variance']:.0f} is below {t['blur_poor']:.0f}.")
    elif m["blur_variance"] < t["blur_ok"]:
        warn.append(f"Slightly soft: sharpness score {m['blur_variance']:.0f} is below {t['blur_ok']:.0f}.")
    if m["brightness"] < t["brightness_dark"]:
        poor.append(f"Too dark: mean brightness {m['brightness']:.0f}/255 is below {t['brightness_dark']:.0f}.")
    elif m["brightness"] > t["brightness_bright"]:
        poor.append(f"Too bright: mean brightness {m['brightness']:.0f}/255 is above {t['brightness_bright']:.0f}.")
    for key, word in (("overexposed_pct", "blown-out highlights"), ("underexposed_pct", "crushed shadows")):
        if m[key] >= t["clip_pct_poor"]:
            poor.append(f"{m[key]:.0f}% of pixels are {word} (limit {t['clip_pct_poor']:.0f}%).")
        elif m[key] >= t["clip_pct_warn"]:
            warn.append(f"{m[key]:.0f}% of pixels are {word} (warning above {t['clip_pct_warn']:.0f}%).")
    if duplicate_of_name:
        return "possible_duplicate", [f"Looks almost identical to '{duplicate_of_name}' (perceptual-hash distance ≤ {t['phash_duplicate_distance']})."] + poor + warn
    if poor:
        return "poor", poor + warn
    if warn:
        if len(warn) >= 3:
            return "needs_review", warn + ["Several borderline measurements — please look at this photo yourself."]
        return "acceptable", warn
    return "good", ["No issues found by the automatic checks."]


def phash_distance(a, b):
    return imagehash.hex_to_hash(a) - imagehash.hex_to_hash(b)


def orb_groups(paths, max_side=800, min_good_matches=40):
    """Connected components of photos that share ≥ min_good_matches ORB matches (computed, approximate)."""
    orb = cv2.ORB_create(nfeatures=1000)
    feats = []
    for p in paths:
        img = load_rgb(p)
        s = min(1.0, max_side / max(img.size))
        img = img.resize((max(1, int(img.width * s)), max(1, int(img.height * s))))
        g = cv2.cvtColor(np.asarray(img), cv2.COLOR_RGB2GRAY)
        feats.append(orb.detectAndCompute(g, None)[1])
    bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    n = len(paths)
    parent = list(range(n))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    edges = []
    for i in range(n):
        for j in range(i + 1, n):
            if feats[i] is None or feats[j] is None:
                continue
            matches = bf.match(feats[i], feats[j])
            good = [m for m in matches if m.distance < 50]
            if len(good) >= min_good_matches:
                edges.append((i, j, len(good)))
                parent[find(i)] = find(j)
    groups = {}
    for i in range(n):
        groups.setdefault(find(i), []).append(i)
    return list(groups.values()), edges

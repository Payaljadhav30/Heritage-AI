"""Generate real test images with known properties (no mocks)."""
import io

import cv2
import numpy as np
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image


def textured(w=1800, h=1400, seed=0):
    rng = np.random.default_rng(seed)
    base = rng.integers(40, 215, size=(h // 8, w // 8, 3), dtype=np.uint8)
    img = cv2.resize(base, (w, h), interpolation=cv2.INTER_NEAREST)
    for _ in range(60):
        x, y = int(rng.integers(0, w)), int(rng.integers(0, h))
        cv2.circle(img, (x, y), int(rng.integers(10, 80)), tuple(int(c) for c in rng.integers(0, 255, 3)), 3)
    return img


def to_upload(arr, name="photo.jpg", fmt="JPEG", quality=92):
    buf = io.BytesIO()
    Image.fromarray(arr).save(buf, fmt, quality=quality) if fmt == "JPEG" else Image.fromarray(arr).save(buf, fmt)
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/jpeg")


def sharp(seed=0):
    return textured(seed=seed)


def blurry(seed=0):
    return cv2.GaussianBlur(textured(seed=seed), (0, 0), 12)


def dark(seed=0):
    return (textured(seed=seed) * 0.12).astype(np.uint8)


def overexposed(seed=0):
    return np.clip(textured(seed=seed).astype(int) + 170, 0, 255).astype(np.uint8)


def small(seed=0):
    return textured(600, 450, seed=seed)

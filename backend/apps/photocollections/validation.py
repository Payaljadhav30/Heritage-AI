"""Secure upload validation: extension, real decode via Pillow, size, count."""
import hashlib
import os

from django.conf import settings
from PIL import Image, UnidentifiedImageError

Image.MAX_IMAGE_PIXELS = 120_000_000  # decompression-bomb guard (~120 MP)


class UploadRejected(Exception):
    pass


def validate_image_upload(upload):
    """Returns dict(width, height, format, sha256, size). Raises UploadRejected with a plain reason."""
    name = os.path.basename(upload.name or "")
    ext = os.path.splitext(name)[1].lower()
    if ext not in settings.ALLOWED_PHOTO_EXTENSIONS:
        raise UploadRejected(f"'{name}': file type '{ext or 'none'}' is not allowed. Allowed: {', '.join(sorted(settings.ALLOWED_PHOTO_EXTENSIONS))}.")
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if upload.size > max_bytes:
        raise UploadRejected(f"'{name}': {upload.size / 1048576:.1f} MB exceeds the {settings.MAX_UPLOAD_MB} MB limit.")
    if upload.size == 0:
        raise UploadRejected(f"'{name}': file is empty.")
    sha = hashlib.sha256()
    for chunk in upload.chunks():
        sha.update(chunk)
    upload.seek(0)
    try:
        with Image.open(upload) as im:
            fmt = im.format
            im.verify()  # structural check
        upload.seek(0)
        with Image.open(upload) as im:
            im.load()  # full decode — catches truncated / disguised files
            width, height = im.size
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError) as exc:
        raise UploadRejected(f"'{name}': not a valid image (content check failed: {type(exc).__name__}).") from exc
    finally:
        upload.seek(0)
    if fmt not in settings.ALLOWED_PIL_FORMATS:
        raise UploadRejected(f"'{name}': image format {fmt} is not allowed.")
    return {"width": width, "height": height, "format": fmt, "sha256": sha.hexdigest(), "size": upload.size}

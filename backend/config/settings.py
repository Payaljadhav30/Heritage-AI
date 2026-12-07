"""Django settings for Heritage AI.

All secrets and environment-specific values come from environment variables
(loaded from the repository-root .env file if present). Nothing here is
SQLite-specific, so DATABASE_URL can point at PostgreSQL later.
"""
import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent
load_dotenv(REPO_DIR / ".env")


def env(name, default=""):
    return os.environ.get(name, default)


def env_bool(name, default=False):
    return env(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


def env_list(name, default=""):
    return [x.strip() for x in env(name, default).split(",") if x.strip()]


DEBUG = env_bool("DJANGO_DEBUG", True)
SECRET_KEY = env("DJANGO_SECRET_KEY") or ("dev-insecure-key-change-me-0123456789abcdef" if DEBUG else "")
if not SECRET_KEY:
    raise RuntimeError("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG is false")
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,testserver")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "django_filters",
    "corsheaders",
    "drf_spectacular",
    "apps.accounts",
    "apps.jobs",
    "apps.monuments",
    "apps.photocollections",
    "apps.imaging",
    "apps.reconstruction",
    "apps.models3d",
    "apps.quality",
    "apps.hotspots",
    "apps.heritage",
    "apps.contributions",
    "apps.learning",
    "apps.quizzes",
    "apps.reports",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]


def _database_from_url(url):
    if url.startswith("sqlite:///"):
        name = url[len("sqlite:///"):]
        path = Path(name)
        if not path.is_absolute():
            path = BACKEND_DIR / path
        return {"ENGINE": "django.db.backends.sqlite3", "NAME": str(path)}
    if url.startswith(("postgres://", "postgresql://")):
        from urllib.parse import urlparse

        u = urlparse(url)
        return {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": u.path.lstrip("/"),
            "USER": u.username or "",
            "PASSWORD": u.password or "",
            "HOST": u.hostname or "",
            "PORT": str(u.port or ""),
        }
    raise RuntimeError(f"Unsupported DATABASE_URL: {url}")


DATABASES = {"default": _database_from_url(env("DATABASE_URL", "sqlite:///db.sqlite3"))}

AUTH_USER_MODEL = "accounts.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en"
TIME_ZONE = "Asia/Kolkata"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = REPO_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = Path(env("MEDIA_ROOT") or (REPO_DIR / "media"))
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 12,
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_RATES": {"anon": "60/min", "user": "240/min", "ask": "20/min"},
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=int(env("JWT_ACCESS_MINUTES", "30"))),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=int(env("JWT_REFRESH_DAYS", "7"))),
    "ROTATE_REFRESH_TOKENS": False,
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Heritage AI API",
    "DESCRIPTION": "Photo-based 3D heritage reconstruction, quality assessment and source-backed learning.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
}

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")

# ---- Uploads -------------------------------------------------------------
MAX_UPLOAD_MB = int(env("MAX_UPLOAD_MB", "25"))
MAX_PHOTOS_PER_COLLECTION = int(env("MAX_PHOTOS_PER_COLLECTION", "300"))
MAX_MODEL_UPLOAD_MB = int(env("MAX_MODEL_UPLOAD_MB", "200"))
DATA_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024
ALLOWED_PHOTO_EXTENSIONS = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"}
ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "TIFF", "WEBP", "MPO"}

# ---- Image analysis thresholds (heuristics, NOT scientific truth) ----------
IMAGE_THRESHOLDS = {
    "min_side_px": int(env("IMG_MIN_SIDE_PX", "1000")),
    "warn_side_px": int(env("IMG_WARN_SIDE_PX", "1600")),
    "blur_poor": float(env("IMG_BLUR_POOR", "60")),
    "blur_ok": float(env("IMG_BLUR_OK", "150")),
    "brightness_dark": float(env("IMG_BRIGHTNESS_DARK", "50")),
    "brightness_bright": float(env("IMG_BRIGHTNESS_BRIGHT", "205")),
    "clip_pct_poor": float(env("IMG_CLIP_PCT_POOR", "20")),
    "clip_pct_warn": float(env("IMG_CLIP_PCT_WARN", "8")),
    "phash_duplicate_distance": int(env("IMG_PHASH_DUP", "6")),
    "min_photos_for_reconstruction": int(env("MIN_PHOTOS_RECON", "20")),
    "recommended_photos": int(env("RECOMMENDED_PHOTOS", "40")),
}

# ---- Jobs ------------------------------------------------------------------
WORKER_MODE = env("WORKER_MODE", "db")
JOB_DEFAULT_TIMEOUT_S = int(env("JOB_DEFAULT_TIMEOUT_S", "7200"))
CELERY_BROKER_URL = env("CELERY_BROKER_URL", "redis://localhost:6379/0")

# ---- Reconstruction --------------------------------------------------------
COLMAP_PATH = env("COLMAP_PATH")
OPENMVS_BIN_DIR = env("OPENMVS_BIN_DIR")
GLTFPACK_PATH = env("GLTFPACK_PATH")
RECON_WORKSPACE = Path(env("RECON_WORKSPACE") or (MEDIA_ROOT / "runs"))
RECON_EXHAUSTIVE_MAX_IMAGES = int(env("RECON_EXHAUSTIVE_MAX_IMAGES", "80"))
RECON_MAX_IMAGES = int(env("RECON_MAX_IMAGES", "200"))
RECON_MIN_FREE_DISK_GB = float(env("RECON_MIN_FREE_DISK_GB", "5"))
RECON_HIGH_MIN_RAM_GB = float(env("RECON_HIGH_MIN_RAM_GB", "16"))
RECON_STAGE_TIMEOUT_S = int(env("RECON_STAGE_TIMEOUT_S", "5400"))

# ---- AI ------------------------------------------------------------------
AI_PROVIDER = env("AI_PROVIDER", "anthropic")
ANTHROPIC_API_KEY = env("ANTHROPIC_API_KEY")
ANTHROPIC_MODEL = env("ANTHROPIC_MODEL")
OPENAI_COMPAT_BASE_URL = env("OPENAI_COMPAT_BASE_URL")
OPENAI_COMPAT_API_KEY = env("OPENAI_COMPAT_API_KEY")
OPENAI_COMPAT_MODEL = env("OPENAI_COMPAT_MODEL")
SOURCE_FETCH_USER_AGENT = env("SOURCE_FETCH_USER_AGENT", "HeritageAI-StudentProject/1.0 (educational)")
SOURCE_FETCH_MIN_INTERVAL_S = float(env("SOURCE_FETCH_MIN_INTERVAL_S", "1.0"))

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}

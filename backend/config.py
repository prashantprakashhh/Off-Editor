"""Centralized paths, limits, and security helpers for SpriteGraph Studio."""
import os
import re
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
KG_DIR = BASE_DIR / "kg"
BUILTIN_SPRITES_DIR = BASE_DIR / "assets" / "sprites"

# Limits
MAX_IMAGE_BYTES = 10 * 1024 * 1024       # 10 MB
MAX_IMAGE_DIMENSION = 4096               # 4096x4096 px
MAX_AUDIO_BYTES = 25 * 1024 * 1024       # 25 MB
MAX_AUDIO_DURATION_SEC = 180.0           # 3 minutes
MAX_SCENE_DURATION_SEC = 180.0           # 3 minutes (v2); v1 SHACL keeps 60s until Phase 2

ALLOWED_ORIGINS = {
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:4173",
    "http://localhost:4173",
    "http://127.0.0.1:8000",
    "http://localhost:8000",
}

_SAFE_FILENAME_RE = re.compile(r"^[A-Za-z0-9._-]+$")


class StoragePaths:
    """Mutable storage directories so tests can isolate runtime files in tmp_path."""

    def __init__(self, data_dir: Path | None = None):
        env_dir = os.environ.get("SPRITEGRAPH_DATA_DIR")
        root = Path(data_dir) if data_dir else (Path(env_dir) if env_dir else BASE_DIR)
        self.root = root
        self.custom_sprites_dir = root / "assets" / "custom"
        self.audio_dir = root / "assets" / "audio"
        self.exports_dir = root / "exports"
        self.user_assets_ttl = (root / "kg" / "user_assets.ttl") if data_dir or env_dir else (KG_DIR / "user_assets.ttl")
        self.ensure_dirs()

    def ensure_dirs(self) -> None:
        self.custom_sprites_dir.mkdir(parents=True, exist_ok=True)
        self.audio_dir.mkdir(parents=True, exist_ok=True)
        self.exports_dir.mkdir(parents=True, exist_ok=True)
        self.user_assets_ttl.parent.mkdir(parents=True, exist_ok=True)


def is_safe_filename(name: str) -> bool:
    if not name or "/" in name or "\\" in name or ".." in name:
        return False
    if Path(name).name != name:
        return False
    return bool(_SAFE_FILENAME_RE.match(name))


def is_allowed_origin(origin: str | None) -> bool:
    if not origin:
        # Same-origin / non-browser clients (TestClient, curl, Electron local)
        return True
    return origin in ALLOWED_ORIGINS

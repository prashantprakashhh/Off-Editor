#!/usr/bin/env bash
# Freeze the Python FastAPI + rdflib/pyshacl backend into a standalone binary
# using PyInstaller so end-users do not need Python installed.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
OUT_DIR="$ROOT_DIR/desktop/resources/backend"
mkdir -p "$OUT_DIR"

cd "$BACKEND_DIR"
source .venv/bin/activate
pip install -q pyinstaller

pyinstaller \
  --noconfirm \
  --onefile \
  --name spritegraph-backend \
  --add-data "kg:kg" \
  --add-data "assets/sprites:assets/sprites" \
  --hidden-import uvicorn.logging \
  --hidden-import uvicorn.loops.auto \
  --hidden-import uvicorn.protocols.http.auto \
  --hidden-import uvicorn.protocols.websockets.auto \
  --hidden-import rdflib.plugins.parsers.turtle \
  --hidden-import rdflib.plugins.serializers.turtle \
  --distpath "$OUT_DIR" \
  run_desktop.py

echo "Bundled standalone backend into $OUT_DIR"

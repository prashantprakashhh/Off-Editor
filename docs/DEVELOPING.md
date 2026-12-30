# Developing SpriteGraph Studio v2

## Architecture
- **Scene Engine (`frontend/src/engine/`):** Pure strict-TypeScript module with zero React or DOM dependencies (`compile`, `evaluate`, `draw`, `hitTest`, `sentenceParser`, `interactions`, `schema`). Preview, card thumbnails, click hit-testing, and export all share this single engine.
- **Paper Theatre UI (`frontend/src/App.tsx`, `frontend/src/components/`):** React 18 + Vite + locally bundled Shantell Sans & Atkinson Hyperlegible fonts. Uses `ProjectStore` (`frontend/src/store/projectStore.ts`) with undo/redo and `localStorage` autosave.
- **Export Worker (`frontend/src/export/exportWorker.ts`):** Renders frames via `OffscreenCanvas` using the same `draw()` and streams raw RGBA bytes over a local WebSocket (`/api/export/stream`) with per-frame ACK backpressure.
- **Backend (`backend/`):** FastAPI bound to `127.0.0.1`, serving:
  - `GET /api/rules`: compact JSON rules bundle compiled from `backend/kg/ontology.ttl`, `assets.ttl`, and `user_assets.ttl` (`rdflib`).
  - `POST /api/validate`: dynamic SHACL validation (`pyshacl`) derived from ontology limits.
  - `POST /api/assets/upload` & `POST /api/audio/upload`: decoded image/audio validation, FFmpeg WAV conversion, Rhubarb / RMS lip-sync.
  - `WS /api/export/stream`: FFmpeg streaming encoder (MP4 H.264 + AAC with multi-track audio mixing & sidechain music ducking, or GIF).
- **Desktop Packaging (`desktop/`):** Electron wrapper spawning the frozen Python backend + bundled FFmpeg/Rhubarb binaries offline.

## Local Setup & Commands

### Backend
```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest -v
uvicorn main:app --host 127.0.0.1 --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run typecheck
npm test
npm run build
npm run dev
```

### Real-Browser Acceptance Test
Start backend + frontend (with an isolated `SPRITEGRAPH_DATA_DIR`), then run:
```bash
cd frontend
node tests/acceptance_e2e.mjs
```

## Building & Signing Desktop Installers (Phase 6)
1. Build frontend production bundle: `cd frontend && npm run build`
2. Freeze Python backend: `./desktop/scripts/bundle-backend.sh`
3. Place platform `ffmpeg` (and optional `rhubarb`) binaries in `desktop/resources/bin/`
4. Build installer:
   - macOS: `cd desktop && npm install && npm run pack:mac`
   - Windows: `cd desktop && npm install && npm run pack:win`
   - Linux: `cd desktop && npm install && npm run pack:linux`
5. **Code signing (owner responsibility):**
   - **macOS:** Export Developer ID Application `.p12` certificate into `CSC_LINK` + `CSC_KEY_PASSWORD`, and set `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` for notarization.
   - **Windows:** Supply code-signing `.pfx` in `CSC_LINK` + `CSC_KEY_PASSWORD`.
   - Automated builds for all three platforms are configured in `.github/workflows/release.yml`.

See [docs/LICENSES.md](LICENSES.md) for FFmpeg (H.264/GPL), Rhubarb, and font licences.

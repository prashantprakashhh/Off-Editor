# SpriteGraph Studio v2 — Progress

## Run 1: Phases 0, 1, 2

### Phase 0: Setup
- [x] Read all v1 source files and `BUILD_PROMPT.md`
- [x] Confirm clean v1 baseline commit on `main`
- [x] Add `.gitignore`, `docs/BRIEF.md`, `AGENTS.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/PLAN.md`
- [x] Install backend venv & frontend dependencies; verify v1 tests pass (5/5 passed)
- [x] Launch v1 app in real browser and capture baseline screenshot (`docs/screenshots/phase0-v1-baseline.png`)
- [x] Write failing tests reproducing all 8 main bugs from Section 3 (`backend/tests/test_v1_bugs.py`, `frontend/tests/v1_browser_bugs.mjs`)

### Phase 1: Safe (Backend Hardening)
- [x] Separate `user_assets.ttl` with `rdflib` serialization and atomic writes (Bug 4)
- [x] UUID-based custom asset IDs; support duplicate & non-Latin/emoji names (Bug 5)
- [x] Validate image uploads by decoding, enforce size/dimension limits, no stray files on failure
- [x] Validate audio uploads, convert to WAV via FFmpeg, Rhubarb / multi-shape RMS lip-sync
- [x] Fix FFmpeg export with short/long audio (`-af apad -t <duration>`) and streaming frames without RAM bloat (Bugs 1 & 6)
- [x] Security: bind `127.0.0.1`, restrict CORS/Origin, block path traversal in `audioFile`
- [x] Fix missing `endX` 500, align floor limits in ontology/shapes, fix float duration validation
- [x] Isolate tests with `tmp_path`; decouple `start.sh`/`start.bat` from running pytest
- [x] Run backend tests (16/16 passed) + browser check (0 pageErrors) + screenshot (`docs/screenshots/phase1-safe.png`)

### Phase 2: Engine (Pure TS Scene Engine, Richer KG, Streamed Export)
- [x] Upgrade KG ontology, assets, shapes with 1920×1080 foot-point rules, settings, perspective, light, and ≥15 interactions
- [x] Serve compact JSON rules bundle at `GET /api/rules` and full SHACL validation at `POST /api/validate`
- [x] Migrate frontend to strict TypeScript (`tsc --noEmit` 0 errors) + Vitest (7/7 passed)
- [x] Build pure TS scene engine (`compile`, `evaluate`, `draw`, `hitTest`) with v2 versioned JSON schema + v1 migration
- [x] Build undo/redo + localStorage autosave + project file save/load store (Bug 8)
- [x] Separate body & mouth channels (Bug 3), foot-point positioning, perspective depth/scale, accurate mid-scene `hitTest` (Bug 7), drag keeps position (Bug 2)
- [x] Build Web Worker + WebSocket streamed FFmpeg export (`WS /api/export/stream`) with backpressure, cancel/cleanup, MP4/GIF, 16:9/9:16/1:1, audio mixing & ducking
- [x] Remove Python sprite animation copy from `backend/renderer/engine.py`
- [x] Verify preview vs export pixel-for-pixel match before compression (`0` differing bytes across 5 timestamps)
- [x] Verify 60s export stays under 500 MB RAM (`test_bug6_60s_streamed_export_stays_under_500mb_ram` passed)
- [x] Run all backend (13/13) + frontend (7/7) + real Chrome browser tests (0 errors) + screenshots (`docs/screenshots/phase2-engine.png`, `docs/screenshots/phase2-midscene.png`)

---

## Run 2: Phases 3, 4, 5
### Phase 3: Theatre
- [ ] Cut-paper + risograph UI, stage, toy box, verb wheel, magnetic drops, story ribbon, undo, autosave, first art set (3 chars, 2 settings, 8 props)

### Phase 4: Story
- [ ] Typed sentences (`+` grammar), voices, lip-sync, bubbles, scenes, transitions, music, virtual camera, formats (16:9, 9:16, 1:1)

### Phase 5: Delight
- [ ] Full art set (10 chars, 15 settings, 40 props), 6 story templates, sun dial, house lights, opening night, first launch, own pictures, toy box packs

---

## Run 3: Phase 6 & Section 9
### Phase 6: Ship
- [ ] Electron desktop app bundling Python service, FFmpeg, Rhubarb; CI workflows; `docs/LICENSES.md`

### Section 9: Final Acceptance Tests
- [ ] Sample 6-line script works end-to-end and exports
- [ ] First-time user real-browser test from clean install
- [ ] All 8+ bugs passing, 20-scene preview=export match, audio lengths, Unicode/duplicate uploads, undo/redo/reload, forbidden words scan, zero external network requests
- [ ] Design review at 1280×720 and 1920×1080 (2 passes)
- [ ] Final README, `docs/DEVELOPING.md`, and closing report

---

## Files Changed Log
- **Run 1 (Phases 0, 1, 2):**
  - Added: `.gitignore`, `AGENTS.md`, `docs/BRIEF.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/PLAN.md`
  - Added: `backend/config.py`, `backend/renderer/export_stream.py`, `backend/tests/test_v1_bugs.py`
  - Updated: `backend/main.py`, `backend/kg/ontology.ttl`, `backend/kg/assets.ttl`, `backend/kg/shapes.ttl`, `backend/kg/engine.py`, `backend/renderer/engine.py`, `backend/tests/test_end_to_end.py`, `start.sh`, `start.bat`
  - Added: `frontend/tsconfig.json`, `frontend/package-lock.json`, `frontend/src/vite-env.d.ts`, `frontend/src/main.tsx`, `frontend/src/App.tsx`, `frontend/src/engine/types.ts`, `frontend/src/engine/schema.ts`, `frontend/src/engine/compiler.ts`, `frontend/src/engine/evaluator.ts`, `frontend/src/engine/renderer.ts`, `frontend/src/engine/hitTest.ts`, `frontend/src/engine/index.ts`, `frontend/src/engine/__tests__/engine.test.ts`, `frontend/src/store/projectStore.ts`, `frontend/src/export/exportWorker.ts`, `frontend/src/export/exportClient.ts`, `frontend/tests/v1_browser_bugs.mjs`, `frontend/tests/phase2_browser_verify.mjs`
  - Updated: `frontend/index.html`, `frontend/package.json`, `frontend/vite.config.js`, `frontend/src/index.css`
  - Removed: `frontend/src/App.jsx`, `frontend/src/main.jsx`

# SpriteGraph Studio v2 — Implementation Plan

## Run 1: Phases 0, 1, and 2

### Phase 0: Setup & Bug Reproduction
1. Add `.gitignore`, `docs/BRIEF.md`, `AGENTS.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, and `docs/PLAN.md`.
2. Create Python 3.12 venv in `backend/.venv`, install `backend/requirements.txt`, install `frontend/node_modules`, and verify v1 `pytest` passes.
3. Run v1 backend + frontend, verify in headless Chromium via Playwright, and inspect baseline screenshot.
4. Write failing tests reproducing all 8 main bugs from `docs/BRIEF.md` Section 3:
   - Backend (`backend/tests/test_v1_bugs.py`):
     - Bug 1: 2s voice on 5s scene export fails or produces truncated video.
     - Bug 4: Uploading sprite labelled `The "Boss"` corrupts `assets.ttl` on restart.
     - Bug 5: Two sprites named `"Cat"` or non-Latin names collide into one asset.
     - Bug 6: 60s export buffers all frames in memory instead of streaming.
   - Frontend / Engine (`frontend/tests/` or `backend/tests/`):
     - Bug 2: Dragged desk slides back during playback (`endX/endY` not updated).
     - Bug 3: Walking overrides talking for 92% of scene instead of combining body & mouth.
     - Bug 7: Mid-scene click hit-testing checks start position instead of current position.
     - Bug 8: Refreshing loses all work (no autosave / undo / redo).

### Phase 1: Safe (Backend Hardening)
1. Refactor `KGEngine` to accept configurable paths (`user_assets_path`, `custom_assets_dir`) so built-in `assets.ttl` is never mutated and tests run in `tmp_path`.
2. Serialize `user_assets.ttl` via `rdflib.Graph.serialize(format="turtle")` with atomic `tempfile` + `os.replace`.
3. Assign `uuid.uuid4()` to every custom asset URI and ID.
4. Harden `/api/assets/upload`: decode with Pillow (`verify()` + `load()`), enforce max size (10 MB) and max dimensions (4096×4096), return 400 on invalid image without leaving stray files.
5. Harden `/api/audio/upload`: decode/probe via FFmpeg/ffprobe, enforce max size (25 MB) and duration (≤ 180s), convert any audio to 16kHz mono PCM WAV, run Rhubarb if present else multi-shape RMS loudness lip-sync (`X/A/B/C/D`).
6. Fix `render_scene_video`: stream frames directly into FFmpeg stdin, cache loaded sprite sheets, use `-af apad -t <duration>` (never `-shortest`), return explicit error if FFmpeg is missing when audio is present, and reject path traversal in `audioFile`.
7. Restrict CORS to `127.0.0.1`/`localhost` origins, fix `endX=None` 500 in affordances, use float duration in SHACL validation, align floor limits in `ontology.ttl` and `shapes.ttl`, and update `start.sh`/`start.bat` to launch without running pytest.

### Phase 2: Engine (Pure TS Engine, v2 Format, Richer KG, Streamed Export)
1. Upgrade `backend/kg/ontology.ttl`, `assets.ttl`, `shapes.ttl`, and `engine.py` for v2:
   - 1920×1080 world, foot-point positioning.
   - Settings with walkable floor bounds, sky bounds, horizon, perspective scale, light direction.
   - Props with interaction points (stand offset, facing, action, optional hand/seat offset).
   - Characters with capabilities; Actions with plain-language verb forms, default durations, and combinable pairs.
   - ≥ 15 working interactions (work at desk, sit on chair/sofa, open door & leave, knock, pick up, put down, give, kick ball, drink, read, switch lamp, ride bike, pet animal, wave, talk face to face).
   - Single-source-of-truth limits shared between ontology and SHACL shapes; max duration 180s.
   - `GET /api/rules` returning compact JSON rules bundle; `POST /api/validate` running full SHACL validation on v2 projects.
2. Migrate `frontend/` to strict TypeScript (`tsconfig.json`) + Vitest:
   - `frontend/src/engine/types.ts` & `schema.ts`: v2 versioned JSON schema + validator + v1 migration.
   - `frontend/src/engine/compiler.ts`: `compile(project, rules): CompiledStory` (sequential beats, `with: "previous"`, distance-based walk duration, separate body & mouth channels, interaction snapping).
   - `frontend/src/engine/evaluator.ts`: `evaluate(story, timeSeconds): FrameState` (foot-point positions, perspective scale, depth sort, body pose + mouth viseme, facing, virtual camera for 16:9 / 9:16 / 1:1).
   - `frontend/src/engine/renderer.ts`: `draw(ctx, frameState, assets): void` (single drawing function for preview, thumbnails, and export).
   - `frontend/src/engine/hitTest.ts`: `hitTest(frameState, x, y): actorId | null` (exact screen-space hit test at current time).
   - `frontend/src/store/projectStore.ts`: single store with undo/redo, `localStorage` autosave, and JSON project import/export.
3. Implement streamed export:
   - Backend `WS /api/export/stream` (origin-checked): streams raw RGBA frames directly to FFmpeg (`libx264` MP4 or GIF), mixes multiple voice clips + music with ducking while speaking, supports Cancel + partial file cleanup, fails cleanly if FFmpeg missing.
   - Delete Python Pillow frame animation loop from `backend/renderer/engine.py`.
   - Frontend `exportWorker.ts` (`OffscreenCanvas`) + client controller driving `compile`/`evaluate`/`draw` and streaming frames with backpressure + progress thumbnail + Cancel.
4. Wire the temporary v2-engine-backed UI so Phase 2 is runnable end-to-end in a real browser, verify pixel-for-pixel preview vs export match and 60s export < 500 MB RAM, and verify all tests pass.

## Future Runs
- **Run 2 (Phases 3–5):** Paper-theatre UI, layered SVG paper-cut art set, verb wheel, magnetic drops, story ribbon, typed-sentence grammar, voice recorder, templates, sun dial, house lights, opening night, own pictures, packs.
- **Run 3 (Phase 6 + Section 9):** Electron packaging + CI + licenses + all final acceptance tests + 2-pass design review + user README & `docs/DEVELOPING.md`.

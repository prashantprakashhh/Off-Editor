# SpriteGraph Studio v2 — Progress

## Run 1: Phases 0, 1, 2 (committed at `0ed0502`)
- [x] Phase 0: Setup, `.gitignore`, docs, plan, failing tests for all 8 main bugs
- [x] Phase 1: Safe backend (separate `user_assets.ttl`, atomic rdflib writes, UUIDs, decoded image/audio validation, FFmpeg audio padding & streaming, CORS/Origin/path-traversal security)
- [x] Phase 2: Pure strict-TypeScript scene engine (`compile`, `evaluate`, `draw`, `hitTest`), v2 project format, richer KG (`/api/rules`, `/api/validate`, 15+ interactions), undo/redo/autosave store, Web Worker + WebSocket streamed FFmpeg export

## Run 2 & 3: Phases 3, 4, 5, 6 & Section 9
### Phase 3: Theatre
- [x] Cut-paper + two-ink risograph UI (`#E9EEF2`, `#17203A`, `#2B45E8`, `#FF5A4F`, `#FFD23F`, `#9BE3C3`), locally bundled Shantell Sans & Atkinson Hyperlegible fonts, original hand-cut SVG icons, single `strings.ts`, automated forbidden-words scan
- [x] Pop-up stage unfold animation, Toy box drawer, radial Verb wheel with hover live preview, magnetic drops with ghost preview, Story ribbon (live thumbnails, drag-reorder, stretch, stack toggle, playback bead), zero number boxes

### Phase 4: Story
- [x] Fixed KG-fed sentence grammar (`sentenceParser.ts`, `+` SentenceBar, autocomplete, 3 closest clickable suggestions, multi-actor `Mia and Sam leave`)
- [x] In-app one-button voice recording + file upload (`VoiceRecorderModal.tsx`), 8 speech bubble styles, multi-scene tabs + 5 scene transitions, procedural music (`soundSynth.ts`), virtual camera & formats (16:9, 9:16, 1:1)

### Phase 5: Delight
- [x] Full art set: 10 varied characters (incl. wheelchair user Leo & animals Pip/Mochi), 15 settings, 40 props
- [x] 6 finished story templates (`templates.ts`), draggable Sun dial, House lights on Play, Opening night curtain reveal, First launch auto-play + 3 contextual hints, Own pictures modal (`+`/`−` strip stepper), Toy box `.sgpack.json` packs

### Phase 6: Ship
- [x] Electron desktop app (`desktop/main.cjs`, `desktop/preload.cjs`, `desktop/package.json`), PyInstaller backend freeze script (`desktop/scripts/bundle-backend.sh`, `backend/run_desktop.py`), CI release workflow for macOS/Windows/Linux (`.github/workflows/release.yml`), and third-party licences (`docs/LICENSES.md`)
- [ ] Building & code-signing the native `.dmg`/`.exe`/`.AppImage` installers (owner supplies signing certificates; exact steps in `docs/DEVELOPING.md`)

### Section 9: Final Acceptance Tests
- [x] Sample 6-line script works end-to-end and exports
- [x] First-time user real-browser test from clean install passed in Chrome
- [x] All 8+ bugs passing, 20-scene preview=export pixel match (`0` differing bytes), short/equal/long audio lengths, Unicode/duplicate uploads, undo/redo/reload, forbidden-words scan (0 hits), zero external network requests
- [x] Design review at 1280×720 and 1920×1080 (2 passes: fixed Toy box overlap, House lights topbar dissolve, topbar button wrapping, Verb wheel verification)
- [x] Updated user-facing `README.md`, `docs/DEVELOPING.md`, and closing report

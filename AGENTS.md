# SpriteGraph Studio v2 — Agent Guidelines

Full build brief: [docs/BRIEF.md](docs/BRIEF.md)
Progress tracker: [docs/PROGRESS.md](docs/PROGRESS.md)
Design & architecture decisions: [docs/DECISIONS.md](docs/DECISIONS.md)
Implementation plan: [docs/PLAN.md](docs/PLAN.md)

## Product Rules (Section 1 & 5)
- **Goal:** A person who has never animated anything opens the app and has a cartoon they want to share within 5 minutes.
- **Three rules:**
  1. Easy beats powerful. If a feature needs explaining, redesign it.
  2. The technology is invisible. The knowledge graph makes things feel smart; the user never hears about it.
  3. It must delight. Cut-paper + two-ink risograph theatre, never a generic video editor.
- **Keep offline & zero-AI:** No accounts, no cloud sync, no telemetry, no generative AI in the running app.
- **Forbidden UI words (never expose to users):** knowledge graph, KG, RDF, SHACL, SPARQL, ontology, affordance, entity, asset, sprite, instance, zone, behavior, z-index, state, keyframe, FFmpeg, render, validate, codec, FPS, backend, coordinates.

## Workflow & Git Rules (Section 2)
- **NEVER commit, stage, push, or run any git command that changes the repo** (`init`, `add`, `commit`, `push`, `stash`, `reset`, `checkout`, `merge`, `rebase`, `tag`). Only read-only git commands (`git status`, `git diff`, `git log`) are allowed.
- Complete at least 3 full phases per run (Run 1: Phases 0–2; Run 2: Phases 3–5; Run 3: Phase 6 + Section 9).
- Finish and test each phase before starting the next. Never mark something done unless you have run it. Never weaken or skip tests.
- Test in a real browser, inspect screenshots, fix weak spots, and keep `docs/PROGRESS.md` up to date.
- At the end of a run, stop and output the exact `READY TO COMMIT` handoff with exact file paths (never `git add .` or `git add -A`).

## Architecture Rules (Section 4)
- **One engine in strict TypeScript** (`frontend/src/engine/`): `compile()`, `evaluate()`, `draw()`, `hitTest()` — pure module with no React/DOM dependency. Preview, thumbnails, clicking, and export all use it.
- **1920×1080 world**, foot-point positioning, separate body & mouth channels, versioned JSON project format (`version: 2`).
- **Python backend** (`backend/`): `rdflib` + `pyshacl` KG rules source of truth (`/api/rules`, `/api/validate`), safe upload handling, audio conversion + lip-sync, and FFmpeg WebSocket streaming export. Bind to `127.0.0.1`, restrict CORS/Origins.

## Commands
- **Backend setup:** `cd backend && /opt/homebrew/bin/python3.12 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt`
- **Backend tests:** `cd backend && .venv/bin/pytest -v`
- **Backend dev server:** `cd backend && .venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000`
- **Frontend setup:** `cd frontend && npm install`
- **Frontend tests:** `cd frontend && npm test`
- **Frontend typecheck & build:** `cd frontend && npm run typecheck && npm run build`
- **Frontend dev server:** `cd frontend && npm run dev`

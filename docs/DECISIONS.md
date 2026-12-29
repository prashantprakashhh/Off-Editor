# Architectural & Design Decisions

## 2026-12-29 — Phase 0
1. **Python Runtime:** Use `/opt/homebrew/bin/python3.12` for `backend/.venv` instead of macOS system Python 3.9 for modern typing, better wheel support, and faster execution.
2. **Test Isolation:** Backend tests will override storage directories (`custom_sprites`, `audio`, `exports`, `user_assets.ttl`) via environment variables / FastAPI dependency or engine constructor args pointing to pytest `tmp_path` so running tests never mutates tracked files or leaves stray exports in the repo.
3. **Browser Automation:** Use Playwright (installed as a devDependency or via `npx` with Chromium) to drive the real app in headless Chromium and capture screenshots in `docs/screenshots/` (gitignored) for visual inspection at the end of each phase.
4. **User Asset Persistence:** Built-in KG catalog lives in `backend/kg/assets.ttl` (read-only at runtime). User-uploaded assets are persisted to `backend/kg/user_assets.ttl` using `rdflib` serialization + atomic temp-file `os.replace`.

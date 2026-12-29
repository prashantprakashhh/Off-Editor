# SpriteGraph Studio v1.0 - Offline KG-Powered 2D Video Editor

An offline, zero-AI, drag-and-drop 2D sprite animation studio powered by a local **Knowledge Graph (RDF/OWL + SPARQL + SHACL)**, **React + HTML5 Canvas**, and **Python + FFmpeg**.

## Open in VS Code & Run
1. Unzip `spritegraph-studio-final.zip` and open the `spritegraph-studio-final` folder in **VS Code**.
2. Open the VS Code integrated terminal (`Ctrl + ~`) and run:
   - **macOS / Linux:** `chmod +x start.sh && ./start.sh`
   - **Windows:** `start.bat`
3. Or use VS Code Tasks (`Cmd/Ctrl + Shift + P` → **Tasks: Run Task**):
   - Run `1. Setup Backend (venv + pip)` and `2. Setup Frontend (npm install)` once.
   - Then press `Cmd/Ctrl + Shift + B` to run **Launch SpriteGraph Studio (Backend + Frontend)** in parallel.
4. Open **http://localhost:5173** in your browser.

## What's Inside
- **True Drag-and-Drop onto Canvas:** Drag sprites from the KG Asset Library onto exact coordinates on the 16:9 stage. The Knowledge Graph snaps Birds to the `Sky` zone (`SineWaveFlight`) and Characters/Furniture to the `Floor` zone (`AutoWalk`).
- **Upload Your Own Sprites:** Upload any horizontal PNG sprite sheet in the left panel; the backend automatically calculates frame dimensions and persists new RDF triples to `backend/kg/assets.ttl`.
- **Offline Voice & Lip-Sync:** Upload a `.wav`, `.ogg`, or `.mp3` voice track. Uses **Rhubarb Lip Sync** if installed, or a built-in pure-Python amplitude analyzer to trigger `talk` frames automatically and mux audio into the exported MP4.
- **Object Affordances:** Walk a character near the `Laptop Desk` to automatically trigger the `Work` affordance.
- **SHACL Scene Linter:** Validates gravity (`GroundedEntity` on Floor), sky bounds (`FlyingProp` in Sky), and duration before exporting.
- **FFmpeg Video Export:** Pipes rendered 24 FPS frames + audio into `ffmpeg` for `.mp4` output (with automatic `.gif` fallback if FFmpeg is not on your PATH).

# Build brief: SpriteGraph Studio v2

You are the lead engineer and product designer on this project. The current folder holds v1: a React + Vite frontend and a FastAPI backend with an RDF knowledge graph, a Pillow renderer and FFmpeg. Turn it into a finished product, phase by phase, using this brief.

## 1. The goal

**A person who has never animated anything opens the app and has a cartoon they want to share within 5 minutes.**

- **Who it's for:** teachers and small creators making 30-60 second story or explainer videos.
- **The promise:** "Make a cartoon in 5 minutes. No drawing, no AI, nothing leaves your computer."
- **The magic moment:** you drop a character beside a desk, and they already know how to use it.

Three rules settle every trade-off:

1. **Easy beats powerful.** If a feature needs explaining, redesign it.
2. **The technology is invisible.** The knowledge graph makes things feel smart. The user never hears about it.
3. **It must delight.** It should look like no other video editor.

**Keep from v1:** fully offline, no AI in the running app, the RDF/OWL + SPARQL + SHACL knowledge graph as the source of rules, FFmpeg export to MP4 and GIF, uploading your own sprites, and automatic lip-sync.

**Do not build:** accounts, cloud sync, live collaboration, a mobile app, telemetry, or generative AI features.

## 2. How to work

1. Read every source file before changing anything. Run the app and the existing tests.
2. **Never commit. The owner makes every commit by hand.** Don't run any git command that changes the repository, its history or its branches: no `init`, `add`, `commit`, `push`, `stash`, `reset`, `checkout`, `merge`, `rebase` or `tag`. This applies to subagents, scripts and hooks too. You may use read-only commands such as `git status`, `git diff` and `git log`. At the end of each run (see rule 4), stop and send the owner a commit handoff in this form:

   ````
   READY TO COMMIT: <phases finished and what now works, in one line>
   Tests: <what you ran and the result>
   Check it yourself: <one quick thing to try in the app>

   Run:
   ```
   git add <the exact files or folders for this commit>
   git commit -m "<type>: <short summary>" -m "<what changed and why>"
   ```
   Reply "done" and I'll continue.
   ````

   List exact paths, never `git add .` or `git add -A`. Make sure the commands work in the owner's shell. Wait for "done", then confirm with `git status` and `git log -1` before making more changes. Give one commit per phase where the phases touched different files. Where they share files, combine them into one commit whose message lists each phase, because the owner can't easily split a file by hand.

   Before changing anything, check with `git log` and `git status` that v1 is already committed. If it is, start straight away. If not, send a handoff for v1 untouched first, including `git init` if needed. Add a proper `.gitignore` in phase 0.
3. Save this brief as `docs/BRIEF.md`. Create a short `AGENTS.md` with the rules from sections 1, 2, 4 and 5, the commands to run and test the app, and a pointer to the brief. Create `docs/PROGRESS.md` with a checklist of every phase and acceptance test.
4. Write an implementation plan, then start. **Complete at least 3 full phases in every run, without stopping between them:**
   - Run 1: phases 0, 1 and 2
   - Run 2: phases 3, 4 and 5
   - Run 3: phase 6 and all of section 9

   Finish and test each phase before starting the next. Three phases in one run never means three half-finished ones. Between phases, post a short progress note with the test results and screenshot locations, and keep going. Stop early only for the v1 handoff, or for something that costs money, needs credentials, or would delete the user's own data.
5. For each phase: write the tests, build it, run all tests, use the app in a real browser, take screenshots, look at them critically, fix what's weak, list the files changed in `PROGRESS.md`, and go on to the next phase in the run. Send the commit handoff when the run ends.
6. If you lose context, re-read `AGENTS.md`, `docs/PROGRESS.md` and the relevant part of `docs/BRIEF.md` before continuing.
7. Be honest. Never mark something done that you haven't run. Never weaken or skip a test to make it pass. Leave no stubs, dead buttons or "coming soon". If something can't be finished, leave it out of the interface and record it in `PROGRESS.md`.
8. If you truly can't finish 3 phases in a run, finish the current one properly, send the commit handoff, and say what stopped you.
9. Choose sensible defaults for small decisions and record the important ones in `docs/DECISIONS.md`.

## 3. Known problems in v1

These were found by running v1. Reproduce each one with a failing test first, then fix it. Where the rebuild in section 4 replaces the code, the new code must pass the same test.

**Must fix**

| # | Problem | Cause | Required result |
|---|---|---|---|
| 1 | Export fails silently when the voice is clearly shorter than the scene (2 s voice, 5 s scene) | `-shortest` in `backend/renderer/engine.py` closes FFmpeg early, giving `BrokenPipeError`; the frontend ignores the error | Video always lasts the full scene. `-af apad -t <duration>` was tested and works. Every failure shows a friendly message |
| 2 | A dragged desk slides back during playback | Dragging updates `x, y` but not `endX, endY` | Things stay where they are put |
| 3 | The hero talks for only 0.4 s of 5 s of speech | Walking overrides talking for 92% of the scene | Characters can walk and talk at the same time |
| 4 | Uploading a sprite labelled `The "Boss"` stops the app starting next time | Raw text is appended to `assets.ttl` | Any label is safe. rdflib serializes the file, writes are atomic, and user assets live in a separate file |
| 5 | Two sprites named "Cat", or any two names in non-Latin scripts, merge into one | IDs come from Latin letters only | Every asset has a UUID |
| 6 | A 60 s export used about 2.9 GB of RAM | Every frame is held in memory and sheets are reopened per frame | Frames are streamed. Memory stays roughly flat however long the video is |
| 7 | You can't click a character where they appear mid-scene | Clicks are checked against the start position | Clicks match what is on screen at the current time |
| 8 | Refreshing loses all work | No saving | Autosave, project files, undo and redo |

**Also fix**

- `y` is the top of the sprite, so a new street lamp falls off the bottom of the screen and scaling pushes feet through the floor.
- A character walking away from the desk still "works" at the end. Walking past it does nothing.
- The desk triggers about 50 px away on its left, but only when overlapping on its right.
- Validation ignores end positions and scale, and rounds duration down (60.9 s passes the 60 s limit).
- Floor limits are 330-465 in `ontology.ttl` and 300-490 in `shapes.ttl`.
- Preview and export disagree: a paused preview shows the wrong pose.
- The bird ignores its end position, always flies right, and is drawn 40 px off its set position.
- The affordance endpoint returns a 500 when `endX` is missing.
- A fake PNG returns a 500 and leaves a stray file behind.
- One drag sends about 40 server requests.
- `instanceId` uses 4 digits of the clock, so IDs can collide.
- `audioFile` can point outside the audio folder, and CORS allows every website.
- `start.sh` won't launch the app if a test fails, and tests leave files in the real project folders.

**Not a bug:** older notes say negative coordinates crash Pillow. This was tested on versions 10.4 to 13.0 and doesn't happen. Don't spend time on it.

## 4. Architecture

### One engine for everything

Write the scene engine once, in TypeScript, as a pure module with no React or DOM code:

```ts
compile(project, rules): CompiledStory          // sentences and actions -> exact times and paths
evaluate(story, timeSeconds): FrameState        // every actor's position, pose, mouth, facing, depth
draw(ctx, frameState, assets): void             // the only drawing code in the app
hitTest(frameState, x, y): actorId | null
```

Preview, thumbnails, clicking and export must all use these functions. Delete the Python copy of the animation logic. The same input must always give the same output.

### Project format

Versioned JSON, validated on load, with a migration path. Shape:

```json
{
  "version": 2,
  "title": "Mia's big idea",
  "format": "16:9",
  "scenes": [{
    "id": "uuid",
    "setting": "office",
    "timeOfDay": 0.7,
    "actors": [{ "id": "uuid", "assetId": "uuid", "name": "Mia", "foot": { "x": 420, "y": 930 }, "size": 1 }],
    "beats": [
      { "id": "uuid", "actor": "uuid", "do": "walkTo", "target": "uuid" },
      { "id": "uuid", "actor": "uuid", "do": "say", "text": "I have an idea!", "audio": null, "with": "previous" },
      { "id": "uuid", "actor": "uuid", "do": "use", "target": "uuid", "seconds": 2 }
    ]
  }]
}
```

- Use a 1920×1080 world. **Position everything by its foot point.** Depth order and perspective size come from the foot's Y position and the setting.
- Beats run one after another by default. `"with": "previous"` runs them together.
- Body and mouth are separate channels, so walking and talking combine.
- Walk time comes from distance and speed. Feet must not slide.
- A project lasts up to 3 minutes.

### The knowledge graph

Python keeps rdflib and pyshacl. The graph is the single source of truth for rules, and it must know more than v1:

- **Settings:** walkable floor area, sky area, horizon, perspective scale, light direction.
- **Props:** one or more interaction points, each with a stand position, facing direction, action, and optional hand or seat position.
- **Characters:** which actions they can perform.
- **Actions:** plain-language verb forms, default length, and which pairs can be combined.
- **Limits:** defined once. SHACL shapes use the same values as the ontology.

At startup, send the frontend one compact JSON rules bundle at `/api/rules`. Placement, magnetic snapping and suggestions then run instantly in the browser. Python remains responsible for loading and extending the graph, and for full SHACL validation before export.

Ship at least 15 working interactions, including: work at a desk, sit on a chair or sofa, open a door and leave, knock, pick up, put down, give to someone, kick a ball, drink, read, switch a lamp on or off, ride a bike, pet an animal, wave to someone, talk face to face.

### Export

- Draw frames with the same `draw()` in a worker, and stream them to Python over a local WebSocket with backpressure. Python only runs FFmpeg.
- Support 1080p MP4 and GIF, in 16:9, 9:16 and 1:1. For vertical and square, a virtual camera follows the action.
- Mix several voice clips, music and sound effects. Lower the music while someone speaks.
- Show progress with a moving thumbnail and a Cancel button. Clean up partial files.
- If FFmpeg is missing, say so plainly. Never silently drop the audio.

### Lip-sync

Convert any audio to WAV with FFmpeg first, then use Rhubarb for real mouth shapes. Without Rhubarb, use loudness to drive a few mouth openings. If a line has text but no recording, move the mouth for a natural reading time.

### Safety and quality

- Bind to 127.0.0.1. Restrict CORS, and check the origin on requests and WebSockets.
- Check uploads by decoding them. Limit file size, dimensions and duration. Never accept file paths from the client.
- Move the frontend to strict TypeScript. Split `App.jsx` into small components. Use one store with undo built in.
- Don't re-render React on every animation frame. Include lockfiles in the commit handoff.

## 5. Make it effortless

**Words the user must never see:** knowledge graph, KG, RDF, SHACL, SPARQL, ontology, affordance, entity, asset, sprite, instance, zone, behavior, z-index, state, keyframe, FFmpeg, render, validate, codec, FPS, backend, coordinates. Add an automated test that scans the interface text for these.

| v1 | v2 |
|---|---|
| KG Asset Library | Toy box |
| Validate Scene (SHACL) | *(automatic; no button)* |
| Export Video (FFmpeg) | Make my video |
| Register in Knowledge Graph | Add to toy box |
| Entity / Behavior / State | *(gone)* |
| "Floor zone violation" | "Mia is floating." **[Put her down]** |

- **No number boxes** in the normal interface. People drag, tap and choose.
- **No blank start.** The first launch opens a finished, funny 15-second story that starts playing. Then one line: "This is Mia. Give her something to do."
- **No manual tutorial.** Teach with three hints, each shown only at the moment it helps.
- **No dead ends.** Every problem is one plain sentence and one button that fixes it.
- **No fear.** Everything can be undone, including deleting and resetting. Saving is automatic and shown quietly.
- **Smart, never bossy.** Anything the app does automatically can be changed or removed with one tap.
- Use short, warm, clear wording with no baby talk. Keep all text in one file so it can be translated.

## 6. The interface: a pop-up paper theatre

Don't build a video editor with panels. **The whole app is a miniature paper theatre.** The stage fills the window, and everything else is a paper object that slides in when needed and gets out of the way.

```
┌──────────────────────────────────────────────────────────────┐
│  Mia's big idea ✎                    ↶ ↷      Make my video  │
│                                                              │
│        ╔════════════════════════════════════════╗            │
│   sun  ║                                        ║            │
│   dial ║              THE STAGE                 ║            │
│    ◐   ║        Mia ✨ ┄┄┄┄▸ desk               ║            │
│        ║                                        ║            │
│        ╚════════════════════════════════════════╝            │
│                                                              │
│  ▶  [Mia walks to the desk][Mia says "Done!"][Mia dances] ＋ │
│                      ▲ Toy box                               │
└──────────────────────────────────────────────────────────────┘
```

### Signature interactions (all required)

1. **Pop-up stage.** Dropped items unfold upright like a pop-up book, with a small bounce and a paper shadow. Changing scenes turns the whole stage like a page.
2. **The verb wheel.** Tap a character and a ring of paper tabs opens with things they can do *here*: near a chair, "Sit" appears; near a friend, "Talk to Sam" appears. The rules bundle fills it. Hovering over a tab shows a live preview on stage.
3. **Magnetic drops.** Drag a character near a prop and a ghost of them appears in the right place and pose. Let go and it happens.
4. **The story ribbon.** This replaces the timeline. Each card is a readable sentence with a tiny live picture. Drag to reorder, stretch to make longer, stack two to run them together, tap to edit. Playback moves along it like a bead on a string. Voice cards show a waveform.
5. **Just type it.** Press `+` and write `Mia walks to the desk` or `Mia says "Done!"`. It becomes a card and happens on stage. Names, verbs and props autocomplete. This is a fixed grammar fed by the knowledge graph, with no AI. Cards and sentences are the same data, so editing one updates the other. If a sentence isn't understood, offer the three closest things that would work.
6. **The sun dial.** Drag the sun or moon around the edge of the stage to change the time of day. Colours and shadows change live.
7. **House lights.** On Play, the interface folds away and the room darkens. On Stop, it returns.
8. **Opening night.** When a video is ready, the curtain opens and it plays on the stage, with Save and "Show in folder".

### Look

- **Style:** cut paper and two-ink risograph printing. Flat bold shapes, visible paper edges, light grain, and slightly misaligned ink on hover.
- **Colours:** paper `#E9EEF2`, ink `#17203A`, blue `#2B45E8`, coral `#FF5A4F`, sunshine `#FFD23F`, mint `#9BE3C3`. With the house lights down, the room becomes `#17203A`. Use ink-coloured text on coral, sunshine and mint, and white text on blue. Coral is for the main action only.
- **Type:** Shantell Sans for titles, cards and speech; Atkinson Hyperlegible for everything else. Bundle both locally, with their licences.
- **Icons:** one hand-cut set you draw as SVG. No emoji and no stock icon library.
- **Motion:** physical and quick, 150-350 ms, with slight overshoot. It should always show where something came from or went.
- **Sound:** soft paper sounds, off by default.
- **Avoid:** glass panels, purple gradients, dashboard cards, grey sidebars, rows of rounded boxes, or anything that looks like a template.

### Must also be true

- Everything works by keyboard, with visible focus. The stage and ribbon have screen-reader descriptions.
- Text contrast meets WCAG AA. Targets are at least 44 px. Reduced-motion settings are respected.
- It works from 1280×720 upward, and with touch on a tablet-size window.
- Playback holds 60 FPS with 10 characters on a normal laptop. Dragging feels instant.

## 7. Characters and content

Good art matters more than any other feature here. Replace the placeholder art with one original, consistent paper-cut set.

- Build characters as **layered paper puppets** in SVG: head, eyes, brows, mouth, body, arms, legs, joined at pivots. One shared skeleton means every action works for every character, and mouths move independently of the body.
- **Mouths:** the full Rhubarb set (A-H and X). **Moods:** happy, sad, angry, surprised, thinking, neutral.
- **Actions:** idle, walk, run, sit, talk, wave, point, jump, dance, work, pick up, carry, plus those the interactions need.
- **Contents:** 10 varied characters (ages, body shapes, skin tones, a wheelchair user, two animals), 15 settings, 40 props, 6 finished story templates, 8 speech bubble and title styles, 5 scene transitions, and simple original music and sound effects generated in code.
- **Start with 3 characters, 2 settings and 8 props.** Look at them on the stage and refine until they are charming. Only then draw the rest in the same style.
- Everything must be original. No known characters or brands, and no downloaded art without a clear licence recorded in `docs/LICENSES.md`.
- Keep the v1 sprites only as test files.

**Adding your own pictures:** drop in an image, see it stand on the stage, and choose "Someone", "Something" or "A place". For an animated strip, guess the frame count, show it moving, and let the user correct it with plus and minus buttons. Allow one strip per action. A single still picture still walks and talks, using a paper-puppet hop and wobble.

**Voices:** record inside the app with one button, or drop in a file. Each voice belongs to one spoken line. Allow microphone access only when the user presses Record.

**Packs:** save and open toy box packs as a single file, so users can share their creations.

## 8. Phases

Each phase ends with a working app, passing tests and screenshots. Each run of phases ends with a commit handoff to the owner.

| Phase | Build | Done when |
|---|---|---|
| **0. Setup** | Read, run, git, docs, plan | v1 runs, and failing tests exist for the 8 main bugs |
| **1. Safe** | Fix the backend bugs that survive the rebuild: uploads, IDs, storage, audio, security | Their tests pass |
| **2. Engine** | TypeScript engine, project format, richer graph, rules bundle, streamed export | Exported frames match preview frames before compression. A 60 s export stays under 500 MB in total |
| **3. Theatre** | Stage, toy box, verb wheel, magnetic drops, story ribbon, undo, autosave, first art set | A 15 s story can be made without typing a number |
| **4. Story** | Typed sentences, voices, lip-sync, bubbles, scenes, transitions, music, camera, formats | The sample script below works |
| **5. Delight** | Full art set, templates, sun dial, house lights, opening night, first launch, own pictures, packs | The first-time-user test passes |
| **6. Ship** | Electron desktop app with the Python service, FFmpeg and Rhubarb included | The installer for this computer's system works offline, without Python or Node installed |

For phase 6, use Electron so preview and export share one browser engine everywhere. Add CI builds for Windows, macOS and Linux. Record the licences of FFmpeg (including H.264 encoding), Rhubarb and the fonts. Signing certificates are the owner's job: leave clear steps. The developer start scripts must launch the app without running the tests.

## 9. Final acceptance tests

**Sample script.** Typing these lines must give a correct, exportable scene:

```
Mia walks to the desk
Mia works for 2 seconds
Sam walks to Mia
Sam says "Lunch?"
Mia says "Finally!"
Mia and Sam leave
```

**First-time user.** Drive a real browser from a clean install, using only what's visible on screen: watch the opening story, add a character, make them use a prop, add a spoken line, change the time of day, and make a video. If any step needs outside knowledge, redesign it.

**Automatic checks**

- Every problem in section 3 has a passing test.
- Preview and export frames match for 20 varied scenes, including paused times.
- Voice clips shorter than, equal to and longer than the scene all export correctly.
- Uploads survive a restart with names containing quotes, emoji, Hindi, Chinese and Arabic, and with duplicates.
- Undo and redo work for every action. A forced reload loses nothing.
- No forbidden words appear in the interface.
- The app makes no network requests outside this computer.

**Design review.** Take screenshots of first launch, the verb wheel, the toy box, the ribbon, typing, playback, export and an error, at 1280×720 and 1920×1080. For each, ask: Would someone screenshot this to show a friend? Is anything confusing? Does anything look like a generic template? Fix the three weakest things, then repeat once.

**Finish with:** an updated README for normal people, a separate `docs/DEVELOPING.md`, and a short report covering what works, what was tested and how, what is unfinished, and what the owner must do.

Start now with phase 0.

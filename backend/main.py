import io
import json
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from PIL import Image, UnidentifiedImageError

from config import (
    ALLOWED_ORIGINS,
    BUILTIN_SPRITES_DIR,
    MAX_IMAGE_BYTES,
    MAX_IMAGE_DIMENSION,
    StoragePaths,
    is_allowed_origin,
    is_safe_filename,
)
from kg.engine import KGEngine
from renderer.engine import analyze_lipsync, validate_and_convert_audio
from renderer.export_stream import FFmpegStreamSession, StreamExportError

storage = StoragePaths()
kg = KGEngine(user_assets_path=storage.user_assets_ttl)

app = FastAPI(title="SpriteGraph Studio API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(ALLOWED_ORIGINS),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def enforce_local_origin(request: Request, call_next):
    origin = request.headers.get("origin")
    if origin and not is_allowed_origin(origin):
        return JSONResponse(status_code=403, content={"detail": "Origin not allowed."})
    return await call_next(request)


def configure_storage(data_dir: Path) -> None:
    """Reconfigure runtime storage & reload KG (used by isolated tests)."""
    global storage, kg
    storage = StoragePaths(data_dir=data_dir)
    kg = KGEngine(user_assets_path=storage.user_assets_ttl)


@app.get("/assets/{filename}")
def serve_asset(filename: str):
    if not is_safe_filename(filename):
        raise HTTPException(status_code=400, detail="Invalid filename.")
    builtin = BUILTIN_SPRITES_DIR / filename
    if builtin.exists() and builtin.is_file():
        return FileResponse(builtin)
    custom = storage.custom_sprites_dir / filename
    if custom.exists() and custom.is_file():
        return FileResponse(custom)
    raise HTTPException(status_code=404, detail="Picture not found.")


@app.get("/audio/{filename}")
def serve_audio(filename: str):
    if not is_safe_filename(filename):
        raise HTTPException(status_code=400, detail="Invalid audio filename.")
    target = storage.audio_dir / filename
    if target.exists() and target.is_file():
        return FileResponse(target)
    raise HTTPException(status_code=404, detail="Audio not found.")


@app.get("/exports/{filename}")
def serve_export(filename: str):
    if not is_safe_filename(filename):
        raise HTTPException(status_code=400, detail="Invalid export filename.")
    target = storage.exports_dir / filename
    if target.exists() and target.is_file():
        return FileResponse(target)
    raise HTTPException(status_code=404, detail="Export not found.")


@app.get("/api/health")
def health():
    return {"status": "ok", "version": 2}


@app.get("/api/rules")
def get_rules():
    """Single compact JSON rules bundle loaded by the frontend at startup."""
    return kg.get_rules_bundle()


@app.get("/api/assets")
def get_assets(category: Optional[str] = None):
    return {"assets": kg.list_assets(category=category)}


@app.post("/api/validate")
async def validate_project(project: Dict[str, Any]):
    """Run full SHACL validation on a v2 project before export."""
    return kg.validate_project(project)


@app.post("/api/assets/upload")
async def upload_sprite(
    file: UploadFile = File(...),
    label: str = Form(...),
    category: str = Form("Character"),
    frameCount: int = Form(1),
):
    clean_label = label.strip()
    if not clean_label:
        raise HTTPException(status_code=400, detail="Please give your picture a name.")
    if frameCount < 1 or frameCount > 64:
        raise HTTPException(status_code=400, detail="Frame count must be between 1 and 64.")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"Image is too large (max {MAX_IMAGE_BYTES // (1024 * 1024)} MB).",
        )

    try:
        with Image.open(io.BytesIO(content)) as img:
            img.verify()
        with Image.open(io.BytesIO(content)) as img:
            img.load()
            w, h = img.size
            if img.format not in ("PNG", "WEBP", "JPEG", "GIF"):
                raise HTTPException(status_code=400, detail="Please upload a PNG, WebP, or JPEG image.")
            if w > MAX_IMAGE_DIMENSION or h > MAX_IMAGE_DIMENSION:
                raise HTTPException(
                    status_code=400,
                    detail=f"Image is too big ({w}x{h}). Maximum size is {MAX_IMAGE_DIMENSION}x{MAX_IMAGE_DIMENSION}.",
                )
            out_buf = io.BytesIO()
            img.convert("RGBA").save(out_buf, format="PNG")
            clean_png = out_buf.getvalue()
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(status_code=400, detail="That file isn't a valid image.")

    safe_name = f"custom_{uuid.uuid4().hex}.png"
    storage.ensure_dirs()
    dest = storage.custom_sprites_dir / safe_name
    dest.write_bytes(clean_png)

    frame_w = max(1, w // max(1, frameCount))
    asset = kg.register_custom_asset(
        label=clean_label,
        category=category,
        sprite_filename=safe_name,
        frame_count=max(1, frameCount),
        frame_width=frame_w,
        frame_height=h,
    )
    return {"status": "ok", "asset": asset}


@app.post("/api/audio/upload")
async def upload_audio(file: UploadFile = File(...)):
    content = await file.read()
    try:
        saved_name, saved_path, duration = validate_and_convert_audio(
            content, file.filename or "audio.wav", storage.audio_dir
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    cues = analyze_lipsync(saved_path)
    return {
        "status": "ok",
        "filename": saved_name,
        "url": f"/audio/{saved_name}",
        "duration": duration,
        "lipSyncCues": cues,
    }


@app.websocket("/api/export/stream")
async def export_stream_ws(websocket: WebSocket):
    origin = websocket.headers.get("origin")
    if origin and not is_allowed_origin(origin):
        await websocket.close(code=1008, reason="Origin not allowed")
        return

    await websocket.accept()
    session: Optional[FFmpegStreamSession] = None
    try:
        # 1. Expect JSON start message
        start_raw = await websocket.receive_text()
        start_msg = json.loads(start_raw)
        if start_msg.get("type") != "start":
            await websocket.send_json({"type": "error", "message": "Expected start message."})
            await websocket.close(code=1003)
            return

        session = FFmpegStreamSession(
            width=int(start_msg.get("width", 1920)),
            height=int(start_msg.get("height", 1080)),
            fps=int(start_msg.get("fps", 24)),
            duration=float(start_msg.get("duration", 5.0)),
            fmt=str(start_msg.get("format", "mp4")),
            audio_tracks=start_msg.get("audioTracks") or [],
            audio_dir=storage.audio_dir,
            exports_dir=storage.exports_dir,
        )
        await websocket.send_json({"type": "ready", "jobId": session.job_id})

        # 2. Receive binary RGBA frames or JSON finish/cancel
        while True:
            msg = await websocket.receive()
            if msg["type"] == "websocket.disconnect":
                if session and not session.closed:
                    session.cancel()
                return

            if "bytes" in msg and msg["bytes"] is not None:
                frame_num = session.write_frame(msg["bytes"])
                await websocket.send_json({"type": "ack", "frame": frame_num})
            elif "text" in msg and msg["text"] is not None:
                ctrl = json.loads(msg["text"])
                ctype = ctrl.get("type")
                if ctype == "cancel":
                    session.cancel()
                    await websocket.send_json({"type": "cancelled"})
                    return
                if ctype == "finish":
                    result = session.finish()
                    await websocket.send_json({"type": "done", **result})
                    return
    except StreamExportError as exc:
        if session:
            session.cancel()
        try:
            await websocket.send_json({"type": "error", "message": str(exc)})
        except Exception:
            pass
    except WebSocketDisconnect:
        if session and not session.closed:
            session.cancel()
    except Exception as exc:
        if session and not session.closed:
            session.cancel()
        try:
            await websocket.send_json({"type": "error", "message": f"Export error: {exc}"})
        except Exception:
            pass

import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from PIL import Image
from pydantic import BaseModel

from kg.engine import KGEngine
from renderer.engine import AUDIO_DIR, ASSETS_DIR, analyze_lipsync, render_scene_video

BASE_DIR = Path(__file__).resolve().parent
app = FastAPI(title="SpriteGraph Studio API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

kg = KGEngine()

app.mount("/assets", StaticFiles(directory=ASSETS_DIR), name="assets")
app.mount("/audio", StaticFiles(directory=AUDIO_DIR), name="audio")
app.mount("/exports", StaticFiles(directory=BASE_DIR / "exports"), name="exports")


class PlacementRequest(BaseModel):
    assetId: str
    dropX: float = 180
    dropY: float = 400


class SceneEntity(BaseModel):
    instanceId: str
    assetId: str
    name: Optional[str] = None
    x: float
    y: float
    endX: Optional[float] = None
    endY: Optional[float] = None
    zIndex: int = 10
    scale: float = 1.0
    state: str = "idle"
    behavior: Optional[str] = None
    lipSync: bool = False


class ScenePayload(BaseModel):
    width: int = 960
    height: int = 540
    fps: int = 24
    duration: float = 5.0
    audioFile: Optional[str] = None
    lipSyncCues: Optional[List[Dict[str, Any]]] = None
    entities: List[SceneEntity]


@app.get("/api/health")
def health():
    return {"status": "ok", "engine": "SpriteGraph Studio KG+FFmpeg v1.0"}


@app.get("/api/assets")
def get_assets(category: Optional[str] = None):
    return {"assets": kg.list_assets(category=category)}


@app.post("/api/assets/upload")
async def upload_sprite(
    file: UploadFile = File(...),
    label: str = Form(...),
    category: str = Form("Character"),
    frameCount: int = Form(1),
):
    if not file.filename.lower().endswith(".png"):
        raise HTTPException(status_code=400, detail="Only PNG sprite sheets are supported.")
    safe_name = f"custom_{uuid.uuid4().hex[:6]}_{Path(file.filename).name}"
    dest = ASSETS_DIR / safe_name
    content = await file.read()
    dest.write_bytes(content)

    with Image.open(dest) as img:
        w, h = img.size
    frame_w = max(1, w // max(1, frameCount))
    asset = kg.register_custom_asset(
        label=label,
        category=category,
        sprite_filename=safe_name,
        frame_count=max(1, frameCount),
        frame_width=frame_w,
        frame_height=h,
    )
    return {"status": "ok", "asset": asset}


@app.post("/api/audio/upload")
async def upload_audio(file: UploadFile = File(...)):
    ext = Path(file.filename).suffix.lower()
    if ext not in (".wav", ".ogg", ".mp3"):
        raise HTTPException(status_code=400, detail="Upload a .wav, .ogg, or .mp3 audio file.")
    safe_name = f"voice_{uuid.uuid4().hex[:6]}{ext}"
    dest = AUDIO_DIR / safe_name
    dest.write_bytes(await file.read())
    cues = analyze_lipsync(dest)
    return {
        "status": "ok",
        "filename": safe_name,
        "url": f"/audio/{safe_name}",
        "lipSyncCues": cues,
    }


@app.post("/api/kg/placement")
def get_placement(req: PlacementRequest):
    try:
        return kg.get_placement_rules(req.assetId, req.dropX, req.dropY)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.post("/api/kg/affordances")
def get_affordances(scene: ScenePayload):
    entities = [e.model_dump() for e in scene.entities]
    return {"affordances": kg.check_affordances(entities)}


@app.post("/api/kg/validate")
def validate_scene(scene: ScenePayload):
    return kg.validate_scene(scene.model_dump())


@app.post("/api/render")
def render_video(scene: ScenePayload):
    payload = scene.model_dump()
    catalog = {a["id"]: a for a in kg.list_assets()}
    affordances = kg.check_affordances(payload["entities"])
    return render_scene_video(payload, catalog, affordances)

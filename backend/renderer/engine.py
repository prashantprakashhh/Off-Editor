import json
import math
import shutil
import struct
import subprocess
import uuid
import wave
from pathlib import Path
from typing import Any, Dict, List, Optional
from PIL import Image

ASSETS_DIR = Path(__file__).resolve().parent.parent / "assets" / "sprites"
AUDIO_DIR = Path(__file__).resolve().parent.parent / "assets" / "audio"
EXPORTS_DIR = Path(__file__).resolve().parent.parent / "exports"
EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
AUDIO_DIR.mkdir(parents=True, exist_ok=True)


def analyze_lipsync(audio_path: Path) -> List[Dict[str, Any]]:
    """
    Offline lip-sync timeline generator:
    1) Uses Rhubarb Lip Sync CLI if installed on PATH.
    2) Falls back to pure-Python WAV amplitude envelope detection (zero external deps).
    Returns list of {"start": float, "end": float, "speaking": bool}.
    """
    rhubarb_bin = shutil.which("rhubarb")
    if rhubarb_bin and audio_path.suffix.lower() in (".wav", ".ogg"):
        proc = subprocess.run(
            [rhubarb_bin, "-f", "json", str(audio_path)],
            capture_output=True,
            text=True,
        )
        if proc.returncode == 0:
            data = json.loads(proc.stdout)
            return [
                {
                    "start": float(c["start"]),
                    "end": float(c["end"]),
                    "speaking": c["value"] != "X",
                    "viseme": c["value"],
                }
                for c in data.get("mouthCues", [])
            ]

    # Pure-Python fallback for 16-bit PCM WAV files
    if audio_path.suffix.lower() == ".wav":
        try:
            with wave.open(str(audio_path), "rb") as wf:
                rate = wf.getframerate()
                n_channels = wf.getnchannels()
                sampwidth = wf.getsampwidth()
                chunk_sec = 0.1
                chunk_frames = max(1, int(rate * chunk_sec))
                cues = []
                t = 0.0
                while True:
                    raw = wf.readframes(chunk_frames)
                    if not raw:
                        break
                    if sampwidth == 2:
                        count = len(raw) // 2
                        samples = struct.unpack(f"<{count}h", raw)
                        rms = math.sqrt(sum(s * s for s in samples) / max(1, count))
                        speaking = rms > 600
                    else:
                        speaking = True
                    cues.append({"start": round(t, 2), "end": round(t + chunk_sec, 2), "speaking": speaking})
                    t += chunk_sec
                return cues
        except Exception:
            pass

    return [{"start": 0.0, "end": 60.0, "speaking": True}]


def _is_speaking(cues: List[Dict[str, Any]], t: float) -> bool:
    for c in cues:
        if c["start"] <= t <= c["end"]:
            return bool(c.get("speaking", False))
    return False


def _load_frame(sprite_filename: str, frame_index: int, frame_count: int, frame_w: int, frame_h: int, flip_x: bool = False) -> Image.Image:
    sheet = Image.open(ASSETS_DIR / sprite_filename).convert("RGBA")
    idx = frame_index % max(1, frame_count)
    crop_box = (idx * frame_w, 0, (idx + 1) * frame_w, frame_h)
    frame = sheet.crop(crop_box)
    if flip_x:
        frame = frame.transpose(Image.FLIP_LEFT_RIGHT)
    return frame


def render_scene_video(
    scene: Dict[str, Any],
    catalog: Dict[str, Dict[str, Any]],
    affordances: List[Dict[str, Any]],
) -> Dict[str, Any]:
    width = int(scene.get("width", 960))
    height = int(scene.get("height", 540))
    fps = int(scene.get("fps", 24))
    duration = float(scene.get("duration", 5))
    total_frames = max(1, int(fps * duration))

    audio_file: Optional[str] = scene.get("audioFile")
    audio_path = (AUDIO_DIR / audio_file) if audio_file else None
    lipsync_cues = scene.get("lipSyncCues") or []
    if audio_path and audio_path.exists() and not lipsync_cues:
        lipsync_cues = analyze_lipsync(audio_path)

    entities = sorted(scene.get("entities", []), key=lambda e: e.get("zIndex", 10))
    affordance_map = {a["characterInstanceId"]: a["action"] for a in affordances}

    frames: List[Image.Image] = []
    for f in range(total_frames):
        t = f / fps
        progress = f / max(1, total_frames - 1)
        canvas = Image.new("RGBA", (width, height), (10, 10, 12, 255))

        for ent in entities:
            meta = catalog.get(ent["assetId"])
            if not meta:
                continue

            x0 = float(ent.get("x", 0))
            y0 = float(ent.get("y", 0))
            x1 = float(ent.get("endX", x0) if ent.get("endX") is not None else x0)
            y1 = float(ent.get("endY", y0) if ent.get("endY") is not None else y0)
            behavior = ent.get("behavior") or meta["defaultBehavior"]

            cur_x = x0 + (x1 - x0) * progress
            cur_y = y0 + (y1 - y0) * progress
            flip_x = x1 < x0

            state = ent.get("state", "idle")
            if behavior == "SineWaveFlight":
                cur_x = (x0 + t * 140) % (width + 80) - 40
                cur_y = y0 + math.sin(t * 4.0) * 24.0
                flip_x = False
                state = "idle"
            elif behavior == "AutoWalk":
                moving = math.hypot(x1 - x0, y1 - y0) > 4.0 and progress < 0.92
                if moving:
                    state = "walk"
                elif ent.get("lipSync") and _is_speaking(lipsync_cues, t):
                    state = "talk"
                elif ent["instanceId"] in affordance_map and state == "idle":
                    state = affordance_map[ent["instanceId"]]

            sprite_file = meta["sprites"].get(state, meta["sprites"]["idle"])
            anim_frame = int(t * 8)
            frame_img = _load_frame(
                sprite_file,
                anim_frame,
                meta["frameCount"],
                meta["frameWidth"],
                meta["frameHeight"],
                flip_x=flip_x,
            )

            scale = float(ent.get("scale", 1.0))
            if scale != 1.0:
                frame_img = frame_img.resize(
                    (max(1, int(frame_img.width * scale)), max(1, int(frame_img.height * scale))),
                    Image.NEAREST,
                )

            canvas.alpha_composite(frame_img, (int(cur_x), int(cur_y)))

        frames.append(canvas.convert("RGB"))

    job_id = uuid.uuid4().hex[:8]
    ffmpeg_bin = shutil.which("ffmpeg")

    if ffmpeg_bin:
        out_path = EXPORTS_DIR / f"scene_{job_id}.mp4"
        cmd = [
            ffmpeg_bin,
            "-y",
            "-f", "rawvideo",
            "-vcodec", "rawvideo",
            "-s", f"{width}x{height}",
            "-pix_fmt", "rgb24",
            "-r", str(fps),
            "-i", "-",
        ]
        if audio_path and audio_path.exists():
            cmd += ["-i", str(audio_path), "-c:a", "aac", "-shortest"]
        cmd += [
            "-c:v", "libx264",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            str(out_path),
        ]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        for img in frames:
            proc.stdin.write(img.tobytes())
        proc.stdin.close()
        proc.wait()
        if proc.returncode == 0 and out_path.exists():
            return {
                "status": "ok",
                "format": "mp4",
                "filename": out_path.name,
                "url": f"/exports/{out_path.name}",
                "frames": total_frames,
            }

    gif_path = EXPORTS_DIR / f"scene_{job_id}.gif"
    frames[0].save(
        gif_path,
        save_all=True,
        append_images=frames[1:],
        duration=int(1000 / fps),
        loop=0,
    )
    return {
        "status": "ok",
        "format": "gif",
        "filename": gif_path.name,
        "url": f"/exports/{gif_path.name}",
        "frames": total_frames,
        "note": "FFmpeg not found on PATH; exported animated GIF instead. Install FFmpeg (brew install ffmpeg) for MP4 + audio.",
    }

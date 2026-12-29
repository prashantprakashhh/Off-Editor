"""
Audio validation, conversion to 16kHz mono PCM WAV, and offline lip-sync analysis.
Note: All visual scene animation & drawing now lives solely in the TypeScript engine
(frontend/src/engine/). Python only handles audio processing and FFmpeg streaming export.
"""
import json
import math
import shutil
import struct
import subprocess
import tempfile
import uuid
import wave
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from config import MAX_AUDIO_BYTES, MAX_AUDIO_DURATION_SEC


def probe_audio_duration(audio_path: Path) -> Optional[float]:
    ffprobe = shutil.which("ffprobe")
    if ffprobe:
        proc = subprocess.run(
            [
                ffprobe,
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(audio_path),
            ],
            capture_output=True,
            text=True,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            try:
                return float(proc.stdout.strip())
            except ValueError:
                pass
    if audio_path.suffix.lower() == ".wav":
        try:
            with wave.open(str(audio_path), "rb") as wf:
                return wf.getnframes() / float(max(1, wf.getframerate()))
        except Exception:
            return None
    return None


def validate_and_convert_audio(
    raw_bytes: bytes,
    original_filename: str,
    audio_dir: Path,
) -> Tuple[str, Path, float]:
    """
    Validates uploaded audio by decoding, enforces size & duration limits,
    converts any supported format to 16kHz mono 16-bit PCM WAV via FFmpeg,
    and returns (saved_filename, saved_path, duration_sec).
    """
    if len(raw_bytes) == 0:
        raise ValueError("Audio file is empty.")
    if len(raw_bytes) > MAX_AUDIO_BYTES:
        raise ValueError(f"Audio file is too large (max {MAX_AUDIO_BYTES // (1024 * 1024)} MB).")

    ext = Path(original_filename or "").suffix.lower()
    if ext not in (".wav", ".ogg", ".mp3", ".m4a", ".webm"):
        raise ValueError("Please upload a .wav, .mp3, .ogg, .m4a, or .webm recording.")

    audio_dir.mkdir(parents=True, exist_ok=True)
    file_id = uuid.uuid4().hex[:12]
    ffmpeg_bin = shutil.which("ffmpeg")

    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp_in:
        tmp_in.write(raw_bytes)
        tmp_in_path = Path(tmp_in.name)

    dest_path = audio_dir / f"voice_{file_id}.wav"
    try:
        if ffmpeg_bin:
            proc = subprocess.run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-v", "error",
                    "-i", str(tmp_in_path),
                    "-ac", "1",
                    "-ar", "16000",
                    "-c:a", "pcm_s16le",
                    str(dest_path),
                ],
                capture_output=True,
                text=True,
            )
            if proc.returncode != 0 or not dest_path.exists():
                raise ValueError("Could not read that audio file. Please try another recording.")
        else:
            if ext != ".wav":
                raise ValueError("FFmpeg is needed to convert non-WAV audio files.")
            try:
                with wave.open(str(tmp_in_path), "rb") as wf:
                    _ = wf.getnframes()
            except Exception as exc:
                raise ValueError("Could not read that WAV file.") from exc
            shutil.copyfile(tmp_in_path, dest_path)

        duration = probe_audio_duration(dest_path)
        if duration is None or duration <= 0:
            raise ValueError("That recording has no playable sound.")
        if duration > MAX_AUDIO_DURATION_SEC:
            raise ValueError(f"Recording is longer than the {int(MAX_AUDIO_DURATION_SEC)}s limit.")

        return dest_path.name, dest_path, round(duration, 3)
    except Exception:
        dest_path.unlink(missing_ok=True)
        raise
    finally:
        tmp_in_path.unlink(missing_ok=True)


def analyze_lipsync(audio_path: Path) -> List[Dict[str, Any]]:
    """
    Offline lip-sync timeline generator:
    1) Uses Rhubarb Lip Sync CLI if installed on PATH (full A-H, X mouth shapes).
    2) Falls back to pure-Python WAV loudness envelope driving mouth shapes (X, A, B, C, D).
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

    if audio_path.suffix.lower() == ".wav":
        try:
            with wave.open(str(audio_path), "rb") as wf:
                rate = wf.getframerate()
                sampwidth = wf.getsampwidth()
                chunk_sec = 0.05
                chunk_frames = max(1, int(rate * chunk_sec))
                cues: List[Dict[str, Any]] = []
                t = 0.0
                while True:
                    raw = wf.readframes(chunk_frames)
                    if not raw:
                        break
                    if sampwidth == 2:
                        count = len(raw) // 2
                        samples = struct.unpack(f"<{count}h", raw)
                        rms = math.sqrt(sum(s * s for s in samples) / max(1, count))
                        if rms <= 450:
                            viseme = "X"
                        elif rms <= 1800:
                            viseme = "B"
                        elif rms <= 4500:
                            viseme = "C"
                        else:
                            viseme = "D"
                        speaking = viseme != "X"
                    else:
                        viseme = "C"
                        speaking = True
                    cues.append({
                        "start": round(t, 3),
                        "end": round(t + chunk_sec, 3),
                        "speaking": speaking,
                        "viseme": viseme,
                    })
                    t += chunk_sec
                return cues
        except Exception:
            pass

    return [{"start": 0.0, "end": 60.0, "speaking": True, "viseme": "C"}]

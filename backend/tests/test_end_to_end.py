"""
SpriteGraph Studio v2 Backend End-to-End Tests:
- Richer KG rules bundle (/api/rules) with >= 15 interactions
- Dynamic SHACL validation (/api/validate) derived from single-source-of-truth ontology
- Streamed WebSocket FFmpeg export (MP4, GIF, multi-track voice+music ducking, Cancel cleanup)
"""
import json
import math
import shutil
import struct
import subprocess
import sys
import wave
import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import main

client = TestClient(main.app)


@pytest.fixture(autouse=True)
def isolated_storage(tmp_path):
    main.configure_storage(tmp_path)
    yield tmp_path


def _make_wav_bytes(duration_sec: float = 2.0, freq: float = 440.0, amp: int = 12000, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    n_frames = int(duration_sec * sample_rate)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        samples = [int(amp * math.sin(2 * math.pi * freq * i / sample_rate)) for i in range(n_frames)]
        wf.writeframes(struct.pack(f"<{n_frames}h", *samples))
    return buf.getvalue()


def _probe_duration(path: Path) -> float:
    ffprobe = shutil.which("ffprobe")
    assert ffprobe
    out = subprocess.check_output(
        [ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        text=True,
    )
    return float(out.strip())


def test_rules_bundle_has_15_plus_working_interactions():
    res = client.get("/api/rules")
    assert res.status_code == 200
    bundle = res.json()
    assert bundle["version"] == 2
    assert bundle["world"]["width"] == 1920
    assert bundle["world"]["height"] == 1080
    assert bundle["world"]["maxDurationSeconds"] == 180.0

    # Collect all interaction actions exposed by props and characters
    all_actors = bundle["characters"] + bundle["props"]
    interaction_actions = {
        ip["action"]
        for actor in all_actors
        for ip in actor.get("interactionPoints", [])
    }
    required_15 = {
        "work", "sit", "leave", "knock", "pickUp", "putDown", "give",
        "kick", "drink", "read", "switchLamp", "ride", "pet", "wave", "talk",
    }
    missing = required_15 - interaction_actions
    assert not missing, f"Missing required KG interactions: {missing}"
    assert len(interaction_actions) >= 15

    # Verify full Phase 5 art set counts: 10 characters, 15 settings, 40 props
    assert len(bundle["characters"]) >= 10, f"Expected >=10 characters, got {len(bundle['characters'])}"
    assert len(bundle["settings"]) >= 15, f"Expected >=15 settings, got {len(bundle['settings'])}"
    assert len(bundle["props"]) >= 40, f"Expected >=40 props, got {len(bundle['props'])}"

    # Verify walkTo and say are combinable (separate channels)
    actions_by_id = {a["id"]: a for a in bundle["actions"]}
    assert actions_by_id["walkTo"]["channel"] == "body"
    assert actions_by_id["say"]["channel"] == "mouth"
    assert "say" in actions_by_id["walkTo"]["canCombineWith"]


def test_shacl_validation_catches_floating_actor_and_overlong_story():
    # Floating Mia in office (floor is 720..1020)
    bad_project = {
        "version": 2,
        "title": "Floating test",
        "format": "16:9",
        "totalDuration": 5.0,
        "scenes": [{
            "id": "sc1",
            "setting": "office",
            "timeOfDay": 0.7,
            "actors": [
                {"id": "mia_1", "assetId": "mia", "name": "Mia", "foot": {"x": 400, "y": 250}, "size": 1},
            ],
            "beats": [],
        }],
    }
    res = client.post("/api/validate", json=bad_project)
    assert res.status_code == 200
    report = res.json()
    assert report["conforms"] is False
    assert any("Mia is floating." in v["message"] for v in report["violations"])

    # Overlong story (180.5s > 180s limit)
    overlong = {
        **bad_project,
        "totalDuration": 180.5,
        "scenes": [{
            **bad_project["scenes"][0],
            "actors": [{"id": "mia_1", "assetId": "mia", "name": "Mia", "foot": {"x": 400, "y": 900}, "size": 1}],
        }],
    }
    res2 = client.post("/api/validate", json=overlong)
    assert res2.status_code == 200
    assert res2.json()["conforms"] is False


def test_ws_stream_export_mp4_and_gif_and_audio_ducking():
    # Upload voice (2s) and music (4s)
    v_up = client.post("/api/audio/upload", files={"file": ("voice.wav", _make_wav_bytes(2.0, 440.0), "audio/wav")})
    m_up = client.post("/api/audio/upload", files={"file": ("music.wav", _make_wav_bytes(4.0, 220.0, 6000), "audio/wav")})
    assert v_up.status_code == 200 and m_up.status_code == 200
    voice_name = v_up.json()["filename"]
    music_name = m_up.json()["filename"]

    w, h, fps, dur = 160, 90, 12, 3.0
    total_frames = int(fps * dur)
    frame_bytes = bytes([43, 69, 232, 255] * (w * h))

    # 1) MP4 with voice + music ducking
    with client.websocket_connect("/api/export/stream") as ws:
        ws.send_text(json.dumps({
            "type": "start",
            "width": w,
            "height": h,
            "fps": fps,
            "duration": dur,
            "format": "mp4",
            "audioTracks": [
                {"filename": voice_name, "startTime": 0.5, "volume": 1.0, "kind": "voice"},
                {"filename": music_name, "startTime": 0.0, "volume": 0.5, "kind": "music"},
            ],
        }))
        ready = ws.receive_json()
        assert ready["type"] == "ready"
        for i in range(total_frames):
            ws.send_bytes(frame_bytes)
            ack = ws.receive_json()
            assert ack["type"] == "ack" and ack["frame"] == i + 1
        ws.send_text(json.dumps({"type": "finish"}))
        done = ws.receive_json()
        assert done["type"] == "done"
        assert done["format"] == "mp4"
        out_mp4 = main.storage.exports_dir / done["filename"]
        assert out_mp4.exists()
        assert abs(_probe_duration(out_mp4) - dur) <= 0.25

    # 2) GIF export
    with client.websocket_connect("/api/export/stream") as ws:
        ws.send_text(json.dumps({
            "type": "start",
            "width": w,
            "height": h,
            "fps": 10,
            "duration": 1.0,
            "format": "gif",
            "audioTracks": [],
        }))
        assert ws.receive_json()["type"] == "ready"
        for _ in range(10):
            ws.send_bytes(frame_bytes)
            assert ws.receive_json()["type"] == "ack"
        ws.send_text(json.dumps({"type": "finish"}))
        done_gif = ws.receive_json()
        assert done_gif["type"] == "done"
        assert done_gif["format"] == "gif"
        assert (main.storage.exports_dir / done_gif["filename"]).exists()


def test_ws_stream_export_cancel_cleans_up_partial_file():
    w, h = 160, 90
    frame_bytes = bytes([255, 90, 79, 255] * (w * h))
    before = set(main.storage.exports_dir.iterdir())
    with client.websocket_connect("/api/export/stream") as ws:
        ws.send_text(json.dumps({
            "type": "start",
            "width": w,
            "height": h,
            "fps": 12,
            "duration": 5.0,
            "format": "mp4",
            "audioTracks": [],
        }))
        assert ws.receive_json()["type"] == "ready"
        ws.send_bytes(frame_bytes)
        assert ws.receive_json()["type"] == "ack"
        ws.send_text(json.dumps({"type": "cancel"}))
        assert ws.receive_json()["type"] == "cancelled"
    after = set(main.storage.exports_dir.iterdir())
    assert after == before, f"Partial export file left behind: {after - before}"

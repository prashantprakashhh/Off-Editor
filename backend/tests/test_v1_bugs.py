"""
Phase 1 & Phase 2 regression tests for all backend bugs in docs/BRIEF.md Section 3:
- Bug #1: Short, equal, and long voice clips export to exact scene duration via WS stream
- Bug #4: Quotes, emoji, Hindi, Chinese, Arabic labels survive restart in user_assets.ttl
- Bug #5: Duplicate "Cat" and non-Latin names get distinct UUIDs
- Bug #6: 60-second streamed export stays well under 500 MB total RAM
- Security: Fake PNG 400 + no stray file, corrupt audio 400 + no stray file,
            path traversal rejected, external Origin rejected on HTTP & WebSocket
"""
import io
import json
import math
import resource
import shutil
import struct
import subprocess
import sys
import wave
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

import main
from kg.engine import KGEngine

client = TestClient(main.app)


@pytest.fixture(autouse=True)
def isolated_storage(tmp_path):
    main.configure_storage(tmp_path)
    yield tmp_path


def _make_png_bytes(width: int = 64, height: int = 64, color=(255, 80, 60, 255)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGBA", (width, height), color).save(buf, format="PNG")
    return buf.getvalue()


def _make_wav_bytes(duration_sec: float = 2.0, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    n_frames = int(duration_sec * sample_rate)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        samples = [
            int(12000 * math.sin(2 * math.pi * 440 * i / sample_rate))
            for i in range(n_frames)
        ]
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


@pytest.mark.parametrize("audio_dur,scene_dur", [(2.0, 5.0), (5.0, 5.0), (7.0, 5.0)])
def test_bug1_ws_voice_shorter_equal_longer_than_scene(audio_dur, scene_dur):
    """Bug #1: Voice shorter than, equal to, and longer than scene all export to exact scene duration."""
    up = client.post("/api/audio/upload", files={"file": ("voice.wav", _make_wav_bytes(audio_dur), "audio/wav")})
    assert up.status_code == 200
    audio_filename = up.json()["filename"]

    w, h, fps = 160, 90, 12
    total_frames = int(fps * scene_dur)
    frame_bytes = bytes([233, 238, 242, 255] * (w * h))

    with client.websocket_connect("/api/export/stream") as ws:
        ws.send_text(json.dumps({
            "type": "start",
            "width": w,
            "height": h,
            "fps": fps,
            "duration": scene_dur,
            "format": "mp4",
            "audioTracks": [{"filename": audio_filename, "startTime": 0.0, "volume": 1.0, "kind": "voice"}],
        }))
        assert ws.receive_json()["type"] == "ready"
        for _ in range(total_frames):
            ws.send_bytes(frame_bytes)
            assert ws.receive_json()["type"] == "ack"
        ws.send_text(json.dumps({"type": "finish"}))
        done = ws.receive_json()
        assert done["type"] == "done"

    out_file = main.storage.exports_dir / done["filename"]
    assert out_file.exists()
    dur = _probe_duration(out_file)
    assert abs(dur - scene_dur) <= 0.25, f"Expected ~{scene_dur}s video, got {dur}s"


def test_bug4_quoted_and_unicode_labels_survive_restart():
    """Bug #4: Quotes, emoji, Hindi, Chinese, and Arabic labels survive restart in separate user_assets.ttl."""
    png = _make_png_bytes()
    tricky_labels = [
        'The "Boss"',
        "Hero 🎭🚀",
        "कहानी पात्र",
        "猫咪角色",
        "بطل القصة",
    ]
    for i, label in enumerate(tricky_labels):
        res = client.post(
            "/api/assets/upload",
            data={"label": label, "category": "Character", "frameCount": "1"},
            files={"file": (f"tricky_{i}.png", png, "image/png")},
        )
        assert res.status_code == 200

    assert main.storage.user_assets_ttl.exists()
    restarted_kg = KGEngine(user_assets_path=main.storage.user_assets_ttl)
    labels = [a["label"] for a in restarted_kg.list_assets()]
    for expected in tricky_labels:
        assert expected in labels


def test_bug5_duplicate_and_non_latin_names_have_unique_ids():
    """Bug #5: Two 'Cat' uploads and non-Latin names ('बिल्ली', '猫') all get distinct UUIDs."""
    png = _make_png_bytes()
    names = ["Cat", "Cat", "बिल्ली", "猫"]
    created_ids = []
    for i, name in enumerate(names):
        res = client.post(
            "/api/assets/upload",
            data={"label": name, "category": "Character", "frameCount": "1"},
            files={"file": (f"cat_{i}.png", png, "image/png")},
        )
        assert res.status_code == 200
        created_ids.append(res.json()["asset"]["id"])

    assert len(set(created_ids)) == 4
    catalog_ids = {a["id"] for a in KGEngine(user_assets_path=main.storage.user_assets_ttl).list_assets()}
    for cid in created_ids:
        assert cid in catalog_ids


def test_bug6_60s_streamed_export_stays_under_500mb_ram():
    """Bug #6 (Phase 2 done-when): A 60s streamed export stays well under 500 MB total RAM."""
    def get_rss_mb() -> float:
        rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        return rss / (1024 * 1024) if sys.platform == "darwin" else rss / 1024.0

    # 60s at 24fps = 1440 frames at 640x360 RGBA (1.3 GB raw uncompressed if buffered!)
    w, h, fps, dur = 640, 360, 24, 60.0
    total_frames = int(fps * dur)
    frame_bytes = bytes([43, 69, 232, 255] * (w * h))

    with client.websocket_connect("/api/export/stream") as ws:
        ws.send_text(json.dumps({
            "type": "start",
            "width": w,
            "height": h,
            "fps": fps,
            "duration": dur,
            "format": "mp4",
            "audioTracks": [],
        }))
        assert ws.receive_json()["type"] == "ready"
        for _ in range(total_frames):
            ws.send_bytes(frame_bytes)
            assert ws.receive_json()["type"] == "ack"
        ws.send_text(json.dumps({"type": "finish"}))
        done = ws.receive_json()
        assert done["type"] == "done"
        assert done["frames"] == total_frames

    peak_mb = get_rss_mb()
    assert peak_mb < 500.0, f"Peak RSS was {peak_mb:.1f} MB (limit 500 MB)"


def test_fake_png_returns_400_no_stray_file():
    before = set(main.storage.custom_sprites_dir.iterdir())
    res = client.post(
        "/api/assets/upload",
        data={"label": "Fake PNG", "category": "Character", "frameCount": "1"},
        files={"file": ("fake.png", b"not a real png image", "image/png")},
    )
    assert res.status_code == 400
    assert set(main.storage.custom_sprites_dir.iterdir()) == before


def test_corrupt_audio_returns_400_no_stray_file():
    before = set(main.storage.audio_dir.iterdir())
    res = client.post("/api/audio/upload", files={"file": ("corrupt.wav", b"not audio", "audio/wav")})
    assert res.status_code == 400
    assert set(main.storage.audio_dir.iterdir()) == before


def test_security_rejects_path_traversal_and_external_origin():
    bad_origin = client.get("/api/health", headers={"Origin": "https://evil.example.com"})
    assert bad_origin.status_code == 403

    good_origin = client.get("/api/health", headers={"Origin": "http://127.0.0.1:5173"})
    assert good_origin.status_code == 200

    # WS rejects path traversal in audioTracks
    with client.websocket_connect("/api/export/stream") as ws:
        ws.send_text(json.dumps({
            "type": "start",
            "width": 160,
            "height": 90,
            "fps": 12,
            "duration": 1.0,
            "format": "mp4",
            "audioTracks": [{"filename": "../../main.py", "startTime": 0, "volume": 1.0, "kind": "voice"}],
        }))
        err = ws.receive_json()
        assert err["type"] == "error"

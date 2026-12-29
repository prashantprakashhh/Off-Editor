import sys
from pathlib import Path
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from main import app

client = TestClient(app)


def test_list_assets_from_kg():
    res = client.get("/api/assets")
    assert res.status_code == 200
    ids = [a["id"] for a in res.json()["assets"]]
    for expected in ("bg_city_noir", "bg_office_studio", "hero_agent", "partner_agent", "bird_pigeon", "desk_laptop"):
        assert expected in ids


def test_kg_semantic_placement_snaps_bird_to_sky():
    res = client.post("/api/kg/placement", json={"assetId": "bird_pigeon", "dropX": 200, "dropY": 480})
    assert res.status_code == 200
    data = res.json()
    assert data["zone"] == "Sky"
    assert data["snappedY"] == 110
    assert data["behavior"] == "SineWaveFlight"


def test_kg_affordance_hero_near_desk():
    scene = {
        "duration": 4,
        "entities": [
            {"instanceId": "h1", "assetId": "hero_agent", "name": "Hero", "x": 140, "y": 405, "endX": 575, "endY": 405},
            {"instanceId": "d1", "assetId": "desk_laptop", "name": "Desk", "x": 620, "y": 405},
        ],
    }
    res = client.post("/api/kg/affordances", json=scene)
    assert res.status_code == 200
    aff = res.json()["affordances"]
    assert len(aff) == 1
    assert aff[0]["action"] == "work"


def test_shacl_validation_catches_floating_hero():
    bad_scene = {
        "duration": 5,
        "entities": [
            {"instanceId": "h1", "assetId": "hero_agent", "x": 200, "y": 80},
        ],
    }
    res = client.post("/api/kg/validate", json=bad_scene)
    assert res.status_code == 200
    report = res.json()
    assert report["conforms"] is False
    assert report["violationCount"] >= 1


def test_render_end_to_end():
    scene = {
        "width": 960,
        "height": 540,
        "fps": 12,
        "duration": 1.0,
        "entities": [
            {"instanceId": "bg1", "assetId": "bg_city_noir", "x": 0, "y": 0, "zIndex": 0},
            {"instanceId": "b1", "assetId": "bird_pigeon", "x": 60, "y": 110, "zIndex": 15, "behavior": "SineWaveFlight"},
            {"instanceId": "d1", "assetId": "desk_laptop", "x": 620, "y": 405, "zIndex": 12},
            {"instanceId": "h1", "assetId": "hero_agent", "x": 120, "y": 405, "endX": 580, "endY": 405, "zIndex": 20, "behavior": "AutoWalk"},
        ],
    }
    res = client.post("/api/render", json=scene)
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["format"] in ("mp4", "gif")
    assert data["frames"] == 12

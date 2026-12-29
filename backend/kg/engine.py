import math
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

from rdflib import Graph, Literal, Namespace, RDF, XSD
from pyshacl import validate

SG = Namespace("http://spritegraph.local/ontology#")
KG_DIR = Path(__file__).parent


class KGEngine:
    def __init__(self):
        self.assets_path = KG_DIR / "assets.ttl"
        self.graph = Graph()
        self.graph.parse(KG_DIR / "ontology.ttl", format="turtle")
        self.graph.parse(self.assets_path, format="turtle")
        self.shapes_graph = Graph()
        self.shapes_graph.parse(KG_DIR / "shapes.ttl", format="turtle")

    def list_assets(self, category: Optional[str] = None) -> List[Dict[str, Any]]:
        filter_clause = f'FILTER(?category = "{category}")' if category else ""
        q = f"""
        PREFIX sg: <http://spritegraph.local/ontology#>
        SELECT ?asset ?id ?label ?category ?spriteIdle ?spriteWalk ?spriteWork ?spriteTalk
               ?frameCount ?frameWidth ?frameHeight ?zone ?defaultY ?defaultZ ?behavior ?affords ?radius
        WHERE {{
            ?asset sg:id ?id ;
                   sg:label ?label ;
                   sg:category ?category ;
                   sg:spriteIdle ?spriteIdle ;
                   sg:frameCount ?frameCount ;
                   sg:frameWidth ?frameWidth ;
                   sg:frameHeight ?frameHeight ;
                   sg:preferredZone ?zone ;
                   sg:defaultBehavior ?behavior ;
                   sg:defaultZ ?defaultZ .
            ?zone sg:defaultY ?defaultY .
            OPTIONAL {{ ?asset sg:spriteWalk ?spriteWalk . }}
            OPTIONAL {{ ?asset sg:spriteWork ?spriteWork . }}
            OPTIONAL {{ ?asset sg:spriteTalk ?spriteTalk . }}
            OPTIONAL {{ ?asset sg:affordsAction ?affords . }}
            OPTIONAL {{ ?asset sg:interactionRadius ?radius . }}
            {filter_clause}
        }}
        ORDER BY ?defaultZ ?label
        """
        results = []
        for row in self.graph.query(q):
            results.append({
                "uri": str(row.asset),
                "id": str(row.id),
                "label": str(row.label),
                "category": str(row.category),
                "sprites": {
                    "idle": str(row.spriteIdle),
                    "walk": str(row.spriteWalk) if row.spriteWalk else str(row.spriteIdle),
                    "work": str(row.spriteWork) if row.spriteWork else str(row.spriteIdle),
                    "talk": str(row.spriteTalk) if row.spriteTalk else str(row.spriteIdle),
                },
                "frameCount": int(row.frameCount),
                "frameWidth": int(row.frameWidth),
                "frameHeight": int(row.frameHeight),
                "preferredZone": str(row.zone).split("#")[-1],
                "defaultY": int(row.defaultY),
                "defaultZ": int(row.defaultZ),
                "defaultBehavior": str(row.behavior).split("#")[-1],
                "affordsAction": str(row.affords).split("#")[-1] if row.affords else None,
                "interactionRadius": int(row.radius) if row.radius else 0,
            })
        return results

    def get_asset_by_id(self, asset_id: str) -> Optional[Dict[str, Any]]:
        for a in self.list_assets():
            if a["id"] == asset_id:
                return a
        return None

    def register_custom_asset(
        self,
        label: str,
        category: str,
        sprite_filename: str,
        frame_count: int,
        frame_width: int,
        frame_height: int,
    ) -> Dict[str, Any]:
        slug = re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_") or "custom_sprite"
        asset_id = f"custom_{slug}"
        uri_local = f"Custom_{slug}"

        zone_map = {
            "Background": ("FullCanvas", "Static", 0, SG.Background),
            "Character": ("Floor", "AutoWalk", 22, SG.Character),
            "FlyingProp": ("Sky", "SineWaveFlight", 16, SG.FlyingProp),
            "Furniture": ("Floor", "Static", 13, SG.Furniture),
        }
        zone_name, behavior_name, default_z, rdf_cls = zone_map.get(
            category, ("Floor", "Static", 15, SG.Furniture)
        )

        node = SG[uri_local]
        self.graph.add((node, RDF.type, rdf_cls))
        self.graph.add((node, SG.id, Literal(asset_id)))
        self.graph.add((node, SG.label, Literal(label)))
        self.graph.add((node, SG.category, Literal(category)))
        self.graph.add((node, SG.spriteIdle, Literal(sprite_filename)))
        self.graph.add((node, SG.frameCount, Literal(frame_count, datatype=XSD.integer)))
        self.graph.add((node, SG.frameWidth, Literal(frame_width, datatype=XSD.integer)))
        self.graph.add((node, SG.frameHeight, Literal(frame_height, datatype=XSD.integer)))
        self.graph.add((node, SG.preferredZone, SG[zone_name]))
        self.graph.add((node, SG.defaultBehavior, SG[behavior_name]))
        self.graph.add((node, SG.defaultZ, Literal(default_z, datatype=XSD.integer)))

        # Persist to assets.ttl so custom sprites survive restarts
        ttl_block = f"""
sg:{uri_local} a sg:{category} ;
    sg:id "{asset_id}" ;
    sg:label "{label}" ;
    sg:category "{category}" ;
    sg:spriteIdle "{sprite_filename}" ;
    sg:frameCount {frame_count} ;
    sg:frameWidth {frame_width} ;
    sg:frameHeight {frame_height} ;
    sg:preferredZone sg:{zone_name} ;
    sg:defaultBehavior sg:{behavior_name} ;
    sg:defaultZ {default_z} .
"""
        with open(self.assets_path, "a", encoding="utf-8") as f:
            f.write(ttl_block)

        return self.get_asset_by_id(asset_id)

    def get_placement_rules(self, asset_id: str, drop_x: float = 180, drop_y: float = 400) -> Dict[str, Any]:
        asset = self.get_asset_by_id(asset_id)
        if not asset:
            raise ValueError(f"Unknown asset_id: {asset_id}")

        q = f"""
        PREFIX sg: <http://spritegraph.local/ontology#>
        SELECT ?minY ?maxY ?defaultY ?defaultZ WHERE {{
            sg:{asset['preferredZone']} sg:minY ?minY ;
                                        sg:maxY ?maxY ;
                                        sg:defaultY ?defaultY ;
                                        sg:defaultZ ?defaultZ .
        }}
        """
        row = list(self.graph.query(q))[0]
        min_y, max_y, default_y = int(row.minY), int(row.maxY), int(row.defaultY)

        if asset["category"] == "Background":
            snapped_x, snapped_y = 0, 0
        else:
            snapped_x = max(10, min(880, int(drop_x)))
            snapped_y = default_y if (drop_y < min_y or drop_y > max_y) else int(drop_y)

        return {
            "assetId": asset_id,
            "snappedX": snapped_x,
            "snappedY": snapped_y,
            "zIndex": asset["defaultZ"],
            "behavior": asset["defaultBehavior"],
            "zone": asset["preferredZone"],
            "ruleApplied": f"KG snapped {asset['label']} to {asset['preferredZone']} zone (Y={snapped_y})",
        }

    def check_affordances(self, entities: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        catalog = {a["id"]: a for a in self.list_assets()}
        characters = [e for e in entities if catalog.get(e["assetId"], {}).get("category") == "Character"]
        props = [e for e in entities if catalog.get(e["assetId"], {}).get("affordsAction")]

        detections = []
        for ch in characters:
            for pr in props:
                prop_meta = catalog[pr["assetId"]]
                # Check both start and end positions so characters walking to a desk trigger affordances
                dist_start = math.hypot(ch["x"] - pr["x"], ch["y"] - pr["y"])
                ex = ch.get("endX", ch["x"])
                ey = ch.get("endY", ch["y"])
                dist_end = math.hypot(ex - pr["x"], ey - pr["y"])
                dist = min(dist_start, dist_end)
                if dist <= prop_meta["interactionRadius"]:
                    detections.append({
                        "characterInstanceId": ch["instanceId"],
                        "propInstanceId": pr["instanceId"],
                        "propLabel": prop_meta["label"],
                        "action": prop_meta["affordsAction"].lower(),
                        "distance": round(dist, 1),
                        "message": f"{ch.get('name', 'Character')} near {prop_meta['label']} -> affords '{prop_meta['affordsAction']}'",
                    })
        return detections

    def validate_scene(self, scene: Dict[str, Any]) -> Dict[str, Any]:
        data_graph = Graph()
        data_graph.parse(KG_DIR / "ontology.ttl", format="turtle")

        scene_node = SG["CurrentScene"]
        data_graph.add((scene_node, RDF.type, SG.Scene))
        data_graph.add((scene_node, SG.duration, Literal(int(scene.get("duration", 5)), datatype=XSD.integer)))

        catalog = {a["id"]: a for a in self.list_assets()}
        for idx, ent in enumerate(scene.get("entities", [])):
            meta = catalog.get(ent["assetId"])
            if not meta:
                continue
            node = SG[f"Entity_{idx}_{ent['instanceId']}"]
            cat = meta["category"]
            if cat == "Character":
                data_graph.add((node, RDF.type, SG.Character))
                data_graph.add((node, RDF.type, SG.GroundedEntity))
            elif cat == "Furniture":
                data_graph.add((node, RDF.type, SG.Furniture))
                data_graph.add((node, RDF.type, SG.GroundedEntity))
            elif cat == "FlyingProp":
                data_graph.add((node, RDF.type, SG.FlyingProp))
            else:
                data_graph.add((node, RDF.type, SG.Background))

            data_graph.add((node, SG.posX, Literal(int(ent.get("x", 0)), datatype=XSD.integer)))
            data_graph.add((node, SG.posY, Literal(int(ent.get("y", 0)), datatype=XSD.integer)))

        conforms, results_graph, _ = validate(
            data_graph,
            shacl_graph=self.shapes_graph,
            inference="rdfs",
            abort_on_first=False,
        )

        violations = []
        if not conforms:
            q = """
            PREFIX sh: <http://www.w3.org/ns/shacl#>
            SELECT ?focus ?msg WHERE {
                ?res a sh:ValidationResult ;
                     sh:focusNode ?focus ;
                     sh:resultMessage ?msg .
            }
            """
            for row in results_graph.query(q):
                violations.append({
                    "node": str(row.focus).split("#")[-1],
                    "message": str(row.msg),
                })

        return {
            "conforms": bool(conforms),
            "violationCount": len(violations),
            "violations": violations,
        }

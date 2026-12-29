import os
import tempfile
import uuid
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional

from pyshacl import validate
from rdflib import BNode, Graph, Literal, Namespace, RDF, XSD

SG = Namespace("http://spritegraph.local/ontology#")
SH = Namespace("http://www.w3.org/ns/shacl#")
KG_DIR = Path(__file__).parent


class KGEngine:
    """
    Knowledge Graph engine (rdflib + pyshacl) for SpriteGraph Studio v2.
    - Single source of truth for world limits, settings, characters, props,
      interaction points, and actions.
    - Built-in catalog lives in ontology.ttl + assets.ttl (never mutated at runtime).
    - User uploads persist atomically via rdflib to user_assets.ttl with UUIDs.
    - Exports a compact JSON rules bundle for instant browser-side snapping & suggestions.
    - Performs full SHACL validation on v2 projects before export, deriving numeric
      bounds directly from ontology/settings so limits can never drift out of sync.
    """

    def __init__(self, user_assets_path: Optional[Path] = None):
        self.ontology_path = KG_DIR / "ontology.ttl"
        self.assets_path = KG_DIR / "assets.ttl"
        self.shapes_path = KG_DIR / "shapes.ttl"
        self.user_assets_path = Path(user_assets_path) if user_assets_path else (KG_DIR / "user_assets.ttl")

        self.graph = Graph()
        self.graph.bind("sg", SG)
        self.graph.parse(self.ontology_path, format="turtle")
        self.graph.parse(self.assets_path, format="turtle")

        self.user_graph = Graph()
        self.user_graph.bind("sg", SG)
        if self.user_assets_path.exists() and self.user_assets_path.stat().st_size > 0:
            self.user_graph.parse(self.user_assets_path, format="turtle")
            for triple in self.user_graph:
                self.graph.add(triple)

        self.base_shapes_graph = Graph()
        self.base_shapes_graph.parse(self.shapes_path, format="turtle")

    def _save_user_graph_atomic(self) -> None:
        self.user_assets_path.parent.mkdir(parents=True, exist_ok=True)
        ttl_data = self.user_graph.serialize(format="turtle")
        fd, tmp_name = tempfile.mkstemp(
            dir=str(self.user_assets_path.parent),
            prefix=".user_assets_",
            suffix=".ttl.tmp",
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as tmp_f:
                tmp_f.write(ttl_data)
                tmp_f.flush()
                os.fsync(tmp_f.fileno())
            os.replace(tmp_name, self.user_assets_path)
        except Exception:
            if os.path.exists(tmp_name):
                os.unlink(tmp_name)
            raise

    # -------------------------------------------------------------------------
    # World & Limits (single source of truth)
    # -------------------------------------------------------------------------
    def get_world_config(self) -> Dict[str, Any]:
        q = """
        PREFIX sg: <http://spritegraph.local/ontology#>
        SELECT ?w ?h ?maxDur ?minDur ?walkSpeed ?fps WHERE {
            sg:DefaultWorld sg:worldWidth ?w ;
                            sg:worldHeight ?h ;
                            sg:maxDurationSeconds ?maxDur ;
                            sg:minDurationSeconds ?minDur ;
                            sg:defaultWalkSpeed ?walkSpeed ;
                            sg:defaultFps ?fps .
        }
        """
        row = list(self.graph.query(q))[0]
        return {
            "width": int(row.w),
            "height": int(row.h),
            "maxDurationSeconds": float(row.maxDur),
            "minDurationSeconds": float(row.minDur),
            "defaultWalkSpeed": float(row.walkSpeed),
            "defaultFps": int(row.fps),
        }

    # -------------------------------------------------------------------------
    # Settings, Actions, Characters, Props, User Assets
    # -------------------------------------------------------------------------
    def list_settings(self) -> List[Dict[str, Any]]:
        q = """
        PREFIX sg: <http://spritegraph.local/ontology#>
        SELECT ?s ?id ?label ?floorMinY ?floorMaxY ?horizonY ?skyMinY ?skyMaxY
               ?farScale ?nearScale ?lightAngle ?wallColor ?floorColor ?spriteFile
        WHERE {
            ?s a sg:Setting ;
               sg:id ?id ;
               sg:label ?label ;
               sg:floorMinY ?floorMinY ;
               sg:floorMaxY ?floorMaxY ;
               sg:horizonY ?horizonY ;
               sg:skyMinY ?skyMinY ;
               sg:skyMaxY ?skyMaxY ;
               sg:farScale ?farScale ;
               sg:nearScale ?nearScale ;
               sg:lightAngleDeg ?lightAngle .
            OPTIONAL { ?s sg:wallColor ?wallColor . }
            OPTIONAL { ?s sg:floorColor ?floorColor . }
            OPTIONAL { ?s sg:spriteFile ?spriteFile . }
        }
        ORDER BY ?label
        """
        settings = []
        for row in self.graph.query(q):
            settings.append({
                "id": str(row.id),
                "label": str(row.label),
                "floorMinY": float(row.floorMinY),
                "floorMaxY": float(row.floorMaxY),
                "horizonY": float(row.horizonY),
                "skyMinY": float(row.skyMinY),
                "skyMaxY": float(row.skyMaxY),
                "farScale": float(row.farScale),
                "nearScale": float(row.nearScale),
                "lightAngleDeg": float(row.lightAngle),
                "wallColor": str(row.wallColor) if row.wallColor else "#DCE6EF",
                "floorColor": str(row.floorColor) if row.floorColor else "#C5D2DF",
                "spriteFile": str(row.spriteFile) if row.spriteFile else None,
            })
        return settings

    def list_actions(self) -> List[Dict[str, Any]]:
        q = """
        PREFIX sg: <http://spritegraph.local/ontology#>
        SELECT ?a ?id ?label ?thirdPerson ?gerund ?channel ?defaultSeconds
        WHERE {
            ?a a sg:Action ;
               sg:id ?id ;
               sg:label ?label ;
               sg:thirdPerson ?thirdPerson ;
               sg:gerund ?gerund ;
               sg:channel ?channel ;
               sg:defaultSeconds ?defaultSeconds .
        }
        ORDER BY ?id
        """
        actions = []
        for row in self.graph.query(q):
            combines = []
            for _, _, target in self.graph.triples((row.a, SG.canCombineWith, None)):
                tid = self.graph.value(target, SG.id)
                if tid:
                    combines.append(str(tid))
            actions.append({
                "id": str(row.id),
                "label": str(row.label),
                "thirdPerson": str(row.thirdPerson),
                "gerund": str(row.gerund),
                "channel": str(row.channel),
                "defaultSeconds": float(row.defaultSeconds),
                "canCombineWith": sorted(set(combines)),
            })
        return actions

    def _interaction_points_for(self, subject) -> List[Dict[str, Any]]:
        points = []
        for _, _, ip in self.graph.triples((subject, SG.hasInteractionPoint, None)):
            ip_id = self.graph.value(ip, SG.id)
            action_node = self.graph.value(ip, SG.affordsAction)
            action_id = self.graph.value(action_node, SG.id) if action_node else None
            if not ip_id or not action_id:
                continue
            stand_x = self.graph.value(ip, SG.standOffsetX)
            stand_y = self.graph.value(ip, SG.standOffsetY)
            facing = self.graph.value(ip, SG.facing)
            radius = self.graph.value(ip, SG.interactionRadius)
            seat_x = self.graph.value(ip, SG.seatOffsetX)
            seat_y = self.graph.value(ip, SG.seatOffsetY)
            hand_x = self.graph.value(ip, SG.handOffsetX)
            hand_y = self.graph.value(ip, SG.handOffsetY)
            pt: Dict[str, Any] = {
                "id": str(ip_id),
                "action": str(action_id),
                "standOffset": {"x": float(stand_x or 0), "y": float(stand_y or 0)},
                "facing": str(facing) if facing else "right",
                "radius": float(radius or 200),
            }
            if seat_x is not None or seat_y is not None:
                pt["seatOffset"] = {"x": float(seat_x or 0), "y": float(seat_y or 0)}
            if hand_x is not None or hand_y is not None:
                pt["handOffset"] = {"x": float(hand_x or 0), "y": float(hand_y or 0)}
            points.append(pt)
        return sorted(points, key=lambda p: p["id"])

    def list_actors(self) -> List[Dict[str, Any]]:
        """Return all Characters, Animals, Props, and FlyingProps."""
        q = """
        PREFIX sg: <http://spritegraph.local/ontology#>
        PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
        SELECT ?node ?type ?id ?label ?category ?width ?height ?walkSpeed
               ?primaryColor ?accentColor ?spriteFile ?frameCount
        WHERE {
            ?node rdf:type ?type ;
                  sg:id ?id ;
                  sg:label ?label ;
                  sg:category ?category ;
                  sg:width ?width ;
                  sg:height ?height .
            FILTER(?type IN (sg:Character, sg:Animal, sg:Prop, sg:FlyingProp))
            OPTIONAL { ?node sg:walkSpeed ?walkSpeed . }
            OPTIONAL { ?node sg:primaryColor ?primaryColor . }
            OPTIONAL { ?node sg:accentColor ?accentColor . }
            OPTIONAL { ?node sg:spriteFile ?spriteFile . }
            OPTIONAL { ?node sg:frameCount ?frameCount . }
        }
        ORDER BY ?category ?label
        """
        seen = set()
        items = []
        for row in self.graph.query(q):
            aid = str(row.id)
            if aid in seen:
                continue
            seen.add(aid)
            node = row.node
            rdf_type = str(row.type).split("#")[-1]
            is_flying = rdf_type == "FlyingProp" or (node, RDF.type, SG.FlyingProp) in self.graph
            is_animal = rdf_type == "Animal" or (node, RDF.type, SG.Animal) in self.graph
            capabilities = []
            for _, _, act_node in self.graph.triples((node, SG.canPerform, None)):
                act_id = self.graph.value(act_node, SG.id)
                if act_id:
                    capabilities.append(str(act_id))
            items.append({
                "id": aid,
                "label": str(row.label),
                "category": str(row.category),
                "kind": "animal" if is_animal else ("flying" if is_flying else ("character" if str(row.category) == "Character" else "prop")),
                "width": float(row.width),
                "height": float(row.height),
                "walkSpeed": float(row.walkSpeed) if row.walkSpeed else 360.0,
                "primaryColor": str(row.primaryColor) if row.primaryColor else "#2B45E8",
                "accentColor": str(row.accentColor) if row.accentColor else "#FF5A4F",
                "spriteFile": str(row.spriteFile) if row.spriteFile else None,
                "frameCount": int(row.frameCount) if row.frameCount else 1,
                "canPerform": sorted(set(capabilities)),
                "interactionPoints": self._interaction_points_for(node),
            })
        return items

    def list_assets(self, category: Optional[str] = None) -> List[Dict[str, Any]]:
        """Unified catalog listing (settings + actors) for API consumers."""
        all_items: List[Dict[str, Any]] = []
        for s in self.list_settings():
            all_items.append({**s, "category": "Setting", "kind": "setting"})
        all_items.extend(self.list_actors())
        if category:
            return [a for a in all_items if a["category"] == category]
        return all_items

    def get_rules_bundle(self) -> Dict[str, Any]:
        """Compact JSON rules bundle sent to the browser at startup (/api/rules)."""
        world = self.get_world_config()
        actors = self.list_actors()
        characters = [a for a in actors if a["category"] == "Character"]
        props = [a for a in actors if a["category"] != "Character"]
        return {
            "version": 2,
            "world": world,
            "settings": self.list_settings(),
            "actions": self.list_actions(),
            "characters": characters,
            "props": props,
        }

    # -------------------------------------------------------------------------
    # Safe Custom Asset Registration (UUID + rdflib atomic serialization)
    # -------------------------------------------------------------------------
    def register_custom_asset(
        self,
        label: str,
        category: str,
        sprite_filename: str,
        frame_count: int,
        frame_width: int,
        frame_height: int,
    ) -> Dict[str, Any]:
        asset_uuid = str(uuid.uuid4())
        uri_local = f"Custom_{asset_uuid.replace('-', '')}"
        node = SG[uri_local]

        # Normalize v1/v2 category names
        cat_map = {
            "Character": ("Character", SG.Character),
            "Someone": ("Character", SG.Character),
            "FlyingProp": ("FlyingProp", SG.FlyingProp),
            "Prop": ("Prop", SG.Prop),
            "Furniture": ("Prop", SG.Prop),
            "Something": ("Prop", SG.Prop),
            "Setting": ("Setting", SG.Setting),
            "Background": ("Setting", SG.Setting),
            "A place": ("Setting", SG.Setting),
        }
        norm_cat, rdf_cls = cat_map.get(category, ("Prop", SG.Prop))

        triples = [
            (node, RDF.type, rdf_cls),
            (node, SG.id, Literal(asset_uuid)),
            (node, SG.label, Literal(label)),
            (node, SG.category, Literal(norm_cat)),
            (node, SG.spriteFile, Literal(sprite_filename)),
            (node, SG.frameCount, Literal(int(frame_count), datatype=XSD.integer)),
        ]

        if norm_cat == "Setting":
            triples.extend([
                (node, SG.floorMinY, Literal(720, datatype=XSD.integer)),
                (node, SG.floorMaxY, Literal(1020, datatype=XSD.integer)),
                (node, SG.horizonY, Literal(680, datatype=XSD.integer)),
                (node, SG.skyMinY, Literal(80, datatype=XSD.integer)),
                (node, SG.skyMaxY, Literal(520, datatype=XSD.integer)),
                (node, SG.farScale, Literal(Decimal("0.82"), datatype=XSD.decimal)),
                (node, SG.nearScale, Literal(Decimal("1.12"), datatype=XSD.decimal)),
                (node, SG.lightAngleDeg, Literal(35, datatype=XSD.integer)),
            ])
        else:
            # Scale frame height nicely into 1920x1080 world
            target_h = 260.0 if norm_cat == "Character" else 160.0
            aspect = max(0.2, float(frame_width) / max(1.0, float(frame_height)))
            world_w = round(target_h * aspect, 1)
            triples.extend([
                (node, SG.width, Literal(Decimal(str(world_w)), datatype=XSD.decimal)),
                (node, SG.height, Literal(Decimal(str(target_h)), datatype=XSD.decimal)),
                (node, SG.primaryColor, Literal("#2B45E8")),
                (node, SG.accentColor, Literal("#FF5A4F")),
            ])
            if norm_cat == "Character":
                triples.append((node, SG.walkSpeed, Literal(360, datatype=XSD.integer)))
                for act in (SG.WalkTo, SG.Say, SG.Work, SG.Sit, SG.Leave, SG.Knock, SG.PickUp, SG.PutDown, SG.Give, SG.Kick, SG.Drink, SG.Read, SG.SwitchLamp, SG.Ride, SG.Pet, SG.Wave, SG.Talk, SG.Dance, SG.Jump):
                    triples.append((node, SG.canPerform, act))

        for t in triples:
            self.graph.add(t)
            self.user_graph.add(t)

        self._save_user_graph_atomic()

        for item in self.list_assets():
            if item["id"] == asset_uuid:
                return item
        raise RuntimeError("Failed to read back registered custom asset.")

    # -------------------------------------------------------------------------
    # SHACL Validation for v2 Projects (single source of truth limits)
    # -------------------------------------------------------------------------
    def _build_dynamic_shapes(self, setting: Dict[str, Any], world: Dict[str, Any]) -> Graph:
        shapes = Graph()
        for t in self.base_shapes_graph:
            shapes.add(t)

        # Duration shape derived directly from DefaultWorld
        dur_shape = SG["DynamicDurationShape"]
        dur_prop = BNode()
        shapes.add((dur_shape, RDF.type, SH.NodeShape))
        shapes.add((dur_shape, SH.targetClass, SG.Project))
        shapes.add((dur_shape, SH.property, dur_prop))
        shapes.add((dur_prop, SH.path, SG.duration))
        shapes.add((dur_prop, SH.minInclusive, Literal(Decimal(str(world["minDurationSeconds"])), datatype=XSD.decimal)))
        shapes.add((dur_prop, SH.maxInclusive, Literal(Decimal(str(world["maxDurationSeconds"])), datatype=XSD.decimal)))
        shapes.add((dur_prop, SH.message, Literal(f"Your story must be under {int(world['maxDurationSeconds'] // 60)} minutes.")))

        # Grounded actor floor shape derived from the scene's Setting
        floor_shape = SG["DynamicFloorShape"]
        floor_prop = BNode()
        shapes.add((floor_shape, RDF.type, SH.NodeShape))
        shapes.add((floor_shape, SH.targetClass, SG.GroundedStageActor))
        shapes.add((floor_shape, SH.property, floor_prop))
        shapes.add((floor_prop, SH.path, SG.footY))
        shapes.add((floor_prop, SH.minInclusive, Literal(Decimal(str(setting["floorMinY"])), datatype=XSD.decimal)))
        shapes.add((floor_prop, SH.maxInclusive, Literal(Decimal(str(setting["floorMaxY"])), datatype=XSD.decimal)))
        shapes.add((floor_prop, SH.message, Literal("is floating off the floor.")))

        # Flying actor sky shape derived from the scene's Setting
        sky_shape = SG["DynamicSkyShape"]
        sky_prop = BNode()
        shapes.add((sky_shape, RDF.type, SH.NodeShape))
        shapes.add((sky_shape, SH.targetClass, SG.FlyingStageActor))
        shapes.add((sky_shape, SH.property, sky_prop))
        shapes.add((sky_prop, SH.path, SG.footY))
        shapes.add((sky_prop, SH.minInclusive, Literal(Decimal(str(setting["skyMinY"])), datatype=XSD.decimal)))
        shapes.add((sky_prop, SH.maxInclusive, Literal(Decimal(str(setting["skyMaxY"])), datatype=XSD.decimal)))
        shapes.add((sky_prop, SH.message, Literal("is outside the sky area.")))

        return shapes

    def validate_project(self, project: Dict[str, Any]) -> Dict[str, Any]:
        """Validate a v2 project JSON against SHACL rules derived from the ontology."""
        world = self.get_world_config()
        settings_map = {s["id"]: s for s in self.list_settings()}
        actors_catalog = {a["id"]: a for a in self.list_actors()}
        default_setting = next(iter(settings_map.values()))

        all_violations: List[Dict[str, Any]] = []
        scenes = project.get("scenes", [])
        total_duration = float(project.get("totalDuration", 0.0))
        if total_duration <= 0:
            # Estimate duration if caller didn't pre-compile
            total_duration = max(1.0, sum(max(1.0, len(sc.get("beats", [])) * 2.0) for sc in scenes))

        for sc_idx, scene in enumerate(scenes):
            setting = settings_map.get(scene.get("setting", "office"), default_setting)
            data_graph = Graph()
            data_graph.bind("sg", SG)

            proj_node = SG["CurrentProject"]
            data_graph.add((proj_node, RDF.type, SG.Project))
            data_graph.add((proj_node, SG.title, Literal(str(project.get("title", "")).strip() or "Untitled")))
            data_graph.add((proj_node, SG.duration, Literal(Decimal(str(round(total_duration, 3))), datatype=XSD.decimal)))

            node_meta: Dict[str, Dict[str, Any]] = {}
            for actor in scene.get("actors", []):
                aid = str(actor.get("id", "actor"))
                asset_meta = actors_catalog.get(actor.get("assetId", ""))
                is_flying = bool(asset_meta and asset_meta.get("kind") == "flying")
                a_node = SG[f"Actor_{sc_idx}_{aid.replace('-', '_')}"]
                data_graph.add((a_node, RDF.type, SG.StageActor))
                data_graph.add((a_node, RDF.type, SG.FlyingStageActor if is_flying else SG.GroundedStageActor))
                foot = actor.get("foot") or {}
                fx = float(foot.get("x", 0))
                fy = float(foot.get("y", 0))
                data_graph.add((a_node, SG.footX, Literal(Decimal(str(fx)), datatype=XSD.decimal)))
                data_graph.add((a_node, SG.footY, Literal(Decimal(str(fy)), datatype=XSD.decimal)))
                node_meta[str(a_node).split("#")[-1]] = {
                    "actorId": aid,
                    "actorName": actor.get("name") or (asset_meta["label"] if asset_meta else "Someone"),
                    "sceneId": scene.get("id"),
                    "isFlying": is_flying,
                    "setting": setting,
                }

            shapes_graph = self._build_dynamic_shapes(setting, world)
            conforms, results_graph, _ = validate(
                data_graph,
                shacl_graph=shapes_graph,
                inference="rdfs",
                abort_on_first=False,
            )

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
                    focus_local = str(row.focus).split("#")[-1]
                    raw_msg = str(row.msg)
                    meta = node_meta.get(focus_local)
                    if meta:
                        name = meta["actorName"]
                        if "floating" in raw_msg:
                            msg = f"{name} is floating."
                            fix_label = "Put them down"
                            fix_y = (meta["setting"]["floorMinY"] + meta["setting"]["floorMaxY"]) / 2.0
                        elif "sky" in raw_msg:
                            msg = f"{name} needs to be up in the sky."
                            fix_label = "Lift into sky"
                            fix_y = (meta["setting"]["skyMinY"] + meta["setting"]["skyMaxY"]) / 2.0
                        else:
                            msg = f"{name} is off the stage."
                            fix_label = "Bring on stage"
                            fix_y = None
                        all_violations.append({
                            "sceneId": meta["sceneId"],
                            "actorId": meta["actorId"],
                            "message": msg,
                            "fixLabel": fix_label,
                            "suggestedY": fix_y,
                        })
                    else:
                        all_violations.append({
                            "sceneId": scene.get("id"),
                            "actorId": None,
                            "message": raw_msg,
                            "fixLabel": "Trim story",
                            "suggestedY": None,
                        })

        return {
            "conforms": len(all_violations) == 0,
            "violationCount": len(all_violations),
            "violations": all_violations,
        }

import json
from pathlib import Path

from app.imports.administrative import boundary_geometry, point_in_geometry
from app.imports.gtfs import filter_gtfs_to_boundary, parse_gtfs_stops
from app.imports.osm_context import parse_osm_context_geojson


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
EDUCATION = {"school", "college", "university"}


def row(longitude, latitude, name, kind, source_id):
    return [round(longitude, 5), round(latitude, 5), name, kind, source_id]


def main():
    boundary = boundary_geometry(json.loads((DATA / "raw/dki-boundary.geojson").read_text()))
    stops, _ = filter_gtfs_to_boundary(
        parse_gtfs_stops(DATA / "raw/transjakarta-gtfs.zip"), boundary
    )
    osm = json.loads((DATA / "processed/dki-pois.geojson").read_text())
    candidates = [
        feature for feature in osm["features"]
        if feature["properties"].get("amenity") in EDUCATION | {"marketplace"}
        or feature["properties"].get("shop") == "mall"
    ]
    pois, _ = parse_osm_context_geojson({"features": candidates})
    layers = {
        "transport": [
            row(stop.longitude, stop.latitude, stop.name, stop.transport_type, stop.source_record_id)
            for stop in stops
        ],
        "commercial": [],
        "education": [],
    }
    for point in pois:
        if not point_in_geometry(point.longitude, point.latitude, boundary):
            continue
        if point.poi_type in EDUCATION:
            layer, kind = "education", point.poi_type
        else:
            layer = "commercial"
            kind = "mall" if point.tags.get("shop") == "mall" else "marketplace"
        layers[layer].append(row(
            point.longitude, point.latitude, point.name, kind,
            f"{point.source_type}/{point.source_record_id}",
        ))

    for layer, points in layers.items():
        if not points or len({point[4] for point in points}) != len(points):
            raise ValueError(f"Missing or duplicate source records in {layer}")
    payload = {
        "sources": {
            "transport": "transjakarta-gtfs-2026-07-24",
            "commercial": "osm-dki-context-2026-09-29",
            "education": "osm-dki-context-2026-09-29",
        },
        "layers": layers,
    }
    (ROOT / "docs/demo/places.json").write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print({key: len(points) for key, points in layers.items()})


if __name__ == "__main__":
    main()

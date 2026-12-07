"""Build the small static basemap from Natural Earth v5.1.2 admin-0 GeoJSON."""
import json
import sys
from pathlib import Path

source = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
paths = []
for feature in source["features"]:
    if feature["properties"]["ADMIN"] not in {"United States of America", "Canada", "Mexico", "Cuba", "The Bahamas"}:
        continue
    geometry = feature["geometry"]
    polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
    for polygon in polygons:
        if not any(-130 <= x <= -60 and 23 <= y <= 51 for x, y in polygon[0]):
            continue
        rings = []
        for ring in polygon:
            points = [f"{(x + 128) * 10:.2f},{(51 - y) * 14:.2f}" for x, y in ring]
            rings.append("M" + "L".join(points) + "Z")
        paths.append("".join(rings))
target = Path(__file__).resolve().parents[1] / "data/explorer-basemap.json"
target.write_text(json.dumps(paths, separators=(",", ":")) + "\n", encoding="utf-8")

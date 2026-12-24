"""Writes tests/reference.json with PROJ, the library that most map software uses. The tests compare our own numbers with it.

    pip install pyproj && python scripts/reference.py path/to/natural-earth-vector
"""

import json
import math
import random
import sys
from pathlib import Path

import pyproj

PROJECTIONS = {
    "mercator": "+proj=merc",
    "equal-earth": "+proj=eqearth",
    "gall-peters": "+proj=cea +lat_ts=45",
    "mollweide": "+proj=moll",
    "robinson": "+proj=robin",
    "winkel-tripel": f"+proj=wintri +lat_1={math.degrees(math.acos(2 / math.pi))}",  # Winkel's choice, which is not the default of PROJ
    "natural-earth": "+proj=natearth",
    "plate-carree": "+proj=eqc",
}
SPOTS = [(lon, lat) for lon in (0, 40, 110, 165) for lat in (-70, -45, -12, 20, 50, 60, 78)]


def distortion(definition: str) -> list[list[float]]:
    projection = pyproj.Proj(f"{definition} +R=6371000")
    middle = projection.get_factors(0, 0).areal_scale
    rows = []
    for lon, lat in SPOTS:
        factors = projection.get_factors(lon, lat)
        rows.append([lon, lat, round(factors.areal_scale / middle, 5), round(factors.angular_distortion, 4)])
    return rows


def main() -> None:
    geod = pyproj.Geod(ellps="WGS84")
    chance = random.Random(4)  # noqa: S311
    distances = []
    for _ in range(60):
        a, b = ([round(chance.uniform(-180, 180), 3), round(math.degrees(math.asin(chance.uniform(-1, 1))), 3)] for _ in range(2))
        azimuth, _, meters = geod.inv(*a, *b)
        distances.append([a, b, round(meters / 1000, 5), round(azimuth % 360, 4)])

    source = Path(sys.argv[1]) / "geojson/ne_10m_admin_0_countries.geojson"
    areas = {}
    for country in json.loads(source.read_text())["features"]:
        geometry = country["geometry"]
        polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
        ring = lambda points: abs(geod.polygon_area_perimeter(*zip(*points, strict=True))[0]) / 1e6  # noqa: E731
        area = sum(ring(outer) - sum(map(ring, holes)) for outer, *holes in polygons)
        if area >= 0.4:
            areas[country["properties"]["ADM0_A3"]] = round(area, 1)

    data = {"proj": pyproj.proj_version_str, "distortion": {name: distortion(text) for name, text in PROJECTIONS.items()}, "distances": distances, "areas": areas}
    (Path(__file__).parent.parent / "tests/reference.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"PROJ {data['proj']}: {len(PROJECTIONS) * len(SPOTS)} distortions, {len(distances)} distances, {len(areas)} areas")


main()

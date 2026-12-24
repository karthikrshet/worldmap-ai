// Makes the map data in public/data from Natural Earth.
//
//   npm run data                     fetches Natural Earth v5.1.2 (about 100 MB) and builds
//   npm run data -- /path/to/folder  uses a copy of natural-earth-vector that is already there
//
// Areas are measured here, on the full 1:10m borders and the WGS84 ellipsoid. The borders are simplified only after that.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { geoArea } from "d3-geo";
import { geoStitch } from "d3-geo-projection";
import geodesic from "geographiclib-geodesic";
import { merge, neighbors, quantize } from "topojson-client";
import { topology } from "topojson-server";
import { presimplify, simplify, sphericalTriangleArea } from "topojson-simplify";

const VERSION = "v5.1.2";
const here = dirname(fileURLToPath(import.meta.url));
const source = process.argv[2] ?? join(here, "../.natural-earth");
const target = join(here, "../public/data");
// The borders as they are controlled, and as some countries officially draw them. The site offers all of them.
const VIEWS = { control: "", india: "_ind", pakistan: "_pak", china: "_chn", ukraine: "_ukr", morocco: "_mar" };
const FILES = [...Object.values(VIEWS).map((end) => `ne_10m_admin_0_countries${end}`), "ne_50m_populated_places", "ne_50m_lakes"];

if (!existsSync(source)) {
  const git = (...args) => execFileSync("git", args, { stdio: "inherit" });
  git("clone", "--quiet", "--depth", "1", "--branch", VERSION, "--filter=blob:none", "--sparse", "https://github.com/nvkelso/natural-earth-vector", source);
  git("-C", source, "sparse-checkout", "set", "--no-cone", ...FILES.map((name) => `/geojson/${name}.geojson`));
}
const read = (name) => JSON.parse(readFileSync(join(source, "geojson", `${name}.geojson`), "utf8"));

const wgs84 = geodesic.Geodesic.WGS84;
const polygons = (geometry) => (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates);

function ringArea(ring) {
  const polygon = wgs84.Polygon(false);
  for (const [lon, lat] of ring.slice(0, -1)) polygon.AddPoint(lat, lon);
  return Math.abs(polygon.Compute(false, true).area);
}
const areaKm2 = (geometry) => polygons(geometry).reduce((sum, [outer, ...holes]) => sum + ringArea(outer) - holes.reduce((all, hole) => all + ringArea(hole), 0), 0) / 1e6;

// d3 reads a ring that turns the other way as "everything but this".
function wind(geometry) {
  const isLarge = (ring) => geoArea({ type: "Polygon", coordinates: [ring] }) > 2 * Math.PI;
  return { type: "MultiPolygon", coordinates: polygons(geometry).map((rings) => rings.map((ring, at) => (isLarge(ring) === (at === 0) ? [...ring].reverse() : ring))) };
}

const places = read("ne_50m_populated_places").features.map(({ properties }) => properties);
mkdirSync(target, { recursive: true });
const round = (value, digits) => Number(value.toFixed(digits));

for (const [view, end] of Object.entries(VIEWS)) {
  const everything = read(`ne_10m_admin_0_countries${end}`).features.map(({ properties: p, geometry }) => ({
    type: "Feature",
    id: p.ADM0_A3,
    properties: {
      name: [p.NAME_EN, p.NAME_LONG, p.NAME].filter(Boolean).reduce((a, b) => (b.length < a.length && !b.includes(".") ? b : a)),
      long: p.FORMAL_EN || p.NAME_LONG,
      code: /^[A-Z]{3}$/.test(p.ISO_A3_EH) ? p.ISO_A3_EH : p.ADM0_A3,
      continent: p.CONTINENT,
      region: p.SUBREGION,
      owner: p.SOVEREIGNT === p.ADMIN ? undefined : p.SOVEREIGNT,
      color: p.MAPCOLOR7,
      rank: p.LABELRANK,
      label: [round(p.LABEL_X, 2), round(p.LABEL_Y, 2)],
      population: p.POP_EST > 0 ? p.POP_EST : undefined,
      year: p.POP_EST > 0 ? p.POP_YEAR : undefined,
      area: round(areaKm2(geometry), 1),
    },
    geometry: wind(geometry),
  }));
  // Bare rocks and reefs, smaller than the Vatican, would only be noise.
  const features = everything.filter(({ properties }) => properties.area >= 0.4);
  features.sort((a, b) => b.properties.area - a.properties.area);

  const full = topology({ countries: geoStitch({ type: "FeatureCollection", features }) });
  const all = full.objects.countries.geometries;
  const near = neighbors(all);
  all.forEach((geometry, at) => {
    geometry.properties.neighbors = near[at].map((other) => all[other].id).sort();
  });

  // The limit that leaves about 40,000 points, which a phone can still move smoothly.
  const weighed = presimplify(full, sphericalTriangleArea);
  // Small countries keep more detail for their size. Otherwise island states would shrink to nothing.
  for (const { arcs, properties } of all) {
    const more = Math.min(1e5, Math.max(1, 1.5e5 / properties.area));
    for (const at of new Set(arcs.flat(3).map((arc) => (arc < 0 ? ~arc : arc)))) for (const point of weighed.arcs[at]) if (point[2] < Infinity) point[2] = Math.max(point[2], (point[3] ??= point[2]) * more);
  }
  const pointsAt = (limit) => simplify(weighed, limit).arcs.reduce((sum, arc) => sum + arc.length, 0);
  let [low, high] = [1e-12, 1e-3];
  for (let i = 0; i < 30; i += 1) {
    const middle = Math.sqrt(low * high);
    if (pointsAt(middle) > 40_000) low = middle;
    else high = middle;
  }
  const small = quantize(simplify(weighed, high), 1e5);
  writeFileSync(join(target, `countries-${view}.json`), JSON.stringify(small));

  const area = (id) => features.find((feature) => feature.id === id)?.properties.area.toLocaleString("en");
  console.log(view, `${features.length} countries,`, ["IND", "PAK", "CHN", "UKR", "RUS", "MAR"].map((id) => `${id} ${area(id)}`).join(" | "));
  if (view === "control") {
    const africa = all.filter((geometry) => geometry.properties.continent === "Africa");
    console.log("Africa on a sphere", Math.round(geoArea(merge(full, africa)) * 6371.0072 ** 2), "on the ellipsoid", Math.round(africa.reduce((sum, geometry) => sum + geometry.properties.area, 0)));
  }
}

const clean = (name) => name.replace(/\s+/g, " ").trim();
const cities = places
  .map((p) => [clean(p.NAME), p.ADM0_A3, round(p.LONGITUDE, 3), round(p.LATITUDE, 3), p.POP_MAX, p.FEATURECLA === "Admin-0 capital" ? 1 : 0])
  .sort((a, b) => b[5] - a[5]);
writeFileSync(join(target, "cities.json"), JSON.stringify(cities));

const lakes = read("ne_50m_lakes").features.filter((lake) => areaKm2(lake.geometry) > 7000);
const shapes = topology({ lakes: { type: "FeatureCollection", features: lakes.map((lake) => ({ type: "Feature", id: lake.properties.name, properties: {}, geometry: wind(lake.geometry) })) } });
writeFileSync(join(target, "lakes.json"), JSON.stringify(quantize(simplify(presimplify(shapes, sphericalTriangleArea), 3e-7), 1e4)));
console.log(`${cities.length} cities, ${lakes.length} lakes`);

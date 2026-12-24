import { geoArea, geoEqualEarthRaw, geoEquirectangularRaw, geoMercatorRaw, geoNaturalEarth1Raw, geoPath, geoProjection, type GeoPermissibleObjects, type GeoProjection, type GeoRawProjection } from "d3-geo";
import { geoCylindricalEqualAreaRaw, geoMollweideRaw, geoRobinsonRaw, geoWinkel3Raw } from "d3-geo-projection";

export type ProjectionId = "mercator" | "equal-earth" | "gall-peters" | "mollweide" | "robinson" | "winkel-tripel" | "natural-earth" | "plate-carree" | "globe";

export interface MapProjection {
  id: ProjectionId;
  name: string;
  year: number | null;
  /** What it keeps true: sizes, shapes, or a bit of everything. */
  keeps: "sizes" | "shapes" | "balance" | "globe";
  about: string;
  raw: GeoRawProjection | null;
}

const RADIANS = Math.PI / 180;
/** Mercator grows without end towards the poles, so every Mercator map stops somewhere. */
export const MERCATOR_LIMIT = 85.05112878;
const limit = MERCATOR_LIMIT * RADIANS;

const mercator: GeoRawProjection = Object.assign((x: number, y: number) => geoMercatorRaw(x, Math.max(-limit, Math.min(limit, y))), { invert: geoMercatorRaw.invert });

export const PROJECTIONS: MapProjection[] = [
  { id: "mercator", name: "Mercator", year: 1569, keeps: "shapes", raw: mercator, about: "Keeps angles, so a compass course is a straight line. In exchange, everything grows towards the poles." },
  { id: "equal-earth", name: "Equal Earth", year: 2018, keeps: "sizes", raw: geoEqualEarthRaw, about: "Keeps every size true, with shapes that still look familiar. In September 2026 the UN General Assembly encouraged its use." },
  { id: "gall-peters", name: "Gall–Peters", year: 1855, keeps: "sizes", raw: geoCylindricalEqualAreaRaw(45 * RADIANS), about: "Keeps every size true, but stretches the tropics from north to south." },
  { id: "mollweide", name: "Mollweide", year: 1805, keeps: "sizes", raw: geoMollweideRaw, about: "Keeps every size true inside an oval. Shapes lean over near the edges." },
  { id: "robinson", name: "Robinson", year: 1963, keeps: "balance", raw: geoRobinsonRaw, about: "Keeps nothing exactly, and was drawn by eye to look right." },
  { id: "winkel-tripel", name: "Winkel Tripel", year: 1921, keeps: "balance", raw: geoWinkel3Raw, about: "Keeps the errors in size, direction and distance all fairly small." },
  { id: "natural-earth", name: "Natural Earth", year: 2012, keeps: "balance", raw: geoNaturalEarth1Raw, about: "A gentle compromise with rounded corners." },
  { id: "plate-carree", name: "Plate carrée", year: 100, keeps: "balance", raw: geoEquirectangularRaw, about: "Longitude and latitude used directly as x and y. One of the oldest ways to draw a map." },
  { id: "globe", name: "Globe", year: null, keeps: "globe", raw: null, about: "No flattening, so nothing is wrong. But you only see one half at a time." },
];

const byId = new Map(PROJECTIONS.map((projection) => [projection.id, projection]));
export const isProjection = (id: string): id is ProjectionId => byId.has(id as ProjectionId);
export const projectionOf = (id: ProjectionId): MapProjection => byId.get(id)!;

export interface Distortion {
  /** How much larger land is drawn here than the same land on the equator. */
  area: number;
  /** The largest error in any angle, in degrees. 0 means that small shapes are right. */
  angle: number;
}

/** Tissot's method: the slopes of the projection at one point say how a tiny circle there becomes an ellipse. */
function measure(raw: GeoRawProjection, lon: number, lat: number): Distortion {
  const step = 1e-5;
  const x = lon * RADIANS;
  const y = Math.max(-89.9, Math.min(89.9, lat)) * RADIANS;
  const [east, west, north, south] = [raw(x + step, y), raw(x - step, y), raw(x, y + step), raw(x, y - step)];
  const cos = Math.cos(y);
  const slope = (a: [number, number], b: [number, number], axis: 0 | 1) => (a[axis] - b[axis]) / (2 * step);
  const [xx, yx, xy, yy] = [slope(east, west, 0) / cos, slope(east, west, 1) / cos, slope(north, south, 0), slope(north, south, 1)];
  const area = Math.abs(xx * yy - yx * xy);
  const sum = xx * xx + yx * yx + xy * xy + yy * yy;
  const [plus, minus] = [Math.sqrt(sum + 2 * area), Math.sqrt(Math.max(0, sum - 2 * area))];
  return { area, angle: (2 * Math.asin(Math.min(1, minus / plus))) / RADIANS };
}

const atEquator = new Map<ProjectionId, number>();

/** Every projection in the same units: land on the equator, in the middle of the map, has its true size. */
export function unitRaw(id: ProjectionId): GeoRawProjection {
  const { raw } = projectionOf(id);
  if (!raw) throw new Error("A globe has no flat form");
  if (!atEquator.has(id)) atEquator.set(id, 1 / Math.sqrt(measure(raw, 0, 0).area));
  const size = atEquator.get(id)!;
  const unit = (x: number, y: number): [number, number] => {
    const [u, v] = raw(x, y);
    return [u * size, v * size];
  };
  return Object.assign(unit, { invert: (u: number, v: number) => raw.invert!(u / size, v / size) });
}

export function distortionAt(id: ProjectionId, lon: number, lat: number): Distortion {
  return id === "globe" ? { area: 1, angle: 0 } : measure(unitRaw(id), lon, lat);
}

/** Between two projections. `at` is 0 for the first and 1 for the second. */
export function blend(from: ProjectionId, to: ProjectionId, at: number): GeoRawProjection {
  if (at <= 0 || from === to) return unitRaw(from);
  if (at >= 1) return unitRaw(to);
  const [a, b] = [unitRaw(from), unitRaw(to)];
  return (x, y) => {
    const [ax, ay] = a(x, y);
    const [bx, by] = b(x, y);
    return [ax + (bx - ax) * at, ay + (by - ay) * at];
  };
}

/** How many times larger a shape is drawn than the same land on the equator would be. */
export function stretchOf(shape: GeoPermissibleObjects, raw: GeoRawProjection, center = 0): number {
  const projection: GeoProjection = geoProjection(raw).scale(1000).translate([0, 0]).rotate([-center, 0]).precision(0.2);
  return geoPath(projection).area(shape) / 1e6 / geoArea(shape);
}

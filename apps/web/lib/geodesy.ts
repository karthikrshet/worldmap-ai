import { geoCentroid, geoRotation } from "d3-geo";
import geodesic from "geographiclib-geodesic";
import type { MultiPolygon } from "geojson";

export type Point = [lon: number, lat: number];

const wgs84 = geodesic.Geodesic.WGS84;
const WINDS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

export interface Route {
  km: number;
  /** The direction to leave in, in degrees from north. */
  bearing: number;
  heading: string;
  /** The shortest way over the surface, as points close to each other. */
  line: Point[];
}

/** The shortest way between two points on the WGS84 ellipsoid, by Karney's method, which is right to a fraction of a millimeter. */
export function route(a: Point, b: Point): Route {
  const found = wgs84.Inverse(a[1], a[0], b[1], b[0]);
  const meters = found.s12!;
  const bearing = (found.azi1! + 360) % 360;
  const path = wgs84.InverseLine(a[1], a[0], b[1], b[0]);
  const steps = Math.max(2, Math.ceil(meters / 100_000));
  const line = Array.from({ length: steps + 1 }, (_, at): Point => {
    const spot = path.Position((meters * at) / steps);
    return [spot.lon2!, spot.lat2!];
  });
  return { km: meters / 1000, bearing, heading: WINDS[Math.round(bearing / 45) % 8], line };
}

/** Moves a shape over the globe without changing its size. North stays up. */
export function moveShape(shape: MultiPolygon, to: Point, from: Point = middleOf(shape)): MultiPolygon {
  const lift = geoRotation([-from[0], -from[1]]);
  const land = geoRotation([-to[0], -to[1]]);
  return { type: "MultiPolygon", coordinates: shape.coordinates.map((polygon) => polygon.map((ring) => ring.map((point) => land.invert(lift(point as Point))))) };
}

export const middleOf = (shape: MultiPolygon): Point => geoCentroid(shape);

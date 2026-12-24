// Our numbers against those of PROJ, which scripts/reference.py wrote down.
import { expect, test } from "vitest";
import { route, type Point } from "@/lib/geodesy";
import { distortionAt, type ProjectionId } from "@/lib/projections";
import reference from "./reference.json";
import { world } from "./load";

// Robinson only published a table. Between its rows, every program draws its own curve.
const close: Partial<Record<ProjectionId, [area: number, angle: number]>> = { robinson: [0.03, 1.2] };

test.each(Object.entries(reference.distortion))("distortion of %s", (id, rows) => {
  const [area, angle] = close[id as ProjectionId] ?? [0.0015, 0.05];
  for (const [lon, lat, size, degrees] of rows) {
    const ours = distortionAt(id as ProjectionId, lon, lat);
    expect(Math.abs(ours.area / size - 1), `size at ${lon}, ${lat}`).toBeLessThan(area);
    expect(Math.abs(ours.angle - degrees), `angle at ${lon}, ${lat}`).toBeLessThan(angle);
  }
});

test("distances and directions", () => {
  for (const [a, b, km, bearing] of reference.distances as [Point, Point, number, number][]) {
    const ours = route(a, b);
    expect(ours.km).toBeCloseTo(km, 4);
    expect(Math.abs(((ours.bearing - bearing + 540) % 360) - 180)).toBeLessThan(0.001);
  }
});

test("areas of all countries", () => {
  const areas: Record<string, number> = reference.areas;
  expect(Object.keys(areas).sort()).toEqual(world().countries.map((country) => country.id).sort());
  for (const country of world().countries) expect(Math.abs(country.area - areas[country.id]), country.name).toBeLessThan(Math.max(0.2, areas[country.id] * 1e-6));
});

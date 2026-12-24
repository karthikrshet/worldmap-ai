import { geoCircle } from "d3-geo";
import { describe, expect, test } from "vitest";
import { PROJECTIONS, blend, distortionAt, stretchOf, unitRaw, type ProjectionId } from "@/lib/projections";
import { world } from "./load";

const flat = PROJECTIONS.filter((item) => item.raw).map((item) => item.id);
const secant = (lat: number) => 1 / Math.cos((lat * Math.PI) / 180);

describe("distortion at a point", () => {
  test.each([0, 23.5, 45, 60, 80])("Mercator enlarges areas by the square of the secant at %i°", (lat) => {
    const { area, angle } = distortionAt("mercator", 40, lat);
    expect(area).toBeCloseTo(secant(lat) ** 2, 3);
    expect(angle).toBeLessThan(0.02);
  });

  test.each(PROJECTIONS.filter((item) => item.keeps === "sizes").map((item) => item.id))("%s keeps every size", (id) => {
    for (const [lon, lat] of [[0, 0], [120, 35], [-150, -62], [30, 78]]) expect(distortionAt(id, lon, lat).area).toBeCloseTo(1, 3);
    expect(distortionAt(id, 150, 70).angle).toBeGreaterThan(20);
  });

  test("plate carrée stretches from east to west only", () => {
    const { area, angle } = distortionAt("plate-carree", 0, 60);
    expect(area).toBeCloseTo(2, 3);
    expect(angle).toBeCloseTo((2 * Math.asin(1 / 3) * 180) / Math.PI, 2);
  });

  test("Gall–Peters is right in both ways at 45°", () => {
    expect(distortionAt("gall-peters", 0, 45).angle).toBeLessThan(0.02);
  });

  test("compromises are wrong in both ways", () => {
    for (const id of ["robinson", "winkel-tripel", "natural-earth"] as const) {
      const { area, angle } = distortionAt(id, 100, 65);
      expect(area).toBeGreaterThan(1.2);
      expect(angle).toBeGreaterThan(5);
    }
  });

  test.each(flat)("%s has its true size in the middle", (id) => expect(distortionAt(id, 0, 0).area).toBeCloseTo(1, 6));
});

describe("stretch of a shape", () => {
  test("agrees with the value at a point for a small circle", () => {
    for (const id of flat) {
      for (const lat of [0, 40, 65]) {
        const circle = geoCircle().center([0, lat]).radius(1)();
        expect(stretchOf(circle, unitRaw(id)) / distortionAt(id, 0, lat).area).toBeCloseTo(1, 2);
      }
    }
  });

  test("Greenland and Africa on Mercator", () => {
    const places = world().places;
    const greenland = stretchOf(places.get("GRL")!.shape, unitRaw("mercator"));
    const africa = stretchOf(places.get("Africa")!.shape, unitRaw("mercator"));
    expect(greenland).toBeGreaterThan(14);
    expect(greenland).toBeLessThan(18);
    expect(africa).toBeGreaterThan(1);
    expect(africa).toBeLessThan(1.2);
  });
});

test("a blend starts and ends at the two projections", () => {
  const spot: [number, number] = [1.2, 0.9];
  const between = (at: number, to: ProjectionId = "equal-earth") => blend("mercator", to, at)(...spot);
  expect(between(0)).toEqual(unitRaw("mercator")(...spot));
  expect(between(1)).toEqual(unitRaw("equal-earth")(...spot));
  expect(between(0.5)[1]).toBeCloseTo((between(0)[1] + between(1)[1]) / 2, 9);
});

test("every projection can be turned around, to know what is under the mouse", () => {
  for (const id of flat) {
    const raw = unitRaw(id);
    for (const [x, y] of [[0.3, 0.4], [-2.2, -0.9], [2.9, 1.2]]) {
      const [lon, lat] = raw.invert!(...raw(x, y));
      expect(lon).toBeCloseTo(x, 4);
      expect(lat).toBeCloseTo(y, 4);
    }
  }
});

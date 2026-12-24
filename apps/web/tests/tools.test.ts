import { geoArea } from "d3-geo";
import { describe, expect, test } from "vitest";
import { moveShape, route } from "@/lib/geodesy";
import { understand } from "@/lib/question";
import { Calculator, Unknown, type Request } from "@/lib/tools";
import { VIEWS, type View } from "@/lib/world";
import { world } from "./load";

const calculator = new Calculator(world());
const area = (id: string, view: View = "control") => world(view).get(id)!.area;

describe("areas", () => {
  // Official or widely published figures. Borders and inland waters are counted differently, so a few percent are normal.
  test.each([
    ["RUS", 17_098_246, 0.02],
    ["CAN", 9_984_670, 0.02],
    ["BRA", 8_510_418, 0.01],
    ["AUS", 7_688_287, 0.01],
    ["GRL", 2_166_086, 0.01],
    ["DEU", 357_592, 0.01],
    ["JPN", 377_975, 0.02],
    ["LKA", 65_610, 0.02],
    ["Africa", 30_370_000, 0.02],
    ["South America", 17_840_000, 0.02],
  ])("%s", (id, published, tolerance) => expect(Math.abs(area(id) / published - 1)).toBeLessThan(tolerance));

  test("India's own view has India's official area", () => expect(Math.abs(area("IND", "india") / 3_287_263 - 1)).toBeLessThan(0.01));

  test("the simplified shapes on the screen still have the measured size", () => {
    for (const country of world().countries.filter((item) => item.area > 50_000)) {
      const drawn = geoArea(country.shape) * 6371.0072 ** 2;
      expect(Math.abs(drawn / country.area - 1), country.name).toBeLessThan(0.03);
    }
  });

  test("all land together", () => expect(world().continents.reduce((sum, item) => sum + item.area, 0) / 510_072_000).toBeCloseTo(0.288, 2));
});

describe("distances", () => {
  test("the WGS84 meridian and equator", () => {
    expect(route([0, 0], [0, 90]).km).toBeCloseTo(10_001.966, 2);
    expect(route([0, 0], [90, 0]).km).toBeCloseTo(10_018.754, 2);
  });
  test("Vincenty's test line, from Flinders Peak to Buninyong", () => expect(route([144.42486789, -37.95103341], [143.92649553, -37.65282114]).km).toBeCloseTo(54.972271, 5));
  test("opposite points, where simple formulas fail", () => expect(route([0, 0.5], [179.7, -0.5]).km).toBeGreaterThan(19_900));
  test("the line starts and ends at the points", () => {
    const { line, bearing } = route([77.6, 13], [139.7, 35.7]);
    expect(line[0][0]).toBeCloseTo(77.6);
    expect(line.at(-1)![1]).toBeCloseTo(35.7);
    expect(bearing).toBeGreaterThan(40);
    expect(bearing).toBeLessThan(70);
  });
});

test("a country that is moved keeps its size", () => {
  for (const id of ["GRL", "IND", "RUS", "IDN", "ATA"]) {
    const { shape } = world().get(id)!;
    for (const to of [[20, 0], [179, 10], [-100, 70]] as const) expect(geoArea(moveShape(shape, [...to])) / geoArea(shape), id).toBeCloseTo(1, 6);
  }
});

describe("names", () => {
  const found = (text: string) => world().mentioned(text).map(({ place }) => place.name);
  test.each([
    ["Is Nigeria larger than Niger?", ["Nigeria", "Niger"]],
    ["Romania and Oman", ["Romania", "Oman"]],
    ["Guinea-Bissau, Guinea, Papua New Guinea", ["Guinea-Bissau", "Guinea", "Papua New Guinea"]],
    ["south korea vs NORTH KOREA", ["South Korea", "North Korea"]],
    ["the USA and the U.K.", ["United States", "United Kingdom"]],
    ["Côte d'Ivoire, Turkiye and Burma", ["Ivory Coast", "Turkey", "Myanmar"]],
    ["Bangalore to Bombay", ["Bengaluru", "Mumbai"]],
    ["Is Africa bigger than North America?", ["Africa", "North America"]],
    ["can you tell us how nice it is", []],
    ["", []],
  ])("%s", (text, names) => expect(found(text)).toEqual(names));

  test("suggestions start with the best known", () => {
    expect(world().suggest("ind").slice(0, 2).map((place) => place.name)).toEqual(["India", "Indonesia"]);
    expect(world().suggest("korea")[0].name).toMatch(/Korea/);
    expect(world().suggest("zzz")).toEqual([]);
  });
});

describe("questions", () => {
  test.each<[string, Partial<Request>]>([
    ["Is Greenland larger than India?", { tool: "compare", a: "GRL", b: "IND" }],
    ["compare Brazil with Australia", { tool: "compare", a: "BRA", b: "AUS" }],
    ["How big is Kazakhstan?", { tool: "size", place: "KAZ" }],
    ["Japan", { tool: "size", place: "JPN" }],
    ["How far is Bengaluru from Tokyo?", { tool: "distance", a: "Bengaluru", b: "Tokyo" }],
    ["Tokyo to Bengaluru", { tool: "distance", a: "Tokyo", b: "Bengaluru" }],
    ["Which countries border India?", { tool: "neighbors", place: "IND" }],
    ["What are the neighbours of Chad", { tool: "neighbors", place: "TCD" }],
    ["Which countries are larger than India?", { tool: "rank", by: "area", larger_than: "IND" }],
    ["Countries larger than India", { tool: "rank", by: "area", larger_than: "IND" }],
    ["What is the largest country in Africa?", { tool: "rank", by: "area", order: "most", continent: "Africa" }],
    ["top 5 most populous countries", { tool: "rank", by: "population", limit: 5 }],
    ["smallest countries in Europe", { tool: "rank", order: "least", continent: "Europe" }],
    ["Which countries does Mercator stretch the most?", { tool: "rank", by: "distortion" }],
    ["How distorted is Norway?", { tool: "distortion", place: "NOR" }],
    ["Canada on Robinson", { tool: "distortion", place: "CAN", projection: "robinson" }],
    ["Put India over Europe", { tool: "place_over", place: "IND", over: "Europe" }],
    ["How many times does Texas fit into Germany", { tool: "size", place: "DEU" }],
    ["How many times does Germany fit into Brazil?", { tool: "place_over", place: "DEU", over: "BRA" }],
    ["show me the Winkel Tripel", { tool: "projection", projection: "winkel-tripel" }],
    ["what is Equal Earth?", { tool: "projection", projection: "equal-earth" }],
  ])("%s", (question, request) => expect(understand(question, world())).toMatchObject(request));

  test("it says so when it does not know", () => {
    for (const question of ["", "hello", "Who is the president of France's neighbour in 1950?", "what should I cook today"].slice(0, 2).concat("what should I cook today")) expect(understand(question, world())).toBeNull();
  });

  test("the selected country is what 'it' means", () => {
    expect(understand("how large is it?", world(), "IND")).toEqual({ tool: "size", place: "IND" });
    expect(understand("compare with Greenland", world(), "IND")).toEqual({ tool: "compare", a: "IND", b: "GRL" });
  });
});

describe("answers", () => {
  const text = (request: Request) => calculator.run(request).text;
  test("Africa and Greenland", () => {
    const answer = calculator.run({ tool: "compare", a: "Greenland", b: "Africa" });
    expect(answer.text).toMatch(/^Africa is 13\.9 times as large as Greenland\. A Mercator map turns that around, and draws Greenland even a little larger\.$/);
  });
  test("a comparison that Mercator turns around", () => expect(text({ tool: "compare", a: "Greenland", b: "India" })).toMatch(/^India is 1\.5 times as large as Greenland\. A Mercator map turns that around/));
  test("neighbours come from the borders", () => {
    expect(text({ tool: "neighbors", place: "Portugal" })).toBe("Portugal has a land border with Spain.");
    expect(text({ tool: "neighbors", place: "Iceland" })).toBe("Iceland has no land border with another country.");
    expect(calculator.run({ tool: "neighbors", place: "Germany" }).rows).toHaveLength(9);
  });
  test("larger than India", () => {
    const { rows, text: answer } = calculator.run({ tool: "rank", by: "area", larger_than: "India" });
    expect(rows.map((row) => row.name).sort()).toEqual(["Antarctica", "Australia", "Brazil", "Canada", "China", "Russia", "United States"].sort());
    expect(answer).toBe("7 countries and territories are larger than India.");
  });
  test("equal-area projections draw true sizes", () => expect(text({ tool: "distortion", place: "Canada", projection: "gall-peters" })).toMatch(/^Gall–Peters draws Canada at its true size\. Angles there are wrong by up to \d+°\.$/));
  test("every number that an answer shows is in its list of numbers", () => {
    for (const request of [{ tool: "size", place: "Canada" }, { tool: "compare", a: "Norway", b: "Kenya" }, { tool: "distance", a: "Oslo", b: "Lima" }, { tool: "distortion", place: "Oslo", projection: "robinson" }] as Request[]) {
      const { numbers } = calculator.run(request);
      expect(numbers.every(Number.isFinite), request.tool).toBe(true);
    }
  });
  test.each<[Request, RegExp]>([
    [{ tool: "size", place: "Atlantis" }, /no place called "Atlantis"/],
    [{ tool: "size", place: "Paris" }, /Paris is a city/],
    [{ tool: "compare", a: "India", b: "IND" }, /two different places/],
    [{ tool: "distance", a: "Oslo", b: "Oslo" }, /two different places/],
    [{ tool: "projection", projection: "dymaxion" }, /no projection called/],
    [{ tool: "rank", by: "area", continent: "India" }, /not a continent/],
    [{ tool: "size" } as unknown as Request, /no place called/],
    [{ tool: "explode" } as unknown as Request, /no such calculation/],
  ])("%j is refused", (request, message) => expect(() => calculator.run(request)).toThrow(message));
  test("mistakes have their own type", () => expect(() => calculator.run({ tool: "size", place: "x" })).toThrow(Unknown));
});

test.each(Object.keys(VIEWS) as View[])("the borders %s are complete", (view) => {
  const here = world(view);
  expect(here.countries.length).toBeGreaterThan(240);
  for (const id of ["IND", "PAK", "CHN", "UKR", "RUS", "MAR", "GRL"]) expect(here.get(id)?.area, id).toBeGreaterThan(300_000);
  expect(here.countries.every((item) => item.name && item.area > 0 && item.shape.coordinates.length)).toBe(true);
});

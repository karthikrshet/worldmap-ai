// Everything the map can calculate. The question box, the AI and the buttons all use these, and nothing else produces a number.

import { route, type Point, type Route } from "./geodesy";
import { PROJECTIONS, distortionAt, isProjection, projectionOf, stretchOf, unitRaw, type ProjectionId } from "./projections";
import { continentNote, isCity, pointOf, type City, type Place, type World } from "./world";

export type Request =
  | { tool: "size"; place: string }
  | { tool: "compare"; a: string; b: string }
  | { tool: "distance"; a: string; b: string }
  | { tool: "neighbors"; place: string }
  | { tool: "distortion"; place: string; projection?: string }
  | { tool: "rank"; by: "area" | "population" | "distortion"; order?: "most" | "least"; continent?: string; limit?: number; larger_than?: string; smaller_than?: string }
  | { tool: "place_over"; place: string; over: string }
  | { tool: "projection"; projection: string };

/** What the map should do to show a result. */
export type Action = { do: "select"; ids: string[] } | { do: "lift"; id: string; to?: Point } | { do: "route"; route: Route; names: [string, string] } | { do: "projection"; id: ProjectionId } | { do: "look"; at: Point };

export interface Row {
  name: string;
  value: number;
  text: string;
  id?: string;
}

export interface Result {
  tool: Request["tool"];
  title: string;
  /** The answer in words. Every number in it comes from the calculation. */
  text: string;
  rows: Row[];
  note?: string;
  /** All numbers of the calculation, to check what an AI writes. */
  numbers: number[];
  actions: Action[];
}

export class Unknown extends Error {}

const whole = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const short = new Intl.NumberFormat("en", { maximumSignificantDigits: 3 });

/** Areas are rounded to what the borders allow: nobody knows the size of a country to the last km². */
export const km2 = (area: number) => (area >= 1e6 ? `${(area / 1e6).toFixed(2)} million km²` : area >= 1000 ? `${whole.format(Number(area.toPrecision(3)))} km²` : `${short.format(area)} km²`);
export const people = (count: number) => (count >= 1e9 ? `${(count / 1e9).toFixed(2)} billion` : count >= 1e6 ? `${(count / 1e6).toFixed(1)} million` : whole.format(count));
export const times = (ratio: number) => (ratio >= 100 ? whole.format(ratio) : ratio >= 10 ? ratio.toFixed(1) : ratio.toFixed(ratio < 1.1 && ratio > 1 ? 2 : 1).replace(/\.0$/, ""));

const the = (place: Place | City) => (/^(united|netherlands|philippines|bahamas|maldives|democratic|central african|dominican rep|solomon|falkland|faroe|cayman|marshall|cook|british|vatican$)/i.test(place.name) ? `the ${place.name}` : place.name);
const upper = (text: string) => text[0].toUpperCase() + text.slice(1);

const remembered = new WeakMap<World, Map<string, number>>();

export class Calculator {
  private readonly drawn: Map<string, number>;

  constructor(
    readonly world: World,
    /** The projection on the screen, which answers can talk about. */
    readonly current: ProjectionId = "equal-earth",
  ) {
    this.drawn = remembered.get(world) ?? new Map();
    remembered.set(world, this.drawn);
  }

  /** How many times too large a country is drawn. */
  stretch(place: Place, projection: ProjectionId): number {
    if (projection === "globe" || projectionOf(projection).keeps === "sizes") return 1;
    const key = `${projection} ${place.id}`;
    if (!this.drawn.has(key)) this.drawn.set(key, stretchOf(place.shape, unitRaw(projection)));
    return this.drawn.get(key)!;
  }

  run(request: Request): Result {
    switch (request.tool) {
      case "size":
        return this.size(this.place(request.place));
      case "compare":
        return this.compare(this.place(request.a), this.place(request.b));
      case "distance":
        return this.distance(this.any(request.a), this.any(request.b));
      case "neighbors":
        return this.neighbors(this.place(request.place));
      case "distortion":
        return this.distortion(this.any(request.place), this.projection(request.projection ?? (this.current === "globe" || projectionOf(this.current).keeps === "sizes" ? "mercator" : this.current)));
      case "rank":
        return this.rank(request);
      case "place_over":
        return this.placeOver(this.place(request.place), this.any(request.over));
      case "projection":
        return this.about(this.projection(request.projection));
      default:
        throw new Unknown("There is no such calculation");
    }
  }

  private any(name: string): Place | City {
    const place = typeof name === "string" ? this.world.named(name) : undefined;
    if (!place) throw new Unknown(`There is no place called "${String(name).slice(0, 60)}" in the data`);
    return place;
  }

  private place(name: string): Place {
    const place = this.any(name);
    if (isCity(place)) throw new Unknown(`${place.name} is a city, and the data has no city borders`);
    return place;
  }

  private projection(name: string): ProjectionId {
    const wanted = String(name).toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
    const found = PROJECTIONS.find((item) => item.id === wanted || item.name.toLowerCase().normalize("NFD").replace(/[^a-z]+/g, "-") === wanted);
    if (!found && !isProjection(wanted)) throw new Unknown(`There is no projection called "${String(name).slice(0, 60)}" here`);
    return found?.id ?? (wanted as ProjectionId);
  }

  private size(place: Place): Result {
    const larger = place.kind === "country" ? this.world.countries.filter((other) => other.area > place.area && other.id !== "ATA").length + 1 : 0;
    const mercator = this.stretch(place, "mercator");
    const ranked = place.kind === "country" && place.id !== "ATA" && !place.owner && larger <= 50;
    const parts = [`${upper(the(place))} measures ${km2(place.area)}${ranked ? `, which makes it number ${larger} in the world` : ""}.`];
    if (mercator >= 1.05) parts.push(`A Mercator map draws it at ${times(mercator)} times its size.`);
    return {
      tool: "size",
      title: place.name,
      text: parts.join(" "),
      rows: [{ name: place.name, value: place.area, text: km2(place.area), id: place.id }],
      note: continentNote(place.name) && upper(`${continentNote(place.name)}.`),
      numbers: [place.area, larger, mercator, ...(place.population ? [place.population, place.year ?? 0] : [])],
      actions: [{ do: "select", ids: [place.id] }],
    };
  }

  private compare(a: Place, b: Place): Result {
    if (a === b) throw new Unknown("Name two different places to compare them");
    const [large, small] = a.area >= b.area ? [a, b] : [b, a];
    const ratio = large.area / small.area;
    const mercator = (large.area * this.stretch(large, "mercator")) / (small.area * this.stretch(small, "mercator"));
    const parts = [ratio < 1.05 ? `${upper(the(large))} and ${the(small)} are almost the same size.` : `${upper(the(large))} is ${times(ratio)} times as large as ${the(small)}.`];
    if (mercator < 1 && mercator > 0.87) parts.push(`A Mercator map turns that around, and draws ${the(small)} even a little larger.`);
    else if (mercator < 1) parts.push(`A Mercator map turns that around, and draws ${the(small)} ${times(1 / mercator)} times as large.`);
    else if (mercator / ratio < 0.8 || mercator / ratio > 1.25) parts.push(`On a Mercator map it looks like ${times(mercator)} times.`);
    const notes = [a, b].map((place) => continentNote(place.name)).filter(Boolean);
    return {
      tool: "compare",
      title: `${a.name} and ${b.name}`,
      text: parts.join(" "),
      rows: [a, b].map((place) => ({ name: place.name, value: place.area, text: km2(place.area), id: place.id })),
      note: notes.length ? `Europe: ${notes[0]}.` : undefined,
      numbers: [a.area, b.area, ratio, 1 / ratio, mercator, 1 / mercator, large.area - small.area, ((large.area - small.area) / small.area) * 100, (small.area / large.area) * 100],
      actions: [{ do: "select", ids: [a.id, b.id] }],
    };
  }

  private distance(a: Place | City, b: Place | City): Result {
    const [from, to] = [pointOf(a), pointOf(b)];
    const way = route(from, to);
    if (way.km < 0.001) throw new Unknown("Name two different places to measure between them");
    const middle = [a, b].filter((place) => !isCity(place));
    return {
      tool: "distance",
      title: `${a.name} to ${b.name}`,
      text: `The shortest way from ${the(a)} to ${the(b)} is ${whole.format(way.km)} km. It leaves towards the ${way.heading}.`,
      rows: [{ name: `${a.name} to ${b.name}`, value: way.km, text: `${whole.format(way.km)} km` }],
      note: middle.length ? `Measured from the middle of ${middle.map(the).join(" and ")}. Name two cities to measure between those.` : "In a straight line over the surface, not a road or a flight.",
      numbers: [way.km, way.km / 1.609344, way.bearing],
      actions: [{ do: "route", route: way, names: [a.name, b.name] }],
    };
  }

  private neighbors(place: Place): Result {
    const near = (place.kind === "country" ? place.neighbors : []).map((id) => this.world.get(id)).filter((item): item is Place => !!item);
    near.sort((a, b) => b.area - a.area);
    const names = near.map((item) => item.name);
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    return {
      tool: "neighbors",
      title: `Neighbours of ${place.name}`,
      text: near.length ? `${upper(the(place))} has a land border with ${near.length === 1 ? list : `${near.length} neighbours: ${list}`}.` : `${upper(the(place))} has no land border with another country.`,
      rows: near.map((item) => ({ name: item.name, value: item.area, text: km2(item.area), id: item.id })),
      note: "Found by looking for shared borders in the data. Territories far from the mainland count too.",
      numbers: [near.length, ...near.map((item) => item.area)],
      actions: [{ do: "select", ids: [place.id, ...near.map((item) => item.id)] }],
    };
  }

  private distortion(place: Place | City, projection: ProjectionId): Result {
    const { name } = projectionOf(projection);
    const [lon, lat] = pointOf(place);
    const area = isCity(place) ? distortionAt(projection, lon, lat).area : this.stretch(place, projection);
    const { angle } = distortionAt(projection, lon, lat);
    const size =
      projection === "globe" || projectionOf(projection).keeps === "sizes"
        ? `${name} draws ${the(place)} at its true size.`
        : area >= 1.05
          ? `${name} draws ${the(place)} ${times(area)} times larger than the same land on the equator.`
          : area <= 0.95
            ? `${name} draws ${the(place)} smaller than the same land on the equator, at ${Math.round(area * 100)}% of its size.`
            : `${name} draws ${the(place)} at almost its true size.`;
    const shape = angle < 0.5 ? "Shapes stay right there." : `Angles there are wrong by up to ${Math.round(angle)}°.`;
    return {
      tool: "distortion",
      title: `${place.name} on ${name}`,
      text: `${size} ${shape}`,
      rows: [{ name: "Drawn size", value: area, text: `${times(area)}×` }],
      numbers: [area, angle, lat, lon, area * 100, (area - 1) * 100],
      actions: [{ do: "projection", id: projection }, isCity(place) ? { do: "look", at: place.at } : { do: "select", ids: [place.id] }],
    };
  }

  private rank(request: Extract<Request, { tool: "rank" }>): Result {
    const by = request.by ?? "area";
    const limit = Math.max(1, Math.min(20, Math.round(request.limit ?? 10)));
    const continent = request.continent ? this.place(request.continent) : undefined;
    const [over, under] = [request.larger_than, request.smaller_than].map((name) => (name ? this.place(name) : undefined));
    if (continent && continent.kind !== "continent") throw new Unknown(`${continent.name} is not a continent`);
    const projection = this.current === "globe" || projectionOf(this.current).keeps === "sizes" ? "mercator" : this.current;
    const value = (place: Place) => (by === "area" ? place.area : by === "population" ? (place.population ?? 0) : this.stretch(place, projection));
    // Specks on the map would win every contest for the most stretched country, and nobody could see them.
    const all = this.world.countries.filter(
      (place) => value(place) > 0 && (place.id !== "ATA" || by !== "population") && (by !== "distortion" || place.area > 2000) && (!continent || place.continent === continent.name) && (!over || value(place) > value(over)) && (!under || value(place) < value(under)),
    );
    const least = request.order === "least";
    all.sort((a, b) => (least ? value(a) - value(b) : value(b) - value(a)));
    const top = all.slice(0, limit);
    const text = (place: Place) => (by === "area" ? km2(place.area) : by === "population" ? people(value(place)) : `${times(value(place))}×`);
    const place = continent ? ` in ${continent.name}` : "";
    const what = by === "area" ? (least ? "smallest" : "largest") : by === "population" ? (least ? "least populous" : "most populous") : least ? "least stretched" : "most stretched";
    const bound = over ? `${all.length} countries and territories${place} ${by === "population" ? "have more people" : "are larger"} than ${the(over)}` : under ? `${all.length} countries and territories${place} ${by === "population" ? "have fewer people" : "are smaller"} than ${the(under)}` : "";
    if (!top.length) return { tool: "rank", title: "Nothing found", text: over ? `No country${place} is larger than ${the(over)}.` : `No country${place} fits.`, rows: [], numbers: [0], actions: [] };
    return {
      tool: "rank",
      title: bound ? `${over ? (by === "population" ? "More people than" : "Larger than") : by === "population" ? "Fewer people than" : "Smaller than"} ${(over ?? under)!.name}` : `The ${what} countries${place}${by === "distortion" ? ` on ${projectionOf(projection).name}` : ""}`,
      text: bound ? `${bound}.` : `${upper(the(top[0]))} is the ${what}${place}, with ${text(top[0])}.`,
      rows: top.map((item) => ({ name: item.name, value: value(item), text: text(item), id: item.id })),
      note: by === "population" ? `Estimates for ${top[0].year ?? 2019}, from Natural Earth.` : by === "distortion" ? "Compared with the same land on the equator." : undefined,
      numbers: [all.length, ...top.map(value), ...top.map((_, at) => at + 1)],
      actions: [...(by === "distortion" ? [{ do: "projection" as const, id: projection }] : []), { do: "select", ids: top.map((item) => item.id) }],
    };
  }

  private placeOver(place: Place, over: Place | City): Result {
    const target = isCity(over) ? undefined : over;
    const ratio = target ? target.area / place.area : 0;
    const share = ratio >= 1 ? `${upper(the(place))} fits into ${the(target!)} ${times(ratio)} times by area.` : target ? `${upper(the(place))} is ${times(1 / ratio)} times as large as ${the(target)}.` : "";
    return {
      tool: "place_over",
      title: `${place.name} over ${over.name}`,
      text: `${share} Drag it anywhere to see how its size on the map changes while its real size stays the same.`.trim(),
      rows: [place, ...(target ? [target] : [])].map((item) => ({ name: item.name, value: item.area, text: km2(item.area), id: item.id })),
      numbers: [place.area, ...(target ? [target.area, ratio, 1 / ratio] : [])],
      actions: [{ do: "lift", id: place.id, to: pointOf(over) }, { do: "look", at: pointOf(over) }],
    };
  }

  private about(id: ProjectionId): Result {
    const { name, about, year, keeps } = projectionOf(id);
    const greenland = this.world.get("GRL")!;
    const drawn = this.stretch(greenland, id);
    return {
      tool: "projection",
      title: name,
      text: about,
      rows: keeps === "globe" ? [] : [{ name: "Greenland is drawn", value: drawn, text: `${times(drawn)}×`, id: greenland.id }],
      numbers: [drawn, ...(year ? [year] : []), 2026],
      actions: [{ do: "projection", id }],
    };
  }
}

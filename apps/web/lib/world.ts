import type { Feature, FeatureCollection, MultiLineString, MultiPolygon } from "geojson";
import { feature, merge, mesh } from "topojson-client";
import { filter, filterWeight, presimplify, quantile, simplify, sphericalRingArea, sphericalTriangleArea } from "topojson-simplify";
import type { GeometryCollection, MultiPolygon as TopoMultiPolygon, Topology } from "topojson-specification";
import type { Point } from "./geodesy";

export const VIEWS = {
  control: "as controlled on the ground",
  india: "as India draws them",
  pakistan: "as Pakistan draws them",
  china: "as China draws them",
  ukraine: "as Ukraine draws them",
  morocco: "as Morocco draws them",
} as const;
export type View = keyof typeof VIEWS;

export interface CountryFacts {
  name: string;
  long: string;
  code: string;
  continent: string;
  region: string;
  owner?: string;
  color: number;
  rank: number;
  label: Point;
  population?: number;
  year?: number;
  /** In km², measured on the full borders before they were simplified for drawing. */
  area: number;
  neighbors: string[];
}

/** A country or a continent. */
export interface Place extends CountryFacts {
  id: string;
  kind: "country" | "continent";
  shape: MultiPolygon;
  /** For a continent: its countries. */
  members?: string[];
}

export interface City {
  name: string;
  country: string;
  at: Point;
  population: number;
  capital: boolean;
}

export interface Drawing {
  shapes: Feature<MultiPolygon, CountryFacts>[];
  borders: MultiLineString;
}

type Countries = Topology<{ countries: GeometryCollection<CountryFacts> }>;

const CONTINENTS: Record<string, { label: Point; note?: string }> = {
  Africa: { label: [18, 6] },
  Antarctica: { label: [35, -80] },
  Asia: { label: [88, 45] },
  Europe: { label: [22, 52], note: "all of Russia is counted here" },
  "North America": { label: [-101, 46] },
  Oceania: { label: [134, -24] },
  "South America": { label: [-59, -12] },
};
export const continentNote = (name: string) => CONTINENTS[name]?.note;

const ALIASES: Record<string, string[]> = {
  USA: ["usa", "u.s.", "america", "the states", "united states of america"],
  GBR: ["uk", "u.k.", "britain", "great britain", "england"],
  ARE: ["uae", "emirates"],
  COD: ["drc", "dr congo", "congo kinshasa", "zaire"],
  COG: ["republic of the congo", "congo brazzaville"],
  CIV: ["cote d'ivoire"],
  CZE: ["czech republic"],
  KOR: ["korea", "republic of korea"],
  PRK: ["dprk"],
  MMR: ["burma"],
  SWZ: ["swaziland"],
  TUR: ["turkiye"],
  TLS: ["timor-leste"],
  NLD: ["holland"],
  MKD: ["macedonia"],
  IND: ["bharat", "hindustan"],
  CPV: ["cabo verde"],
  VAT: ["vatican city", "holy see"],
  RUS: ["russian federation"],
};
const CITY_ALIASES: Record<string, string> = { bangalore: "bengaluru", bombay: "mumbai", calcutta: "kolkata", madras: "chennai", poona: "pune", saigon: "ho chi minh city", peking: "beijing", nyc: "new york", "washington dc": "washington d c", washington: "washington d c", kiev: "kyiv", "st petersburg": "st petersburg" };

/** Cities whose names are also everyday words. */
const ORDINARY = ["nice", "male", "split", "mobile", "tours", "van", "man", "same", "along", "most", "bar", "of", "orange", "reading", "bath", "date", "sale", "salt", "wa", "mary", "hail", "hit", "santa", "los", "sur", "moose", "erie", "best"];

/** Lower case, without accents and punctuation. */
export const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export class World {
  readonly places = new Map<string, Place>();
  readonly countries: Place[];
  readonly continents: Place[];
  /** Countries only, for the painter: the fine lines, and fewer of them for while the map moves. */
  readonly fine: Drawing;
  readonly coarse: Drawing;
  private readonly names = new Map<string, Place | City>();
  private readonly longest: number;

  constructor(
    data: Countries,
    readonly cities: City[],
  ) {
    const draw = (from: Countries): Drawing => ({ shapes: (feature(from, from.objects.countries) as FeatureCollection<MultiPolygon, CountryFacts>).features, borders: mesh(from, from.objects.countries, (a, b) => a !== b) });
    this.fine = draw(data);
    const weighed = presimplify(data, sphericalTriangleArea);
    const less = simplify(weighed, quantile(weighed, 0.72));
    this.coarse = draw(filter(less, filterWeight(less, 2e-5, (ring) => sphericalRingArea(ring, false))) as Countries);
    const collection = { features: this.fine.shapes };
    this.countries = collection.features.map((item) => ({ ...item.properties, id: String(item.id), kind: "country", shape: item.geometry }));
    this.continents = Object.entries(CONTINENTS).map(([name, { label }]) => {
      const members = this.countries.filter((country) => country.continent === name);
      const ids = new Set(members.map((member) => member.id));
      const shape = merge(data, data.objects.countries.geometries.filter((geometry) => ids.has(String(geometry.id))) as TopoMultiPolygon[]);
      const sum = (key: "area" | "population") => members.reduce((total, member) => total + (member[key] ?? 0), 0);
      return { id: name, kind: "continent", name, long: name, code: "", continent: name, region: "", color: 0, rank: 1, label, population: sum("population"), area: sum("area"), neighbors: [], members: [...ids], shape };
    });
    for (const place of [...this.countries, ...this.continents]) this.places.set(place.id, place);

    // The larger place wins a name, and a country wins against a city.
    for (const city of [...cities].reverse()) this.names.set(plain(city.name), city);
    for (const [alias, name] of Object.entries(CITY_ALIASES)) if (this.names.has(name)) this.names.set(alias, this.names.get(name)!);
    for (const country of [...this.countries].reverse()) {
      for (const name of [country.name, country.long]) this.names.set(plain(name), country);
    }
    for (const [id, names] of Object.entries(ALIASES)) {
      const place = this.countries.find((country) => country.code === id);
      if (place) for (const name of names) this.names.set(plain(name), place);
    }
    for (const continent of this.continents) this.names.set(plain(continent.name), continent);
    this.names.set("australia", this.countries.find((country) => country.code === "AUS")!);
    for (const word of ORDINARY) this.names.delete(word);
    this.longest = Math.max(...[...this.names.keys()].map((name) => name.split(" ").length));
  }

  get(id: string | undefined): Place | undefined {
    return id ? this.places.get(id) : undefined;
  }

  named(name: string): Place | City | undefined {
    return this.places.get(name) ?? this.names.get(plain(name));
  }

  /** All places in a text, in the order in which they are written. The longest name wins, so "Niger" is not found in "Nigeria". */
  mentioned(text: string): { place: Place | City; at: number }[] {
    const words = plain(text).split(" ");
    const found: { place: Place | City; at: number }[] = [];
    for (let at = 0; at < words.length; at += 1) {
      for (let size = Math.min(this.longest, words.length - at); size > 0; size -= 1) {
        const name = words.slice(at, at + size).join(" ");
        const place = this.names.get(name) ?? (size === 1 && name.endsWith("s") && name.length > 5 ? this.names.get(name.slice(0, -1)) : undefined);
        if (place) {
          if (!found.some((item) => item.place === place)) found.push({ place, at });
          at += size - 1;
          break;
        }
      }
    }
    return found;
  }

  /** For the search box: places whose name starts with the text come first. */
  suggest(text: string, limit = 6): (Place | City)[] {
    const wanted = plain(text);
    if (!wanted) return [];
    const scored = new Map<Place | City, number>();
    for (const [name, place] of this.names) {
      const at = name.startsWith(wanted) ? 0 : name.includes(` ${wanted}`) ? 1 : -1;
      if (at < 0) continue;
      if (!isCity(place) && name === plain(place.long) && name !== plain(place.name)) continue; // "ind" is not Papua New Guinea, the Independent State
      const size = isCity(place) ? 2 - place.population / 1e8 : place.kind === "continent" ? 0 : 0.5 + place.rank / 20 - (place.population ?? 0) / 1e11;
      scored.set(place, Math.min(scored.get(place) ?? 9, at * 3 + size));
    }
    return [...scored].sort((a, b) => a[1] - b[1]).slice(0, limit).map(([place]) => place);
  }
}

export const isCity = (place: Place | City): place is City => "at" in place;
export const pointOf = (place: Place | City): Point => (isCity(place) ? place.at : place.label);

export type CityRow = [name: string, country: string, lon: number, lat: number, population: number, capital: number];
export const readCities = (rows: CityRow[]): City[] => rows.map(([name, country, lon, lat, population, capital]) => ({ name, country, at: [lon, lat], population, capital: capital === 1 }));

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export async function fetchData<T>(name: string): Promise<T> {
  const reply = await fetch(`${base}/data/${name}.json`);
  if (!reply.ok) throw new Error(`The map data could not be loaded (${reply.status})`);
  return reply.json() as Promise<T>;
}

const worlds = new Map<View, Promise<World>>();
export function loadWorld(view: View): Promise<World> {
  if (!worlds.has(view)) {
    const loading = Promise.all([fetchData<Countries>(`countries-${view}`), fetchData<CityRow[]>("cities")]).then(([countries, cities]) => new World(countries, readCities(cities)));
    loading.catch(() => worlds.delete(view)); // so that a second try is possible
    worlds.set(view, loading);
  }
  return worlds.get(view)!;
}

// Turns a question into a calculation, without any AI. It knows the kinds of questions that the map can calculate, and says so when it does not know one.

import { PROJECTIONS, type ProjectionId } from "./projections";
import type { Request } from "./tools";
import { isCity, plain, type World } from "./world";

const has = (text: string, ...words: string[]) => words.some((word) => new RegExp(`\\b(?:${word})\\b`).test(text));

export function understand(question: string, world: World, selected?: string): Request | null {
  const text = plain(question);
  if (!text) return null;
  const projection = PROJECTIONS.find((item) => ` ${text} `.includes(` ${plain(item.name)} `) || (item.id === "gall-peters" && has(text, "peters")) || (item.id === "plate-carree" && has(text, "equirectangular")))?.id;
  // "Natural Earth" and "Equal Earth" are not places, and neither is "Mercator".
  const places = world.mentioned(question).map(({ place }) => place);
  const nameOf = (at: number) => (places[at] ? (isCity(places[at]) ? places[at].name : places[at].id) : undefined);
  const [first, second] = [nameOf(0) ?? (has(text, "it", "its", "this", "that") ? selected : undefined), nameOf(1)];
  const areas = places.filter((place) => !isCity(place));
  const continent = areas.find((place) => "kind" in place && place.kind === "continent")?.name;
  const country = areas.find((place) => "kind" in place && place.kind === "country");
  const limit = Number(/\b(?:top|first|the)? ?(\d{1,2})\b/.exec(text)?.[1]) || undefined;
  const by = has(text, "population", "populous", "populated", "people", "inhabitants", "live") ? "population" : has(text, "distort\\w*", "stretch\\w*", "exaggerat\\w*", "inflat\\w*", "wrong") ? "distortion" : "area";

  if (has(text, "distance", "far", "km", "kilomet\\w*", "miles") && (second || (first && places.length === 1 && selected && selected !== first))) {
    return second ? { tool: "distance", a: first!, b: second } : { tool: "distance", a: selected!, b: first! };
  }
  if (has(text, "border\\w*", "neighbo\\w*", "next to", "touch\\w*") && first) return { tool: "neighbors", place: first };

  if (has(text, "larger than", "bigger than", "more people than", "smaller than", "fewer people than", "less people than") && has(text, "which", "what", "countries", "show", "list", "how many") && country && !second) {
    const key = has(text, "smaller than", "fewer people than", "less people than") ? "smaller_than" : "larger_than";
    return { tool: "rank", by: by === "distortion" ? "area" : by, continent, [key]: "id" in country ? country.id : country.name, order: key === "smaller_than" ? "most" : "least", limit: limit ?? 20 };
  }
  if (has(text, "largest", "biggest", "smallest", "tiniest", "most", "least", "top", "rank\\w*") && !country) {
    return { tool: "rank", by, order: has(text, "smallest", "tiniest", "least") ? "least" : "most", continent, limit: limit ?? 10 };
  }
  if (first && second && has(text, "over", "onto", "on top of", "fit", "fits", "place", "put", "move", "drag", "inside", "into")) {
    // "How many times does India fit into Russia" and "put Greenland over Africa" both move the first one.
    return !country && !continent ? null : { tool: "place_over", place: first, over: second };
  }
  if (first && by === "distortion") return { tool: "distortion", place: first, projection };
  if (first && projection && !second) return { tool: "distortion", place: first, projection };
  if (first && second) return places.slice(0, 2).some(isCity) || has(text, "from") ? { tool: "distance", a: first, b: second } : { tool: "compare", a: first, b: second };
  if (projection) return { tool: "projection", projection };
  if (first && selected && first !== selected && has(text, "compare\\w*", "than", "versus", "vs", "with") && !isCity(places[0])) return { tool: "compare", a: selected, b: first };
  if (first) return places[0] && isCity(places[0]) ? { tool: "distortion", place: first, projection: "mercator" } : { tool: "size", place: first };
  return null;
}

export const EXAMPLES = ["Is Greenland larger than India?", "How far is Bengaluru from Tokyo?", "Which countries does Mercator stretch the most?", "Put India over Europe", "Countries larger than India"];

export const projectionNames = (): ProjectionId[] => PROJECTIONS.map((item) => item.id);

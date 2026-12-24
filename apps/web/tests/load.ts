import { readFileSync } from "node:fs";
import { join } from "node:path";
import { World, readCities, type CityRow, type View } from "@/lib/world";

const read = (name: string) => JSON.parse(readFileSync(join(__dirname, "../public/data", `${name}.json`), "utf8"));
const worlds = new Map<View, World>();

export function world(view: View = "control"): World {
  if (!worlds.has(view)) worlds.set(view, new World(read(`countries-${view}`), readCities(read("cities") as CityRow[])));
  return worlds.get(view)!;
}

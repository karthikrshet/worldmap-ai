import { nearby } from "./engine";
import type { Calculator } from "./tools";
import type { Place } from "./world";

export interface Round {
  places: [Place, Place];
  larger: string;
  /** Does a Mercator map make the smaller one look larger? */
  trap: boolean;
}

export const ROUNDS = 8;

/** Pairs of countries that are close enough to be interesting. Most of them are traps, but not all, or the answer would always be "the one that looks smaller". */
export function makeRounds(calculator: Calculator, random: () => number = Math.random): Round[] {
  const known = calculator.world.countries.filter((place) => place.rank <= 4 && place.area > 30_000 && !place.owner && place.id !== "ATA" && nearby(place).left < 0.02);
  const used = new Set<string>();
  const rounds: Round[] = [];
  for (let tries = 0; rounds.length < ROUNDS && tries < 20_000; tries += 1) {
    const [a, b] = [known[Math.floor(random() * known.length)], known[Math.floor(random() * known.length)]];
    if (a === b || used.has(a.id) || used.has(b.id)) continue;
    const [large, small] = a.area > b.area ? [a, b] : [b, a];
    const ratio = large.area / small.area;
    const looks = (ratio * calculator.stretch(large, "mercator")) / calculator.stretch(small, "mercator");
    const trap = looks < 0.92;
    const wanted = rounds.length % 4 !== 2;
    if (ratio < 1.12 || ratio > 4 || trap !== wanted || (!trap && looks < 1.1)) continue;
    used.add(a.id).add(b.id);
    rounds.push({ places: [a, b], larger: large.id, trap });
  }
  return rounds;
}

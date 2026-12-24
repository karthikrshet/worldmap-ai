import { expect, test } from "vitest";
import { ROUNDS, makeRounds } from "@/lib/quiz";
import { START, read, write, type MapState } from "@/lib/share";
import { Calculator } from "@/lib/tools";
import { world } from "./load";

test("an address brings back the same map", () => {
  const state: MapState = { projection: "robinson", blend: 0.35, view: "india", selected: ["IND", "GRL"], lifted: [{ id: "Africa", at: [-100.5, 40] }, { id: "GRL", at: [20, 5.5] }], colors: "stretch", circles: true, center: 150 };
  expect({ ...START, ...read(`#${write(state)}`) }).toEqual(state);
  expect(write(START)).toBe("");
  expect(read("")).toEqual({});
});

test.each(["#map=evil&blend=NaN&borders=constructor&center=abc", "#place=IND@,;@1,2;IND;<img>@1,2&select=%3Cscript%3E,..", "#%E0%A4%A", "#blend=&map=&select=&place="])("a broken address does no harm: %s", (address) => {
  const state = read(address);
  expect(JSON.stringify(state)).not.toMatch(/evil|script|img|constructor|null/);
});

test("values out of range are pulled back", () => {
  expect(read("#blend=7&center=900&place=GRL@999,-999")).toEqual({ blend: 1, center: 180, lifted: [{ id: "GRL", at: [180, -85] }] });
});

test("the quiz asks fair questions", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let game = 0; game < 25; game += 1) {
    const rounds = makeRounds(new Calculator(world()), random);
    expect(rounds).toHaveLength(ROUNDS);
    expect(new Set(rounds.flatMap((round) => round.places.map((place) => place.id))).size).toBe(2 * ROUNDS);
    expect(rounds.filter((round) => round.trap)).toHaveLength(6);
    for (const { places, larger } of rounds) expect(larger).toBe(places[0].area > places[1].area ? places[0].id : places[1].id);
  }
});

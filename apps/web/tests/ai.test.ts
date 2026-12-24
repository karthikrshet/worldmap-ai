import { afterEach, describe, expect, test, vi } from "vitest";
import { AIError, TOOLS, ask, check, type Connection } from "@/lib/ai";
import { Calculator } from "@/lib/tools";
import { world } from "./load";

const calculator = new Calculator(world());
const anthropic: Connection = { provider: "anthropic", key: "key-123", model: "", address: "" };
const openai: Connection = { provider: "openai", key: "key-123", model: "", address: "" };

/** Answers the requests one after the other, and remembers them. */
function provider(...replies: (object | [number, object])[]) {
  const requests: { url: string; headers: Record<string, string>; body: Record<string, unknown> & { messages: Record<string, unknown>[] } }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    requests.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) });
    const reply = replies[Math.min(requests.length, replies.length) - 1];
    const [status, body] = Array.isArray(reply) ? reply : [200, reply];
    return new Response(JSON.stringify(body), { status });
  });
  return requests;
}
afterEach(() => vi.unstubAllGlobals());

const uses = (name: string, input: object) => ({ content: [{ type: "tool_use", id: "t1", name, input }] });
const says = (text: string) => ({ content: [{ type: "text", text }] });
const textOf = (pieces: { text: string }[]) => pieces.map((piece) => piece.text).join("");

describe("asking", () => {
  test("Anthropic: the AI chooses the calculation, and gets its result", async () => {
    const requests = provider(uses("compare", { a: "India", b: "Greenland" }), says("India is 1.5 times larger, with 3.15 million km²."));
    const reply = await ask(anthropic, "Which is larger?", calculator, "Selected: India.");
    expect(requests[0].url).toBe("https://api.anthropic.com/v1/messages");
    expect(requests[0].headers).toMatchObject({ "x-api-key": "key-123", "anthropic-dangerous-direct-browser-access": "true" });
    expect(JSON.stringify(requests[0].body)).not.toContain("key-123");
    expect(JSON.stringify(requests[0].body.messages)).toContain("Selected: India.");
    const back = JSON.stringify(requests[1].body.messages.at(-1));
    expect(back).toContain("tool_result");
    expect(back).toContain("India is 1.5 times as large as Greenland");
    expect(reply.wrong).toBe(0);
    expect(reply.results[0].tool).toBe("compare");
    expect(textOf(reply.pieces)).toBe("India is 1.5 times larger, with 3.15 million km².");
  });

  test("OpenAI and what speaks like it", async () => {
    const call = { choices: [{ message: { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "distance", arguments: '{"a":"Oslo","b":"Lima"}' } }] } }] };
    const requests = provider(call, { choices: [{ message: { role: "assistant", content: "It is about 11,000 km." } }] });
    const reply = await ask(openai, "How far?", calculator, "");
    expect(requests[0].url).toBe("https://api.openai.com/v1/chat/completions");
    expect(requests[0].headers.Authorization).toBe("Bearer key-123");
    expect(requests[1].body.messages.at(-1)).toMatchObject({ role: "tool", tool_call_id: "c1" });
    expect(reply.wrong).toBe(0);

    const local = provider({ choices: [{ message: { content: "Hello" } }] });
    await ask({ provider: "other", key: "", model: "qwen3", address: "http://localhost:11434/v1/" }, "Hi", calculator, "");
    expect(local[0].url).toBe("http://localhost:11434/v1/chat/completions");
    expect(local[0].headers.Authorization).toBeUndefined();
  });

  test("a wrong call gets an explanation, so that the AI can try again", async () => {
    const requests = provider(uses("size", { place: "Atlantis" }), uses("explode", {}), says("Atlantis is not on the map."));
    const reply = await ask(anthropic, "How big is Atlantis?", calculator, "");
    expect(JSON.stringify(requests[1].body.messages.at(-1))).toContain("no place called");
    expect(JSON.stringify(requests[2].body.messages.at(-1))).toContain("no such calculation");
    expect(reply.results).toEqual([]);
  });

  test("an AI that never stops calculating is stopped", async () => {
    const requests = provider(uses("size", { place: "India" }));
    await expect(ask(anthropic, "x", calculator, "")).rejects.toThrow("did not come to an answer");
    expect(requests).toHaveLength(6);
  });

  test("errors are readable, and do not hold the key", async () => {
    provider([401, { error: { message: "invalid key-123" } }]);
    await expect(ask(anthropic, "x", calculator, "")).rejects.toThrow(/^The AI provider did not accept this key\.$/);
    provider([529, { error: { message: "Overloaded" } }]);
    await expect(ask(anthropic, "x", calculator, "")).rejects.toThrow("(529). Overloaded");
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    await expect(ask(anthropic, "x", calculator, "")).rejects.toBeInstanceOf(AIError);
  });
});

describe("checking the numbers", () => {
  const { numbers } = calculator.run({ tool: "compare", a: "India", b: "Greenland" }); // 3,150,747 and 2,154,381 km²
  const wrong = (text: string, known: string[] = []) => check(text, known, numbers).filter((piece) => piece.checked === false).map((piece) => piece.text);

  test.each(["India has 3.15 million km².", "India has 3,150,747 km².", "About 3.2 million km², or 1.22 million square miles.", "It is 1.5 times as large.", "Greenland has 68% of its size.", "3.15M against 2.15M", "Indien hat 3 150 747 km²."])("%s", (text) => expect(wrong(text)).toEqual([]));

  test.each([
    ["India has 3.29 million km².", ["3.29 million"]],
    ["It is 14 times as large.", ["14"]],
    ["India has 3.15 billion km².", ["3.15 billion"]],
    ["It fits 2.7 times, with 3.15 million km².", ["2.7"]],
    ["Greenland has 56,000 people.", ["56,000"]],
  ])("%s", (text, found) => expect(wrong(text)).toEqual(found));

  test("numbers of the question may be repeated", () => {
    expect(wrong("For your 25 friends")).toEqual(["25"]);
    expect(wrong("For your 25 friends", ["I have 25 friends"])).toEqual([]);
  });
  test("letters next to digits are names, not numbers", () => expect(wrong("The A380 and the G20 and WGS84")).toEqual([]));
  test("nothing of the text gets lost", () => {
    const text = "From 3.15 million km² to 99, and 1.5!";
    expect(textOf(check(text, [], numbers))).toBe(text);
  });
});

test("the AI knows every calculation, and nothing else", () => {
  expect(TOOLS.map((tool) => tool.name).sort()).toEqual(["compare", "distance", "distortion", "neighbors", "place_over", "projection", "rank", "size"]);
  for (const { schema } of TOOLS) expect(schema.additionalProperties).toBe(false);
});

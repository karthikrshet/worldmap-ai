// An AI that can only answer with what the map calculates. It chooses the calculations, and every number it writes is checked against them.
// The key goes from this page straight to the provider. It is kept in the memory of the page, and gone when the page closes.

import { PROJECTIONS } from "./projections";
import { Unknown, type Calculator, type Request, type Result } from "./tools";

export const PROVIDERS = {
  anthropic: { name: "Anthropic", address: "https://api.anthropic.com", model: "claude-sonnet-5-6" },
  openai: { name: "OpenAI", address: "https://api.openai.com/v1", model: "gpt-6-luna" },
  other: { name: "Other, OpenAI-compatible", address: "http://localhost:11434/v1", model: "" },
} as const;

export interface Connection {
  provider: keyof typeof PROVIDERS;
  key: string;
  model: string;
  address: string;
}

export interface Piece {
  text: string;
  /** Only for numbers: does it come from a calculation? */
  checked?: boolean;
}

export interface Reply {
  pieces: Piece[];
  results: Result[];
  wrong: number;
}

const name = { type: "string", description: "English name of a country, a continent or a large city" };
const projections = PROJECTIONS.map((item) => item.id);
const tool = (tool: Request["tool"], description: string, properties: Record<string, object>, required = Object.keys(properties)) => ({ name: tool, description, schema: { type: "object", properties, required, additionalProperties: false } });

export const TOOLS = [
  tool("size", "Area of a country or continent in km², its rank, its population, and how much a Mercator map enlarges it", { place: name }),
  tool("compare", "Compares the areas of two countries or continents, in reality and on a Mercator map", { a: name, b: name }),
  tool("distance", "Shortest distance over the surface between two cities or countries", { a: name, b: name }),
  tool("neighbors", "Countries that share a land border with a country", { place: name }),
  tool("distortion", "How much a map projection enlarges a place, and how wrong its angles are", { place: name, projection: { type: "string", enum: projections } }),
  tool(
    "rank",
    "Lists countries by area, population or distortion, for the world or one continent, or all that are larger or smaller than a given country",
    {
      by: { type: "string", enum: ["area", "population", "distortion"] },
      order: { type: "string", enum: ["most", "least"] },
      continent: { type: "string", enum: ["Africa", "Antarctica", "Asia", "Europe", "North America", "Oceania", "South America"] },
      limit: { type: "integer", minimum: 1, maximum: 20 },
      larger_than: name,
      smaller_than: name,
    },
    ["by"],
  ),
  tool("place_over", "Shows the shape of one country laid over another place on the map, at its true size", { place: name, over: name }),
  tool("projection", "Switches the map to a projection and explains it", { projection: { type: "string", enum: projections } }),
];

const SYSTEM = `You answer questions about the world map on the screen of the person. Use the tools for every number, and never write a number that no tool gave you. Do not calculate anything yourself, not even a sum or a ratio: if you need one, call the tool that gives it. If the tools cannot answer the question, say so in one sentence. Answer in two or three short sentences, in the language of the question, without headings or lists. Do not take a side in border disputes.`;

export class AIError extends Error {}

async function post(url: string, headers: Record<string, string>, body: object, signal?: AbortSignal) {
  let reply: Response;
  try {
    reply = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new AIError("The AI provider could not be reached. Check the address and your connection.");
  }
  const data = await reply.json().catch(() => null);
  if (!reply.ok) throw new AIError(reply.status === 401 || reply.status === 403 ? "The AI provider did not accept this key." : `The AI provider answered with an error (${reply.status}). ${String(data?.error?.message ?? "").slice(0, 200)}`.trim());
  return data;
}

interface Turn {
  text: string;
  calls: { id: string; name: string; input: unknown }[];
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text || "{}");
  } catch {
    return {};
  }
};

/** Asks, runs the calculations that the AI wants, and asks again until it has its answer. */
export async function ask(connection: Connection, question: string, calculator: Calculator, context: string, signal?: AbortSignal): Promise<Reply> {
  const address = (connection.address || PROVIDERS[connection.provider].address).replace(/\/+$/, "");
  const model = connection.model || PROVIDERS[connection.provider].model;
  const anthropic = connection.provider === "anthropic";
  const results: Result[] = [];
  const first = `${context}\n\nQuestion: ${question}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the message formats of two providers
  const messages: any[] = anthropic ? [{ role: "user", content: first }] : [{ role: "system", content: SYSTEM }, { role: "user", content: first }];

  for (let round = 0; round < 6; round += 1) {
    let turn: Turn;
    if (anthropic) {
      const data = await post(
        `${address}/v1/messages`,
        { "x-api-key": connection.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
        { model, max_tokens: 1024, system: SYSTEM, tools: TOOLS.map(({ schema, ...rest }) => ({ ...rest, input_schema: schema })), messages },
        signal,
      );
      const content: { type: string; text?: string; id?: string; name?: string; input?: unknown }[] = data?.content ?? [];
      turn = { text: content.filter((part) => part.type === "text").map((part) => part.text).join(""), calls: content.filter((part) => part.type === "tool_use").map((part) => ({ id: part.id!, name: part.name!, input: part.input })) };
      messages.push({ role: "assistant", content });
    } else {
      const data = await post(`${address}/chat/completions`, connection.key ? { Authorization: `Bearer ${connection.key}` } : {}, { model, messages, tools: TOOLS.map(({ name, description, schema }) => ({ type: "function", function: { name, description, parameters: schema } })) }, signal);
      const message = data?.choices?.[0]?.message ?? {};
      turn = { text: message.content ?? "", calls: (message.tool_calls ?? []).map((call: { id: string; function: { name: string; arguments: string } }) => ({ id: call.id, name: call.function.name, input: parse(call.function.arguments) })) };
      messages.push(message);
    }
    if (!turn.calls.length) {
      if (!turn.text.trim()) throw new AIError("The AI gave no answer. Try to ask in another way.");
      const pieces = check(turn.text.trim(), [question, ...results.map((result) => result.note ?? "")], results.flatMap((result) => result.numbers));
      return { pieces, results, wrong: pieces.filter((piece) => piece.checked === false).length };
    }
    const outputs = turn.calls.map((call) => {
      let output: string;
      try {
        const result = calculator.run({ ...(call.input as object), tool: call.name } as Request);
        results.push(result);
        output = JSON.stringify({ answer: result.text, rows: result.rows.map(({ name, text }) => `${name}: ${text}`), note: result.note, numbers: result.numbers.map((value) => Number(value.toPrecision(5))) });
      } catch (error) {
        output = JSON.stringify({ error: error instanceof Unknown ? error.message : "This calculation failed" });
      }
      return { id: call.id, output };
    });
    if (anthropic) messages.push({ role: "user", content: outputs.map(({ id, output }) => ({ type: "tool_result", tool_use_id: id, content: output })) });
    else for (const { id, output } of outputs) messages.push({ role: "tool", tool_call_id: id, content: output });
  }
  throw new AIError("The AI did not come to an answer. Try a simpler question.");
}

const NUMBER = /(?<![\p{L}\d])\d+(?:[,\u00a0\u202f ]\d{3})*(?:\.\d+)?(?:\s?(?:million|billion|thousand|trillion|lakh|crore|k|m|bn))?(?![\p{L}\d])/giu;
const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9, trillion: 1e12, lakh: 1e5, crore: 1e7 };

function valueOf(text: string): { value: number; step: number } {
  const [, digits, unit = ""] = /^([\d.,\s]*\d)\s*([a-z]*)$/i.exec(text.trim())!;
  const clean = digits.replace(/[,\s]/g, "");
  const scale = SCALE[unit.toLowerCase()] ?? 1;
  const decimals = clean.split(".")[1]?.length ?? 0;
  const zeros = decimals ? 0 : (/0*$/.exec(clean)?.[0].length ?? 0);
  // "3,200,000" and "3.2 million" both say that they are rounded, and may be off by half of their last digit.
  return { value: Number(clean) * scale, step: (scale * 10 ** (decimals ? -decimals : Math.min(zeros, clean.length - 1))) / 2 };
}

/** Splits an answer into text and numbers, and checks each number against the calculations. Miles count as the same distance. */
export function check(answer: string, known: string[], numbers: number[]): Piece[] {
  const allowed = numbers.flatMap((value) => [value, value / 1.609344, value / 2.589988]);
  const written = known.flatMap((text) => [...text.matchAll(NUMBER)].map(([match]) => valueOf(match).value));
  const pieces: Piece[] = [];
  let last = 0;
  for (const match of answer.matchAll(NUMBER)) {
    const { value, step } = valueOf(match[0]);
    const near = (other: number) => Math.abs(value - other) <= Math.max(step * 1.02, Math.abs(other) * 0.002);
    if (match.index > last) pieces.push({ text: answer.slice(last, match.index) });
    pieces.push({ text: match[0], checked: allowed.some(near) || written.includes(value) });
    last = match.index + match[0].length;
  }
  if (last < answer.length) pieces.push({ text: answer.slice(last) });
  return pieces;
}

import type { Answered } from "./Explorer";
import type { Result } from "@/lib/tools";

interface Props {
  answer: Answered | null;
  loading: boolean;
  onPick(id: string): void;
  onLift(id: string): void;
}

export function Answer({ answer, loading, onPick, onLift }: Props) {
  if (loading || !answer) return <p className="soft">Loading the map</p>;
  if (answer.kind === "unknown") return <p>{answer.text}</p>;
  if (answer.kind === "result") {
    return (
      <>
        <p className="text">{answer.result.text}</p>
        <Rows result={answer.result} onPick={onPick} onLift={onLift} />
      </>
    );
  }
  const { reply, error } = answer;
  if (error) return <p role="alert">{error}</p>;
  if (!reply) return <p className="soft waiting">Calculating</p>;
  const numbers = reply.pieces.filter((piece) => piece.checked !== undefined).length;
  return (
    <>
      <p className="text">
        {reply.pieces.map((piece, at) =>
          piece.checked === false ? (
            <mark key={at} title="This number does not come from a calculation">
              {piece.text}
            </mark>
          ) : (
            piece.text
          ),
        )}
      </p>
      {numbers > 0 && (
        <p className={reply.wrong ? "check bad" : "check"}>
          {reply.wrong
            ? `${reply.wrong} of ${numbers} numbers ${reply.wrong === 1 ? "does" : "do"} not come from a calculation. ${reply.wrong === 1 ? "It is" : "They are"} marked, so do not trust ${reply.wrong === 1 ? "it" : "them"}.`
            : numbers === 1
              ? "The number comes from a calculation."
              : `All ${numbers} numbers come from a calculation.`}
        </p>
      )}
      {reply.results.length > 0 && <Rows result={reply.results.at(-1)!} onPick={onPick} onLift={onLift} />}
    </>
  );
}

function Rows({ result, onPick, onLift }: { result: Result } & Pick<Props, "onPick" | "onLift">) {
  const most = Math.max(...result.rows.map((row) => row.value));
  const own = result.tool === "size" || result.tool === "compare" || result.tool === "place_over";
  const list = result.rows.length > 2;
  return (
    <>
      {list && <h2>{result.title}</h2>}
      {result.rows.some((row) => row.id) && result.tool !== "distortion" && result.tool !== "projection" && (
        <ul className={list ? "rows many" : "rows"}>
          {result.rows.map((row) => (
            <li key={row.name}>
              <button className="name" onClick={() => onPick(row.id!)}>
                {row.name}
              </button>
              <span className="value">{row.text}</span>
              <span className="bar" style={{ width: `${Math.max(1, (100 * row.value) / most)}%` }} aria-hidden />
              {own && (
                <button className="lift" onClick={() => onLift(row.id!)}>
                  Pick up and drag
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {result.note && <p className="soft small">{result.note}</p>}
    </>
  );
}

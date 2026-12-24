"use client";

import { geoPath, geoProjection } from "d3-geo";
import { useEffect, useMemo, useRef, useState } from "react";
import { home, nearby } from "@/lib/engine";
import { blend } from "@/lib/projections";
import { ROUNDS, makeRounds } from "@/lib/quiz";
import { Calculator, km2, times } from "@/lib/tools";
import type { Place, World } from "@/lib/world";

const SIZE = 240;

export function Quiz({ world, onClose }: { world: World; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [game, setGame] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new game asks for new pairs
  const rounds = useMemo(() => makeRounds(new Calculator(world)), [world, game]);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [shown, setShown] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => dialog.current?.showModal(), []);
  // After the choice, both countries go from their Mercator size to their true size.
  useEffect(() => {
    if (!picked) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = still ? 1 : Math.min(1, (now - start) / 1300);
      setShown(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [picked]);

  const round = rounds[at];
  const done = at >= rounds.length;
  const next = () => {
    setPicked(null);
    setShown(0);
    setAt(at + 1);
  };
  const again = () => {
    setGame(game + 1);
    setAt(0);
    setScore(0);
    setPicked(null);
    setShown(0);
    setCopied(false);
  };

  return (
    <dialog className="quiz" ref={dialog} onClose={onClose} aria-labelledby="quiz-title">
      <button className="close" onClick={() => dialog.current?.close()} aria-label="Close the quiz">
        ×
      </button>
      {done ? (
        <div className="done">
          <h2 id="quiz-title">
            {score} of {rounds.length} right
          </h2>
          <p>{score === rounds.length ? "Mercator did not fool you once." : score > rounds.length / 2 ? "Mercator fooled you a few times." : "Mercator fooled you, as it fools nearly everyone."}</p>
          <div className="row">
            <button onClick={again}>Play again</button>
            <button
              onClick={() =>
                navigator.clipboard.writeText(`I got ${score} of ${rounds.length} in the true size quiz. Which country is larger? ${location.origin}${location.pathname}`).then(
                  () => setCopied(true),
                  () => {},
                )
              }
            >
              {copied ? "Copied" : "Copy result"}
            </button>
          </div>
        </div>
      ) : (
        <>
          <h2 id="quiz-title">Which is larger in reality?</h2>
          <p className="soft">
            {picked ? "Now at their true sizes" : "As a Mercator map draws them"}, {at + 1} of {ROUNDS}
          </p>
          <Pair places={round.places} shown={shown} picked={picked} larger={round.larger} onPick={(id) => (setPicked(id), setScore(score + Number(id === round.larger)))} />
          <div className="verdict" aria-live="polite">
            {picked && (
              <>
                <p>
                  <strong>{picked === round.larger ? "Right." : "No."}</strong> <Verdict places={round.places} larger={round.larger} />
                </p>
                <button onClick={next} autoFocus>
                  {at + 1 < rounds.length ? "Next" : "See the result"}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}

function Verdict({ places, larger }: { places: [Place, Place]; larger: string }) {
  const [large, small] = places[0].id === larger ? places : [places[1], places[0]];
  return (
    <>
      {large.name} is {times(large.area / small.area)} times as large as {small.name}.
    </>
  );
}

function Pair({ places, shown, picked, larger, onPick }: { places: [Place, Place]; shown: number; picked: string | null; larger: string; onPick(id: string): void }) {
  const raw = blend("mercator", "equal-earth", shown);
  // Both at the same scale, which stays the same while they change.
  const boxes = useMemo(() => {
    const mercator = blend("mercator", "equal-earth", 0);
    return places.map((place) => geoPath(geoProjection(mercator).scale(1000).translate([0, 0]).rotate([-home(place)[0], 0])).bounds(nearby(place).shape));
  }, [places]);
  const scale = (1000 * SIZE * 0.94) / Math.max(...boxes.flatMap(([[x0, y0], [x1, y1]]) => [x1 - x0, y1 - y0]));
  return (
    <div className="pair">
      {places.map((place) => {
        const projection = geoProjection(raw).scale(scale).translate([0, 0]).rotate([-home(place)[0], 0]);
        const path = geoPath(projection);
        const { shape } = nearby(place);
        const [[x0, y0], [x1, y1]] = path.bounds(shape);
        projection.translate([SIZE / 2 - (x0 + x1) / 2, SIZE / 2 - (y0 + y1) / 2]);
        return (
          <button key={place.id} onClick={() => onPick(place.id)} disabled={!!picked} data-result={picked ? (place.id === larger ? "larger" : "smaller") : undefined}>
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
              <path d={path(shape) ?? ""} />
            </svg>
            <span className="name">{place.name}</span>
            <span className="area">{picked ? km2(place.area) : "\u00a0"}</span>
          </button>
        );
      })}
    </div>
  );
}

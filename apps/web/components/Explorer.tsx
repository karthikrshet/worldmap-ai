"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { GeometryCollection, Topology } from "topojson-specification";
import { AIError, ask, type Connection, type Reply } from "@/lib/ai";
import { Engine, home, type Lifted } from "@/lib/engine";
import { moveShape, type Point, type Route } from "@/lib/geodesy";
import { LIFTED } from "@/lib/palette";
import { PROJECTIONS, blend, projectionOf, stretchOf, type ProjectionId } from "@/lib/projections";
import { EXAMPLES, understand } from "@/lib/question";
import { START, read, write, type MapState } from "@/lib/share";
import { Calculator, Unknown, times, type Action, type Request, type Result } from "@/lib/tools";
import { VIEWS, fetchData, loadWorld, type View, type World } from "@/lib/world";
import { Answer } from "./Answer";
import { AskBox } from "./AskBox";
import { Quiz } from "./Quiz";

export type Answered = { kind: "result"; result: Result } | { kind: "ai"; question: string; reply: Reply | null; error?: string } | { kind: "unknown"; text: string };

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** In India, the map starts with the borders that Indian law asks for. The menu changes them. */
const localView = (): View => (/^Asia\/(Kolkata|Calcutta)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? "india" : "control");

export function Explorer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<MapState>(START);
  const [world, setWorld] = useState<World | null>(null);
  const [failed, setFailed] = useState("");
  const [answer, setAnswer] = useState<Answered | null>(null);
  const [route, setRoute] = useState<{ route: Route; names: [string, string] } | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [dark, setDark] = useState(false);
  const [quiz, setQuiz] = useState(false);
  const [menu, setMenu] = useState(false);
  const [said, setSaid] = useState("");
  const running = useRef<AbortController | null>(null);
  const sliding = useRef(0);
  const change = useCallback((next: Partial<MapState> | ((state: MapState) => Partial<MapState>)) => setState((now) => ({ ...now, ...(typeof next === "function" ? next(now) : next) })), []);

  const onScreen = state.blend < 0.5 ? "mercator" : state.projection;
  const calculator = useMemo(() => (world ? new Calculator(world, onScreen) : null), [world, onScreen]);

  // The slider moves by itself when a projection is chosen.
  const slideTo = useCallback(
    (target: number, seconds = 1.1) => {
      cancelAnimationFrame(sliding.current);
      if (calm()) return change({ blend: target });
      const start = performance.now();
      let from: number | null = null;
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / (seconds * 1000));
        const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
        setState((old) => {
          from ??= old.blend;
          return { ...old, blend: t === 1 ? target : from + (target - from) * eased };
        });
        if (t < 1) sliding.current = requestAnimationFrame(step);
      };
      sliding.current = requestAnimationFrame(step);
    },
    [change],
  );

  // Start: the address says what to show. Without one, the map opens as Mercator and turns into true sizes.
  useEffect(() => {
    const wanted = read(location.hash);
    const plain = Object.keys(wanted).length === 0;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address and the clock are only known in the browser
    change({ view: localView(), ...(plain ? { blend: calm() ? 1 : 0 } : wanted) });
    const night = matchMedia("(prefers-color-scheme: dark)");
    const follow = () => setDark(night.matches);
    follow();
    night.addEventListener("change", follow);
    return () => night.removeEventListener("change", follow);
  }, [change]);

  useEffect(() => {
    let current = true;
    loadWorld(state.view).then(
      (loaded) => current && setWorld(loaded),
      (error: Error) => current && setFailed(error.message),
    );
    return () => {
      current = false;
    };
  }, [state.view]);

  /** Shows what an address asks for. Names that do not exist are left out. */
  const show = useEffectEvent((address: string) => {
    if (!world || !calculator) return;
    const wanted = read(address);
    const selected = (wanted.selected ?? []).filter((id) => world.get(id));
    const lifted = (wanted.lifted ?? []).filter(({ id }) => world.get(id));
    const request: Request =
      selected.length === 2
        ? { tool: "compare", a: selected[0], b: selected[1] }
        : selected.length || lifted.length
          ? { tool: "size", place: selected[0] ?? lifted[0].id }
          : { tool: "compare", a: "Greenland", b: "Africa" };
    setAnswer({ kind: "result", result: calculator.run(request) });
    change({ selected, lifted });
  });

  const opened = useRef(false);
  useEffect(() => {
    if (!world || opened.current) return;
    opened.current = true;
    show(location.hash);
    if (location.hash.length < 2 && !calm()) setTimeout(() => slideTo(1, 2.8), 1100);
  }, [world, slideTo]);

  // Another shared link in the same tab
  useEffect(() => {
    const again = () => {
      change({ ...START, view: localView(), ...read(location.hash) });
      setRoute(null);
      show(location.hash);
    };
    addEventListener("hashchange", again);
    return () => removeEventListener("hashchange", again);
  }, [change]);

  const pick = useEffectEvent((id: string | null) => {
    setMenu(false);
    if (!id) return change({ selected: [] });
    const other = state.selected.length === 1 && state.selected[0] !== id ? state.selected[0] : null;
    const result = calculator?.run(other ? { tool: "compare", a: other, b: id } : { tool: "size", place: id });
    if (!result) return;
    setAnswer({ kind: "result", result });
    setRoute(null);
    change({ selected: other ? [other, id] : [id] });
  });

  useEffect(() => {
    const events = {
      onPick: (id: string | null) => pick(id),
      onMove: (index: number, at: Point) => change((now) => ({ lifted: now.lifted.map((item, place) => (place === index ? { ...item, at } : item)) })),
      onHover: (id: string | null, x: number, y: number) => setHover(id ? { id, x, y } : null),
      onTurn: (center: number) => change({ center }),
    };
    const made = new Engine(canvas.current!, events);
    engine.current = made;
    void fetchData<Topology<{ lakes: GeometryCollection }>>("lakes").then(
      (lakes) => made.setLakes(lakes),
      () => {},
    );
    return () => made.destroy();
  }, [change]);

  // Keeps the map in the part of the screen that no panel covers.
  useEffect(() => {
    const place = () => {
      const map = engine.current;
      if (!map || !panel.current || !foot.current) return;
      const wide = innerWidth > 860;
      const below = innerHeight - foot.current.getBoundingClientRect().top;
      map.inset = wide ? { left: panel.current.getBoundingClientRect().right, top: 0, right: 0, bottom: below - 20 } : { left: 0, top: 118, right: 0, bottom: below };
      map.draw();
    };
    const watcher = new ResizeObserver(place);
    if (panel.current) watcher.observe(panel.current);
    if (foot.current) watcher.observe(foot.current);
    addEventListener("resize", place);
    return () => {
      watcher.disconnect();
      removeEventListener("resize", place);
    };
  }, []);

  useEffect(() => {
    if (world) engine.current?.update({ world, ...state, route, dark });
  }, [world, state, route, dark]);

  useEffect(() => {
    if (!opened.current) return;
    const timer = setTimeout(() => history.replaceState(null, "", write(state) ? `#${write(state)}` : location.pathname), 300);
    return () => clearTimeout(timer);
  }, [state]);

  const lift = useCallback(
    (id: string, to?: Point) => {
      const place = world?.get(id);
      if (!place) return;
      change((now) => ({ lifted: [...now.lifted.filter((item) => item.id !== id), { id, at: to ?? home(place) }].slice(-LIFTED.length), selected: [] }));
      setSaid(`${place.name} is picked up. Drag it, or use Shift and the arrow keys.`);
    },
    [world, change],
  );

  const act = useCallback(
    (actions: Action[]) => {
      if (!world) return;
      setRoute(null);
      for (const action of actions) {
        if (action.do === "select") {
          change({ selected: action.ids });
          const places = action.ids.map((id) => world.get(id)).filter((place) => !!place);
          if (places.length <= 6 && !places.some((place) => place.kind === "continent")) engine.current?.frameShapes(places);
          else engine.current?.home();
        } else if (action.do === "route") {
          setRoute({ route: action.route, names: action.names });
          change({ selected: [] });
          engine.current?.home();
        } else if (action.do === "projection") {
          if (action.id === "mercator") slideTo(0);
          else {
            change((now) => ({ projection: action.id, blend: now.projection === "globe" || action.id === "globe" ? 1 : now.blend }));
            slideTo(1);
          }
        } else if (action.do === "lift") lift(action.id, action.to);
        else engine.current?.look(action.at);
      }
    },
    [world, change, slideTo, lift],
  );

  const run = useCallback(
    (request: Request) => {
      if (!calculator) return;
      try {
        const result = calculator.run(request);
        setAnswer({ kind: "result", result });
        act(result.actions);
      } catch (error) {
        if (!(error instanceof Unknown)) throw error;
        setAnswer({ kind: "unknown", text: `${error.message}.` });
      }
    },
    [calculator, act],
  );

  const question = useCallback(
    async (text: string) => {
      if (!world || !calculator) return;
      running.current?.abort();
      if (connection) {
        const control = new AbortController();
        running.current = control;
        setAnswer({ kind: "ai", question: text, reply: null });
        const selected = state.selected.map((id) => world.get(id)?.name).filter(Boolean);
        const context = `The map shows the ${projectionOf(calculator.current).name} projection, with borders ${VIEWS[state.view]}.${selected.length ? ` Selected: ${selected.join(" and ")}.` : ""}`;
        try {
          const reply = await ask(connection, text, calculator, context, control.signal);
          if (control.signal.aborted) return;
          setAnswer({ kind: "ai", question: text, reply });
          if (reply.results.length) act(reply.results.at(-1)!.actions);
        } catch (error) {
          if (!control.signal.aborted) setAnswer({ kind: "ai", question: text, reply: null, error: error instanceof AIError ? error.message : "Something went wrong. Ask again." });
        }
        return;
      }
      const request = understand(text, world, state.selected[0]);
      if (request) run(request);
      else setAnswer({ kind: "unknown", text: "The map can calculate sizes, comparisons, distances, neighbours, rankings and distortion. Name a country or a city, or connect an AI to ask more freely." });
    },
    [world, calculator, connection, state.selected, state.view, act, run],
  );

  // The one number that the slider is about.
  const watched = useMemo(() => {
    const lifted = state.lifted.at(-1);
    const place = world?.get(lifted?.id ?? (state.selected.length === 1 ? state.selected[0] : "GRL"));
    if (!place || state.projection === "globe") return null;
    const shape = lifted ? moveShape(place.shape, lifted.at, home(place)) : place.shape;
    return { name: place.name, here: !!lifted, times: stretchOf(shape, blend("mercator", state.projection, Math.round(state.blend * 50) / 50)) };
  }, [world, state]);

  const share = async () => {
    const url = location.href;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: "WorldMap AI", url });
      else {
        await navigator.clipboard.writeText(url);
        setSaid("Link copied");
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") setSaid("The link could not be copied. It is in the address bar.");
    }
  };

  const save = async () => {
    const url = URL.createObjectURL(await engine.current!.picture());
    Object.assign(document.createElement("a"), { href: url, download: "worldmap.png" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const hovered = hover && world?.get(hover.id);
  const current = projectionOf(state.projection);

  return (
    <main className="explorer" data-dark={dark} data-ready={!!world}>
      <canvas ref={canvas} tabIndex={0} role="img" aria-label="World map. Arrow keys move it, plus and minus zoom. With a country picked up, Shift and the arrow keys move the country." aria-describedby="answer" />

      <div className="panel" ref={panel}>
        <header>
          <h1>WorldMap AI</h1>
          <Link href="/about/">How it works</Link>
        </header>
        <AskBox world={world} onAsk={question} onPlace={(place) => run(place.id ? { tool: "size", place: place.id } : { tool: "distortion", place: place.name, projection: "mercator" })} connection={connection} onConnect={setConnection} />
        <div className="answer" id="answer" aria-live="polite">
          {failed ? (
            <p role="alert">
              {failed}. <button onClick={() => location.reload()}>Load again</button>
            </p>
          ) : (
            <Answer answer={answer} loading={!world} onPick={(id) => run({ tool: "size", place: id })} onLift={(id) => lift(id)} />
          )}
        </div>
        {state.lifted.length > 0 && (
          <ul className="lifted" aria-label="Picked up">
            {state.lifted.map((item: Lifted, at) => (
              <li key={item.id} style={{ background: LIFTED[at % LIFTED.length] }}>
                {world?.get(item.id)?.name}
                <button aria-label={`Put ${world?.get(item.id)?.name} back`} onClick={() => change((now) => ({ lifted: now.lifted.filter((other) => other.id !== item.id) }))}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <ul className="examples" aria-label="Try a question">
          {EXAMPLES.map((text) => (
            <li key={text}>
              <button onClick={() => question(text)} disabled={!world}>
                {text}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="tools">
        <button onClick={() => setQuiz(true)} disabled={!world}>
          Quiz
        </button>
        <button onClick={share}>Share</button>
        <button aria-expanded={menu} aria-controls="options" onClick={() => setMenu(!menu)}>
          Options
        </button>
        {menu && (
          <div className="options" id="options">
            <fieldset>
              <legend>Colors</legend>
              <label>
                <input type="radio" name="colors" checked={state.colors === "political"} onChange={() => change({ colors: "political" })} /> Countries
              </label>
              <label>
                <input type="radio" name="colors" checked={state.colors === "stretch"} onChange={() => change({ colors: "stretch" })} /> How much the map enlarges them
              </label>
            </fieldset>
            <label>
              <input type="checkbox" checked={state.circles} onChange={(event) => change({ circles: event.target.checked })} /> Circles of the same real size
            </label>
            <label className="field">
              Borders
              <select value={state.view} onChange={(event) => change({ view: event.target.value as View })}>
                {Object.entries(VIEWS).map(([id, text]) => (
                  <option key={id} value={id}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Middle of the map: {Math.abs(Math.round(state.center))}° {state.center < 0 ? "west" : "east"}
              <input type="range" min={-180} max={180} step={1} value={state.center} onChange={(event) => change({ center: Number(event.target.value) })} />
            </label>
            <div className="row">
              <button onClick={save} disabled={!world}>
                Save picture
              </button>
              <button
                onClick={() => {
                  change({ ...START, view: state.view });
                  setRoute(null);
                  engine.current?.home();
                }}
              >
                Start over
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="foot" ref={foot}>
        <p className="readout">
          {state.projection === "globe" ? (
            "A globe draws everything at its true size. Drag to turn it."
          ) : watched ? (
            <>
              {watched.here && "Here, "}
              {watched.name} is drawn{" "}
              <strong style={{ fontStretch: `${Math.round(75 + Math.min(1, Math.log(Math.max(1, watched.times)) / Math.log(16)) * 50)}%` }}>{watched.times < 1.02 && watched.times > 0.98 ? "at its true size" : `${times(watched.times)}× its size`}</strong>
            </>
          ) : (
            "Loading the map"
          )}
        </p>
        <div className="slider" data-off={state.projection === "globe"}>
          <button className="end" onClick={() => slideTo(0)} disabled={state.projection === "globe"}>
            Mercator
          </button>
          <input
            type="range"
            aria-label={`From Mercator to ${current.name}`}
            min={0}
            max={1}
            step={0.01}
            value={state.blend}
            disabled={state.projection === "globe"}
            onChange={(event) => {
              cancelAnimationFrame(sliding.current);
              change({ blend: Number(event.target.value) });
            }}
          />
          <select
            aria-label="Projection"
            value={state.projection}
            onChange={(event) => {
              const projection = event.target.value as ProjectionId;
              change((now) => ({ projection, blend: projection === "globe" ? 1 : now.projection === "globe" ? 0 : now.blend }));
              slideTo(1);
            }}
          >
            {PROJECTIONS.filter((item) => item.id !== "mercator").map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="zoom">
        <button aria-label="Zoom in" onClick={() => engine.current?.zoomStep(1.6)}>
          +
        </button>
        <button aria-label="Zoom out" onClick={() => engine.current?.zoomStep(1 / 1.6)}>
          −
        </button>
        <button aria-label="Show the whole world" onClick={() => engine.current?.home()}>
          ⤢
        </button>
      </div>

      {hovered && !quiz && (
        <div className="hover" style={{ left: Math.min(hover.x + 14, innerWidth - 190), top: hover.y + 16 }} aria-hidden>
          <strong>{hovered.name}</strong>
          {hovered.owner && <span>{hovered.owner}</span>}
        </div>
      )}
      <p className="said" role="status" key={said}>
        {said}
      </p>
      {quiz && world && <Quiz world={world} onClose={() => setQuiz(false)} />}
    </main>
  );
}

"use client";

import { useId, useState } from "react";
import { PROVIDERS, type Connection } from "@/lib/ai";
import { isCity, type Place, type World } from "@/lib/world";

interface Props {
  world: World | null;
  connection: Connection | null;
  onAsk(question: string): void;
  onPlace(place: { id?: string; name: string }): void;
  onConnect(connection: Connection | null): void;
}

export function AskBox({ world, connection, onAsk, onPlace, onConnect }: Props) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [settings, setSettings] = useState(false);
  const list = useId();
  // One or two words can be the start of a name. Longer texts are questions.
  const found = open && world && text.trim().split(/\s+/).length <= 2 ? world.suggest(text) : [];

  const choose = (at: number) => {
    const place = found[at];
    setText(place.name);
    setOpen(false);
    onPlace(isCity(place) ? { name: place.name } : { id: (place as Place).id, name: place.name });
  };

  return (
    <>
      <form
        className="ask"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setOpen(false);
          if (active >= 0 && found[active]) choose(active);
          else if (text.trim()) onAsk(text.trim());
        }}
      >
        <input
          value={text}
          placeholder="Ask the map, or name a country"
          aria-label="Ask the map, or name a country"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={300}
          role="combobox"
          aria-expanded={found.length > 0}
          aria-controls={list}
          aria-activedescendant={active >= 0 ? `${list}-${active}` : undefined}
          onChange={(event) => {
            setText(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            if ((event.key === "ArrowDown" || event.key === "ArrowUp") && found.length) {
              event.preventDefault();
              setActive((active + (event.key === "ArrowDown" ? 1 : -1) + found.length + (active < 0 && event.key === "ArrowUp" ? 1 : 0)) % found.length);
            }
          }}
        />
        <button disabled={!world}>Ask</button>
        <ul id={list} role="listbox" aria-label="Places" hidden={!found.length}>
          {found.map((place, at) => (
            <li key={`${place.name} ${isCity(place) ? place.at : place.id}`} id={`${list}-${at}`} role="option" aria-selected={at === active} onPointerDown={(event) => event.preventDefault()} onClick={() => choose(at)}>
              {place.name} <span>{isCity(place) ? (world?.get(place.country)?.name ?? "City") : place.kind === "continent" ? "Continent" : place.continent}</span>
            </li>
          ))}
        </ul>
      </form>
      <p className="brain">
        {connection ? `Answers by ${PROVIDERS[connection.provider].name}, with every number checked.` : "Answers are calculated, without an AI."}{" "}
        <button onClick={() => setSettings(!settings)} aria-expanded={settings}>
          {connection ? "Change" : "Use your own AI"}
        </button>
      </p>
      {settings && (
        <Settings
          connection={connection}
          onSave={(next) => {
            onConnect(next);
            setSettings(false);
          }}
        />
      )}
    </>
  );
}

function Settings({ connection, onSave }: { connection: Connection | null; onSave(connection: Connection | null): void }) {
  const [draft, setDraft] = useState<Connection>(connection ?? { provider: "anthropic", key: "", model: "", address: "" });
  const known = PROVIDERS[draft.provider];
  const other = draft.provider === "other";
  const set = (change: Partial<Connection>) => setDraft({ ...draft, ...change });
  return (
    <form
      className="settings"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ ...draft, key: draft.key.trim(), model: draft.model.trim(), address: draft.address.trim() });
      }}
    >
      <label>
        Provider
        <select value={draft.provider} onChange={(event) => set({ provider: event.target.value as Connection["provider"], model: "", address: "" })}>
          {Object.entries(PROVIDERS).map(([id, { name }]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {other && (
        <label>
          Address
          <input type="url" required value={draft.address} placeholder={known.address} onChange={(event) => set({ address: event.target.value })} />
        </label>
      )}
      <label>
        Key{other && " (if it needs one)"}
        <input type="password" required={!other} autoComplete="off" value={draft.key} onChange={(event) => set({ key: event.target.value })} />
      </label>
      <label>
        Model
        <input required={other} value={draft.model} placeholder={known.model || "qwen3"} onChange={(event) => set({ model: event.target.value })} />
      </label>
      <p className="soft small">Your key goes straight from this page to the provider. It is forgotten when you close the page.</p>
      <div className="row">
        <button>Use it</button>
        {connection && (
          <button type="button" onClick={() => onSave(null)}>
            Stop using AI
          </button>
        )}
      </div>
    </form>
  );
}

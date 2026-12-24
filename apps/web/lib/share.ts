// What is on the map, written into the address, so that a link shows the same map.

import type { Lifted } from "./engine";
import { isProjection, type ProjectionId } from "./projections";
import { VIEWS, type View } from "./world";

export interface MapState {
  projection: ProjectionId;
  blend: number;
  view: View;
  selected: string[];
  lifted: Lifted[];
  colors: "political" | "stretch";
  circles: boolean;
  center: number;
}

export const START: MapState = { projection: "equal-earth", blend: 1, view: "control", selected: [], lifted: [], colors: "political", circles: false, center: 11 };

const ID = /^[A-Za-z0-9 ]{2,20}$/;
const inside = (value: number, low: number, high: number, otherwise: number) => (Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : otherwise);

export function write(state: MapState): string {
  const parts = new URLSearchParams();
  if (state.projection !== START.projection) parts.set("map", state.projection);
  if (state.blend !== 1) parts.set("blend", state.blend.toFixed(2));
  if (state.view !== START.view) parts.set("borders", state.view);
  if (state.selected.length) parts.set("select", state.selected.join(","));
  if (state.lifted.length) parts.set("place", state.lifted.map(({ id, at }) => `${id}@${at.map((value) => value.toFixed(1)).join(",")}`).join(";"));
  if (state.colors !== "political") parts.set("colors", state.colors);
  if (state.circles) parts.set("circles", "1");
  if (Math.round(state.center) !== START.center) parts.set("center", String(Math.round(state.center)));
  return parts.toString();
}

/** Everything in an address can be wrong or made up, so only what makes sense is taken over. */
export function read(address: string): Partial<MapState> {
  const parts = new URLSearchParams(address.replace(/^#/, ""));
  const state: Partial<MapState> = {};
  const [map, borders] = [parts.get("map"), parts.get("borders")];
  if (map && isProjection(map)) state.projection = map;
  if (parts.has("blend")) state.blend = inside(Number(parts.get("blend")), 0, 1, 1);
  if (borders && Object.hasOwn(VIEWS, borders)) state.view = borders as View;
  const selected = parts.get("select")?.split(",").filter((id) => ID.test(id)).slice(0, 25);
  if (selected?.length) state.selected = selected;
  const lifted = parts.get("place")?.split(";").slice(0, 5).flatMap((text): Lifted[] => {
    const [id, spot = ""] = text.split("@");
    const [lon, lat] = spot.split(",").map(Number);
    return ID.test(id) && Number.isFinite(lon) && Number.isFinite(lat) ? [{ id, at: [inside(lon, -180, 180, 0), inside(lat, -85, 85, 0)] }] : [];
  });
  if (lifted?.length) state.lifted = lifted;
  if (parts.get("colors") === "stretch") state.colors = "stretch";
  if (parts.get("circles") === "1") state.circles = true;
  if (parts.has("center")) state.center = inside(Number(parts.get("center")), -180, 180, START.center);
  return state;
}

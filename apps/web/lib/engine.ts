// The map: it draws on a canvas, and turns fingers, mouse and keys into movement.

import { geoArea, geoCentroid, geoCircle, geoDistance, geoContains, geoGraticule, geoOrthographic, geoPath, geoProjection, type GeoPath, type GeoProjection, type GeoSphere } from "d3-geo";
import type { Feature, MultiPolygon } from "geojson";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { middleOf, moveShape, route, type Point, type Route } from "./geodesy";
import { DAY, LIFTED, NIGHT, heat, type Palette } from "./palette";
import { blend, projectionOf, stretchOf, type ProjectionId } from "./projections";
import type { CountryFacts, Drawing, Place, World } from "./world";

export interface Lifted {
  id: string;
  at: Point;
}

export interface Scene {
  world: World;
  projection: ProjectionId;
  /** 0 shows Mercator, 1 the chosen projection. */
  blend: number;
  selected: string[];
  lifted: Lifted[];
  colors: "political" | "stretch";
  circles: boolean;
  route: { route: Route; names: [string, string] } | null;
  /** The longitude in the middle of the map. */
  center: number;
  dark: boolean;
}

export interface Events {
  onPick(id: string | null): void;
  onMove(index: number, at: Point): void;
  onHover(id: string | null, x: number, y: number): void;
  onTurn(center: number): void;
}

const SPHERE: GeoSphere = { type: "Sphere" };
const GRID = geoGraticule().step([30, 30])();
const CIRCLES = [-60, -30, 0, 30, 60].flatMap((lat) => Array.from({ length: 12 }, (_, at) => geoCircle().center([at * 30 - 165, lat]).radius(5)()));
const WATERS: [string, Point, number][] = [
  ["Pacific Ocean", [-140, 5], 1],
  ["Pacific Ocean", [168, 22], 0.7],
  ["Atlantic Ocean", [-38, 28], 0.9],
  ["Indian Ocean", [80, -24], 1],
  ["Southern Ocean", [70, -58], 0.8],
  ["Arctic Ocean", [-160, 79], 0.6],
];
const FONT = '"Archivo Variable", system-ui, sans-serif';
const WATER_FONT = '"Source Serif 4", Georgia, serif';
const TURN = 0.25;

interface Label {
  place: Place;
  /** Width and height of its largest part, for a map of scale 1. */
  size: Point;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

export class Engine {
  private scene: Scene | null = null;
  private readonly pen: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private zoom = 1;
  /** Where the middle of the map is, away from the middle of the screen. */
  private pan: Point = [0, 0];
  private tilt = 0;
  private shown = 1;
  private frame = 0;
  private flight = 0;
  private busy = false;
  private rest = 0;
  private hovered: string | null = null;
  private readonly fingers = new Map<number, Point>();
  private grip: { index: number; from: Point } | null = null;
  private moved = 0;
  private lakes: Feature<MultiPolygon>[] = [];
  private labels: { key: string; list: Label[] } = { key: "", list: [] };
  private readonly byColor = new WeakMap<Drawing, Map<number, Feature<MultiPolygon, CountryFacts>[]>>();
  private readonly watcher: ResizeObserver;
  private readonly stop = new AbortController();
  /** Space that panels cover, so that the map is centered in what is left. */
  inset = { left: 0, top: 0, right: 0, bottom: 0 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly events: Events,
  ) {
    this.pen = canvas.getContext("2d")!;
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(canvas);
    const on = <K extends keyof HTMLElementEventMap>(name: K, run: (event: HTMLElementEventMap[K]) => void) => canvas.addEventListener(name, run, { signal: this.stop.signal, passive: false });
    on("pointerdown", (event) => this.down(event));
    on("pointermove", (event) => this.drag(event));
    on("pointerup", (event) => this.up(event));
    on("pointercancel", (event) => this.release(event));
    on("pointerleave", () => this.hover(null, 0, 0));
    on("wheel", (event) => {
      event.preventDefault();
      this.zoomBy(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)), this.spot(event));
    });
    on("dblclick", (event) => this.zoomBy(1.8, this.spot(event), true));
    on("keydown", (event) => this.key(event));
    // Labels need the real font for their widths.
    void document.fonts?.ready.then(() => {
      this.widths.clear();
      this.draw();
    });
  }

  destroy() {
    this.watcher.disconnect();
    this.stop.abort();
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.flight);
    clearTimeout(this.rest);
  }

  setLakes(data: Topology<{ lakes: GeometryCollection }>) {
    this.lakes = feature(data, data.objects.lakes).features as Feature<MultiPolygon>[];
    this.draw();
  }

  update(scene: Scene) {
    const before = this.scene;
    this.scene = scene;
    if (!before) this.shown = scene.blend;
    if (before && (before.projection === "globe") !== (scene.projection === "globe")) this.home();
    if (before?.blend !== scene.blend) this.shown = scene.blend;
    if (before && (before.blend !== scene.blend || before.center !== scene.center)) this.moving();
    this.draw();
  }

  /** Back to the whole world. */
  home() {
    this.fly({ zoom: 1, pan: [0, 0], tilt: this.scene?.projection === "globe" ? 12 : 0 });
  }

  /** Brings a point to the middle. */
  look(at: Point, zoom = 1) {
    if (!this.scene) return;
    if (this.scene.projection === "globe") {
      this.fly({ zoom: Math.max(zoom, 1), pan: [0, 0], tilt: clamp(at[1], -80, 80) });
      this.events.onTurn(wrap(at[0]));
      return;
    }
    const spot = this.flat(1)(at);
    if (!spot) return;
    const target = clamp(zoom, 1, 10);
    this.fly({ zoom: target, pan: target === 1 ? [0, 0] : [-spot[0] * target, -spot[1] * target], tilt: 0 });
  }

  /** Zooms so that some places fill the screen. */
  frameShapes(places: Place[]) {
    if (!this.scene || !places.length) return;
    if (this.scene.projection === "globe") {
      const { line } = route(home(places[0]), home(places.at(-1)!));
      return this.look(line[Math.floor(line.length / 2)]);
    }
    const path = geoPath(this.flat(1));
    const boxes = places.map((place) => path.bounds({ type: "Feature", properties: {}, geometry: largest(place.shape) }));
    const [x0, y0, x1, y1] = [Math.min(...boxes.map((box) => box[0][0])), Math.min(...boxes.map((box) => box[0][1])), Math.max(...boxes.map((box) => box[1][0])), Math.max(...boxes.map((box) => box[1][1]))];
    const { width, height } = this.open();
    const zoom = clamp(0.62 * Math.min(width / (x1 - x0), height / (y1 - y0)), 1, places.length > 1 ? 4 : 5);
    this.fly({ zoom, pan: zoom <= 1.05 ? [0, 0] : [(-zoom * (x0 + x1)) / 2, (-zoom * (y0 + y1)) / 2], tilt: 0 });
  }

  /** The picture as a file, with the source written on it. */
  picture(): Promise<Blob> {
    this.draw(true);
    const { width, height } = this.canvas;
    const copy = document.createElement("canvas");
    copy.width = width;
    copy.height = height;
    const pen = copy.getContext("2d")!;
    pen.drawImage(this.canvas, 0, 0);
    const size = Math.round(12 * (width / this.width));
    pen.font = `500 ${size}px ${FONT}`;
    pen.fillStyle = this.palette().ink;
    pen.textAlign = "right";
    pen.fillText(`${this.scene!.blend < 0.5 ? "Mercator" : projectionOf(this.scene!.projection).name}, borders from Natural Earth, made with WorldMap AI`, width - size, height - size);
    return new Promise((resolve, reject) => copy.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be made"))), "image/png"));
  }

  // The view

  private palette(): Palette {
    return this.scene?.dark ? NIGHT : DAY;
  }

  private open() {
    return { width: Math.max(200, this.width - this.inset.left - this.inset.right), height: Math.max(160, this.height - this.inset.top - this.inset.bottom) };
  }

  /** The same scale for every flat map, so that land on the equator keeps its size while the rest changes. */
  private scale(): number {
    const { width, height } = this.open();
    return this.scene?.projection === "globe" ? Math.min(width, height) / 2.15 : Math.min(width / (width < 600 ? 5.9 : 5.6), height / 3.9);
  }

  private middle(): Point {
    const { width, height } = this.open();
    const x = this.inset.left + width / 2;
    const y = this.inset.top + height / 2;
    // A Mercator map reaches much further north than south of the lands that people live in.
    return [x, y + (this.scene?.projection === "globe" ? 0 : (1 - this.shown) * this.scale() * 0.62 + this.shown * this.scale() * 0.08)];
  }

  private flat(zoom = this.zoom): GeoProjection {
    const scene = this.scene!;
    return geoProjection(blend("mercator", scene.projection, this.shown)).translate([0, 0]).scale(this.scale() * zoom).rotate([-scene.center, 0]);
  }

  private view(): GeoProjection {
    const scene = this.scene!;
    const [x, y] = this.middle();
    const place: Point = [x + this.pan[0], y + this.pan[1]];
    const projection = scene.projection === "globe" ? geoOrthographic().clipAngle(90).scale(this.scale() * this.zoom).rotate([-scene.center, -this.tilt]) : this.flat();
    return projection.translate(place).precision(this.busy ? 1.2 : 0.4);
  }

  private fly(to: { zoom: number; pan: Point; tilt: number }) {
    cancelAnimationFrame(this.flight);
    const from = { zoom: this.zoom, pan: this.pan, tilt: this.tilt };
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    const step = (now: number) => {
      const t = calm ? 1 : clamp((now - start) / 550, 0, 1);
      const eased = 1 - (1 - t) ** 3;
      const mix = (a: number, b: number) => a + (b - a) * eased;
      this.zoom = mix(from.zoom, to.zoom);
      this.pan = [mix(from.pan[0], to.pan[0]), mix(from.pan[1], to.pan[1])];
      this.tilt = mix(from.tilt, to.tilt);
      this.move();
      if (t < 1) this.flight = requestAnimationFrame(step);
    };
    this.flight = requestAnimationFrame(step);
  }

  private zoomBy(by: number, at: Point, smooth = false) {
    const zoom = clamp(this.zoom * by, 0.8, 40);
    const [x, y] = this.middle();
    const ratio = zoom / this.zoom;
    const pan: Point = this.scene?.projection === "globe" ? [0, 0] : [(at[0] - x) * (1 - ratio) + this.pan[0] * ratio, (at[1] - y) * (1 - ratio) + this.pan[1] * ratio];
    if (smooth) return this.fly({ zoom, pan, tilt: this.tilt });
    this.zoom = zoom;
    this.pan = pan;
    this.move();
  }

  zoomStep(by: number) {
    this.zoomBy(by, this.middle(), true);
  }

  // Fingers, mouse and keys

  private spot(event: MouseEvent): Point {
    const box = this.canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }

  /** What is under a point of the screen: a shape that was picked up, or else a country. */
  private under(at: Point): { index: number; id: string | null; point: Point | null } {
    const point = (this.view().invert?.(at) as Point | null) ?? null;
    if (!this.scene || !point || point.some(Number.isNaN)) return { index: -1, id: null, point: null };
    for (let index = this.scene.lifted.length - 1; index >= 0; index -= 1) {
      const { id, at: place } = this.scene.lifted[index];
      const country = this.scene.world.get(id);
      if (country && geoContains(moveShape(country.shape, place, home(country)), point)) return { index, id, point };
    }
    const found = this.scene.world.fine.shapes.find((item) => boxOf(item).some((box) => inBox(box, point)) && geoContains(item, point));
    return { index: -1, id: found ? String(found.id) : null, point };
  }

  private down(event: PointerEvent) {
    if (event.button > 0) return;
    cancelAnimationFrame(this.flight);
    this.canvas.setPointerCapture(event.pointerId);
    this.fingers.set(event.pointerId, this.spot(event));
    this.moved = 0;
    if (this.fingers.size > 1) return void (this.grip = null);
    const { index, point } = this.under(this.spot(event));
    this.grip = index >= 0 && point ? { index, from: point } : null;
  }

  private drag(event: PointerEvent) {
    const now = this.spot(event);
    const before = this.fingers.get(event.pointerId);
    if (!before) {
      if (event.pointerType === "mouse") this.hover(this.under(now).id, event.clientX, event.clientY);
      return;
    }
    const others = [...this.fingers].filter(([id]) => id !== event.pointerId).map(([, spot]) => spot);
    this.fingers.set(event.pointerId, now);
    this.moved += Math.hypot(now[0] - before[0], now[1] - before[1]);
    if (this.moved < 4) return;
    this.hover(null, 0, 0);
    if (others.length) {
      const far = (spot: Point) => Math.hypot(spot[0] - others[0][0], spot[1] - others[0][1]);
      this.shift((now[0] - before[0]) / 2, (now[1] - before[1]) / 2);
      this.zoomBy(far(now) / Math.max(1, far(before)), [(now[0] + others[0][0]) / 2, (now[1] + others[0][1]) / 2]);
      return;
    }
    if (this.grip && this.scene) {
      const point = this.view().invert?.(now) as Point | null;
      const lifted = this.scene.lifted[this.grip.index];
      if (!point || point.some(Number.isNaN) || !lifted) return;
      const at: Point = [wrap(lifted.at[0] + point[0] - this.grip.from[0]), clamp(lifted.at[1] + point[1] - this.grip.from[1], -85, 85)];
      this.grip.from = point;
      this.moving();
      this.events.onMove(this.grip.index, at);
      return;
    }
    this.shift(now[0] - before[0], now[1] - before[1]);
  }

  private shift(x: number, y: number) {
    if (this.scene?.projection === "globe") {
      const slow = TURN * (240 / (this.scale() * this.zoom));
      this.tilt = clamp(this.tilt + y * slow, -85, 85);
      this.events.onTurn(wrap(this.scene.center - x * slow));
    } else {
      const reach = this.scale() * this.zoom * 3.2;
      this.pan = [clamp(this.pan[0] + x, -reach, reach), clamp(this.pan[1] + y, -reach, reach)];
    }
    this.move();
  }

  private up(event: PointerEvent) {
    const single = this.fingers.size === 1;
    this.release(event);
    if (!single || this.moved >= 4) return;
    const { index, id } = this.under(this.spot(event));
    if (index < 0) this.events.onPick(id);
  }

  private release(event: PointerEvent) {
    this.fingers.delete(event.pointerId);
    this.grip = null;
  }

  private hover(id: string | null, x: number, y: number) {
    const changed = id !== this.hovered;
    this.hovered = id;
    this.canvas.style.cursor = id ? "pointer" : "";
    if (changed || id) this.events.onHover(id, x, y);
    if (changed) this.draw();
  }

  private key(event: KeyboardEvent) {
    const step = 60;
    const moves: Record<string, Point> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const move = moves[event.key];
    const last = (this.scene?.lifted.length ?? 0) - 1;
    if (move && event.shiftKey && last >= 0) {
      const { at } = this.scene!.lifted[last];
      this.events.onMove(last, [wrap(at[0] - Math.sign(move[0]) * 5), clamp(at[1] + Math.sign(move[1]) * 5, -85, 85)]);
    } else if (move) this.shift(...move);
    else if (event.key === "+" || event.key === "=") this.zoomStep(1.4);
    else if (event.key === "-") this.zoomStep(1 / 1.4);
    else if (event.key === "0") this.home();
    else return;
    event.preventDefault();
  }

  // Drawing

  private resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    const sharp = Math.min(devicePixelRatio || 1, 2.5);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * sharp);
    this.canvas.height = Math.round(height * sharp);
    this.draw(true);
  }

  /** Coarser lines while something moves, and the fine ones when it stops. */
  private moving() {
    this.busy = true;
    clearTimeout(this.rest);
    this.rest = window.setTimeout(() => {
      this.busy = false;
      this.draw();
    }, 140);
  }

  private move() {
    this.moving();
    this.draw();
  }

  draw(now = false) {
    cancelAnimationFrame(this.frame);
    if (now) this.paint();
    else this.frame = requestAnimationFrame(() => this.paint());
  }

  private paint() {
    const { scene, pen, width, height } = this;
    if (!scene || !width || !height) return;
    const colors = this.palette();
    const projection = this.view();
    const path = geoPath(projection, pen);
    const sharp = this.canvas.width / width;
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    pen.lineJoin = "round";
    pen.fillStyle = colors.outside;
    pen.fillRect(0, 0, width, height);

    const fill = (color: string, ...shapes: Parameters<GeoPath>[0][]) => {
      pen.beginPath();
      for (const shape of shapes) path(shape);
      pen.fillStyle = color;
      pen.fill();
    };
    const line = (color: string, thick: number, ...shapes: Parameters<GeoPath>[0][]) => {
      pen.beginPath();
      for (const shape of shapes) path(shape);
      pen.strokeStyle = color;
      pen.lineWidth = thick;
      pen.stroke();
    };

    fill(colors.sea, SPHERE);
    line(colors.grid, 0.8, GRID);

    const { world } = scene;
    const drawing = this.busy ? world.coarse : world.fine;
    const picked = new Set(scene.selected);
    if (scene.colors === "stretch") {
      const raw = scene.projection === "globe" ? null : blend("mercator", scene.projection, this.shown);
      for (const shape of drawing.shapes) fill(raw ? heat(this.stretch(shape, raw), colors) : colors.plain, shape);
    } else {
      if (!this.byColor.has(drawing)) this.byColor.set(drawing, groups(drawing.shapes, colors.lands.length));
      for (const [color, shapes] of this.byColor.get(drawing)!) fill(colors.lands[color], ...shapes);
    }
    fill(colors.sea, ...this.lakes);
    line(colors.border, 0.7, drawing.borders);
    line(colors.coast, 0.5, SPHERE);

    if (scene.circles) {
      pen.globalAlpha = 0.25;
      fill(colors.circle, ...CIRCLES);
      pen.globalAlpha = 1;
      line(colors.circle, 1.2, ...CIRCLES);
    }
    if (this.hovered && !picked.has(this.hovered)) {
      const place = world.get(this.hovered);
      if (place) line(colors.ink, 1.3, place.shape);
    }
    for (const id of picked) {
      const place = world.get(id);
      if (place) line(colors.ink, width < 600 && this.zoom < 1.5 ? 1.2 : 2.2, place.shape);
    }

    if (!this.busy || width > 700) this.write(projection, colors);
    if (scene.route) this.drawRoute(path, projection, colors, scene.route);
    scene.lifted.forEach(({ id, at }, index) => {
      const place = world.get(id);
      if (!place) return;
      const color = LIFTED[index % LIFTED.length];
      pen.setLineDash([4, 4]);
      line(color, 1.3, place.shape);
      pen.setLineDash([]);
      const shape = moveShape(place.shape, at, home(place));
      pen.globalAlpha = 0.82;
      fill(color, shape);
      pen.globalAlpha = 1;
      line("#fff", 1, shape);
      const spot = projection(at);
      if (spot) this.name(place.name, spot, 13, "#fff", color, 700);
    });
    this.canvas.dataset.painted = String(Number(this.canvas.dataset.painted ?? 0) + 1);
  }

  /** The stretch of a country on what is on the screen now. Remembered while the picture stays the same. */
  private readonly stretched = new Map<string, number>();
  private stretch(shape: Feature<MultiPolygon, CountryFacts>, raw: ReturnType<typeof blend>): number {
    const key = `${shape.id} ${this.scene!.projection} ${this.shown.toFixed(2)}`;
    if (!this.stretched.has(key)) {
      if (this.stretched.size > 20_000) this.stretched.clear();
      this.stretched.set(key, stretchOf(shape, raw));
    }
    return this.stretched.get(key)!;
  }

  private drawRoute(path: GeoPath, projection: GeoProjection, colors: Palette, { route, names }: NonNullable<Scene["route"]>) {
    const { pen } = this;
    const [from, to] = [route.line[0], route.line.at(-1)!];
    const [a, b] = [projection(from), projection(to)];
    if (a && b && this.scene!.projection !== "globe") {
      pen.beginPath();
      pen.moveTo(...a);
      pen.lineTo(...b);
      pen.setLineDash([3, 5]);
      pen.strokeStyle = colors.ink;
      pen.lineWidth = 1.2;
      pen.stroke();
      pen.setLineDash([]);
    }
    pen.beginPath();
    path({ type: "LineString", coordinates: route.line });
    pen.strokeStyle = LIFTED[0];
    pen.lineWidth = 2.6;
    pen.stroke();
    [a, b].forEach((spot, at) => {
      if (!spot || (this.scene!.projection === "globe" && !facing(projection, at ? to : from))) return;
      pen.beginPath();
      pen.arc(spot[0], spot[1], 5, 0, 7);
      pen.fillStyle = LIFTED[0];
      pen.fill();
      pen.strokeStyle = "#fff";
      pen.lineWidth = 1.5;
      pen.stroke();
      this.name(names[at], [spot[0], spot[1] - 15], 13, colors.ink, colors.halo, 650);
    });
  }

  private name(text: string, [x, y]: Point, size: number, color: string, halo: string, weight: number) {
    const { pen } = this;
    pen.font = `${weight} ${size}px ${FONT}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.lineWidth = 4;
    pen.strokeStyle = halo;
    pen.strokeText(text, x, y);
    pen.fillStyle = color;
    pen.fillText(text, x, y);
  }

  /** Names only where they fit. The font gets narrower before a name is left out. */
  private write(projection: GeoProjection, colors: Palette) {
    const { pen } = this;
    const scene = this.scene!;
    const globe = scene.projection === "globe";
    const taken: [number, number, number, number][] = [];
    const free = (box: [number, number, number, number]) => taken.every(([x0, y0, x1, y1]) => box[2] < x0 || box[0] > x1 || box[3] < y0 || box[1] > y1);
    pen.textAlign = "center";
    pen.textBaseline = "middle";

    const scale = this.scale() * this.zoom;
    const lifted = new Set(scene.lifted.map(({ id }) => id));
    for (const { place, size } of this.labelled()) {
      const spot = projection(place.label);
      if (!spot || spot[0] < -40 || spot[1] < -20 || spot[0] > this.width + 40 || spot[1] > this.height + 20 || (globe && !facing(projection, place.label))) continue;
      const [wide, high] = [size[0] * scale * 0.86, size[1] * scale * 0.8];
      const wanted = Math.round(2 * clamp(Math.sqrt(wide * high) * 0.2, 9.5, 19)) / 2;
      const lines = place.name.includes(" ") && place.name.length > 9 ? halves(place.name) : [place.name];
      const words = wide / high > 3.2 ? [place.name] : lines;
      if (words.length * wanted * 0.9 > high * 1.3) continue;
      const weight = place.rank <= 2 ? 650 : 520;
      for (const narrow of ["", "semi-condensed ", "condensed ", "extra-condensed "]) {
        pen.font = `${narrow}${weight} ${wanted}px ${FONT}`;
        const width = Math.max(...words.map((word) => this.measure(word)));
        if (width > wide && !(scene.selected.includes(place.id) && this.zoom > 1.5)) continue;
        const box: [number, number, number, number] = [spot[0] - width / 2 - 2, spot[1] - (words.length * wanted) / 2 - 1, spot[0] + width / 2 + 2, spot[1] + (words.length * wanted) / 2 + 1];
        if (free(box)) {
          taken.push(box);
          pen.globalAlpha = lifted.has(place.id) ? 0.45 : 1;
          pen.lineWidth = 2.6;
          pen.strokeStyle = colors.halo;
          pen.fillStyle = colors.ink;
          words.forEach((word, at) => {
            const y = spot[1] + (at - (words.length - 1) / 2) * wanted * 1.02;
            pen.strokeText(word, spot[0], y);
            pen.fillText(word, spot[0], y);
          });
          pen.globalAlpha = 1;
        }
        break;
      }
    }

    if (this.zoom > 2.4 || (globe && this.zoom > 1.6)) this.writeCities(projection, colors, free, taken);

    // Oceans come last, so that they never take the room of a country.
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillStyle = colors.water;
    for (const [text, at, share] of WATERS) {
      const spot = projection(at);
      if (!spot || (globe && !facing(projection, at))) continue;
      const size = clamp(this.scale() * 0.1 * share, 9, 22);
      pen.font = `italic 400 ${size}px ${WATER_FONT}`;
      const words = text.split(" ");
      const half = Math.max(...words.map((word) => pen.measureText(word).width)) / 2;
      if (!free([spot[0] - half, spot[1] - size * 1.1, spot[0] + half, spot[1] + size * 1.1])) continue;
      words.forEach((word, line) => pen.fillText(word, spot[0], spot[1] + (line - 0.5) * size * 1.16));
    }
  }

  private writeCities(projection: GeoProjection, colors: Palette, free: (box: [number, number, number, number]) => boolean, taken: [number, number, number, number][]) {
    const { pen } = this;
    const smallest = 9e6 / this.zoom ** 1.6;
    pen.textAlign = "left";
    for (const city of this.scene!.world.cities) {
      if (city.population < smallest && !city.capital) continue;
      if (city.capital && this.zoom < 3.5 && city.population < smallest) continue;
      const spot = projection(city.at);
      if (!spot || spot[0] < 0 || spot[1] < 0 || spot[0] > this.width || spot[1] > this.height || (this.scene!.projection === "globe" && !facing(projection, city.at))) continue;
      pen.font = `480 11.5px ${FONT}`;
      const width = pen.measureText(city.name).width;
      const box: [number, number, number, number] = [spot[0] - 3, spot[1] - 7, spot[0] + width + 8, spot[1] + 7];
      if (!free(box)) continue;
      taken.push(box);
      pen.beginPath();
      pen.arc(spot[0], spot[1], city.capital ? 2.8 : 2, 0, 7);
      pen.fillStyle = colors.ink;
      pen.fill();
      pen.lineWidth = 2.6;
      pen.strokeStyle = colors.halo;
      pen.strokeText(city.name, spot[0] + 6, spot[1]);
      pen.fillText(city.name, spot[0] + 6, spot[1]);
    }
  }

  private readonly widths = new Map<string, number>();
  private measure(text: string): number {
    const key = this.pen.font + text;
    if (!this.widths.has(key)) {
      if (this.widths.size > 5000) this.widths.clear();
      this.widths.set(key, this.pen.measureText(text).width);
    }
    return this.widths.get(key)!;
  }

  private labelled(): Label[] {
    const scene = this.scene!;
    const key = `${scene.projection} ${this.busy ? Math.round(this.shown * 4) / 4 : this.shown.toFixed(2)} ${scene.world.countries[7].area}`;
    if (this.labels.key !== key) {
      const raw = scene.projection === "globe" ? blend("mercator", "equal-earth", 1) : blend("mercator", scene.projection, this.shown);
      const list = scene.world.countries.map((place): Label => {
        // Around its own middle, so that no country is cut at the edge of the map.
        const path = geoPath(geoProjection(raw).scale(1000).translate([0, 0]).rotate([-place.label[0], 0]).precision(5));
        const [[x0, y0], [x1, y1]] = path.bounds(largest(place.shape));
        return { place, size: [(x1 - x0) / 1000, (y1 - y0) / 1000] };
      });
      this.labels = { key, list };
    }
    return this.labels.list;
  }
}

const halves = (name: string): string[] => {
  const words = name.split(" ");
  let best = [name];
  for (let at = 1; at < words.length; at += 1) {
    const pair = [words.slice(0, at).join(" "), words.slice(at).join(" ")];
    if (Math.max(...pair.map((part) => part.length)) < Math.max(...best.map((part) => part.length))) best = pair;
  }
  return best;
};

function groups(shapes: Feature<MultiPolygon, CountryFacts>[], count: number) {
  const found = new Map<number, Feature<MultiPolygon, CountryFacts>[]>();
  for (const shape of shapes) {
    const color = shape.properties.color % count;
    found.set(color, [...(found.get(color) ?? []), shape]);
  }
  return found;
}

const facing = (projection: GeoProjection, at: Point) => {
  const [turn, tilt] = projection.rotate();
  const [lon, lat, middle] = [at[0] + turn, at[1], -tilt].map((degrees) => (degrees * Math.PI) / 180);
  return Math.sin(middle) * Math.sin(lat) + Math.cos(middle) * Math.cos(lat) * Math.cos(lon) > 0.05;
};

const biggest = new WeakMap<MultiPolygon, MultiPolygon>();
/** The largest part of a country, which is its mainland. */
function largest(shape: MultiPolygon): MultiPolygon {
  if (!biggest.has(shape)) {
    const parts = shape.coordinates.map((coordinates) => ({ coordinates, area: geoArea({ type: "Polygon", coordinates }) }));
    biggest.set(shape, { type: "MultiPolygon", coordinates: [parts.reduce((best, part) => (part.area > best.area ? part : best)).coordinates] });
  }
  return biggest.get(shape)!;
}

const homes = new WeakMap<Place, Point>();
/** The middle of a country, from where it is picked up. */
export function home(place: Place): Point {
  if (!homes.has(place)) homes.set(place, middleOf(largest(place.shape)));
  return homes.get(place)!;
}

/** A country without its far islands, and how much of it these are. Norway has one near Antarctica. */
export function nearby(place: Place): { shape: MultiPolygon; left: number } {
  const [near, far]: MultiPolygon["coordinates"][] = [[], []];
  for (const polygon of place.shape.coordinates) (geoDistance(geoCentroid({ type: "Polygon", coordinates: polygon }), home(place)) < 0.33 ? near : far).push(polygon);
  const shape: MultiPolygon = { type: "MultiPolygon", coordinates: near };
  return { shape, left: far.length ? geoArea({ type: "MultiPolygon", coordinates: far }) / geoArea(place.shape) : 0 };
}

type Box = [west: number, south: number, east: number, north: number];
const boxes = new WeakMap<object, Box[]>();
const inBox = ([west, south, east, north]: Box, [lon, lat]: Point) => lon >= west && lon <= east && lat >= south && lat <= north;
function boxOf(shape: Feature<MultiPolygon>): Box[] {
  if (!boxes.has(shape)) {
    boxes.set(
      shape,
      shape.geometry.coordinates.map(([ring]) => {
        const [lons, lats] = [ring.map((point) => point[0]), ring.map((point) => point[1])];
        const box: Box = [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
        // Around a pole or over the date line a simple box says nothing.
        return box[2] - box[0] > 180 ? [-180, box[1] < -60 ? -90 : box[1], 180, box[3]] : box;
      }),
    );
  }
  return boxes.get(shape)!;
}

// The colors of a school wall map, by day and by night.

export interface Palette {
  sea: string;
  outside: string;
  grid: string;
  ink: string;
  halo: string;
  water: string;
  border: string;
  coast: string;
  lands: string[];
  plain: string;
  ghost: string;
  circle: string;
  /** From true size to very stretched. */
  heat: [number, number, number][];
}

export const DAY: Palette = {
  sea: "#cfe6f1",
  outside: "#f4f7f8",
  grid: "rgba(38, 84, 110, .16)",
  ink: "#1f2a33",
  halo: "rgba(255, 255, 255, .72)",
  water: "#3f7896",
  border: "rgba(64, 52, 66, .55)",
  coast: "rgba(40, 92, 120, .6)",
  lands: ["#f3b7bd", "#f7df8b", "#bcd9a2", "#d3bfe3", "#f6c698", "#aed7cc", "#e8d8b4"],
  plain: "#eef0ea",
  ghost: "rgba(31, 42, 51, .55)",
  circle: "rgba(199, 32, 54, .85)",
  heat: [
    [238, 241, 233],
    [250, 222, 128],
    [240, 140, 70],
    [199, 32, 54],
    [106, 12, 62],
  ],
};

export const NIGHT: Palette = {
  sea: "#10273a",
  outside: "#0a1722",
  grid: "rgba(150, 200, 230, .14)",
  ink: "#f2f5f3",
  halo: "rgba(10, 23, 34, .7)",
  water: "#7fb4d2",
  border: "rgba(8, 18, 28, .75)",
  coast: "rgba(150, 200, 230, .4)",
  lands: ["#8f4d5c", "#8d7630", "#4f7a4c", "#695590", "#97633a", "#377a73", "#74684a"],
  plain: "#2b4152",
  ghost: "rgba(242, 245, 243, .55)",
  circle: "rgba(255, 122, 122, .9)",
  heat: [
    [43, 65, 82],
    [141, 118, 48],
    [205, 112, 48],
    [232, 62, 78],
    [255, 170, 190],
  ],
};

/** Strong colors for the shapes that people pick up, one after the other. */
export const LIFTED = ["#c8202f", "#1d4ed8", "#0b7a4b", "#8a2be2", "#c2570c"];

/** 1× is calm, 2× warm, 5× hot, 15× and more dark. */
export function heat(times: number, { heat: colors }: Palette): string {
  const at = Math.max(0, Math.min(1, Math.log(Math.max(times, 1 / times)) / Math.log(15))) * (colors.length - 1);
  const low = Math.min(colors.length - 2, Math.floor(at));
  const mix = colors[low].map((value, channel) => Math.round(value + (colors[low + 1][channel] - value) * (at - low)));
  return `rgb(${mix.join(" ")})`;
}

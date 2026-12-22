import * as T from "three";
import { cities } from "../cities.ts";
import { weather, type Weather } from "../field.ts";

/** The light and color of one venue. Every material reads the same palette, so
 * the turf, the players and the sky always stand in the same light.
 * Colors named "light" multiply a surface; 1 leaves it as painted. */
export type Mood = {
  weather: Weather;
  /** Unit vector from the pitch toward the sun. */
  sun: T.Vector3;
  /** Light on surfaces that face the sun. */
  sunlight: T.Color;
  /** Light in the shade: from the sky above and from the turf below. */
  skylight: T.Color;
  bounce: T.Color;
  /** The thin edge light on the sun side. */
  rim: T.Color;
  /** Silhouette lines. */
  ink: T.Color;
  sky: {
    zenith: T.Color;
    middle: T.Color;
    horizon: T.Color;
    /** Around the sun. */
    halo: T.Color;
    cloudLit: T.Color;
    cloudBody: T.Color;
    cloudShade: T.Color;
  };
  fog: {
    color: T.Color;
    /** Air between the viewer and the sun. */
    sunward: T.Color;
    /** Distance in units at which the haze begins, and where it is half full. */
    start: number;
    half: number;
    /** Height in units at which the haze has thinned out. */
    top: number;
  };
  /** Paint colors of the mowing bands and of the blade tips. */
  turf: { light: T.Color; dark: T.Color; tip: T.Color };
  /** Drifting cloud shadows: share of sunlight they take away, 0 to 1. */
  cloudShadow: number;
  /** Wet surfaces mirror the sky, 0 to 1. */
  wet: number;
  /** Frost on surfaces that face up, 0 to 1. */
  frost: number;
  /** Warm veil of light between the viewer and the sun, 0 to 1. */
  veil: number;
  /** How strongly the wind moves things, 0 to 1. */
  wind: number;
  grade: {
    exposure: number;
    saturation: number;
    contrast: number;
    /** Added to dark areas only. */
    shadows: T.Color;
    vignette: number;
  };
  /** Strength of the soft glow around bright things. */
  glow: number;
  /** How players stand out from the place: their share of the haze, that of
   * their outline, the least width of the outline far away, and the edge light
   * of those too far for an outline. Below 0 it darkens their edges instead. */
  figures: { haze: number; edge: number; line: number; rim: number };
};

type Recipe = {
  /** Compass turn from north (-z) toward the west (-x), and height, in degrees. */
  sun: [turn: number, height: number];
  sunlight: [string, number];
  skylight: [string, number];
  bounce: [string, number];
  rim: [string, number];
  ink: string;
  sky: [
    zenith: string,
    middle: string,
    horizon: string,
    halo: string,
    cloudLit: string,
    cloudBody: string,
    cloudShade: string,
  ];
  fog: [color: string, sunward: string, start: number, half: number, top: number];
  turf: [light: string, dark: string, tip: string];
  cloudShadow: number;
  /** Wet, frost, veil. */
  air: [number, number, number];
  wind: number;
  grade: [
    exposure: number,
    saturation: number,
    contrast: number,
    shadows: string,
    vignette: number,
  ];
  glow: number;
  figures?: [haze: number, edge: number, line: number, rim: number];
};

const RECIPES: Record<Weather, Recipe> = {
  clear: {
    sun: [118, 47],
    sunlight: ["#fff0d2", 1.3],
    skylight: ["#9dbdf5", 0.86],
    bounce: ["#a8c98f", 0.52],
    rim: ["#fff3cf", 1.1],
    ink: "#13233f",
    sky: ["#1f7fd6", "#6cc0ee", "#d5f0f2", "#fff6d8", "#fffdf4", "#d9ecf6", "#9dc3e2"],
    fog: ["#b9dfee", "#f3f3dc", 55, 170, 60],
    turf: ["#4fae4a", "#339246", "#9bd45c"],
    cloudShadow: 0.42,
    air: [0, 0, 0.06],
    wind: 0.55,
    grade: [1.0, 1.08, 1.06, "#081630", 0.12],
    glow: 0.5,
  },
  sunset: {
    sun: [38, 21],
    sunlight: ["#ffc07c", 1.9],
    skylight: ["#ab97f2", 1.12],
    bounce: ["#f5b48c", 0.8],
    rim: ["#ffd694", 2.1],
    ink: "#2a1c47",
    sky: ["#4a4a9e", "#c57fb0", "#ffc48a", "#ffe9ac", "#ffe2b8", "#f3a5a4", "#a874b4"],
    fog: ["#f0ae90", "#ffd08a", 46, 150, 48],
    turf: ["#92cd4e", "#5aaa4a", "#ffd860"],
    cloudShadow: 0.25,
    air: [0, 0, 0.32],
    wind: 0.4,
    grade: [1.04, 1.06, 1.05, "#2a1038", 0.16],
    glow: 0.85,
    // The veil of evening light would wash out everybody far away.
    figures: [0.1, 0.1, 1.35, -1.5],
  },
  rain: {
    sun: [60, 55],
    sunlight: ["#e4eef0", 1.22],
    skylight: ["#9dbbe0", 1.02],
    bounce: ["#7fa79c", 0.52],
    rim: ["#e2f3ff", 1.7],
    ink: "#12213a",
    sky: ["#22395f", "#4f7397", "#c6dcdd", "#eef3e2", "#b4c8d6", "#6f8aa8", "#3f5a7e"],
    fog: ["#9dbccb", "#dbe8e0", 30, 112, 70],
    turf: ["#3a9256", "#22704a", "#77bd74"],
    cloudShadow: 0.3,
    air: [1, 0, 0.1],
    wind: 1,
    grade: [1.04, 1.04, 1.05, "#0a1c36", 0.16],
    glow: 0.6,
  },
  snow: {
    sun: [52, 28],
    sunlight: ["#fff1da", 1.55],
    skylight: ["#a3c0f2", 0.94],
    bounce: ["#c6d8ea", 0.6],
    rim: ["#fff6e2", 1.5],
    ink: "#1a2b4c",
    sky: ["#2f7fd0", "#8cc6f0", "#f6efe4", "#fff7e2", "#ffffff", "#dbe8f5", "#a8c0e0"],
    fog: ["#d3e6f4", "#fff4e0", 46, 150, 60],
    turf: ["#76c480", "#479f76", "#eef8f5"],
    cloudShadow: 0.22,
    air: [0.12, 1, 0.16],
    wind: 0.35,
    grade: [1.0, 1.02, 1.04, "#0d1f40", 0.12],
    glow: 0.6,
  },
};

const light = ([color, power]: [string, number]) =>
  new T.Color(color).multiplyScalar(power);

/** The palette of a host city. Cities with the same weather differ a little in
 * sun position and warmth, always in the same way for the same city. */
export function moodFor(city: number): Mood {
  const index = ((Math.floor(city) % cities.length) + cities.length) % cities.length;
  const kind = weather(index);
  const r = RECIPES[kind];
  // Two steady numbers from -1 to 1 for each city.
  const a = Math.sin(index * 12.9898 + 4.1) , b = Math.sin(index * 78.233 + 1.7);
  const turn = T.MathUtils.degToRad(r.sun[0] + a * 12),
    height = T.MathUtils.degToRad(r.sun[1] + b * 3);
  const sun = new T.Vector3(
    -Math.sin(turn) * Math.cos(height),
    Math.sin(height),
    -Math.cos(turn) * Math.cos(height),
  );
  const shift = (hex: string) => new T.Color(hex).offsetHSL(a * 0.012, b * 0.03, 0);
  const [haze, edge, line, rim] = r.figures ?? [0.5, 1, 0.55, 1];
  const [zenith, middle, horizon, halo, cloudLit, cloudBody, cloudShade] = r.sky;
  return {
    weather: kind,
    sun,
    sunlight: light(r.sunlight),
    skylight: light(r.skylight),
    bounce: light(r.bounce),
    rim: light(r.rim),
    ink: new T.Color(r.ink),
    sky: {
      zenith: shift(zenith),
      middle: shift(middle),
      horizon: shift(horizon),
      halo: new T.Color(halo),
      cloudLit: new T.Color(cloudLit),
      cloudBody: shift(cloudBody),
      cloudShade: shift(cloudShade),
    },
    fog: {
      color: shift(r.fog[0]),
      sunward: new T.Color(r.fog[1]),
      start: r.fog[2],
      half: r.fog[3],
      top: r.fog[4],
    },
    turf: {
      light: new T.Color(r.turf[0]),
      dark: new T.Color(r.turf[1]),
      tip: new T.Color(r.turf[2]),
    },
    cloudShadow: r.cloudShadow,
    wet: r.air[0],
    frost: r.air[1],
    veil: r.air[2],
    wind: r.wind,
    grade: {
      exposure: r.grade[0],
      saturation: r.grade[1],
      contrast: r.grade[2],
      shadows: new T.Color(r.grade[3]),
      vignette: r.grade[4],
    },
    glow: r.glow,
    figures: { haze, edge, line, rim },
  };
}

import type * as T from "three";
import type { Game, Player } from "../game.ts";
import type { Mood } from "./mood.ts";
import type { Detail } from "./quality.ts";

/** Everything a view needs to draw one frame. One object is reused per scene. */
export type Frame = {
  game: Game;
  /** Real seconds since the last draw, 0 for a paused redraw. */
  dt: number;
  /** Presentation clock. It stands still while paused. */
  elapsed: number;
  /** The player prefers reduced motion. */
  reduce: boolean;
  /** The player the camera follows. */
  hero: Player;
  camera: T.PerspectiveCamera;
  /** What the camera sees. */
  frustum: T.Frustum;
  /** Canvas size in CSS pixels. */
  width: number;
  height: number;
  /** What the device can afford. Use it for decoration only. */
  detail: Detail;
  /** The light and color of this venue. */
  mood: Mood;
  /** Set while the results are open, null in play. `age` is in seconds. */
  show: { cup: boolean; age: number } | null;
};

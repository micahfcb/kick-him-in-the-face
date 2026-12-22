import * as T from "three";
import { ground } from "../field.ts";
import { playerScale } from "../game.ts";
import type { Frame } from "./frame.ts";

/** The view from the camera to the player. Number 7 has to stay visible, so
 * whatever comes into this view gets out of the way: vehicles are cut open,
 * rivals and their shields turn thin, signs hide and small effects shrink. */

/** For shaders: a point on the player's body. `w` is 0 when nothing is cut. */
export const sight = { value: new T.Vector4() };

/** What a body covers on the screen, as slopes from the lens (x / depth), and
 * its depth. */
type Outline = { x: number; low: number; high: number; half: number; depth: number };
const outline = (): Outline => ({ x: 0, low: 0, high: 0, half: 0, depth: 1 });
const you = outline(),
  other = outline();
const inverse = new T.Matrix4(),
  point = new T.Vector3();
/** To the right on the screen, flat on the ground. */
export const right = { x: 1, z: 0 };
let watching = false,
  open = false;

function measure(o: Outline, x: number, y: number, z: number, half: number, height: number) {
  point.set(x, y, z).applyMatrix4(inverse);
  const foot = Math.max(0.4, -point.z);
  o.x = point.x / foot;
  o.low = point.y / foot;
  o.half = half / foot;
  o.depth = -point.z;
  point.set(x, y + height, z).applyMatrix4(inverse);
  o.high = point.y / Math.max(0.4, -point.z);
}

/** Call once per frame, before anything asks about the view. */
export function openSight({ game, hero, show, camera }: Frame) {
  watching = !show && game.winner === null;
  // A player who is out tumbles in front of everything. See players.ts.
  open = watching && hero.alive;
  const y = ground(hero.x, hero.z),
    size = playerScale(hero);
  sight.value.set(hero.x, y + 1.15, hero.z, open ? 1 : 0);
  inverse.copy(camera.matrixWorldInverse);
  const e = camera.matrixWorld.elements,
    flat = Math.hypot(e[0]!, e[2]!) || 1;
  right.x = e[0]! / flat;
  right.z = e[2]! / flat;
  measure(you, hero.x, y, hero.z, 0.5 * size, 2.2 * size);
}

/** Room between two outlines on the screen, in units at the player's distance.
 * Below 0 they overlap. */
const apart = (a: Outline, low: number) =>
  Math.max(Math.abs(a.x - you.x) - a.half - you.half, a.low - you.high, low - a.high) * you.depth;

/** How much a body hides the player: 0 not at all, 1 fully in the way. It grows
 * smoothly while the body moves in, so nothing jumps. */
export function inTheWay(x: number, y: number, z: number, half: number, height: number, thick = 0) {
  if (!open) return 0;
  measure(other, x, y, z, half, height);
  if (other.depth < 0) return 0;
  const lens = 1 - T.MathUtils.smoothstep(other.depth, 1.4, 2.6),
    before = 1 - T.MathUtils.smoothstep(other.depth - thick, you.depth, you.depth + 0.5),
    over = 1 - T.MathUtils.smoothstep(apart(other, you.low), 0, 0.35);
  return Math.max(lens, before * over);
}

/** Size of a small effect here: 1, or down to 0 in front of the player's back.
 * Around the boots, everything may stay. */
export function clearOfBack(x: number, y: number, z: number, size: number) {
  if (!open) return 1;
  measure(other, x, y - size / 2, z, size / 2, size);
  if (other.depth > you.depth + 0.15) return 1;
  return T.MathUtils.smoothstep(apart(other, you.low + (you.high - you.low) * 0.3), -0.12, 0.05);
}

/** The player on the screen, from 0 (left) to 1 (right). */
export const playerAcross = (camera: T.PerspectiveCamera) =>
  0.5 + 0.5 * you.x * camera.projectionMatrix.elements[0]!;

/** Whether a vehicle here stands between the viewer and the player, also right
 * after the player was knocked out. */
export function inSight(eye: T.Vector3, x: number, y: number, z: number) {
  if (!watching) return false;
  const s = sight.value;
  const lx = s.x - eye.x, ly = s.y - eye.y, lz = s.z - eye.z,
    far = Math.hypot(lx, ly, lz) || 1;
  const rx = x - eye.x, ry = y + 1 - eye.y, rz = z - eye.z,
    along = (rx * lx + ry * ly + rz * lz) / far;
  // The car that hit the player stands on the same spot.
  const reach = open ? far - 0.5 : far + 1.5;
  return along < reach && Math.hypot(rx - (lx / far) * along, ry - (ly / far) * along, rz - (lz / far) * along) < 3.4;
}

/** Shader function for see-through models: an even 4 by 4 pattern of thresholds.
 * It needs no blending, no sorting and no second material. */
export const SCREEN_DOOR = /* glsl */ `
  float screenDoor(vec2 p) {
    p = floor(mod(p, 4.0));
    vec2 a = floor(p * 0.5), b = mod(p, 2.0);
    float coarse = mod(2.0 * a.x + 3.0 * a.y, 4.0), fine = mod(2.0 * b.x + 3.0 * b.y, 4.0);
    return (fine * 4.0 + coarse + 0.5) / 16.0;
  }`;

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
  open = false,
  danger = true,
  looseBall = true;

export function showDangerSigns() {
  return danger;
}

export function showLooseBallArrow() {
  return looseBall;
}

// The ball cartwheel returns to the turf at 0.74 seconds.
export const LOOSE_BALL_DELAY = 0.74;

export function letTumbleRead(age: number) {
  if (age < LOOSE_BALL_DELAY) looseBall = false;
}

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

/** Call before the scene asks about the view. The winner keeps the cutaway
 * until the ceremony takes over the camera and clears the pitch. */
export function openSight({ game, hero, show, camera }: Frame, hop = 0) {
  const focus = game.players[game.winner ?? hero.id] ?? hero;
  watching = !show;
  danger = watching && game.winner === null;
  looseBall = true;
  // A player who is out tumbles in front of everything. See players.ts.
  open = watching && focus.alive;
  const y = ground(focus.x, focus.z) + hop,
    size = playerScale(focus);
  sight.value.set(focus.x, y + 1.15 * size, focus.z, open ? 1 : 0);
  inverse.copy(camera.matrixWorldInverse);
  const e = camera.matrixWorld.elements,
    flat = Math.hypot(e[0]!, e[2]!) || 1;
  right.x = e[0]! / flat;
  right.z = e[2]! / flat;
  measure(you, focus.x, y, focus.z, 0.5 * size, 2.2 * size);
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

/** How far a sign must rise so that it stands over the player's head and not on
 * the head or the 7. It rises smoothly while its thing comes near on screen. */
export function aboveHead(x: number, y: number, z: number, size: number) {
  if (!open) return 0;
  measure(other, x, y - size / 2, z, size / 2, size);
  if (other.depth <= 0) return 0;
  const aside = (Math.abs(other.x - you.x) - other.half - you.half) * you.depth,
    // Under the hips a sign may stay.
    under = (you.low + (you.high - you.low) * 0.35 - other.high) * you.depth;
  const free = Math.max(T.MathUtils.smoothstep(aside, -0.1, 0.5), T.MathUtils.smoothstep(under, -0.35, 0));
  return Math.max(0, you.high + 0.12 / you.depth - other.low) * other.depth * (1 - free);
}

/** How far an effect must move away from the viewer, so that the player stands
 * before it and not behind it. */
export function behindBack(x: number, y: number, z: number, size: number) {
  const over = inTheWay(x, y - size / 2, z, size * 0.4, size);
  return over ? Math.max(0, you.depth - other.depth + 0.7) * over : 0;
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

/** Shader lines for a see-through model, like a glass figure: thin inside, denser
 * along the edge. The uniform is 0 for solid and 1 for see-through. */
export const glass = (uThin: T.IUniform<number>) => ({
  uniforms: { uThin },
  surfaceHead: `uniform float uThin; ${SCREEN_DOOR}`,
  surface: /* glsl */ `
    if (uThin > 0.0) {
      float facing = max(0.0, dot(normal, normalize(cameraPosition - vWorld)));
      if (uThin * mix(0.2, 0.7, smoothstep(0.25, 0.6, facing)) > screenDoor(gl_FragCoord.xy)) discard;
    }`,
});

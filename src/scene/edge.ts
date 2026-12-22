import * as T from "three";
import { ground } from "../field.ts";
import type { Frame } from "./frame.ts";
import type { Kit } from "./action-kit.ts";

const local = new T.Vector3(),
  screen = new T.Vector3(),
  place = new T.Vector3();

/** Where a thing on the pitch belongs on the screen, in pixels. Outside the view
 * this is the nearest place at the edge, and (ax, ay) points at the thing. */
export type Spot = { x: number; y: number; ax: number; ay: number; inside: boolean; behind: boolean };
export const newSpot = (): Spot => ({ x: 0, y: 0, ax: 0, ay: 1, inside: true, behind: false });

export function findEdge(frame: Frame, target: { x: number; z: number }, spot: Spot) {
  const { camera, width, height } = frame;
  const landscape = width > height;
  const top = landscape ? 104 : Math.min(235, height * 0.4),
    bottom = height - (landscape ? 92 : Math.min(218, height * 0.3));
  local.set(target.x, 1, target.z).applyMatrix4(camera.matrixWorldInverse);
  // Also what is only just in front of the lens, where the projection runs wild.
  const behind = local.z > -5;
  screen.set(target.x, ground(target.x, target.z) + 1, target.z).project(camera);
  const px = behind
    ? width / 2 + Math.max(-width * 0.35, Math.min(width * 0.35, local.x * 12))
    : ((screen.x + 1) * width) / 2;
  const py = behind ? bottom : ((1 - screen.y) * height) / 2;
  spot.behind = behind;
  spot.inside = !behind && screen.z < 1 && px > 30 && px < width - 30 && py > top - 60 && py < height - 24;
  if (spot.inside) {
    spot.x = px;
    spot.y = py;
    spot.ax = 0;
    spot.ay = 1;
    return spot;
  }
  spot.x = Math.max(56, Math.min(width - 56, px));
  spot.y = Math.max(top, Math.min(Math.max(top + 20, bottom), py));
  const ax = behind ? local.x : px - width / 2,
    ay = behind ? 1.5 * Math.abs(local.x) + 1 : py - height / 2,
    length = Math.hypot(ax, ay) || 1;
  spot.ax = ax / length;
  spot.ay = ay / length;
  return spot;
}

/** Keep clear of the drag pad and the buttons. */
export function clearOfControls({ width, height }: Frame, spot: { x: number; y: number }) {
  if (width > height && spot.y > height * 0.56) spot.x = Math.max(190, Math.min(width - 270, spot.x));
}

/** A point of the scene behind this pixel, near the lens. */
export function atPixel({ camera, width, height }: Frame, px: number, py: number, out: T.Vector3, depth = 0.6) {
  return out.set((px / width) * 2 - 1, 1 - (py / height) * 2, depth).unproject(camera);
}

/** World size of one pixel at this distance from the lens. */
export const pixelAt = ({ camera, height }: Frame, distance: number) =>
  (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * distance) / height;

/** A picture that lies on the screen: place and size in pixels. */
export function onScreen(
  kit: Kit, frame: Frame, picture: number, px: number, py: number, size: number, spin = 0, color?: T.Color, opacity = 1,
) {
  atPixel(frame, px, py, place);
  const unit = pixelAt(frame, frame.camera.position.distanceTo(place));
  kit.signs.fixed(picture, place.x, place.y, place.z, unit * size, color, opacity, spin);
}

import { playerScale, type Car, type Player } from "./types.ts";

/** Half the length and half the width of the pictures in src/vehicles.ts. */
export const BODY = {
  sport: { length: 2, width: 1.2 },
  truck: { length: 2.1, width: 1.37 },
  van: { length: 2.15, width: 1.2 },
} as const;

/** The body that counts is this much smaller on every side, so a near miss is a miss. */
const SLACK = 0.4;

/** A rounded bar along the driving direction: half the length of its middle
 * line, and the distance from that line at which a runner of size 1 is hit. */
export function vehicleBar(car: Car, scale = 1) {
  const { length, width } = BODY[car.variant ?? "sport"];
  return { half: length - width, reach: width - SLACK + 0.65 * scale };
}

/** Free space between a runner and the body of a vehicle. Below 0 they touch. */
export function vehicleGap(car: Car, p: Player): number {
  const { half, reach } = vehicleBar(car, playerScale(p));
  const x = p.x - car.x,
    z = p.z - car.z;
  const along = Math.max(-half, Math.min(half, x * car.dx + z * car.dz));
  return Math.hypot(x - car.dx * along, z - car.dz * along) - reach;
}

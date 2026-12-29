import { COLUMNS, POWER_IDS, SIZE } from "./scene/action-icons.ts";

/** Pixel rectangle shared by the SVG viewport and the match canvas. */
export function powerCrop(name: string): [number, number, number, number] {
  const index = POWER_IDS.indexOf(name);
  const i = index < 0 ? POWER_IDS.indexOf("lightning") : index;
  return [(i % COLUMNS) * SIZE, Math.floor(i / COLUMNS) * SIZE, SIZE, SIZE];
}

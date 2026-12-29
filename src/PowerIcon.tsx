import { COLUMNS, POWER_SHEET, ROWS, SIZE } from "./scene/action-icons.ts";
import { powerCrop } from "./power-art.ts";

/** A window onto the same portrait the match uses above the player. */
export function PowerIcon({ name }: { name: string }) {
  return (
    <svg className="power-icon" viewBox={powerCrop(name).join(" ")} aria-hidden="true">
      <image href={POWER_SHEET} width={SIZE * COLUMNS} height={SIZE * ROWS} />
    </svg>
  );
}

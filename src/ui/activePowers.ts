import type { Game } from "../game.ts";

/** Short labels for the player's running powers, with whole seconds left. */
export function activePowers(g: Game) {
  const me = g.players[0];
  const timers: [string, number][] = [
    ["Giant", me.grow],
    ["Tiny", me.shrink],
    ["Field", me.armor],
    ["Slow", g.slow],
    ["Magnet", me.magnet],
    ["Ghost", me.ghost],
    ["Freeze", g.ice],
    ["Speed", me.speed],
  ];
  const labels = timers
    .filter(([, left]) => left > 0)
    .map(([name, left]) => `${name} ${Math.ceil(left)}s`);
  if (me.shield) labels.push("Shield");
  if (me.armed)
    labels.push(
      me.armed === "triple"
        ? "Next kick ×3"
        : me.armed === "boomerang"
          ? "Next kick comes back"
          : "Next kick: giant",
    );
  return labels;
}

import { powers } from "../game.ts";
import type { Power } from "../game.ts";

/** The short name on a power's button and the sentence that explains it. */
export const powerText: Record<Power, { label: string; description: string }> =
  {
    grow: { label: "Giant", description: "Grow big · block one hit · 8s" },
    shrink: { label: "Tiny", description: "Small and speedy · 8s" },
    laser: { label: "Hand laser", description: "Hands zap the nearest rival" },
    mini: { label: "Mini balls", description: "Hands shoot five mini balls" },
    speed: { label: "Speed", description: "Run faster · 7s" },
    shield: { label: "Shield", description: "Block one ball or car hit" },
    triple: { label: "Triple", description: "Next kick: three balls" },
    thunder: { label: "Thunder", description: "Next kick: giant piercing ball" },
    boomerang: {
      label: "Boomerang",
      description: "Next kick flies back to you",
    },
    lightning: { label: "Lightning", description: "Zap up to two rivals" },
    recall: { label: "Recall", description: "Get a ball now" },
    magnet: { label: "Magnet", description: "Pull in nearby gifts · 10s" },
    ice: { label: "Freeze", description: "Freeze all cars · 7s" },
    pulse: { label: "Stun", description: "Stun nearby rivals · 4s" },
    ghost: { label: "Ghost", description: "Pass through cars · 10s" },
    clear: { label: "Sweep", description: "Clear traps and incoming traps" },
    armor: { label: "Force field", description: "Invincible · 8s" },
    warp: { label: "Warp", description: "Jump into an unused safe goal" },
    refill: {
      label: "Gift rush",
      description: "Two gifts appear farther away. Run to collect!",
    },
    slow: { label: "Slow-mo", description: "Slow rivals and hazards · 7s" },
  };

/** Cheapest first. Speed and Shield lead their price, as the simplest choices. */
export const powerMenu = [...powers].sort(
  (a, b) =>
    a.cost - b.cost ||
    Number(b.id === "speed" || b.id === "shield") -
      Number(a.id === "speed" || a.id === "shield"),
);

import { cities } from "./cities.ts";

export const arenaRadius = 106;

// Sample the same low slopes for the turf, feet, ball, goal and shadows.
export function ground(x: number, z: number) {
  return (
    1.18 * Math.cos(x * 0.072) * Math.sin(z * 0.089) +
    0.48 * Math.sin(x * 0.119 + z * 0.045)
  );
}

export type Weather = "clear" | "rain" | "snow" | "sunset";
const skies: Record<string, Weather> = {
  London: "rain",
  Manchester: "rain",
  Liverpool: "rain",
  Amsterdam: "rain",
  Tokyo: "rain",
  Munich: "snow",
  Seoul: "snow",
  Berlin: "snow",
  "New York": "snow",
  Marrakech: "sunset",
  Cairo: "sunset",
  Rome: "sunset",
  Istanbul: "sunset",
  "Buenos Aires": "sunset",
  Lisbon: "sunset",
};
export function weather(cityIndex: number): Weather {
  return skies[cities[cityIndex]?.name ?? ""] ?? "clear";
}

import type * as T from "three";
import type { Player } from "../game.ts";
import { applyMood, blow, lightUniforms, noiseTexture } from "./light.ts";
import { moodFor, type Mood } from "./mood.ts";
import { sunShadow } from "./sun-shadow.ts";

/** The light of the venue: mood, sun shadow, wind and cloud shadows. What
 * stands in that light is built in venue.ts. */
export function createWorld(scene: T.Scene) {
  const shadow = sunShadow(scene);
  const noise = noiseTexture();
  lightUniforms.uNoise.value = noise;
  let city = -1,
    mood: Mood = moodFor(0);
  return {
    get mood() {
      return mood;
    },
    /** Returns true when the city changed. */
    visit(index: number) {
      if (index === city) return false;
      city = index;
      mood = moodFor(index);
      applyMood(mood);
      return true;
    },
    /** Keep the shadowed area on what the player sees, and let the air move. */
    light(hero: Player, camera: T.Camera, dt: number, reduce: boolean) {
      const { elements } = camera.matrixWorld;
      const length = Math.hypot(elements[8]!, elements[10]!) || 1;
      shadow.follow(mood, hero, -elements[8]! / length, -elements[10]! / length);
      blow(mood, dt, reduce);
    },
    dispose() {
      shadow.dispose();
      noise.dispose();
      lightUniforms.uNoise.value = null;
    },
  };
}

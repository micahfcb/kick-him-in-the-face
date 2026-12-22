import type * as T from "three";
import { cities } from "../cities.ts";
import { createEnvironment, environmentAssets } from "../environment.ts";
import { createSky } from "../sky.ts";
import type { Frame } from "./frame.ts";
import type { Mood } from "./mood.ts";
import { crowdView } from "./venue-crowd.ts";
import { grassView } from "./venue-grass.ts";
import { weatherView } from "./weather.ts";

/** Everything around the players: turf, stadium, crowd, city, sky, weather. */
export function venueView(scene: T.Scene) {
  const sky = createSky(scene);
  const falling = weatherView(scene);
  const assets = environmentAssets();
  const grass = grassView(scene, assets.pitch);
  const crowd = crowdView(scene);
  let environment: ReturnType<typeof createEnvironment> | null = null;
  const clear = () => {
    if (!environment) return;
    scene.remove(environment.group);
    environment.dispose();
    environment = null;
  };
  return {
    /** Build another host city. The pitch and the materials stay. */
    visit(city: number, mood: Mood) {
      clear();
      environment = createEnvironment(city, assets, mood);
      // Nothing in the city moves, so its matrices are computed once.
      environment.group.updateMatrixWorld(true);
      environment.group.traverse((o) => {
        o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false;
      });
      const { color, accent } = cities[city % cities.length]!;
      crowd.fill(city, { main: color, second: accent }, mood.weather);
      sky.setVenue(mood, city);
      scene.add(environment.group);
    },
    draw(frame: Frame) {
      sky.update(frame.camera, frame.dt, frame.reduce);
      grass.draw(frame);
      crowd.draw(frame);
      falling.draw(frame);
    },
    dispose() {
      clear();
      crowd.dispose();
      grass.dispose();
      falling.dispose();
      assets.dispose();
      sky.dispose();
    },
  };
}

import * as T from "three";
import { cities } from "./cities.ts";
import { moodFor, type Mood } from "./scene/mood.ts";
import { pitchLook, turfGeometry } from "./scene/pitch.ts";
import { unlit } from "./scene/toon.ts";
import { buildCity } from "./scene/venue-city.ts";
import { flagParts, raiseFlags } from "./scene/venue-flags.ts";
import { sceneryMaterial, Sculptor } from "./scene/venue-kit.ts";
import { beamGeometry, buildStadium } from "./scene/venue-stadium.ts";

/** Everything that is the same in all cities. A match keeps one set, so a new
 * round builds only the city and compiles nothing. */
export function environmentAssets() {
  const pitch = pitchLook(),
    scenery = sceneryMaterial(),
    flags = flagParts(),
    turf = turfGeometry(),
    beams = beamGeometry();
  const uBeam = { value: new T.Color() };
  const beamMaterial = unlit({
    additive: true,
    side: T.DoubleSide,
    haze: false,
    hooks: {
      uniforms: { uBeam },
      vertexHead: "attribute vec4 edge; varying vec2 vBeam;",
      place: /* glsl */ `
        // Bright in the middle of the cone and gone at its rim and foot.
        float side = abs(dot(normalize(cameraPosition - world.xyz), edge.xyz));
        vBeam = vec2(side, edge.w);`,
      surfaceHead: "varying vec2 vBeam; uniform vec3 uBeam;",
      surface: "albedo = uBeam; alpha = vBeam.x * vBeam.x * (1.0 - vBeam.y) * (1.0 - vBeam.y);",
    },
  });
  return {
    pitch,
    scenery,
    flags,
    turf,
    beams,
    beamMaterial,
    uBeam,
    dispose() {
      for (const part of [pitch, scenery.material, flags, turf, beams, beamMaterial]) part.dispose();
    },
  };
}

/** How many windows are lit, how bright the lamps are, and how much of the
 * haze reaches the city. */
const EVENING = {
  clear: { windows: 0, lamps: 0.1, beam: 0, air: 0.95 },
  sunset: { windows: 0.46, lamps: 0.95, beam: 0.8, air: 0.62 },
  rain: { windows: 0.4, lamps: 0.85, beam: 0.6, air: 0.68 },
  snow: { windows: 0.34, lamps: 0.6, beam: 0.2, air: 0.6 },
} as const;

/** The pitch and everything that stands still around it. */
export function createEnvironment(
  city: number,
  shared?: ReturnType<typeof environmentAssets>,
  mood: Mood = moodFor(city),
): {
  group: T.Group;
  terrain: T.Mesh;
  scenery: T.Group;
  dispose(): void;
} {
  const assets = shared ?? environmentAssets();
  const id = ((Math.floor(city) % cities.length) + cities.length) % cities.length;
  const { color: main, accent } = cities[id]!;
  // Two pale kit colors would leave the seats without a pattern.
  const second = accent === "#ffffff" ? "#2f4f86" : accent;
  const group = new T.Group();
  group.name = `Stadium in city ${id}`;
  assets.pitch.paint(mood);
  const terrain = new T.Mesh(assets.turf, assets.pitch.material);
  terrain.name = "Rolling soccer turf";
  terrain.receiveShadow = true;
  // The blades follow right after it; see venue-grass.ts.
  terrain.renderOrder = -9;
  group.add(terrain);

  const evening = EVENING[mood.weather];
  assets.scenery.uniforms.uDusk.value.set(evening.windows, evening.lamps);
  // The host city must stay readable in heavy air.
  assets.scenery.material.toon.uHaze.value = evening.air;
  const sculptor = new Sculptor();
  buildStadium(sculptor, id, { main, second, shell: "#e9e6da" });
  buildCity(sculptor, id, mood);
  const scenery = new T.Group();
  scenery.name = "Stadium and host city";
  const own: { dispose(): void }[] = [];
  sculptor.finish().forEach((geometry, i) => {
    if (!geometry) return;
    const mesh = new T.Mesh(geometry, assets.scenery.material);
    mesh.name = `Scenery ${i}`;
    own.push(geometry);
    scenery.add(mesh);
  });
  group.add(scenery);

  const flags = raiseFlags(assets.flags, id, main, second);
  own.push(flags, flags.geometry);
  group.add(flags);

  const beams = new T.Mesh(assets.beams, assets.beamMaterial);
  beams.name = "Floodlight beams";
  beams.visible = evening.beam > 0;
  beams.renderOrder = 3;
  assets.uBeam.value.copy(mood.sky.halo).multiplyScalar(evening.beam);
  group.add(beams);
  return {
    group,
    terrain,
    scenery,
    dispose() {
      for (const resource of own) resource.dispose();
      if (!shared) assets.dispose();
      group.clear();
    },
  };
}

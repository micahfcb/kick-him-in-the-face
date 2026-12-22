import * as T from "three";
import { ground } from "../field.ts";
import { toon } from "./toon.ts";
import { bowlAt } from "./venue-stadium.ts";

const COLUMNS = 7,
  ROWS = 2;

/** A pole with a cloth. x of `part` is the way along the cloth, 0 on the pole;
 * y is the height on the cloth; z is 1 on cloth. */
function flagGeometry() {
  const position: number[] = [],
    normal: number[] = [],
    part: number[] = [],
    index: number[] = [];
  for (let k = 0; k <= 4; k++) {
    const a = (k / 4) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
    for (const y of [0, 7]) {
      position.push(x * 0.09, y, z * 0.09);
      normal.push(x, 0, z);
      part.push(0, 0, 0);
    }
    if (k) index.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2, k * 2 - 1, k * 2 + 1);
  }
  const first = position.length / 3;
  for (let i = 0; i <= COLUMNS; i++)
    for (let j = 0; j <= ROWS; j++) {
      position.push((i / COLUMNS) * 3.9, 4.4 + (j / ROWS) * 2.5, 0);
      normal.push(0, 0, 1);
      part.push(i / COLUMNS, j / ROWS, 1);
      if (i && j) {
        const d = first + i * (ROWS + 1) + j, b = d - ROWS - 1;
        index.push(b - 1, d - 1, d, b - 1, d, b);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("part", new T.Float32BufferAttribute(part, 3));
  g.setIndex(index);
  return g;
}

/** Flags on the rim of the stands, and four small ones at the corners of the
 * painted field. All wave in the same wind as the grass. */
export function flagParts() {
  const geometry = flagGeometry();
  const material = toon({
    side: T.DoubleSide,
    gloss: 0.05,
    rim: 0.5,
    weathered: 0.6,
    haze: 0.45,
    hooks: {
      vertexHead: /* glsl */ `
        attribute vec3 part;
        attribute vec4 trim;
        varying vec3 vPart;
        varying vec4 vTrim;`,
      place: /* glsl */ `
        vPart = part;
        vTrim = trim;
        // The cloth streams along the wind and hangs when the air is still.
        vec3 pole = (placing * vec4(0.0, position.y, 0.0, 1.0)).xyz;
        float air = length(uWind.xy), size = length(placing[1].xyz);
        vec3 along = air > 0.01 ? vec3(uWind.x, 0.0, uWind.y) / air : vec3(0.86, 0.0, 0.5);
        // Fans swing the big ones from side to side.
        float held = step(1.3, size) * min(1.0, air * 8.0);
        pole.xyz += vec3(along.z, 0.0, -along.x) * position.y * size * 0.34 * held * sin(uWind.z * 2.1 + trim.w * 40.0);
        float run = part.x * 3.9 * size, phase = part.x * 7.0 - uWind.z * 6.5 + trim.w * 6.0;
        float swing = sin(phase) * part.x * (0.12 + 0.3 * air) * min(1.0, air * 8.0);
        world.xyz += pole - (placing * vec4(0.0, position.y, 0.0, 1.0)).xyz;
        if (part.z > 0.5) {
          vec3 across = vec3(-along.z, 0.0, along.x);
          world.xyz = pole + along * run * (0.86 + 0.12 * air) + across * swing * size * 1.6;
          world.y -= part.x * part.x * size * mix(1.1, 0.25, air) + 0.25 * swing * size;
          vec3 face = across - along * cos(phase) * 0.9 * air;
          objectNormal = face * mat3(placing);
        }`,
      surfaceHead: "varying vec3 vPart; varying vec4 vTrim;",
      surface: /* glsl */ `
        if (vPart.z > 0.5) {
          // Three stripes with a ring, in the two colors of the city.
          float w = fwidth(vPart.y) + 1e-3;
          float stripe = clamp((0.17 - abs(vPart.y - 0.5)) / w + 0.5, 0.0, 1.0);
          float r = length((vPart.xy - vec2(0.42, 0.5)) * vec2(1.56, 1.0));
          float mark = clamp((0.27 - r) / w + 0.5, 0.0, 1.0);
          vec3 other = vTrim.rgb * vTrim.rgb;
          albedo = mix(mix(albedo, other, stripe), albedo, mark * step(vTrim.w, 0.5));
          albedo = mix(albedo, vec3(0.94), mark * step(0.5, vTrim.w));
        } else albedo = vec3(0.8, 0.83, 0.86);`,
    },
  });
  return {
    geometry,
    material,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export function raiseFlags(parts: ReturnType<typeof flagParts>, city: number, main: string, second: string) {
  const places: [x: number, y: number, z: number, size: number][] = [];
  for (let i = 0; i < 28; i++) {
    const a = ((i + 0.5) / 28) * Math.PI * 2, b = bowlAt(a, city);
    // Under a roof there is no room for a pole.
    const r = b.r2 + (b.roof > 0.02 ? 2.2 : 0.4);
    places.push([Math.sin(a) * r, b.roof > 0.02 ? b.y3 + 4.6 * b.roof : b.y3, -Math.cos(a) * r, 1.15]);
  }
  // Big ones among the fans, in loose groups along the lower tier.
  for (let i = 0; i < 22; i++) {
    const a = ((i + 0.5 + 0.3 * Math.sin(i * 5.1)) / 22) * Math.PI * 2, b = bowlAt(a, city), r = b.r0 + 3 + (i % 3) * 2.1;
    if (Math.abs(Math.sin(a / 2)) > 0.22) places.push([Math.sin(a) * r, b.y0 + (r - b.r0) * 0.56, -Math.cos(a) * r, 1.9 + 0.3 * (i % 3)]);
  }
  for (const x of [-60, 60]) for (const z of [-84, 84]) places.push([x, ground(x, z) - 0.05, z, 0.3]);
  // A copy shares the buffers of the shape and adds the second color.
  const geometry = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(parts.geometry.attributes)) geometry.setAttribute(name, attribute);
  geometry.setIndex(parts.geometry.index);
  const trim = new Uint8Array(places.length * 4);
  const mesh = new T.InstancedMesh(geometry, parts.material, places.length);
  mesh.name = "Flags";
  mesh.frustumCulled = false;
  const matrix = new T.Matrix4(), a = new T.Color(main), b = new T.Color(second);
  places.forEach(([x, y, z, size], i) => {
    mesh.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x, y, z));
    const [lead, other] = i % 2 ? [a, b] : [b, a];
    mesh.setColorAt(i, lead!);
    trim.set([other!.r, other!.g, other!.b].map((v) => Math.sqrt(v) * 255), i * 4);
    trim[i * 4 + 3] = ((i * 0.37) % 1) * 255;
  });
  geometry.setAttribute("trim", new T.InstancedBufferAttribute(trim, 4, true));
  return mesh;
}

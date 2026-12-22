import * as T from "three";
import { ground } from "../field.ts";
import { makeVehicle, type Variant } from "../vehicles.ts";
import type { Frame } from "./frame.ts";
import { inkMaterial, toon } from "./toon.ts";

export type { Variant };
export const vehicleGeometry = (variant: Variant) => makeVehicle(variant);

/** What one copy shows, packed into the spare number of a Batch: how far the
 * wheels have turned (0 to 1, one fifth of a turn), how far the body sits above
 * its rest height in units, and the alarm from 0 to 1. Ice is an alarm of 2. */
export function rigValue(roll: number, bounce: number, alarm: number) {
  const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  return (
    byte(roll - Math.floor(roll)) +
    256 * byte(bounce + 0.5) +
    65536 * (alarm > 1 ? 200 : Math.round(Math.max(0, Math.min(1, alarm)) * 100))
  );
}

/** The sight line from the viewer to the player, shared by all vehicles.
 * Whatever stands in it is cut away around the player. `w` is 0 when off. */
const sight = { value: new T.Vector4() };
export function openSight({ game, hero, show }: Frame) {
  sight.value.set(hero.x, ground(hero.x, hero.z) + 1.15, hero.z, hero.alive && !show && game.winner === null ? 1 : 0);
}

/** Whether a vehicle here stands between the viewer and the player. */
export function inSight(eye: T.Vector3, x: number, y: number, z: number) {
  const s = sight.value;
  if (s.w < 0.5) return false;
  const lx = s.x - eye.x, ly = s.y - eye.y, lz = s.z - eye.z,
    far = Math.hypot(lx, ly, lz) || 1;
  const rx = x - eye.x, ry = y + 1 - eye.y, rz = z - eye.z,
    along = (rx * lx + ry * ly + rz * lz) / far;
  return along < far - 0.5 && Math.hypot(rx - (lx / far) * along, ry - (ly / far) * along, rz - (lz / far) * along) < 3.4;
}

const HEAD = /* glsl */ `
  attribute vec3 finish;
  attribute vec2 axle;
  attribute float instanceValue;
  uniform vec4 uSight;`;
const MOVE = /* glsl */ `
  float turned = mod(instanceValue, 256.0) / 255.0 * 1.2566371;
  float lift = mod(floor(instanceValue / 256.0), 256.0) / 255.0 - 0.5;
  float state = floor(instanceValue / 65536.0);
  float ice = step(150.0, state);
  float alarm = ice > 0.5 ? 0.0 : state / 100.0;
  int kind = int(finish.y + 0.5);
  float c = cos(turned), s = sin(turned);
  if (kind == 1) {
    vec2 p = transformed.yz - axle;
    transformed.yz = axle + vec2(p.x * c + p.y * s, p.y * c - p.x * s);
    objectNormal.yz = vec2(objectNormal.y * c + objectNormal.z * s, objectNormal.z * c - objectNormal.y * s);
  } else {
    if (kind == 2) {
      // Brows: high and level, or low and pointing at the nose.
      transformed.y += (abs(transformed.x) - 0.52) * (0.62 * alarm - 0.12) - axle.y * 0.55 * alarm;
    }
    if (kind == 5) {
      // Propellers use their own clock.
      float a = uTime * 23.0, cp = cos(a), sp = sin(a);
      vec2 p = transformed.xy - axle;
      transformed.xy = axle + vec2(p.x * cp - p.y * sp, p.x * sp + p.y * cp);
    }
    transformed.y += lift;
  }`;

/** All vehicles and aircraft share one program. Copies carry paint in their
 * color and rigValue() in their spare number. */
export function vehicleMaterial() {
  return toon({
    vertexColors: true,
    hooks: {
      uniforms: { uSight: sight },
      vertexHead: `${HEAD}
        varying vec4 vRig;`,
      vertex: /* glsl */ `${MOVE}
        vColor = mix(color, color * instanceColor, finish.z);
        vRig = vec4(finish.x, finish.y, alarm, ice);`,
      surfaceHead: /* glsl */ `
        uniform vec4 uSight;
        varying vec4 vRig;
        /** An even 4 by 4 pattern of thresholds. */
        float screenDoor(vec2 p) {
          p = floor(mod(p, 4.0));
          vec2 a = floor(p * 0.5), b = mod(p, 2.0);
          float coarse = mod(2.0 * a.x + 3.0 * a.y, 4.0), fine = mod(2.0 * b.x + 3.0 * b.y, 4.0);
          return (fine * 4.0 + coarse + 0.5) / 16.0;
        }`,
      surface: /* glsl */ `
        if (uSight.w > 0.5) {
          vec3 line = uSight.xyz - cameraPosition, ray = vWorld - cameraPosition;
            float far = length(line);
            line /= far;
            float along = dot(ray, line);
            float open = 1.0 - smoothstep(1.5, 2.1, length((ray - line * along) * vec3(1.0, 0.8, 1.0)));
            open = max(open, 1.0 - smoothstep(2.5, 4.5, along)) * step(along, far - 0.9);
            if (open > screenDoor(gl_FragCoord.xy)) discard;
          }
          int kind = int(vRig.y + 0.5);
          float alarm = vRig.z, ice = vRig.w;
          gloss = vRig.x;
          if (kind == 3) {
            albedo = mix(mix(vec3(1.0, 0.55, 0.06), vec3(1.0, 0.05, 0.03), alarm), vec3(0.45, 0.9, 1.0), ice);
            glow = albedo * 0.8;
          } else if (kind == 4) {
            albedo = mix(albedo, vec3(1.0, 0.16, 0.08), alarm);
            glow = albedo * mix(0.35, 0.9, alarm) * (1.0 - ice);
          } else if (kind != 1) glow += vec3(0.16, 0.0, 0.0) * alarm;
          albedo = mix(albedo, vec3(0.62, 0.86, 1.0), ice * 0.62);`,
      },
    });
}

/** The silhouette of the same moving parts. It disappears for a vehicle in the
 * sight line, where the cut would show its inside. */
export const vehicleInk = () =>
    inkMaterial({
      width: 2,
      hooks: {
        uniforms: { uSight: sight },
        vertexHead: HEAD,
        vertex: MOVE,
        place: /* glsl */ `
          {
            vec3 line = uSight.xyz - cameraPosition, ray = placing[3].xyz + vec3(0.0, 1.0, 0.0) - cameraPosition;
            float far = length(line);
            float along = dot(ray, line) / far;
            if (uSight.w > 0.5 && along < far - 0.5 && length(ray - line / far * along) < 3.4) world.xyz = cameraPosition;
          }`,
    },
  });

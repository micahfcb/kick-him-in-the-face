import * as T from "three";
import type { Player } from "../game.ts";
import { ground } from "../field.ts";
import { lightUniforms } from "./light.ts";
import type { Mood } from "./mood.ts";

/** Half the width of the shadowed square, and how far it is pushed ahead. */
const HALF = 30,
  AHEAD = 13,
  AWAY = 90;

/** The one shadow map. The GPU compares and filters its depth in hardware, so
 * a soft edge costs four samples. The square moves in whole texels, which
 * keeps still shadows perfectly still while the player runs. */
export function sunShadow(scene: T.Scene, size = 1024) {
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  const { shadow } = sun;
  shadow.mapSize.set(size, size);
  Object.assign(shadow.camera, {
    left: -HALF,
    right: HALF,
    top: HALF,
    bottom: -HALF,
    near: 1,
    far: AWAY * 2,
  });
  shadow.camera.updateProjectionMatrix();
  const depth = new T.DepthTexture(size, size, T.UnsignedIntType);
  depth.compareFunction = T.LessEqualCompare;
  depth.minFilter = depth.magFilter = T.LinearFilter;
  shadow.map = new T.WebGLRenderTarget(size, size, {
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    depthTexture: depth,
  });
  lightUniforms.uShadowMap.value = depth;
  lightUniforms.uShadowMatrix.value = shadow.matrix;
  lightUniforms.uShadowTexel.value = 1 / size;
  scene.add(sun, sun.target);
  const right = new T.Vector3(),
    up = new T.Vector3(),
    center = new T.Vector3(),
    texel = (HALF * 2) / size;
  return {
    /** Center the shadows on what the camera shows of the player's surroundings. */
    follow(mood: Mood, hero: Player, forwardX: number, forwardZ: number) {
      center.set(hero.x + forwardX * AHEAD, 0, hero.z + forwardZ * AHEAD);
      center.y = ground(center.x, center.z);
      right.set(0, 1, 0).cross(mood.sun).normalize();
      up.crossVectors(mood.sun, right);
      const x = center.dot(right),
        y = center.dot(up);
      center
        .addScaledVector(right, Math.round(x / texel) * texel - x)
        .addScaledVector(up, Math.round(y / texel) * texel - y);
      sun.target.position.copy(center);
      sun.position.copy(center).addScaledVector(mood.sun, AWAY);
    },
    dispose() {
      lightUniforms.uShadowMap.value = null;
      depth.dispose();
      sun.dispose();
    },
  };
}

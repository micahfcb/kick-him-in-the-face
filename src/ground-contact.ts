import * as T from "three";
import { unlit } from "./scene/toon.ts";

// One tiny shared texture and the same single draw as the old solid disc.
// Transparent edges remove the hard floating silhouette without a blur pass.
export function contactMaterial() {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1) / 0.95;
      const alpha = r < 1 ? (Math.exp(-5 * r * r) - Math.exp(-5)) / (1 - Math.exp(-5)) : 0;
      const i = (y * size + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
      pixels[i + 3] = Math.round(alpha * 255);
    }
  }
  const map = new T.DataTexture(pixels, size, size);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return unlit({
    onTurf: true,
    map,
    color: "#10271e",
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
}

/** Nine vertices follow the hill through the middle as well as the perimeter. */
export function contactGeometry() {
  return new T.PlaneGeometry(1.5, 1.5, 2, 2).rotateX(-Math.PI / 2);
}

// Only the physical athlete occludes sunlight. Markers, outline hulls and
// transparent shields must never project another disc or cage onto the turf.
export function athleteShadows(body: T.Group, nearby: boolean) {
  body.traverse((object) => {
    if (object instanceof T.Mesh)
      object.castShadow = nearby && object.name !== "ink";
  });
}

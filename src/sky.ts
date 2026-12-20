import * as T from "three";
import type { Weather } from "./field.ts";

const palettes = {
  clear: ["#1068a5", "#8bc9df", "#e0eee0", "#fffbed", "#d9e9e8", "#a5cbdc"],
  rain: ["#324f7a", "#94b5c8", "#cadbdc", "#bed1d7", "#98afbf", "#758fa9"],
  snow: ["#618cb1", "#b8d9e4", "#e8f0e8", "#f7f5ed", "#d9e9e8", "#b5cbdc"],
  sunset: ["#545a9e", "#f2b7a5", "#ffe2ad", "#ffe4c8", "#efbbc1", "#d399ac"],
} satisfies Record<Weather, string[]>;

/** A camera-centered sky, with world-oriented geometry and independent winds.
 * Only transforms change each frame. All colors and geometry are built per venue.
 */
export function createSky(scene: T.Scene) {
  const root = new T.Group();
  root.name = "atmosphere";
  root.renderOrder = -10000;
  // A full sphere avoids a seam or a top edge when the player looks around.
  const domeMaterial = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: false,
    uniforms: {
      zenith: { value: new T.Color() },
      horizon: { value: new T.Color() },
      haze: { value: new T.Color() },
      sunlight: { value: new T.Color() },
      glowStrength: { value: 0.2 },
    },
    vertexShader: `varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec3 direction;
      uniform vec3 zenith, horizon, haze, sunlight;
      uniform float glowStrength;
      void main() {
        vec3 ray = normalize(direction);
        float elevation = max(0.0, ray.y);
        vec3 sky = mix(haze, horizon, smoothstep(-0.08, 0.18, ray.y));
        sky = mix(sky, zenith, smoothstep(0.07, 0.94, elevation));
        vec3 sun = normalize(vec3(-0.65, 0.31, -0.70));
        float halo = pow(max(0.0, dot(ray, sun)), 15.0);
        sky = mix(sky, sunlight, halo * glowStrength);
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(350, 24, 12), domeMaterial);
  dome.name = "sky-dome";
  dome.renderOrder = -1002;
  dome.frustumCulled = false;
  root.add(dome);
  const cloudMaterial = new T.MeshBasicMaterial({
    vertexColors: true,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: false,
  });
  const layers = [0, 1].map((layer) => {
    const mesh = new T.Mesh(new T.BufferGeometry(), cloudMaterial);
    mesh.name = layer === 0 ? "distant-clouds" : "wind-clouds";
    mesh.renderOrder = -1001 + layer;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  });
  scene.add(root);
  // One reusable low-poly lobe supplies rounded, deliberately broad cel facets.
  const lobesByLayer = [[8, 5], [12, 7]].map(([width, height]) => {
    const sphere = new T.SphereGeometry(1, width, height);
    const lobe = sphere.toNonIndexed();
    sphere.dispose();
    return lobe;
  });
  const light = new T.Vector3(-0.65, 0.75, -0.35).normalize();

  function setVenue(colors: string[], weather: Weather, city: number) {
    const palette = palettes[weather];
    colors[1] = palette[1]!;
    domeMaterial.uniforms.zenith!.value.set(palette[0]);
    domeMaterial.uniforms.horizon!.value.set(palette[1]);
    domeMaterial.uniforms.haze!.value.set(palette[2]);
    domeMaterial.uniforms.sunlight!.value.set(weather === "sunset" ? "#ffe7b9" : "#fff9df");
    domeMaterial.uniforms.glowStrength!.value = weather === "rain" ? 0.08 : 0.35;
    let seed = (city + 31) * 7933;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return (seed >>> 0) / 4294967296;
    };
    const haze = new T.Color(palette[1]);
    for (let layer = 0; layer < layers.length; layer++) {
      const points = lobesByLayer[layer]!.getAttribute("position");
      const normals = lobesByLayer[layer]!.getAttribute("normal");
      const vertices: number[] = [];
      const shades: number[] = [];
      const tones = palette.slice(3).map((color) =>
        new T.Color(color).lerp(haze, layer === 0 ? 0.53 : 0.08),
      );
      const count = layer === 0 ? 20 : 13;
      for (let c = 0; c < count; c++) {
        const angle = ((c + rand() * 0.55) / count) * Math.PI * 2;
        const radius = layer === 0 ? 282 : 228;
        const elevation = layer === 0 ? 19 + rand() * 15 : 42 + rand() * 25;
        const width = layer === 0 ? 19 + rand() * 18 : 25 + rand() * 27;
        const height = layer === 0 ? 3 + rand() * 3 : 8 + rand() * 10;
        const sin = Math.sin(angle), cos = Math.cos(angle);
        // A broad base with rising overlapping lobes gives each bank a single
        // cloud silhouette. Local x follows the horizon, y stays world-up.
        const lobes = [
          [0, 0, width, height * 0.55, width * 0.35],
          [-width * 0.57, height * 0.12, width * 0.48, height * 0.64, width * 0.3],
          [width * 0.5, height * 0.20, width * 0.52, height * 0.78, width * 0.32],
          [-width * 0.16, height * 0.65, width * 0.48, height * 1.02, width * 0.36],
          [width * 0.20, height * 0.38, width * 0.46, height * 0.78, width * 0.40],
        ];
        for (const [offsetX, offsetY, scaleX, scaleY, scaleZ] of lobes) {
          for (let v = 0; v < points.count; v++) {
            const x = points.getX(v) * scaleX! + offsetX!;
            const z = points.getZ(v) * scaleZ!;
            vertices.push(sin * radius + cos * x + sin * z,
              elevation + offsetY! + points.getY(v) * scaleY!,
              cos * radius - sin * x + cos * z);
            const nx = normals.getX(v), ny = normals.getY(v), nz = normals.getZ(v);
            const illumination = (cos * nx + sin * nz) * light.x + ny * light.y +
              (-sin * nx + cos * nz) * light.z;
            const shade = tones[ny < -0.18 ? 2 : illumination > 0.28 ? 0 : 1]!;
            shades.push(shade.r, shade.g, shade.b);
          }
        }
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
      geometry.setAttribute("color", new T.Float32BufferAttribute(shades, 3));
      layers[layer]!.geometry.dispose();
      layers[layer]!.geometry = geometry;
      layers[layer]!.rotation.y = city * 0.73;
    }
  }

  function update(camera: T.Camera, dt: number, reducedMotion: boolean) {
    root.position.copy(camera.position);
    // Clamp delayed frames, and stop ambient wind for reduced motion or pause.
    const step = reducedMotion || !Number.isFinite(dt) ? 0 : Math.min(0.1, Math.max(0, dt));
    layers[0]!.rotation.y += step * 0.0035;
    layers[1]!.rotation.y += step * 0.010;
  }

  function dispose() {
    scene.remove(root);
    dome.geometry.dispose();
    domeMaterial.dispose();
    cloudMaterial.dispose();
    for (const lobe of lobesByLayer) lobe.dispose();
    for (const layer of layers) layer.geometry.dispose();
  }
  return { setVenue, update, dispose };
}

import * as T from "three";

/** Graphic light bands retain the venue lights, textures and real shadow map.
 * No post pass or texture lookup: the same shader runs on phone and tablet. */
export function cel<M extends T.Material>(material: M): M {
  if (material.userData.cel) return material;
  material.userData.cel = true;
  const original = material.onBeforeCompile;
  const originalKey = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    original.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      vec3 inkDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
      vec3 inkIrradiance = inkDiffuse / max(diffuseColor.rgb, vec3(0.015));
      float inkLight = dot(inkIrradiance, vec3(0.2126, 0.7152, 0.0722));
      float inkBand = mix(0.48, 0.9, smoothstep(0.48, 0.53, inkLight));
      inkBand = mix(inkBand, 1.35, smoothstep(1.04, 1.10, inkLight));
      vec3 inkTint = mix(vec3(0.72, 0.84, 1.08), vec3(1.08, 1.025, 0.91), smoothstep(0.52, 1.1, inkLight));
      // Keep weather and occlusion visible even inside the broad painted bands.
      float inkWeather = clamp(inkLight / 0.48, 0.28, 1.0);
      reflectedLight.directDiffuse = diffuseColor.rgb * inkTint * inkBand * inkWeather;
      reflectedLight.indirectDiffuse = vec3(0.0);
      float inkRim = pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 3.0);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.76, 0.39) * inkRim * 0.16;
      reflectedLight.directSpecular *= 0.48;
      `,
    );
  };
  material.customProgramCacheKey = () => `${originalKey}|illustrated-cel-v1`;
  material.needsUpdate = true;
  return material;
}

/** One thin, deforming silhouette draw per athlete. The shared skeleton keeps
 * elbows, knees and the outline aligned throughout every animated pose. */
export function installInk(mesh: T.SkinnedMesh): void {
  if (mesh.getObjectByName("athleteInk")) return;
  const material = new T.MeshBasicMaterial({
    color: "#122239",
    side: T.BackSide,
    depthWrite: false,
    toneMapped: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\ntransformed += normal * 0.013;",
    );
  };
  material.customProgramCacheKey = () => "athlete-silhouette-v1";
  const hull = new T.SkinnedMesh(mesh.geometry, material);
  hull.name = "athleteInk";
  hull.bind(mesh.skeleton, mesh.bindMatrix);
  hull.frustumCulled = false;
  hull.castShadow = false;
  hull.receiveShadow = false;
  hull.renderOrder = mesh.renderOrder + 1;
  mesh.add(hull);
}

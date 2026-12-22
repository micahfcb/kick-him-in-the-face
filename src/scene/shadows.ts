import * as T from "three";

/** One shadow material per kind of model. The renderer's single built-in
 * material must look its program up again whenever the kind changes. */
export function shadowMaterials() {
  const make = () => new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  const materials = { skinned: make(), solid: make(), batched: make() };
  return {
    ...materials,
    dispose() {
      for (const m of Object.values(materials)) m.dispose();
    },
  };
}
export type ShadowMaterials = ReturnType<typeof shadowMaterials>;

import * as T from "three";

/** Free the GPU memory of a model: geometry, materials, their textures, bone
 * textures and instance buffers. `keep` lists resources that others still use. */
export function release(root: T.Object3D, keep: ReadonlySet<unknown> = new Set()) {
  const done = new Set<unknown>(keep);
  const once = (resource: { dispose(): void } | null | undefined) => {
    if (!resource || done.has(resource)) return;
    done.add(resource);
    resource.dispose();
  };
  const drop = (material: T.Material | undefined) => {
    if (!material || done.has(material)) return;
    for (const value of Object.values(material))
      if (value instanceof T.Texture) once(value);
    once(material);
  };
  root.traverse((o) => {
    if (o instanceof T.SkinnedMesh) once(o.skeleton);
    if (o instanceof T.InstancedMesh) once(o);
    if (o instanceof T.Sprite) {
      // three shares one square between all sprites and uploads it again on use.
      once(o.geometry);
      drop(o.material);
    }
    if (
      o instanceof T.Mesh ||
      o instanceof T.LineSegments ||
      o instanceof T.Points
    ) {
      once(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        drop(m);
      drop(o.customDepthMaterial);
    }
  });
}

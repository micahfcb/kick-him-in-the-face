import * as T from "three";

/** Show every hidden model for one invisible draw. This compiles all programs
 * and uploads all buffers during loading, so no power, knockout or hazard has
 * to do it during play. Models join by being in the scene; there is no list. */
export function revealAll(scene: T.Scene) {
  const undo: (() => void)[] = [];
  scene.traverse((o) => {
    const { visible, frustumCulled } = o;
    undo.push(() => {
      o.visible = visible;
      o.frustumCulled = frustumCulled;
    });
    o.visible = true;
    o.frustumCulled = false;
    if (o instanceof T.InstancedMesh && o.count === 0) {
      o.count = 1;
      undo.push(() => {
        o.count = 0;
      });
    }
  });
  return () => undo.forEach((restore) => restore());
}

/** Draw everything once into a single pixel. */
export function warmUp(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.Camera,
) {
  const restore = revealAll(scene);
  renderer.setScissor(0, 0, 1, 1);
  renderer.setScissorTest(true);
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  renderer.setScissorTest(false);
  restore();
}
